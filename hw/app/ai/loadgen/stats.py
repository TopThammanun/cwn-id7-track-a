"""Serving numbers exactly as README "นิยามที่ hw_checker ใช้" defines them (computed from loadgen_raw rows only).

- counted requests of a level: t_start in [level_start + warmup, level_start + warmup + measure)
  (a request that starts inside the window and ends after it still counts)
- error: status != 200 (0 = timeout / connection error); error rate = errors / counted * 100
- latency_ms = t_end - t_start; nearest-rank percentile on counted successful requests:
  xs sorted ascending, p(q) = xs[ceil(q * len(xs)) - 1]
- throughput = counted successful requests / measure (60 s)
- pass = p95 <= SLO and error rate < 1 %; capacity = largest passing N (0 if none); first run only
- failover: errors by t_start in [0,30) [30,40) [40,90) s after t0; a request that started before 30 s
  but had not finished when the upstreams were stopped belongs to [30,40); pass = no error in [40,90)
"""
import math
from collections import Counter, defaultdict

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common.hw import iso_ms, parse_iso_ms  # noqa: E402


def nearest_rank(sorted_xs, q: float):
    if not sorted_xs:
        return None
    return sorted_xs[math.ceil(q * len(sorted_xs)) - 1]


def is_error(row) -> bool:
    return row.get("status") != 200 or row.get("error") is not None


def latency_ms(row):
    if row.get("t_end") is None or row.get("t_start") is None:
        return None
    return parse_iso_ms(row["t_end"]) - parse_iso_ms(row["t_start"])


def level_stats(rows, level_start_ms: int, warmup_s: float = 10, measure_s: float = 60, slo_ms: float = 1000):
    lo = level_start_ms + int(round(warmup_s * 1000))
    hi = level_start_ms + int(round((warmup_s + measure_s) * 1000))
    counted = [r for r in rows if lo <= parse_iso_ms(r["t_start"]) < hi]
    errors = sum(1 for r in counted if is_error(r))
    lats = sorted(latency_ms(r) for r in counted if not is_error(r))
    ok = len(lats)
    p95 = nearest_rank(lats, 0.95)
    n_req = len(counted)
    passed = n_req > 0 and ok > 0 and p95 <= slo_ms and errors * 100 < n_req
    per_up = Counter(r.get("x_upstream") or "-" for r in counted if not is_error(r))
    return {
        "requests": n_req,
        "errors": errors,
        "error_rate_pct": round(errors * 100 / n_req, 4) if n_req else None,
        "throughput_rps": round(ok / measure_s, 4),
        "p95_ms": p95,
        "p50_ms": nearest_rank(lats, 0.50),
        "p5_ms": nearest_rank(lats, 0.05),
        "pass": bool(passed),
        "sent_total": len(rows),
        "per_upstream_ok": dict(sorted(per_up.items())),
    }


def first_run_levels(rows):
    """rows of one config -> {n: rows of the first run of that level}."""
    by_n = defaultdict(lambda: defaultdict(list))
    for r in rows:
        by_n[int(r["n"])][int(r["run"])].append(r)
    return {n: runs[min(runs)] for n, runs in by_n.items()}


def config_summary(rows, warmup_s=10, measure_s=60, slo_ms=1000) -> dict:
    levels = []
    for n, lrows in sorted(first_run_levels(rows).items()):
        ls = min(parse_iso_ms(r["level_start"]) for r in lrows)
        st = level_stats(lrows, ls, warmup_s, measure_s, slo_ms)
        levels.append({"n": n, "run": int(lrows[0]["run"]), "level_start": iso_ms(ls), **st})
    capacity = max((lv["n"] for lv in levels if lv["pass"]), default=0)
    return {"capacity": capacity, "levels": levels}


def failover_buckets(scale: float = 1.0):
    return 30 * scale, 40 * scale, 90 * scale


def failover_stats(rows, t0_ms: int, stop_ms: int = None, scale: float = 1.0) -> dict:
    b1, b2, b3 = failover_buckets(scale)
    if stop_ms is None:
        stop_ms = t0_ms + int(round(b1 * 1000))
    names = ("0_30", "30_40", "40_90")
    req = Counter()
    err = Counter()
    for r in rows:
        ts = parse_iso_ms(r["t_start"])
        s = (ts - t0_ms) / 1000.0
        if s < 0 or s >= b3:
            continue
        if s < b1:
            t_end = parse_iso_ms(r["t_end"]) if r.get("t_end") else None
            in_flight = ts <= stop_ms and (t_end is None or t_end > stop_ms)
            bucket = names[1] if in_flight else names[0]
        elif s < b2:
            bucket = names[1]
        else:
            bucket = names[2]
        req[bucket] += 1
        if is_error(r):
            err[bucket] += 1
    out = {}
    for b in names:
        out[f"errors_{b}"] = err[b]
        out[f"requests_{b}"] = req[b]
    out["pass"] = err[names[2]] == 0
    return out


def summarize(raw_rows, timeline=None, slo_ms=1000, warmup_s=10, measure_s=60, fo_scale=1.0, tag=None) -> dict:
    by_cfg = defaultdict(list)
    for r in raw_rows:
        by_cfg[r["config"]].append(r)
    out = {
        "tag": tag,
        "slo": {"p95_ms": slo_ms, "error_rate_pct_lt": 1.0, "percentile": "nearest-rank xs[ceil(q*len)-1]",
                "warmup_s": warmup_s, "measure_s": measure_s, "timeout_s": 60.0,
                "window": "t_start in [level_start+warmup, level_start+warmup+measure)", "run_used": "first"},
    }
    for cfg in ("c1", "c2", "c3"):
        out[cfg] = config_summary(by_cfg.get(cfg, []), warmup_s, measure_s, slo_ms)
    fo_rows = by_cfg.get("failover", [])
    if fo_rows:
        first = min(int(r["run"]) for r in fo_rows)
        fo_rows = [r for r in fo_rows if int(r["run"]) == first]
        t0 = min(parse_iso_ms(r["level_start"]) for r in fo_rows)
        stop = None
        if timeline and timeline.get("stop_utc") and timeline.get("t0_utc") \
                and abs(parse_iso_ms(timeline["t0_utc"]) - t0) < 5000:
            stop = parse_iso_ms(timeline["stop_utc"])
        fo = {"n_users": int(fo_rows[0]["n"]), "run": first, "t0_utc": iso_ms(t0),
              "stop_utc": iso_ms(stop) if stop is not None else None,
              "stop_offset_s": round((stop - t0) / 1000, 3) if stop is not None else None}
        fo.update(failover_stats(fo_rows, t0, stop, fo_scale))
        out["failover"] = fo
    return out
