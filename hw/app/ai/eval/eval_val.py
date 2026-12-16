#!/usr/bin/env python3
"""Phase `eval` (M3): send the 486 VALIDATION images through NGINX and write val_predictions.jsonl.

  bash serve/cluster.sh model baseline && python eval/eval_val.py --model baseline
  bash serve/cluster.sh model trained  && python eval/eval_val.py --model trained

-> ~/hw/results/train/val_predictions.jsonl (both models in one file, `model` tells them apart; each
line also has `truth` = box counts per class from the dataset labels). Same request path, concurrency
and timeout as eval_hidden.py. Re-running one model replaces that model's lines and keeps the other's.
Score it with eval/score_val.py.
"""
import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import hw  # noqa: E402
from eval import evalcore  # noqa: E402


def val_items():
    """[(id, path, truth)] of the validation split, in split.json order."""
    index = hw.read_json(hw.work_dataset_dir() / "index.json")
    if index is None:
        raise SystemExit(f"missing {hw.work_dataset_dir() / 'index.json'} (run train/prepare_data.py)")
    split = hw.read_json(hw.train_dir() / "split.json")
    by_id = {r["id"]: r for r in index["val"]}
    out = []
    for entry in split["val"]:
        r = by_id[entry["id"]]
        out.append((r["id"], Path(r["image"]), r["truth"]))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", required=True, choices=("baseline", "trained"))
    ap.add_argument("--out", default=None)
    ap.add_argument("--url", default=hw.NGINX_URL)
    ap.add_argument("--concurrency", type=int, default=4)
    ap.add_argument("--timeout", type=float, default=60.0)
    ap.add_argument("--skip-preflight", action="store_true")
    a = ap.parse_args(argv)

    out = Path(a.out).expanduser() if a.out else hw.train_dir() / "val_predictions.jsonl"
    items = val_items()
    truth = {i: t for i, _, t in items}

    if out.exists():
        keep = [r for r in hw.iter_jsonl(out) if r.get("model") != a.model]
        with open(out, "w", encoding="utf-8") as fh:
            fh.writelines(hw.dumps_line(r) for r in keep)

    cfg = hw.read_json(hw.train_dir() / "train-config.json", {}) or {}
    if not a.skip_preflight:
        seen = asyncio.run(evalcore.preflight(a.url, a.model, cfg.get("conf_threshold"), cfg.get("image_size")))
        print(f"[val] preflight ok: {len(seen)} upstream(s) serve {a.model}", flush=True)

    print(f"[val] {a.model}: {len(items)} validation images -> {out}", flush=True)
    stats = asyncio.run(evalcore.run([(i, p) for i, p, _ in items], a.model, out, a.url, hw.api_key(),
                                     a.concurrency, a.timeout, extra=lambda i: {"truth": truth[i]},
                                     progress_every=50))
    print(f"[val] done {a.model}: sent={stats['sent']} ok={stats['ok']} errors={stats['errors']} "
          f"model_mismatch={stats['model_mismatch']}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
