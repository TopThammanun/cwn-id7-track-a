"""Serving definitions: nearest-rank percentile, level window, summary.json, failover windows."""
import _util  # noqa: F401
from common.hw import iso_ms
from loadgen import stats

BASE = 1797950000000


def row(cfg, n, run, ls, t_start, lat, status=200, error=None, up="127.0.0.1:8101", user=0):
    return {"tag": "hw-7a-u59f6q", "config": cfg, "n": n, "run": run, "user": user, "item_id": "x",
            "level_start": iso_ms(ls), "t_start": iso_ms(t_start),
            "t_first": iso_ms(t_start + lat) if lat is not None else None,
            "t_end": iso_ms(t_start + lat) if lat is not None else None,
            "latency_ms": lat, "status": status, "request_id": "r", "x_upstream": up, "error": error}


def test_nearest_rank_readme_example():
    xs = list(range(1, 21))                      # 20 values
    assert stats.nearest_rank(xs, 0.95) == 19    # ceil(0.95*20) = 19th
    assert stats.nearest_rank(xs, 0.05) == 1     # ceil(0.05*20) = 1st
    assert stats.nearest_rank([7], 0.95) == 7
    assert stats.nearest_rank([], 0.95) is None
    xs = list(range(1, 101))
    assert stats.nearest_rank(xs, 0.95) == 95 and stats.nearest_rank(xs, 0.5) == 50


def test_level_window_and_counts():
    ls = BASE
    rows = [
        row("c1", 1, 1, ls, ls + 9999, 5),           # warm-up: not counted
        row("c1", 1, 1, ls, ls + 10000, 10),         # first counted ms
        row("c1", 1, 1, ls, ls + 69999, 5000),       # starts inside, ends after: counted
        row("c1", 1, 1, ls, ls + 70000, 5),          # window end is exclusive
        row("c1", 1, 1, ls, ls + 20000, None, status=0, error="timeout"),
        row("c1", 1, 1, ls, ls + 30000, 3, status=502, error="http_502"),
    ]
    for k in range(96):
        rows.append(row("c1", 1, 1, ls, ls + 11000 + k * 100, 20 + k % 7))
    st = stats.level_stats(rows, ls, 10, 60, 1000)
    assert st["requests"] == 100 and st["errors"] == 2
    assert st["error_rate_pct"] == 2.0 and st["pass"] is False          # 2 % errors
    assert st["throughput_rps"] == round(98 / 60, 4)
    lats = sorted([10, 5000] + [20 + k % 7 for k in range(96)])
    import math
    assert st["p95_ms"] == lats[math.ceil(0.95 * 98) - 1]
    assert st["sent_total"] == len(rows)


def test_error_rate_boundary_is_strict():
    ls = BASE
    ok = [row("c2", 4, 1, ls, ls + 10000 + k, 10) for k in range(99)]
    one_err = ok + [row("c2", 4, 1, ls, ls + 20000, None, status=0, error="timeout")]
    assert stats.level_stats(one_err, ls)["pass"] is False                # exactly 1 % -> not < 1 %
    assert stats.level_stats(ok + ok[:1], ls)["pass"] is True


def test_summary_capacity_first_run_only():
    rows = []
    t = BASE
    plan = {1: 100, 2: 200, 4: 900, 8: 1200, 16: 1500}        # latency per level; SLO 1000
    for n, lat in plan.items():
        for k in range(50):
            rows.append(row("c3", n, 1, t, t + 10000 + k * 1000, lat, up=f"127.0.0.1:{8101 if k % 2 else 8201}"))
        t += 200000
    for k in range(50):                                          # a second run of N=8 that would pass: ignored
        rows.append(row("c3", 8, 2, t, t + 10000 + k * 1000, 50))
    s = stats.summarize(rows, None, 1000, 10, 60, 1.0, tag="hw-7a-u59f6q")
    c3 = s["c3"]
    assert [lv["n"] for lv in c3["levels"]] == [1, 2, 4, 8, 16]
    assert [lv["pass"] for lv in c3["levels"]] == [True, True, True, False, False]
    assert c3["capacity"] == 4
    assert c3["levels"][3]["run"] == 1 and c3["levels"][3]["p95_ms"] == 1200
    assert c3["levels"][0]["per_upstream_ok"] == {"127.0.0.1:8101": 25, "127.0.0.1:8201": 25}
    assert s["c1"] == {"capacity": 0, "levels": []}


def test_capacity_after_single_failure():
    rows, t = [], BASE
    for n, lat in {1: 100, 2: 1500, 4: 300, 8: 2000, 16: 2500}.items():
        rows += [row("c2", n, 1, t, t + 10000 + k * 500, lat) for k in range(40)]
        t += 100000
    assert stats.config_summary(rows)["capacity"] == 4             # largest passing N, not the first gap


def test_failover_windows_and_in_flight_rule():
    t0 = BASE
    stop = t0 + 30050
    rows = [
        row("failover", 4, 1, t0, t0 + 1000, 50),                                  # [0,30) ok
        row("failover", 4, 1, t0, t0 + 29000, None, status=0, error="timeout"),    # in flight at stop -> [30,40)
        row("failover", 4, 1, t0, t0 + 29900, 200, status=502, error="http_502"),  # ends after stop -> [30,40)
        row("failover", 4, 1, t0, t0 + 29000, 100, status=500, error="http_500"),  # ended before stop -> [0,30)
        row("failover", 4, 1, t0, t0 + 35000, 10, status=502, error="http_502"),   # [30,40)
        row("failover", 4, 1, t0, t0 + 40000, 10),                                 # [40,90)
        row("failover", 4, 1, t0, t0 + 89999, 10),                                 # [40,90)
    ]
    fo = stats.failover_stats(rows, t0, stop)
    assert fo["requests_0_30"] == 2 and fo["errors_0_30"] == 1
    assert fo["requests_30_40"] == 3 and fo["errors_30_40"] == 3
    assert fo["requests_40_90"] == 2 and fo["errors_40_90"] == 0 and fo["pass"] is True
    rows.append(row("failover", 4, 1, t0, t0 + 50000, None, status=0, error="ConnectionResetError"))
    fo = stats.failover_stats(rows, t0, stop)
    assert fo["errors_40_90"] == 1 and fo["pass"] is False
    timeline = {"t0_utc": iso_ms(t0), "stop_utc": iso_ms(stop)}
    s = stats.summarize(rows, timeline)
    assert s["failover"]["n_users"] == 4 and s["failover"]["errors_30_40"] == 3
    assert s["failover"]["stop_offset_s"] == 30.05
