#!/usr/bin/env python3
"""summary.json from loadgen_raw.jsonl (+ failover_timeline.json), with the checker's definitions (stats.py).

  python loadgen/summary.py            # -> ~/hw/results/serving/summary.json, prints one line per level
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import hw  # noqa: E402
from loadgen import stats  # noqa: E402


def write_summary(raw_path: Path, out_path: Path = None, timeline_path: Path = None, warmup_s=10.0,
                  measure_s=60.0, slo_ms=hw.SLO_P95_MS, fo_scale=1.0) -> dict:
    raw_path = Path(raw_path)
    out_path = Path(out_path) if out_path else raw_path.parent / "summary.json"
    timeline_path = Path(timeline_path) if timeline_path else raw_path.parent / "failover_timeline.json"
    rows = list(hw.iter_jsonl(raw_path))
    s = stats.summarize(rows, hw.read_json(timeline_path), slo_ms, warmup_s, measure_s, fo_scale, tag=hw.TAG)
    s["generated_utc"] = hw.utc_now_iso()
    s["source"] = {"file": raw_path.name, "rows": len(rows)}
    hw.write_json(out_path, s)
    return s


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--raw", default=None)
    ap.add_argument("--out", default=None)
    ap.add_argument("--timeline", default=None)
    ap.add_argument("--slo-ms", type=float, default=hw.SLO_P95_MS)
    ap.add_argument("--warmup", type=float, default=10.0, help="rehearsal only")
    ap.add_argument("--measure", type=float, default=60.0, help="rehearsal only")
    ap.add_argument("--fo-scale", type=float, default=1.0, help="rehearsal only: failover windows x scale")
    a = ap.parse_args(argv)
    raw = Path(a.raw).expanduser() if a.raw else hw.serving_dir() / "loadgen_raw.jsonl"
    s = write_summary(raw, a.out, a.timeline, a.warmup, a.measure, a.slo_ms, a.fo_scale)
    for cfg in ("c1", "c2", "c3"):
        print(f"{cfg}: capacity={s[cfg]['capacity']}")
        for lv in s[cfg]["levels"]:
            print(f"   N={lv['n']:<3} run={lv['run']} requests={lv['requests']:<6} errors={lv['errors']:<4} "
                  f"err%={lv['error_rate_pct']} p95={lv['p95_ms']} rps={lv['throughput_rps']} pass={lv['pass']}")
    if "failover" in s:
        f = s["failover"]
        print(f"failover: n_users={f['n_users']} errors 0-30={f['errors_0_30']} 30-40={f['errors_30_40']} "
              f"40-90={f['errors_40_90']} pass={f['pass']}")
    print(f"-> {a.out or raw.parent / 'summary.json'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
