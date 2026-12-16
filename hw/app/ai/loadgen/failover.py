#!/usr/bin/env python3
"""Phase `failover` (C4): N_f users for 90 s against config c3; at second 30 every GPU 1 process dies.

  bash serve/cluster.sh c3          # if c3 is not running already
  python loadgen/failover.py        # N_f = max(1, floor(capacity_c3 * 0.5)) from loadgen_raw.jsonl

No warm-up, second 0 = start of shooting. At t0 + 30 s: `cluster.sh stop-gpu1` (kill -9 of 8201-8204,
NGINX not told). Nothing is restarted before t0 + 90 s; after the last answer the GPU 1 servers are
started again (`cluster.sh start-gpu1`). Writes ~/hw/results/serving/failover_timeline.json
(tag, t0_utc, stop_utc, restart_utc, stopped_upstreams, n_users) and appends config=failover rows to
loadgen_raw.jsonl, then refreshes summary.json. --scale is for the offline rehearsal only.
"""
import argparse
import math
import shlex
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import hw  # noqa: E402
from loadgen import engine, stats, summary  # noqa: E402

CLUSTER = hw.AI_DIR / "serve" / "cluster.sh"


def parse_kv(text: str) -> dict:
    out = {}
    for tok in text.split():
        k, sep, v = tok.partition("=")
        if sep:
            out[k] = v
    return out


def capacity_c3(raw_path: Path, warmup, measure, slo_ms) -> int:
    rows = [r for r in hw.iter_jsonl(raw_path) if r.get("config") == "c3"]
    if not rows:
        raise SystemExit("no c3 rows in loadgen_raw.jsonl: run loadgen.py --config c3 first (or pass --users)")
    return stats.config_summary(rows, warmup, measure, slo_ms)["capacity"]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--users", type=int, default=None, help="override N_f (default from c3 capacity)")
    ap.add_argument("--url", default=hw.NGINX_URL)
    ap.add_argument("--hidden-dir", default=None)
    ap.add_argument("--out", default=None, help="default ~/hw/results/serving/loadgen_raw.jsonl")
    ap.add_argument("--timeline", default=None, help="default ~/hw/results/serving/failover_timeline.json")
    ap.add_argument("--stop-cmd", default=f"bash {shlex.quote(str(CLUSTER))} stop-gpu1")
    ap.add_argument("--restart-cmd", default=f"bash {shlex.quote(str(CLUSTER))} start-gpu1")
    ap.add_argument("--timeout", type=float, default=60.0)
    ap.add_argument("--procs", type=int, default=4)
    ap.add_argument("--scale", type=float, default=1.0, help="rehearsal only: 90 s / 30 s times this")
    ap.add_argument("--warmup", type=float, default=10.0, help="rehearsal only (capacity of c3)")
    ap.add_argument("--measure", type=float, default=60.0, help="rehearsal only (capacity of c3)")
    ap.add_argument("--slo-ms", type=float, default=hw.SLO_P95_MS)
    a = ap.parse_args(argv)

    out = Path(a.out).expanduser() if a.out else hw.serving_dir() / "loadgen_raw.jsonl"
    tl_path = Path(a.timeline).expanduser() if a.timeline else out.parent / "failover_timeline.json"
    if a.users is not None:
        n_users = a.users
    else:
        cap = capacity_c3(out, a.warmup, a.measure, a.slo_ms)
        n_users = max(1, math.floor(cap * 0.5))
        print(f"[failover] c3 capacity = {cap} -> N_f = {n_users}", flush=True)
    duration = 90.0 * a.scale
    stop_at = 30.0 * a.scale

    host, port = hw.split_url(a.url)
    items = [(i, str(p)) for i, p in hw.hidden_items(Path(a.hidden_dir).expanduser() if a.hidden_dir else None)]
    key = hw.api_key()
    engine.prepare(items, host, port, key)
    run = engine.next_runs(out, "failover").get(n_users, 0) + 1
    timeline = {"tag": hw.TAG, "t0_utc": None, "stop_utc": None, "restart_utc": None,
                "stopped_upstreams": [], "n_users": n_users}

    def stop_gpu1(level_start_ms):
        t = hw.now_ms()
        timeline["t0_utc"] = hw.iso_ms(level_start_ms)
        proc = subprocess.run(a.stop_cmd, shell=True, capture_output=True, text=True)
        kv = parse_kv(proc.stdout)
        timeline["stop_utc"] = kv.get("STOP_UTC") or hw.iso_ms(t)
        ups = kv.get("STOPPED_UPSTREAMS", "")
        timeline["stopped_upstreams"] = [u for u in ups.split(",") if u] or \
            [f"127.0.0.1:{p}" for p in (8201, 8202, 8203, 8204)]
        timeline["stop_cmd_rc"] = proc.returncode
        timeline["stop_output"] = (proc.stdout + proc.stderr).strip()[-400:]
        hw.write_json(tl_path, timeline)
        print(f"[failover] stop at {timeline['stop_utc']} rc={proc.returncode}: {proc.stdout.strip()}", flush=True)
        return proc.returncode

    print(f"[failover] {n_users} users x {duration:g}s, stop GPU 1 at +{stop_at:g}s, run={run}", flush=True)
    level_start, rows, _ = engine.run_level("failover", n_users, run, items, key, host, port, duration,
                                            a.timeout, a.procs, ramp_s=0.0,
                                            events=[(stop_at, stop_gpu1)])
    timeline["t0_utc"] = hw.iso_ms(level_start)
    engine.append_rows(out, rows)
    hw.write_json(tl_path, timeline)

    t_restart = hw.now_ms()
    if hw.parse_iso_ms(timeline["t0_utc"]) + int(duration * 1000) > t_restart:
        raise SystemExit("internal error: restart before t0 + 90 s")
    proc = subprocess.run(a.restart_cmd, shell=True, capture_output=True, text=True)
    timeline["restart_utc"] = parse_kv(proc.stdout).get("RESTART_UTC") or hw.iso_ms(t_restart)
    timeline["restart_cmd_rc"] = proc.returncode
    hw.write_json(tl_path, timeline)
    print(f"[failover] restart at {timeline['restart_utc']} rc={proc.returncode}", flush=True)

    stop_ms = hw.parse_iso_ms(timeline["stop_utc"]) if timeline["stop_utc"] else None
    fo = stats.failover_stats(rows, level_start, stop_ms, a.scale)
    print(f"[failover] requests 0-30={fo['requests_0_30']} 30-40={fo['requests_30_40']} 40-90={fo['requests_40_90']}"
          f" | errors 0-30={fo['errors_0_30']} 30-40={fo['errors_30_40']} 40-90={fo['errors_40_90']}"
          f" -> pass={fo['pass']}", flush=True)
    summary.write_summary(out, timeline_path=tl_path, warmup_s=a.warmup, measure_s=a.measure,
                          slo_ms=a.slo_ms, fo_scale=a.scale)
    return 0


if __name__ == "__main__":
    sys.exit(main())
