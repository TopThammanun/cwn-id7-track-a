#!/usr/bin/env python3
"""Self-check of the result files against nginx_access.log, like hw_checker K7 / K8 / K9 / K10 (read only).

  python eval/selfcheck.py            # run on the rented box before teardown, prints PASS/FAIL per check

- predictions: one line per manifest id, no duplicates, exact schema, answer == recount(raw)
- every request_id of predictions / baseline_predictions / loadgen_raw appears exactly once in the log,
  x_upstream == $upstream_addr, |t_end - $msec| <= 2.0 s, every upstream is 127.0.0.1:81xx/82xx
- eval requests: each GPU group (81xx / 82xx) got >= 20 %
- summary.json == values recomputed from loadgen_raw.jsonl
"""
import argparse
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import hw  # noqa: E402
from common.detect import answer_from_raw  # noqa: E402
from loadgen import stats  # noqa: E402

PRED_KEYS = {"tag", "id", "model", "request_id", "x_upstream", "t_send", "t_recv", "status", "raw", "answer", "error"}
UP_RE = re.compile(r"^127\.0\.0\.1:(81|82)0[1-4]$")


def read_log(path: Path):
    """request_id -> list of (msec_ms, upstream_addr, status)."""
    out = {}
    with open(path, encoding="utf-8", errors="replace") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("|")
            if len(parts) != 9:
                continue
            rid, msec, up, _, _, status, _, _, tag = parts
            out.setdefault(rid, []).append((int(round(float(msec) * 1000)), up, status, tag))
    return out


def check_requests(rows, log, end_field, label, problems):
    n = 0
    for r in rows:
        rid = r.get("request_id")
        if rid is None:
            continue
        n += 1
        hits = log.get(rid, [])
        if len(hits) != 1:
            problems.append(f"{label}: request_id {rid} found {len(hits)}x in nginx_access.log")
            continue
        msec, up, _, tag = hits[0]
        if tag != hw.TAG:
            problems.append(f"{label}: log tag {tag!r} for {rid}")
        if (r.get("x_upstream") or "-") != up:
            problems.append(f"{label}: x_upstream {r.get('x_upstream')!r} != log {up!r} ({rid})")
        for u in (up.split(", ") if up != "-" else []):
            if not UP_RE.match(u.strip()):
                problems.append(f"{label}: upstream {u!r} not 127.0.0.1:81xx/82xx")
        if r.get(end_field):
            diff = abs(hw.parse_iso_ms(r[end_field]) - msec)
            if diff > 2000:
                problems.append(f"{label}: |{end_field} - msec| = {diff} ms > 2000 ({rid})")
    return n


def check_predictions(path: Path, manifest_ids, model, log, problems):
    rows = list(hw.iter_jsonl(path))
    ids = [r["id"] for r in rows]
    if len(ids) != len(set(ids)):
        problems.append(f"{path.name}: duplicate ids")
    if set(ids) != set(manifest_ids):
        problems.append(f"{path.name}: {len(set(manifest_ids) - set(ids))} missing / {len(set(ids) - set(manifest_ids))} extra ids")
    groups = Counter()
    for r in rows:
        if set(r) != PRED_KEYS:
            problems.append(f"{path.name}: keys {sorted(set(r) ^ PRED_KEYS)} differ for id {r['id']}")
        if r["tag"] != hw.TAG or r["model"] != model:
            problems.append(f"{path.name}: tag/model wrong for id {r['id']}")
        if r["answer"] is not None:
            if answer_from_raw(r["raw"]) != r["answer"]:
                problems.append(f"{path.name}: answer != recount(raw) for id {r['id']}")
            if r["raw"].get("boxes") is None:
                problems.append(f"{path.name}: no boxes for id {r['id']}")
        last = (r.get("x_upstream") or "").split(", ")[-1]
        groups["gpu0" if ":81" in last else "gpu1" if ":82" in last else "?"] += 1
    n = check_requests(rows, log, "t_recv", path.name, problems) if log is not None else 0
    total = sum(groups.values()) or 1
    for g in ("gpu0", "gpu1"):
        if groups[g] * 100 < 20 * total:
            problems.append(f"{path.name}: GPU group {g} got {groups[g]}/{total} < 20 %")
    errors = sum(1 for r in rows if r["answer"] is None)
    return f"{path.name}: {len(rows)} lines, {errors} errors, groups {dict(groups)}, {n} request_ids checked"


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--hidden-dir", default=None)
    ap.add_argument("--log", default=None)
    ap.add_argument("--warmup", type=float, default=10.0)
    ap.add_argument("--measure", type=float, default=60.0)
    ap.add_argument("--fo-scale", type=float, default=1.0)
    ap.add_argument("--slo-ms", type=float, default=hw.SLO_P95_MS, help="rehearsal only")
    a = ap.parse_args(argv)
    problems, notes = [], []
    q, s = hw.quality_dir(), hw.serving_dir()
    log_path = Path(a.log) if a.log else s / "nginx_access.log"
    log = read_log(log_path) if log_path.exists() else None
    if log is None:
        problems.append(f"missing {log_path}")
    folder = Path(a.hidden_dir).expanduser() if a.hidden_dir else hw.hidden_dir()
    manifest_ids = [i for i, _ in hw.read_manifest(folder / "manifest.csv")]
    for model, name in (("baseline", "baseline_predictions.jsonl"), ("trained", "predictions.jsonl")):
        if (q / name).exists():
            notes.append(check_predictions(q / name, manifest_ids, model, log, problems))
        else:
            problems.append(f"missing {q / name}")
    raw = s / "loadgen_raw.jsonl"
    if raw.exists() and log is not None:
        rows = list(hw.iter_jsonl(raw))
        n = check_requests(rows, log, "t_end", raw.name, problems)
        notes.append(f"{raw.name}: {len(rows)} rows, {n} request_ids checked")
        mine = stats.summarize(rows, hw.read_json(s / "failover_timeline.json"), a.slo_ms, a.warmup,
                               a.measure, a.fo_scale)
        rep = hw.read_json(s / "summary.json")
        if rep is None:
            problems.append("missing summary.json")
        else:
            for cfg in ("c1", "c2", "c3"):
                if rep[cfg]["capacity"] != mine[cfg]["capacity"]:
                    problems.append(f"summary {cfg} capacity {rep[cfg]['capacity']} != {mine[cfg]['capacity']}")
                if [lv["errors"] for lv in rep[cfg]["levels"]] != [lv["errors"] for lv in mine[cfg]["levels"]]:
                    problems.append(f"summary {cfg} errors differ")
            if "failover" in mine:
                for k in ("errors_0_30", "errors_30_40", "errors_40_90"):
                    if rep.get("failover", {}).get(k) != mine["failover"][k]:
                        problems.append(f"summary failover {k} differs")
    for n in notes:
        print("  " + n)
    for p in problems[:50]:
        print("FAIL " + p)
    print(f"selfcheck: {'PASS' if not problems else f'{len(problems)} problem(s)'}")
    return 0 if not problems else 1


if __name__ == "__main__":
    sys.exit(main())
