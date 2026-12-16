#!/usr/bin/env python3
"""Phase `eval` (C2): send every hidden_eval image through NGINX, in ORDER, and write predictions.

  bash serve/cluster.sh model baseline && python eval/eval_hidden.py --model baseline
  bash serve/cluster.sh model trained  && python eval/eval_hidden.py --model trained

-> ~/hw/results/quality/baseline_predictions.jsonl  |  ~/hw/results/quality/predictions.jsonl
1 request per item · 4 in flight · 60 s timeout · no retry · failed items: answer = null (never dropped).
An existing non-empty output file is never overwritten: --resume sends only the ids that are not in it
yet (nothing is sent twice), --force starts a new file.
"""
import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import hw  # noqa: E402
from eval import evalcore  # noqa: E402

OUT_NAME = {"baseline": "baseline_predictions.jsonl", "trained": "predictions.jsonl"}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--model", required=True, choices=("baseline", "trained"))
    ap.add_argument("--hidden-dir", default=None, help="folder with manifest.csv + images (default ~/hw/hidden_eval)")
    ap.add_argument("--out", default=None)
    ap.add_argument("--url", default=hw.NGINX_URL)
    ap.add_argument("--concurrency", type=int, default=4)
    ap.add_argument("--timeout", type=float, default=60.0)
    ap.add_argument("--resume", action="store_true", help="append only ids missing from the output file")
    ap.add_argument("--force", action="store_true", help="truncate an existing output file")
    ap.add_argument("--skip-preflight", action="store_true")
    a = ap.parse_args(argv)

    folder = Path(a.hidden_dir).expanduser() if a.hidden_dir else hw.hidden_dir()
    out = Path(a.out).expanduser() if a.out else hw.quality_dir() / OUT_NAME[a.model]
    manifest = hw.read_manifest(folder / "manifest.csv")
    items = hw.hidden_items(folder)
    bad = [i for (i, p), (_, want) in zip(sorted(items), sorted(manifest)) if hw.sha256_file(p) != want]
    if bad:
        print(f"[eval] WARNING: {len(bad)} files do not match manifest sha256: {bad[:5]}", flush=True)

    if out.exists() and out.stat().st_size > 0:
        if a.force:
            out.write_text("", encoding="utf-8")
        elif a.resume:
            done = evalcore.existing_ids(out, a.model)
            items = [it for it in items if it[0] not in done]
            print(f"[eval] resume: {len(done)} ids already in {out.name}, {len(items)} left", flush=True)
        else:
            raise SystemExit(f"{out} already has lines; use --resume (send only missing ids) or --force")

    cfg = hw.read_json(hw.train_dir() / "train-config.json", {}) or {}
    if not a.skip_preflight:
        seen = asyncio.run(evalcore.preflight(a.url, a.model, cfg.get("conf_threshold"), cfg.get("image_size")))
        print(f"[eval] preflight ok: {len(seen)} upstream(s) serve {a.model}: {sorted(seen)}", flush=True)

    print(f"[eval] {a.model}: {len(items)} items -> {out}", flush=True)
    stats = asyncio.run(evalcore.run(items, a.model, out, a.url, hw.api_key(), a.concurrency, a.timeout))
    lines = sum(1 for _ in hw.iter_jsonl(out))
    print(f"[eval] done {a.model}: sent={stats['sent']} ok={stats['ok']} errors={stats['errors']} "
          f"model_mismatch={stats['model_mismatch']} lines_in_file={lines}/{len(manifest)}", flush=True)
    print(f"[eval] per upstream: {dict(sorted(stats['upstreams'].items()))}", flush=True)
    if stats["model_mismatch"]:
        print("[eval] WARNING: some answers came from another model - check cluster.sh status", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
