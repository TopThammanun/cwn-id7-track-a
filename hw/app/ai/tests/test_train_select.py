"""train.py callbacks driven by a fake Ultralytics trainer (same call order as BaseTrainer._do_train),
and the threshold / checkpoint choice of select_threshold.py."""
import csv
import tempfile
from pathlib import Path
from types import SimpleNamespace

import _util  # noqa: F401
from train import select_threshold as sel
from train.train import Recorder


class FakeTrainer:
    def __init__(self, folder: Path, epochs: int, nb: int, accumulate: int):
        self.epoch = 0
        self.epochs = epochs
        self.args = SimpleNamespace(epochs=epochs)
        self.save_dir = folder
        self.train_loader = [None] * nb
        self.accumulate = accumulate
        self.optimizer = SimpleNamespace(param_groups=[{"lr": 0.0, "initial_lr": 0.001429}])
        self.last = folder / "last.pt"
        self.metrics = {}
        self.fitness = None
        self.best_fitness = None
        self.stop = False
        self.loss_items = None
        self.scheduler = SimpleNamespace(last_epoch=-1)
        self.real_steps = 0
        self.setup_calls = 0

    def optimizer_step(self):
        self.real_steps += 1

    def _setup_scheduler(self):
        self.setup_calls += 1


def simulate(rec, tr, clock, epoch_s, fitness_by_epoch):
    rec.on_train_start(tr)
    nb = len(tr.train_loader)
    epoch = 0
    last_opt = -1
    while True:
        tr.epoch = epoch
        for i in range(nb):
            ni = i + nb * epoch
            tr.loss_items = [0.5 + ni * 0.001, 1.0, 0.25]          # box, cls, dfl
            if ni - last_opt >= tr.accumulate:
                tr.optimizer_step()
                last_opt = ni
            rec.on_train_batch_end(tr)
            tr.optimizer.param_groups[0]["lr"] = 0.001 * (ni + 1) / 1000
        clock[0] += epoch_s
        tr.metrics = {"metrics/mAP50(B)": 0.1 * (epoch + 1), "val/box_loss": 1.0, "val/cls_loss": 0.5,
                      "val/dfl_loss": 0.25, "metrics/mAP50-95(B)": 0.05}
        tr.fitness = fitness_by_epoch(epoch + 1)
        tr.best_fitness = max(tr.best_fitness or 0, tr.fitness)
        tr.last.write_text(f"epoch-index-{epoch}")
        rec.on_model_save(tr)
        rec.on_fit_epoch_end(tr)
        if tr.stop or epoch + 1 >= tr.epochs:
            break
        epoch += 1
    # BaseTrainer.final_eval: validator on best.pt, then on_fit_epoch_end again, epoch one past the loop, no loss
    tr.epoch = epoch + 1
    tr.metrics = {"metrics/mAP50(B)": 0.95}
    rec.on_fit_epoch_end(tr)
    rec.on_train_end(tr)


def make_rec(folder: Path, clock, budget_s, reserve_s=0):
    w = folder / "weights"
    w.mkdir()
    return Recorder(folder / "train-log.csv", folder / "val-log.csv", w, budget_s, reserve_s, t_start=0.0,
                    clock=lambda: clock[0],
                    epoch_of=lambda p: int(Path(p).read_text().rsplit("-", 1)[1]), strip=lambda p: True)


def test_logs_baseline_and_steps():
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        clock = [0.0]
        rec = make_rec(d, clock, budget_s=10_000)
        tr = FakeTrainer(d, epochs=12, nb=10, accumulate=4)
        simulate(rec, tr, clock, 30, lambda e: 1.0 if e == 7 else 0.5)
        rec.close()
        rows = list(csv.DictReader(open(d / "train-log.csv", encoding="utf-8")))
        assert rows and list(rows[0].keys()) == ["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"]
        assert len(rows) == tr.real_steps == rec.step
        assert [int(r["step"]) for r in rows] == list(range(1, len(rows) + 1))
        assert all(r["tag"] == "hw-7a-u59f6q" and r["ts_utc"].endswith("Z") for r in rows)
        assert {int(r["epoch"]) for r in rows} == set(range(1, 13))
        # first optimizer step at ni = 3 (3 - (-1) >= accumulate 4): train_loss = mean of batches 0..3
        first = sum(0.5 + ni * 0.001 + 1.25 for ni in range(4)) / 4
        assert abs(float(rows[0]["train_loss"]) - first) < 1e-6
        vrows = list(csv.DictReader(open(d / "val-log.csv", encoding="utf-8")))
        assert len(vrows) == 12 and list(vrows[0].keys()) == ["tag", "ts_utc", "epoch", "step", "val_loss", "val_metric"]
        assert float(vrows[0]["val_loss"]) == 1.75 and float(vrows[2]["val_metric"]) == 0.3
        assert int(vrows[-1]["step"]) == rec.step
        assert (d / "weights" / "baseline.pt").read_text() == "epoch-index-2"     # end of epoch 3
        assert rec.baseline["epoch"] == 3 and rec.baseline["checkpoint_epoch_index"] == 2
        assert rec.best_epoch == 7 and rec.last_epoch == 12 and tr.setup_calls == 0


def test_guard_refits_then_stops():
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        clock = [0.0]
        rec = make_rec(d, clock, budget_s=60 * 30 + 1, reserve_s=0)     # 30 min, epochs take 100 s
        tr = FakeTrainer(d, epochs=60, nb=8, accumulate=4)
        simulate(rec, tr, clock, 100, lambda e: 0.5)
        rec.close()
        assert tr.setup_calls >= 1 and rec.adjustments
        assert tr.epochs == tr.args.epochs < 60
        assert rec.last_epoch * 100 <= 60 * 30 + 1                     # never past the budget
        assert rec.last_epoch >= 10
        assert (d / "weights" / "baseline.pt").exists()


def test_guard_hard_stop():
    with tempfile.TemporaryDirectory() as d:
        d = Path(d)
        clock = [0.0]
        rec = make_rec(d, clock, budget_s=450, reserve_s=0)            # room for 4 epochs of 100 s
        tr = FakeTrainer(d, epochs=12, nb=4, accumulate=1)

        def no_scheduler():
            raise AttributeError("_setup_scheduler")
        tr._setup_scheduler = no_scheduler                              # refit impossible -> time stop
        simulate(rec, tr, clock, 100, lambda e: 0.5)
        rec.close()
        assert rec.last_epoch == 4 and clock[0] <= 450 and tr.stop is True
        assert tr.epochs == 12 and rec.stopped_by_guard["after_epoch"] == 4


def entries(matches_by_thr, n=10):
    return [{"conf_threshold": t, "status_matches": m, "n": n} for t, m in matches_by_thr]


def test_choose_threshold_ties_lower():
    e = entries([(0.10, 5), (0.25, 8), (0.30, 8), (0.90, 2)])
    assert sel.best_of(e)["conf_threshold"] == 0.25
    best = ("best.pt", entries([(0.2, 8), (0.3, 7)]))
    last = ("last.pt", entries([(0.15, 8), (0.3, 7)]))
    assert sel.choose([best, last])[0] == "last.pt"                   # same matches, lower threshold
    last2 = ("last.pt", entries([(0.2, 8)]))
    assert sel.choose([best, last2])[0] == "best.pt"                  # full tie -> Ultralytics best.pt
    last3 = ("last.pt", entries([(0.5, 9)]))
    assert sel.choose([best, last3])[0] == "last.pt"


def test_sweep_counts_with_threshold():
    boxes = [[{"cls": "coca-cola", "conf": c, "xyxy": [0, 0, 1, 1]} for c in (0.2, 0.3, 0.5)]
             + [{"cls": "fanta", "conf": 0.9, "xyxy": [0, 0, 1, 1]}] * 3
             + [{"cls": "sprite", "conf": 0.9, "xyxy": [0, 0, 1, 1]}] * 3]
    truth = [{"cola": 2, "fanta": 3, "sprite": 3}]                    # T 8 -> ALERT
    out = {round(e["conf_threshold"], 2): e for e in sel.sweep(boxes, truth)}
    assert out[0.25]["status_matches"] == 1 and out[0.25]["wape_cola"] == 0.0
    assert out[0.1]["wape_cola"] == 50.0
    assert out[0.6]["wape_cola"] == 100.0
    assert len(out) == 17
