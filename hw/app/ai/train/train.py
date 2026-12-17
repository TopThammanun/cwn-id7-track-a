#!/usr/bin/env python3
"""Phase `train` (M2): fine-tune yolo11s.pt (COCO) on soda-bottles v4, 1 GPU, seed = SEED, deterministic.

  echo train > ~/hw/PHASE && python train/train.py        # ~25-45 min, then runs select_threshold.py

Chosen values (problem 10 §3; recorded in train-config.json):
  imgsz 960   images are 1920x1080 wide-angle cooler shots with ~28 bottles; at 640 the back-row and side
              bottles shrink to ~15-25 px wide, 960 keeps them ~1.5x larger (better counts) for ~2.25x compute
  epochs 60   1,547 images at batch 16 = 97 iterations/epoch; on one RTX 3090 ~25-30 s/epoch with RAM cache
              (~4090: ~15 s) -> 60 epochs ~ 15-30 min, well inside the 60-min `train` phase; >= 10 required
  batch 16    ~10 GB at 960 on a 24 GB card (nominal batch 64 -> gradient accumulation 4)
  AdamW lr0 0.001429, warmup_bias_lr 0  = what Ultralytics' optimizer=auto picks for 3 classes and < 10k
              iterations, written out explicitly so it is reproducible
Wall-clock guard (no `time=`, which would override epochs): after every epoch the remaining epochs are
projected; if they would not finish within BUDGET (50 min from the start of this script, 6 min kept for
final validation + threshold selection) the epoch count is lowered and the LR schedule refitted (like
Ultralytics does for `time=`), or training stops cleanly after the current epoch.
Logs (flushed live): train-log.csv = 1 row per optimizer step, val-log.csv = 1 row per epoch
(val_metric = mAP50). baseline.pt = the checkpoint Ultralytics saved at the end of epoch 3, copied right
after that save (optimizer state stripped). Final weights go to ~/hw/results/train/weights/.
"""
import argparse
import csv
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

T_START = time.time()
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import hw  # noqa: E402

EPOCHS = 60
IMGSZ = 960
BATCH = 16
OPTIMIZER = "AdamW"
LR0 = 0.001429
WORKERS = 8
BUDGET_MIN = 50.0
RESERVE_MIN = 6.0
MIN_EPOCHS = 10
BASELINE_EPOCH = 3
TRAIN_LOG_HEADER = ["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"]
VAL_LOG_HEADER = ["tag", "ts_utc", "epoch", "step", "val_loss", "val_metric"]


def loss_sum(items):
    """Ultralytics loss_items (tensor of [box, cls, dfl] or dict in 8.4+) -> float sum, or None."""
    if items is None:
        return None
    vals = items.values() if isinstance(items, dict) else items
    try:
        return float(sum(float(v) for v in vals))
    except TypeError:
        return float(items)


def gpu_mem_mb():
    try:
        import torch
        if torch.cuda.is_available():
            return round(torch.cuda.memory_reserved() / 2 ** 20, 1)
    except Exception:
        pass
    return 0.0


def checkpoint_epoch(path: Path):
    """0-based epoch stored in an Ultralytics checkpoint (None if it cannot be read)."""
    try:
        import torch
        ckpt = torch.load(str(path), map_location="cpu", weights_only=False)
        return int(ckpt.get("epoch")) if isinstance(ckpt, dict) and ckpt.get("epoch") is not None else None
    except Exception:
        return None


def strip_checkpoint(path: Path):
    try:
        from ultralytics.utils.torch_utils import strip_optimizer
        strip_optimizer(str(path))
        return True
    except Exception as exc:
        print(f"[train] strip_optimizer failed on {path.name} ({exc}); keeping the full checkpoint", flush=True)
        return False


class Recorder:
    """Ultralytics callbacks: live CSV logs, baseline copy at epoch 3, wall-clock guard."""

    def __init__(self, train_log: Path, val_log: Path, weights: Path, budget_s: float, reserve_s: float,
                 t_start: float = T_START, clock=time.time, epoch_of=checkpoint_epoch, strip=strip_checkpoint):
        self.weights = weights
        self.budget_s = budget_s
        self.reserve_s = reserve_s
        self.t_start = t_start
        self.clock = clock
        self.epoch_of = epoch_of
        self.strip = strip
        self.step = 0
        self.pending = []
        self.just_stepped = False
        self.last_epoch_end = None
        self.epoch_durations = []
        self.best_epoch = None
        self.last_epoch = 0
        self.val_step = None
        self.final_val_map50 = None
        self.baseline = None
        self.adjustments = []
        self.stopped_by_guard = None
        self.info = {}
        self._tf = open(train_log, "w", newline="", encoding="utf-8")
        self._vf = open(val_log, "w", newline="", encoding="utf-8")
        self._tw = csv.writer(self._tf, lineterminator="\n")
        self._vw = csv.writer(self._vf, lineterminator="\n")
        self._tw.writerow(TRAIN_LOG_HEADER)
        self._vw.writerow(VAL_LOG_HEADER)
        self._tf.flush()
        self._vf.flush()

    def close(self):
        self._tf.close()
        self._vf.close()

    def attach(self, model):
        for name in ("on_train_start", "on_train_batch_end", "on_model_save", "on_fit_epoch_end", "on_train_end"):
            model.add_callback(name, getattr(self, name))

    # -- callbacks -------------------------------------------------------------------------------------
    def on_train_start(self, trainer):
        self.last_epoch_end = self.clock()
        self.info["train_start_utc"] = hw.utc_now_iso()
        self.info["save_dir"] = str(trainer.save_dir)
        self.info["accumulate"] = int(getattr(trainer, "accumulate", 0) or 0)
        self.info["iterations_per_epoch"] = len(trainer.train_loader) if getattr(trainer, "train_loader", None) else None
        self.info["optimizer"] = type(trainer.optimizer).__name__
        self.info["initial_lr"] = [g.get("initial_lr", g.get("lr")) for g in trainer.optimizer.param_groups]
        original = trainer.optimizer_step

        def optimizer_step_logged(*a, **k):
            result = original(*a, **k)
            self._log_step(trainer)
            return result

        trainer.optimizer_step = optimizer_step_logged

    def _log_step(self, trainer):
        cur = loss_sum(getattr(trainer, "loss_items", None))
        vals = [v for v in self.pending + [cur] if v is not None]
        self.pending = []
        self.just_stepped = True
        self.step += 1
        lr = trainer.optimizer.param_groups[0]["lr"]
        self._tw.writerow([hw.TAG, hw.utc_now_iso(), self.step, trainer.epoch + 1,
                           f"{sum(vals) / len(vals):.6f}" if vals else "", f"{lr:.8f}", gpu_mem_mb()])
        self._tf.flush()

    def on_train_batch_end(self, trainer):
        if self.just_stepped:
            self.just_stepped = False
        else:
            self.pending.append(loss_sum(getattr(trainer, "loss_items", None)))

    def on_model_save(self, trainer):
        if self.baseline is None and trainer.epoch + 1 == BASELINE_EPOCH:
            self._copy_baseline(Path(trainer.last), trainer.epoch + 1)

    def _copy_baseline(self, last: Path, epoch_num: int):
        dst = self.weights / "baseline.pt"
        tmp = self.weights / "baseline.pt.tmp"
        shutil.copyfile(last, tmp)
        stored = self.epoch_of(tmp)
        stripped = self.strip(tmp)
        os.replace(tmp, dst)
        self.baseline = {"epoch": epoch_num, "checkpoint_epoch_index": stored, "copied_utc": hw.utc_now_iso(),
                         "source": str(last), "optimizer_stripped": stripped}
        ok = stored is None or stored == epoch_num - 1
        print(f"[train] baseline.pt <- {last.name} after epoch {epoch_num} (stored epoch index {stored}"
              f"{'' if ok else ' MISMATCH'})", flush=True)

    def on_fit_epoch_end(self, trainer):
        if self.last_epoch and self.step == self.val_step:
            # Ultralytics BaseTrainer.final_eval re-validates best.pt after the loop and fires this callback again
            # with trainer.epoch one past the last epoch and no new optimizer step: not an epoch, keep it out of
            # val-log.csv and of the epoch count (run 1 reported 61 for 60 trained epochs)
            map50 = (trainer.metrics or {}).get("metrics/mAP50(B)")
            self.final_val_map50 = float(map50) if map50 is not None else None
            return
        self.val_step = self.step
        now = self.clock()
        epoch_num = trainer.epoch + 1
        self.last_epoch = epoch_num
        m = trainer.metrics or {}
        vloss = [float(v) for k, v in m.items() if k.startswith("val/") and k.endswith("loss")]
        map50 = m.get("metrics/mAP50(B)")
        self._vw.writerow([hw.TAG, hw.utc_now_iso(), epoch_num, self.step,
                           f"{sum(vloss):.6f}" if vloss else "", f"{float(map50):.6f}" if map50 is not None else ""])
        self._vf.flush()
        fit, best = getattr(trainer, "fitness", None), getattr(trainer, "best_fitness", None)
        if fit is not None and best is not None and float(fit) == float(best):
            self.best_epoch = epoch_num
        if self.baseline is None and epoch_num >= BASELINE_EPOCH:     # on_model_save did not fire
            self._copy_baseline(Path(trainer.last), epoch_num)
        self._guard(trainer, now, epoch_num)
        self.last_epoch_end = now

    def _guard(self, trainer, now, epoch_num):
        self.epoch_durations.append(now - self.last_epoch_end)
        d = self.epoch_durations
        per_epoch = (sum(d[1:]) / len(d[1:]) if len(d) > 1 else d[0]) * 1.05
        remaining = (self.t_start + self.budget_s - self.reserve_s) - now
        planned = int(trainer.epochs)
        if epoch_num >= planned:
            return
        if remaining < per_epoch:
            trainer.stop = True
            self.stopped_by_guard = {"after_epoch": epoch_num, "remaining_s": round(remaining, 1),
                                     "epoch_s": round(per_epoch, 1)}
            print(f"[train] GUARD: {remaining:.0f}s left < one epoch ({per_epoch:.0f}s) -> stop after epoch "
                  f"{epoch_num}", flush=True)
            return
        fit = epoch_num + int(remaining // per_epoch)
        if epoch_num >= 2 and fit < planned:
            new = max(fit, epoch_num + 1)
            try:
                trainer.epochs = trainer.args.epochs = new
                trainer._setup_scheduler()
                trainer.scheduler.last_epoch = trainer.epoch
                self.adjustments.append({"after_epoch": epoch_num, "epochs": new, "epoch_s": round(per_epoch, 1)})
                print(f"[train] GUARD: {planned} epochs would not fit, epochs -> {new} (LR schedule refitted)"
                      + ("" if new >= MIN_EPOCHS else f" WARNING below {MIN_EPOCHS}"), flush=True)
            except Exception as exc:
                trainer.epochs = trainer.args.epochs = planned
                print(f"[train] GUARD: could not refit the schedule ({exc}); will stop by time instead", flush=True)

    def on_train_end(self, trainer):
        self.info["train_end_utc"] = hw.utc_now_iso()
        self.info["train_end_time"] = self.clock()


def write_train_config(path: Path, rec: Recorder, a, extra: dict):
    cfg = hw.read_json(path, {}) or {}
    cfg.update({
        "tag": hw.TAG,
        "base_model": "yolo11s.pt",
        "method": "finetune",
        "seed": hw.SEED,
        "epochs": rec.last_epoch,
        "epochs_planned": a.epochs,
        "batch_size": a.batch,
        "learning_rate": a.lr0,
        "image_size": a.imgsz,
        "gpus": 1,
        "conf_threshold": cfg.get("conf_threshold"),
        "selected_checkpoint": cfg.get("selected_checkpoint", "best.pt"),
        "optimizer": a.optimizer,
        "deterministic": True,
        "cache": "ram",
        "workers": a.workers,
        "nominal_batch": 64,
        "baseline_checkpoint": f"baseline.pt (end of epoch {BASELINE_EPOCH})",
        "baseline": rec.baseline,
        "best_epoch_ultralytics": rec.best_epoch,
        "final_val_map50_best_pt": rec.final_val_map50,
        "total_optimizer_steps": rec.step,
        "time_budget_min": a.budget_min,
        "stop_rule": "fixed epochs; wall-clock guard (no Ultralytics time=) may lower epochs/refit LR or stop",
        "guard_adjustments": rec.adjustments,
        "guard_stop": rec.stopped_by_guard,
        "raw_conf_floor": 0.10,
        "nms_iou": 0.7,
        "max_det": 300,
        "data_yaml": "data.yaml",
        "classes": {str(i): c for i, c in enumerate(hw.CLASSES)},
        "splits_used": {"train": "Training Set (1547)", "val": "Validation Set (486)", "test": "not used"},
        **rec.info,
        **extra,
    })
    cfg.pop("train_end_time", None)
    hw.write_json(path, cfg)
    return cfg


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--epochs", type=int, default=EPOCHS)
    ap.add_argument("--imgsz", type=int, default=IMGSZ)
    ap.add_argument("--batch", type=int, default=BATCH)
    ap.add_argument("--lr0", type=float, default=LR0)
    ap.add_argument("--optimizer", default=OPTIMIZER)
    ap.add_argument("--workers", type=int, default=WORKERS)
    ap.add_argument("--budget-min", type=float, default=BUDGET_MIN)
    ap.add_argument("--reserve-min", type=float, default=RESERVE_MIN)
    ap.add_argument("--device", default="0")
    ap.add_argument("--name", default="coolercheck")
    ap.add_argument("--no-select", action="store_true", help="do not run select_threshold.py afterwards")
    a = ap.parse_args(argv)
    if a.epochs < MIN_EPOCHS:
        raise SystemExit(f"epochs must be >= {MIN_EPOCHS}")

    data_yaml = hw.work_dataset_dir() / "data.yaml"
    if not data_yaml.exists():
        raise SystemExit(f"missing {data_yaml}: run train/prepare_data.py first")
    run = hw.run_dir()
    run.mkdir(parents=True, exist_ok=True)
    os.chdir(run)                                 # Ultralytics downloads (yolo11n.pt for the AMP check) land here
    tdir, wdir = hw.train_dir(), hw.weights_dir()
    wdir.mkdir(parents=True, exist_ok=True)
    for old in ("best.pt", "baseline.pt", "baseline.pt.tmp"):
        (wdir / old).unlink(missing_ok=True)
    project = run / "ultralytics"
    if (project / a.name).exists():
        shutil.rmtree(project / a.name)           # always a fresh run: baseline must come from THIS run

    import torch
    import ultralytics
    from ultralytics import YOLO
    if not torch.cuda.is_available():
        raise SystemExit("CUDA is not available")
    device_name = torch.cuda.get_device_name(0)
    print(f"[train] {hw.TAG} seed={hw.SEED} epochs={a.epochs} imgsz={a.imgsz} batch={a.batch} "
          f"{a.optimizer} lr0={a.lr0} budget={a.budget_min}min device={device_name} "
          f"ultralytics={ultralytics.__version__} torch={torch.__version__}", flush=True)

    rec = Recorder(tdir / "train-log.csv", tdir / "val-log.csv", wdir, a.budget_min * 60, a.reserve_min * 60)
    base = run / "yolo11s.pt"
    model = YOLO(str(base) if base.exists() else "yolo11s.pt")
    rec.attach(model)
    started = hw.utc_now_iso()
    try:
        model.train(data=str(data_yaml), epochs=a.epochs, imgsz=a.imgsz, batch=a.batch, device=a.device,
                    workers=a.workers, seed=hw.SEED, deterministic=True, optimizer=a.optimizer, lr0=a.lr0,
                    momentum=0.9, warmup_bias_lr=0.0, cache="ram", patience=a.epochs, val=True, plots=True,
                    project=str(project), name=a.name, exist_ok=True, verbose=True)
    finally:
        rec.close()
    end = rec.info.get("train_end_time") or time.time()

    save_dir = Path(rec.info.get("save_dir") or (project / a.name))
    best_u, last_u = save_dir / "weights" / "best.pt", save_dir / "weights" / "last.pt"
    if not (wdir / "baseline.pt").exists():
        raise SystemExit("baseline.pt was not written (training ended before epoch 3?)")
    shutil.copyfile(best_u if best_u.exists() else last_u, wdir / "best.pt")   # provisional; select_threshold decides
    state = {"save_dir": str(save_dir), "best_pt": str(best_u), "last_pt": str(last_u),
             "best_epoch": rec.best_epoch, "last_epoch": rec.last_epoch, "imgsz": a.imgsz,
             "train_seconds": round(end - T_START, 1), "started_utc": started, "finished_utc": hw.utc_now_iso()}
    hw.write_json(run / "train_state.json", state)
    write_train_config(tdir / "train-config.json", rec, a, {
        "train_seconds": state["train_seconds"], "started_utc": started, "finished_utc": state["finished_utc"],
        "device": device_name, "ultralytics_version": ultralytics.__version__, "torch_version": torch.__version__,
        "ultralytics_run": str(save_dir)})
    hw.write_json(tdir / "model-card.json", {
        "tag": hw.TAG, "base_model": "yolo11s.pt", "train_seconds": state["train_seconds"],
        "best_epoch": rec.best_epoch,
        "files": [hw.file_entry(wdir / "best.pt"), hw.file_entry(wdir / "baseline.pt")],
        "epochs": rec.last_epoch, "seed": hw.SEED, "image_size": a.imgsz, "classes": list(hw.CLASSES)})
    try:
        from train.curves import plot
        plot(tdir / "train-log.csv", tdir / "val-log.csv", tdir / "curves.png", BASELINE_EPOCH, rec.best_epoch)
    except Exception as exc:
        print(f"[train] curves.png not written: {exc}", flush=True)
    print(f"[train] done: {rec.last_epoch} epochs, {rec.step} optimizer steps, best epoch {rec.best_epoch}, "
          f"{state['train_seconds'] / 60:.1f} min since start", flush=True)

    if not a.no_select:
        sel = Path(__file__).with_name("select_threshold.py")
        rc = subprocess.call([sys.executable, str(sel)])
        if rc != 0:
            print("[train] select_threshold.py failed: run it again before `eval`", flush=True)
            return rc
    print(f"[train] total {(time.time() - T_START) / 60:.1f} min -> now: echo eval > ~/hw/PHASE", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
