#!/usr/bin/env python3
"""curves.png from train-log.csv + val-log.csv (train loss per step and per-epoch mean, val loss, val mAP50).

  python train/curves.py        # re-draw ~/hw/results/train/curves.png
"""
import csv
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def _f(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def read_logs(train_log: Path, val_log: Path):
    with open(train_log, newline="", encoding="utf-8") as fh:
        tr = list(csv.DictReader(fh))
    with open(val_log, newline="", encoding="utf-8") as fh:
        va = list(csv.DictReader(fh))
    return tr, va


def plot(train_log, val_log, out, baseline_epoch=3, best_epoch=None, selected_epoch=None):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    tr, va = read_logs(Path(train_log), Path(val_log))
    steps = [int(r["step"]) for r in tr if _f(r["train_loss"]) is not None]
    losses = [_f(r["train_loss"]) for r in tr if _f(r["train_loss"]) is not None]
    per_epoch = defaultdict(list)
    for r in tr:
        if _f(r["train_loss"]) is not None:
            per_epoch[int(r["epoch"])].append(_f(r["train_loss"]))
    ep = sorted(per_epoch)
    ep_mean = [sum(per_epoch[e]) / len(per_epoch[e]) for e in ep]
    v_ep = [int(r["epoch"]) for r in va]
    v_loss = [_f(r["val_loss"]) for r in va]
    v_map = [_f(r["val_metric"]) for r in va]

    fig, axes = plt.subplots(1, 3, figsize=(16, 4.6))
    ax = axes[0]
    ax.plot(steps, losses, lw=0.6, alpha=0.5, label="train_loss (per optimizer step)")
    ax.set_xlabel("optimizer step")
    ax.set_ylabel("loss (box + cls + dfl)")
    ax.set_title("Train loss per step")
    ax.legend(loc="upper right", fontsize=8)
    ax = axes[1]
    ax.plot(ep, ep_mean, marker=".", label="train_loss (epoch mean)")
    ax.plot(v_ep, v_loss, marker=".", label="val_loss")
    ax.set_xlabel("epoch")
    ax.set_title("Train vs val loss")
    ax.legend(fontsize=8)
    ax = axes[2]
    ax.plot(v_ep, v_map, marker=".", color="tab:green", label="val mAP50")
    ax.set_xlabel("epoch")
    ax.set_ylim(0, 1)
    ax.set_title("Validation mAP50")
    for a in axes[1:]:
        a.axvline(baseline_epoch, color="tab:red", ls="--", lw=1, label=f"baseline (epoch {baseline_epoch})")
        if best_epoch:
            a.axvline(best_epoch, color="tab:purple", ls=":", lw=1, label=f"best fitness (epoch {best_epoch})")
        if selected_epoch and selected_epoch != best_epoch:
            a.axvline(selected_epoch, color="black", ls="-.", lw=1, label=f"selected (epoch {selected_epoch})")
    axes[2].legend(fontsize=8, loc="lower right")
    from common.hw import TAG
    fig.suptitle(f"CoolerCheck YOLO11s fine-tune · {TAG}", fontsize=11)
    fig.tight_layout()
    fig.savefig(out, dpi=110)
    plt.close(fig)
    return out


if __name__ == "__main__":
    from common import hw
    t = hw.train_dir()
    cfg = hw.read_json(t / "train-config.json", {}) or {}
    print(plot(t / "train-log.csv", t / "val-log.csv", t / "curves.png",
               best_epoch=cfg.get("best_epoch_ultralytics"), selected_epoch=cfg.get("best_epoch")))
