#!/usr/bin/env python3
"""Phase `load` (C3): capacity of one serving configuration, through NGINX at 127.0.0.1:8080.

  bash serve/cluster.sh c1 && python loadgen/loadgen.py --config c1
  bash serve/cluster.sh c2 && python loadgen/loadgen.py --config c2
  bash serve/cluster.sh c3 && python loadgen/loadgen.py --config c3

Protocol (README · การวัด Serving, fixed): closed-loop users with think time 0, N = 1 2 4 8 16 32 48 64 96
128 192 256, each level = 10 s warm-up + 60 s measured, 60 s timeout per request, run from the first level
in order and stop after 2 levels in a row miss the SLO (p95 latency <= 1000 ms and error rate < 1 %).
Images are the hidden_eval files in ORDER, sent unresized; user u request j -> ORDER[(u + j) % 200].
Every request (warm-up and errors included) is appended to ~/hw/results/serving/loadgen_raw.jsonl as soon
as its level ends; a level that is run again gets the next `run` number (the checker uses run 1).
summary.json is refreshed after every level.
--warmup / --measure / --levels exist only for the offline rehearsal; never change them on the rental day.
"""
import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import hw  # noqa: E402
from loadgen import engine, stats, summary  # noqa: E402


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", required=True, choices=("c1", "c2", "c3"))
    ap.add_argument("--levels", default=",".join(map(str, hw.LOAD_LEVELS)))
    ap.add_argument("--warmup", type=float, default=10.0)
    ap.add_argument("--measure", type=float, default=60.0)
    ap.add_argument("--timeout", type=float, default=60.0)
    ap.add_argument("--slo-ms", type=float, default=hw.SLO_P95_MS)
    ap.add_argument("--url", default=hw.NGINX_URL)
    ap.add_argument("--hidden-dir", default=None)
    ap.add_argument("--out", default=None, help="default ~/hw/results/serving/loadgen_raw.jsonl")
    ap.add_argument("--procs", type=int, default=4, help="client worker processes (users are spread over them)")
    ap.add_argument("--pause", type=float, default=2.0, help="seconds between levels")
    ap.add_argument("--no-summary", action="store_true")
    a = ap.parse_args(argv)

    levels = [int(x) for x in a.levels.split(",") if x.strip()]
    host, port = hw.split_url(a.url)
    out = Path(a.out).expanduser() if a.out else hw.serving_dir() / "loadgen_raw.jsonl"
    items = [(i, str(p)) for i, p in hw.hidden_items(Path(a.hidden_dir).expanduser() if a.hidden_dir else None)]
    key = hw.api_key()
    engine.prepare(items, host, port, key)
    done_runs = engine.next_runs(out, a.config)
    print(f"[load] {a.config}: levels={levels} warmup={a.warmup}s measure={a.measure}s timeout={a.timeout}s "
          f"slo p95<={a.slo_ms}ms items={len(items)} -> {out}", flush=True)

    fails_in_row = 0
    results = []
    for n in levels:
        run = done_runs.get(n, 0) + 1
        ls, rows, _ = engine.run_level(a.config, n, run, items, key, host, port, a.warmup + a.measure,
                                       a.timeout, a.procs, ramp_s=min(1.0, a.warmup / 2))
        engine.append_rows(out, rows)
        st = stats.level_stats(rows, ls, a.warmup, a.measure, a.slo_ms)
        results.append((n, st))
        print(f"[load] {a.config} N={n:<3} run={run} counted={st['requests']:<6} errors={st['errors']:<4} "
              f"err%={st['error_rate_pct']} p95={st['p95_ms']}ms p50={st['p50_ms']}ms "
              f"rps={st['throughput_rps']} pass={st['pass']} upstreams={len(st['per_upstream_ok'])}", flush=True)
        if not a.no_summary:
            try:
                summary.write_summary(out, warmup_s=a.warmup, measure_s=a.measure, slo_ms=a.slo_ms)
            except Exception as exc:                       # never lose a level over the summary
                print(f"[load] summary not refreshed: {exc}", flush=True)
        fails_in_row = 0 if st["pass"] else fails_in_row + 1
        if fails_in_row >= 2:
            print(f"[load] {a.config}: 2 levels in a row missed the SLO -> stop", flush=True)
            break
        time.sleep(a.pause)
    cap = max((n for n, st in results if st["pass"]), default=0)
    print(f"[load] {a.config} capacity (this invocation) = {cap}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
