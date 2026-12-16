#!/usr/bin/env python3
"""Phase `setup` (M1): download soda-bottles v4 (Roboflow 100, YOLO format) and build the training split.

  export ROBOFLOW_API_KEY=...          # typed in the shell, never written to a file
  python train/prepare_data.py         # download + split.json + data.yaml + DATA-CARD.md
  python train/prepare_data.py --prefetch-weights   # also download yolo11s.pt / yolo11n.pt (AMP check)

- Training Set (1,547) = train, Validation Set (486) = val. The Test Set (216) is FORBIDDEN: it is never
  read; its folder is deleted right after the download (only its file count is noted).
- Classes are mapped by NAME to 0 coca-cola, 1 fanta, 2 sprite (any other class is dropped).
- Working copy ~/hw/data/coolercheck/{train,valid}/{images,labels}: images are hard links of the download,
  labels are rewritten with the mapped class ids. Ultralytics trains on ~/hw/data/coolercheck/data.yaml.
- Writes ~/hw/results/train/{split.json, data.yaml, DATA-CARD.md} and ~/hw/data/coolercheck/index.json
  (image paths + truth counts, used by select_threshold.py and eval_val.py).
- K6: if ~/hw/hidden_eval/manifest.csv exists, any train/val image whose sha256 is in it is excluded.
"""
import argparse
import os
import shutil
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import hw  # noqa: E402
from common.detect import canonical_class  # noqa: E402
from common.rules import status  # noqa: E402

WORKSPACE, PROJECT, VERSION = "roboflow-100", "soda-bottles", 4
EXPECTED = {"train": 1547, "val": 486}
SPLIT_DIRS = {"train": "train", "val": "valid"}
IMG_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def download(dest: Path) -> Path:
    key = os.environ.pop("ROBOFLOW_API_KEY", "")
    if not key:
        raise SystemExit("ROBOFLOW_API_KEY is not set")
    from roboflow import Roboflow
    rf = Roboflow(api_key=key)
    ds = rf.workspace(WORKSPACE).project(PROJECT).version(VERSION).download("yolov8", location=str(dest))
    return Path(ds.location)


def read_names(src: Path):
    import yaml
    cfg = yaml.safe_load((src / "data.yaml").read_text(encoding="utf-8"))
    names = cfg["names"]
    return {int(k): v for k, v in names.items()} if isinstance(names, dict) else dict(enumerate(names))


def class_map(names: dict):
    """original id -> new id (0 coca-cola, 1 fanta, 2 sprite); ids of unknown classes are dropped."""
    mapping, dropped = {}, {}
    for i, n in names.items():
        c = canonical_class(n)
        if c is None:
            dropped[i] = n
        else:
            mapping[i] = hw.CLASSES.index(c)
    missing = [c for c in hw.CLASSES if hw.CLASSES.index(c) not in mapping.values()]
    if missing:
        raise SystemExit(f"data.yaml names {names} do not contain {missing}")
    return mapping, dropped


def remap_label(text: str, mapping: dict):
    """YOLO label text -> (new text, Counter of new class ids, number of dropped boxes)."""
    out, counts, dropped = [], Counter(), 0
    for line in text.splitlines():
        parts = line.split()
        if not parts:
            continue
        cid = int(float(parts[0]))
        if cid not in mapping:
            dropped += 1
            continue
        new = mapping[cid]
        counts[new] += 1
        out.append(" ".join([str(new)] + parts[1:]))
    return ("\n".join(out) + "\n") if out else "", counts, dropped


def list_images(folder: Path):
    return sorted(p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in IMG_EXT)


def link_or_copy(src: Path, dst: Path):
    if dst.exists() or dst.is_symlink():
        dst.unlink()
    try:
        os.link(src, dst)
    except OSError:
        try:
            os.symlink(src.resolve(), dst)
        except OSError:
            shutil.copy2(src, dst)


def truth_of(counts: Counter) -> dict:
    return {k: int(counts.get(i, 0)) for i, k in enumerate(hw.ANSWER_KEYS)}


def build(src: Path, work: Path, hidden_manifest: Path = None):
    names = read_names(src)
    mapping, dropped_classes = class_map(names)
    hidden_sha = {s for _, s in hw.read_manifest(hidden_manifest)} if hidden_manifest and hidden_manifest.exists() else None
    index, split, excluded, stats = {}, {}, [], {}
    for split_name, sub in SPLIT_DIRS.items():
        img_dir, lbl_dir = src / sub / "images", src / sub / "labels"
        out_img, out_lbl = work / sub / "images", work / sub / "labels"
        if out_img.exists():
            shutil.rmtree(work / sub)
        out_img.mkdir(parents=True)
        out_lbl.mkdir(parents=True)
        entries, rows = [], []
        dropped_boxes = 0
        for img in list_images(img_dir):
            sha = hw.sha256_file(img)
            if hidden_sha is not None and sha in hidden_sha:
                excluded.append((split_name, img.name))
                continue
            lbl = lbl_dir / (img.stem + ".txt")
            text, counts, dropped = remap_label(lbl.read_text(encoding="utf-8") if lbl.exists() else "", mapping)
            dropped_boxes += dropped
            dst = out_img / img.name
            link_or_copy(img, dst)
            (out_lbl / (img.stem + ".txt")).write_text(text, encoding="utf-8")
            item_id = img.stem
            entries.append({"id": item_id, "sha256": sha})
            rows.append({"id": item_id, "image": str(dst.resolve() if not dst.is_symlink() else dst.absolute()),
                         "truth": truth_of(counts)})
        split[split_name] = entries
        index[split_name] = rows
        stats[split_name] = {"dropped_boxes": dropped_boxes}
    ids = [e["id"] for s in split.values() for e in s]
    if len(ids) != len(set(ids)):
        raise SystemExit("duplicate image ids across train/val")
    return names, mapping, dropped_classes, split, index, excluded, stats


def write_yaml(work: Path) -> Path:
    import yaml
    cfg = {"path": str(work.resolve()), "train": "train/images", "val": "valid/images",
           "nc": len(hw.CLASSES), "names": {i: n for i, n in enumerate(hw.CLASSES)}}
    p = work / "data.yaml"
    p.write_text("# CoolerCheck hw-7a-u59f6q: Roboflow soda-bottles v4, train + valid only (test not used)\n"
                 + yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")
    return p


def split_table(index):
    lines = []
    for split_name in ("train", "val"):
        rows = index[split_name]
        n = len(rows)
        tot = Counter()
        imgs_with = Counter()
        ts = []
        st = Counter()
        for r in rows:
            t = r["truth"]
            for k in hw.ANSWER_KEYS:
                tot[k] += t[k]
                imgs_with[k] += 1 if t[k] > 0 else 0
            ts.append(sum(t.values()))
            st[status(t["cola"], t["fanta"], t["sprite"])] += 1
        lines.append((split_name, n, tot, imgs_with, ts, st))
    return lines


def data_card(index, names, mapping, dropped_classes, excluded, n_test_files, stats, src: Path) -> str:
    out = [f"# DATA-CARD · CoolerCheck ({hw.TAG})", "",
           f"- **Generated (UTC):** {hw.utc_now_iso()}",
           f"- **Dataset:** Roboflow Universe `{WORKSPACE}/{PROJECT}` version {VERSION} "
           f"(https://universe.roboflow.com/{WORKSPACE}/{PROJECT}/dataset/{VERSION}) · YOLO format · "
           "license **CC BY 4.0**",
           f"- **Used:** Training Set -> `train` ({len(index['train'])} images) · Validation Set -> `val` "
           f"({len(index['val'])} images; used for checkpoint and `conf_threshold` selection)",
           f"- **Not used:** Test Set ({n_test_files} files in the download) — never read; the folder was deleted "
           "right after the download, it is not in `data.yaml`",
           f"- **Expected counts (problem 10 §2):** train {EXPECTED['train']} · val {EXPECTED['val']} -> "
           + ("**match**" if len(index['train']) == EXPECTED['train'] and len(index['val']) == EXPECTED['val']
              else "**MISMATCH — see notes**"),
           "", "## 1. Class mapping (by name)", "",
           "| `answer` key | class in `data.yaml` (ours) | id (ours) | original name | original id |",
           "|---|---|---:|---|---:|"]
    inv = {v: k for k, v in mapping.items()}
    for i, c in enumerate(hw.CLASSES):
        out.append(f"| `{hw.ANSWER_KEYS[i]}` | `{c}` | {i} | `{names[inv[i]]}` | {inv[i]} |")
    for i, n in dropped_classes.items():
        out.append(f"| — | dropped | — | `{n}` | {i} |")
    out += ["", "## 2. Images and boxes per split and class", "",
            "| split | images | boxes | mean bottles / image | max | "
            + " | ".join(f"`{c}` boxes (images with it)" for c in hw.CLASSES) + " |",
            "|---|---:|---:|---:|---:|" + "---|" * len(hw.CLASSES)]
    tables = split_table(index)
    for split_name, n, tot, imgs_with, ts, _ in tables:
        total = sum(tot.values())
        out.append(f"| `{split_name}` | {n} | {total} | {total / max(n, 1):.2f} | {max(ts) if ts else 0} | "
                   + " | ".join(f"{tot[k]} ({imgs_with[k]})" for k in hw.ANSWER_KEYS) + " |")
    out += ["", "## 3. Status of the ground truth (R1–R4 + G7)", "",
            "| split | OK | WARN | ALERT | INVALID |", "|---|---:|---:|---:|---:|"]
    for split_name, n, _, _, _, st in tables:
        out.append(f"| `{split_name}` | " + " | ".join(f"{st[s]} ({st[s] * 100 / max(n, 1):.1f}%)" for s in
                                                       ("OK", "WARN", "ALERT", "INVALID")) + " |")
    out += ["", "## 4. Bottles per image (T)", ""]
    for split_name, n, _, _, ts, _ in tables:
        buckets = Counter("0" if t == 0 else "1-9" if t < 10 else "10-19" if t < 20 else "20-45" if t <= 45
                          else ">45" for t in ts)
        out.append(f"- `{split_name}`: " + " · ".join(f"T {b}: {buckets[b]}" for b in
                                                      ("0", "1-9", "10-19", "20-45", ">45")))
    out += ["", "## 5. Notes", "",
            "- Train is mostly full coolers while validation has many nearly empty ones (problem 10 §2): the status "
            "boundaries T = 10 / 20 and N = 0 / 1–2 matter more on validation than on train.",
            f"- Boxes of dropped classes: train {stats['train']['dropped_boxes']}, val {stats['val']['dropped_boxes']}.",
            f"- K6 check against `hidden_eval/manifest.csv` (sha256): "
            + (f"{len(excluded)} overlapping image(s) EXCLUDED: {excluded[:10]}" if excluded else
               "no overlap" if excluded == [] else "manifest not available at setup time"),
            f"- Download folder: `{src}` (outside `results/`)."]
    return "\n".join(out) + "\n"


def prefetch_weights():
    run = hw.run_dir()
    run.mkdir(parents=True, exist_ok=True)
    os.chdir(run)
    from ultralytics import YOLO
    for w in ("yolo11s.pt", "yolo11n.pt"):
        YOLO(w)
        print(f"[setup] weights ready: {run / w}", flush=True)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", default=None, help="already downloaded dataset folder (skip the download)")
    ap.add_argument("--prefetch-weights", action="store_true")
    ap.add_argument("--expect-train", type=int, default=EXPECTED["train"])
    ap.add_argument("--expect-val", type=int, default=EXPECTED["val"])
    a = ap.parse_args(argv)

    hw.data_root().mkdir(parents=True, exist_ok=True)
    src = Path(a.src).expanduser() if a.src else hw.data_root() / f"{PROJECT}-{VERSION}"
    if not (src / "data.yaml").exists():
        print(f"[setup] downloading {WORKSPACE}/{PROJECT} v{VERSION} -> {src}", flush=True)
        src = download(src)
    test_dir = src / "test"
    n_test = 0
    if test_dir.exists():
        n_test = sum(1 for p in (test_dir / "images").glob("*") if p.suffix.lower() in IMG_EXT) \
            if (test_dir / "images").exists() else 0
        shutil.rmtree(test_dir)
        print(f"[setup] forbidden Test Set: {n_test} images deleted unread", flush=True)
    else:
        n_test = int((src / ".test_count").read_text()) if (src / ".test_count").exists() else 0
    (src / ".test_count").write_text(str(n_test))

    work = hw.work_dataset_dir()
    manifest = hw.hidden_dir() / "manifest.csv"
    names, mapping, dropped_classes, split, index, excluded, stats = build(src, work, manifest)
    yaml_path = write_yaml(work)
    hw.write_json(work / "index.json", index)

    tdir = hw.train_dir()
    tdir.mkdir(parents=True, exist_ok=True)
    hw.write_json(tdir / "split.json", split)
    shutil.copyfile(yaml_path, tdir / "data.yaml")
    (tdir / "DATA-CARD.md").write_text(
        data_card(index, names, mapping, dropped_classes, excluded if manifest.exists() else None, n_test,
                  stats, src), encoding="utf-8")

    n_tr, n_va = len(split["train"]), len(split["val"])
    ok = n_tr == a.expect_train and n_va == a.expect_val
    print(f"[setup] train={n_tr} val={n_va} (expected {a.expect_train}/{a.expect_val}) -> "
          f"{'OK' if ok else 'MISMATCH'}; classes {names} -> {dict(enumerate(hw.CLASSES))}", flush=True)
    if excluded:
        print(f"[setup] WARNING: {len(excluded)} image(s) equal to hidden_eval files were excluded (K6)", flush=True)
    if not manifest.exists():
        print("[setup] note: hidden_eval/manifest.csv not found - K6 overlap not checked", flush=True)
    print(f"[setup] wrote {tdir / 'split.json'}, {tdir / 'data.yaml'}, {tdir / 'DATA-CARD.md'}", flush=True)
    if a.prefetch_weights:
        prefetch_weights()
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
