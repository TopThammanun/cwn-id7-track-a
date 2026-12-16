#!/usr/bin/env python3
"""Choose conf_threshold (and the checkpoint) on the VALIDATION split only (runs at the end of train.py).

  python train/select_threshold.py

For each candidate checkpoint of the run (Ultralytics best.pt = best val fitness, last.pt = final epoch)
the 486 validation images are run ONCE through the model exactly like the server does it (cv2.imdecode of
the original file, batch predict at the training imgsz, boxes with rounded conf >= 0.10), then
status_agreement is computed for every conf_threshold 0.10, 0.15, ..., 0.90. Highest number of status
matches wins; ties -> the lower threshold, then Ultralytics best.pt. The winner is copied to
~/hw/results/train/weights/best.pt and its threshold becomes THE conf_threshold of train-config.json
(baseline and trained, eval, web: one value everywhere). baseline.pt is scored at that threshold for reference.
Updates train-config.json and model-card.json; per-image boxes go to ~/hw/run/val_direct_*.jsonl.
"""
import argparse
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import hw  # noqa: E402
from common.detect import (MAX_DET, NMS_IOU, PREDICT_CONF, THRESHOLDS, boxes_from_result,  # noqa: E402
                           conf_units, count_answer, model_class_names)
from common.metrics import score  # noqa: E402


def sweep(boxes_per_image, truths, thresholds=THRESHOLDS):
    out = []
    for t in thresholds:
        s = score((count_answer(b, t), tr) for b, tr in zip(boxes_per_image, truths))
        s.pop("status_transitions", None)
        out.append({"conf_threshold": t, **s})
    return out


def best_of(entries):
    """Most status matches; ties -> lower threshold."""
    return max(entries, key=lambda e: (e["status_matches"], -conf_units(e["conf_threshold"])))


def choose(results):
    """results = [(name, sweep entries)] in preference order -> (name, entry)."""
    best = None
    for name, entries in results:
        e = best_of(entries)
        if best is None or e["status_matches"] > best[1]["status_matches"] or (
                e["status_matches"] == best[1]["status_matches"]
                and conf_units(e["conf_threshold"]) < conf_units(best[1]["conf_threshold"])):
            best = (name, e)
    return best


def predict_val(ckpt: Path, paths, imgsz: int, batch: int = 16):
    import cv2
    import numpy as np
    import torch
    from ultralytics import YOLO

    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    model = YOLO(str(ckpt))
    model.to(device)
    names = model_class_names(model.names)
    out = []
    for i in range(0, len(paths), batch):
        imgs = [cv2.imdecode(np.frombuffer(Path(p).read_bytes(), np.uint8), cv2.IMREAD_COLOR)
                for p in paths[i:i + batch]]
        res = model.predict(imgs, imgsz=imgsz, conf=PREDICT_CONF, iou=NMS_IOU, max_det=MAX_DET, device=device,
                            verbose=False)
        out.extend(boxes_from_result(r, names) for r in res)
    del model
    if device != "cpu":
        torch.cuda.empty_cache()
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--imgsz", type=int, default=None, help="default: image_size of train-config.json")
    a = ap.parse_args(argv)

    tdir, wdir, run = hw.train_dir(), hw.weights_dir(), hw.run_dir()
    state = hw.read_json(run / "train_state.json")
    cfg = hw.load_train_config()
    if state is None:
        raise SystemExit(f"missing {run / 'train_state.json'} (train/train.py writes it)")
    imgsz = a.imgsz or int(cfg["image_size"])
    index = hw.read_json(hw.work_dataset_dir() / "index.json")
    split_ids = [e["id"] for e in hw.read_json(tdir / "split.json")["val"]]
    by_id = {r["id"]: r for r in index["val"]}
    items = [by_id[i] for i in split_ids]
    paths = [r["image"] for r in items]
    truths = [r["truth"] for r in items]

    candidates = [("best.pt", Path(state["best_pt"]), state.get("best_epoch")),
                  ("last.pt", Path(state["last_pt"]), state.get("last_epoch"))]
    candidates = [c for c in candidates if c[1].exists()]
    if len(candidates) == 2 and hw.sha256_file(candidates[0][1]) == hw.sha256_file(candidates[1][1]):
        candidates = candidates[:1]
    results, details = [], {}
    for name, path, epoch in candidates:
        print(f"[select] {name} (epoch {epoch}): {len(paths)} validation images at imgsz {imgsz}", flush=True)
        boxes = predict_val(path, paths, imgsz)
        with open(run / f"val_direct_{name.replace('.pt', '')}.jsonl", "w", encoding="utf-8") as fh:
            for r, b in zip(items, boxes):
                fh.write(hw.dumps_line({"id": r["id"], "boxes": b, "truth": r["truth"]}))
        entries = sweep(boxes, truths)
        results.append((name, entries))
        e = best_of(entries)
        details[name] = {"epoch": epoch, "best": e, "sweep": entries}
        print(f"[select]   best threshold {e['conf_threshold']:.2f}: status_agreement {e['status_agreement']} "
              f"({e['status_matches']}/{e['n']}) wape_total {e['wape_total']}", flush=True)
    name, entry = choose(results)
    thr = round(entry["conf_threshold"], 2)
    src = dict((c[0], c[1]) for c in candidates)[name]
    epoch = dict((c[0], c[2]) for c in candidates)[name]
    shutil.copyfile(src, wdir / "best.pt")

    print(f"[select] baseline.pt at conf_threshold {thr:.2f}", flush=True)
    base_boxes = predict_val(wdir / "baseline.pt", paths, imgsz)
    base = sweep(base_boxes, truths, (thr,))[0]
    with open(run / "val_direct_baseline.jsonl", "w", encoding="utf-8") as fh:
        for r, b in zip(items, base_boxes):
            fh.write(hw.dumps_line({"id": r["id"], "boxes": b, "truth": r["truth"]}))

    cfg.update({
        "conf_threshold": thr,
        "selected_checkpoint": "best.pt",
        "selected_from": f"Ultralytics {name} of the run (epoch {epoch}), chosen by validation status_agreement only",
        "best_epoch": epoch,
        "val_selection": {
            "metric": "status_agreement (R1-R4 + G7) on the 486 validation images, direct model call",
            "thresholds": [round(t, 2) for t in THRESHOLDS],
            "tie_break": "more status matches; then lower conf_threshold; then Ultralytics best.pt",
            "candidates": {k: {"epoch": v["epoch"], **v["best"]} for k, v in details.items()},
            "sweep_selected": details[name]["sweep"],
            "baseline_at_selected_conf": base,
        },
        "selected_utc": hw.utc_now_iso(),
    })
    hw.write_json(tdir / "train-config.json", cfg)
    card = hw.read_json(tdir / "model-card.json", {}) or {}
    card.update({"tag": hw.TAG, "base_model": "yolo11s.pt", "best_epoch": epoch,
                 "files": [hw.file_entry(wdir / "best.pt"), hw.file_entry(wdir / "baseline.pt")],
                 "conf_threshold": thr, "image_size": imgsz, "selected_from": name,
                 "val_direct": {"trained": entry, "baseline": base}})
    card.setdefault("train_seconds", cfg.get("train_seconds"))
    hw.write_json(tdir / "model-card.json", card)
    try:
        from train.curves import plot
        plot(tdir / "train-log.csv", tdir / "val-log.csv", tdir / "curves.png", 3,
             cfg.get("best_epoch_ultralytics"), epoch)
    except Exception as exc:
        print(f"[select] curves.png not redrawn: {exc}", flush=True)
    print(f"[select] -> {name} (epoch {epoch}), conf_threshold = {thr:.2f}: trained {entry['status_agreement']} vs "
          f"baseline {base['status_agreement']} status_agreement on validation (direct)", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
