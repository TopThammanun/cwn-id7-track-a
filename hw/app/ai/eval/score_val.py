#!/usr/bin/env python3
"""Recompute the validation metrics of both models from val_predictions.jsonl (numbers for COMPARE.md).

  python eval/score_val.py                      # prints a table, writes ~/hw/results/train/val_summary.json

`answer` is recomputed from `raw` (conf >= raw.conf_threshold) and must equal the stored answer; a
null answer counts as a status mismatch with 0 of every class (problem 10 §6). Rounding: 1 decimal, half up.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import hw  # noqa: E402
from common.detect import answer_from_raw  # noqa: E402
from common.metrics import score  # noqa: E402


def check_rows(rows, expected_ids):
    problems = []
    ids = [r["id"] for r in rows]
    if len(ids) != len(set(ids)):
        problems.append(f"{len(ids) - len(set(ids))} duplicate id(s)")
    if expected_ids is not None:
        missing = set(expected_ids) - set(ids)
        extra = set(ids) - set(expected_ids)
        if missing:
            problems.append(f"{len(missing)} validation id(s) missing")
        if extra:
            problems.append(f"{len(extra)} unknown id(s)")
    for r in rows:
        if r.get("answer") is not None and answer_from_raw(r["raw"]) != r["answer"]:
            problems.append(f"answer != recount(raw) for id {r['id']}")
    return problems


def summarize(path: Path, expected_ids=None) -> dict:
    by_model = {}
    for r in hw.iter_jsonl(path):
        by_model.setdefault(r["model"], []).append(r)
    out = {"tag": hw.TAG, "evaluated_utc": hw.utc_now_iso(), "file": path.name}
    for model in ("baseline", "trained"):
        rows = by_model.get(model, [])
        if not rows:
            continue
        s = score((r["answer"], r["truth"]) for r in rows)
        s["conf_threshold"] = next((r["raw"].get("conf_threshold") for r in rows if r.get("raw")), None)
        s["imgsz"] = next((r["raw"].get("imgsz") for r in rows if r.get("raw")), None)
        s["errors"] = sum(1 for r in rows if r.get("error") is not None)
        s["problems"] = check_rows(rows, expected_ids)
        out[model] = s
    if "baseline" in out and "trained" in out:
        a, b = out["trained"]["status_matches"], out["baseline"]["status_matches"]
        n = out["trained"]["n"]
        out["delta_status_agreement"] = round(out["trained"]["status_agreement"] - out["baseline"]["status_agreement"], 1)
        out["delta_status_matches"] = a - b if out["baseline"]["n"] == n else None
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--file", default=None)
    ap.add_argument("--out", default=None, help="default ~/hw/results/train/val_summary.json; '-' = do not write")
    a = ap.parse_args(argv)
    path = Path(a.file).expanduser() if a.file else hw.train_dir() / "val_predictions.jsonl"
    split = hw.read_json(hw.train_dir() / "split.json")
    expected = [e["id"] for e in split["val"]] if split else None
    s = summarize(path, expected)

    keys = ("n", "status_matches", "status_agreement", "wape_cola", "wape_fanta", "wape_sprite",
            "wape_total", "errors", "conf_threshold", "imgsz")
    print(f"{'metric':<18}" + "".join(f"{m:>12}" for m in ("baseline", "trained")))
    for k in keys:
        print(f"{k:<18}" + "".join(f"{str(s.get(m, {}).get(k, '-')):>12}" for m in ("baseline", "trained")))
    if "delta_status_agreement" in s:
        print(f"trained - baseline status_agreement = {s['delta_status_agreement']}")
    for m in ("baseline", "trained"):
        for p in s.get(m, {}).get("problems", []):
            print(f"PROBLEM [{m}]: {p}")
    if a.out != "-":
        out = Path(a.out).expanduser() if a.out else hw.train_dir() / "val_summary.json"
        hw.write_json(out, s)
        print(f"-> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
