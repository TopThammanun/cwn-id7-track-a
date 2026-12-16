"""Closed-loop load engine (shared by loadgen.py and failover.py).

One simulated user = send -> wait for the whole answer -> send the next item at once (think time 0).
User u, request j (both from 0, j restarts every level) sends ORDER[(u + j) % len(ORDER)], the original
image bytes (no resize) in the /v1/detect JSON body. Users are spread over a few worker processes so the
client never becomes the bottleneck (each process = one asyncio loop with keep-alive connections).
Every request becomes one row (warm-up and errors included); t_* are UTC ISO strings with milliseconds.
"""
import asyncio
import multiprocessing as mp
import multiprocessing.connection as mpc
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import httpc  # noqa: E402
from common.hw import TAG, iso_ms, now_ms  # noqa: E402

_REQS = None          # prebuilt request bytes; with fork the children inherit them for free


def _ctx():
    methods = mp.get_all_start_methods()
    return mp.get_context("fork" if "fork" in methods else "spawn")


def build_requests(items, host, port, key):
    return [httpc.detect_request(host, port, key, i, Path(p).name, Path(p).read_bytes()) for i, p in items]


def prepare(items, host, port, key):
    """Build every request once in the parent (before any fork)."""
    global _REQS
    _REQS = build_requests(items, host, port, key)
    return _REQS


async def _user(u, plan, reqs, ids, rows):
    start_at = plan["level_start_ms"] + int(plan["ramp_ms"] * ((u * 0.618034) % 1.0))
    delay = (start_at - now_ms()) / 1000.0
    if delay > 0:
        await asyncio.sleep(delay)
    conn = httpc.Conn(plan["host"], plan["port"], keep_alive=True)
    n_items = len(reqs)
    j = 0
    while now_ms() < plan["send_until_ms"]:
        idx = (u + j) % n_items
        j += 1
        t_start = now_ms()
        res = await conn.request(reqs[idx], plan["timeout_s"])
        error = res.error
        if error is None and res.status != 200:
            error = f"http_{res.status}"
        rows.append({
            "tag": TAG, "config": plan["config"], "n": plan["n"], "run": plan["run"], "user": u,
            "item_id": ids[idx], "level_start": iso_ms(plan["level_start_ms"]),
            "t_start": iso_ms(t_start),
            "t_first": iso_ms(res.t_first) if res.t_first is not None else None,
            "t_end": iso_ms(res.t_end) if res.t_end is not None else None,
            "latency_ms": (res.t_end - t_start) if res.t_end is not None else None,
            "status": int(res.status), "request_id": res.request_id, "x_upstream": res.upstream,
            "error": error,
        })
        if res.status == 0 and res.t_first is None and now_ms() - t_start < 20:
            await asyncio.sleep(0.02)          # connection refused: do not spin
    conn.close()


def _proc_main(pipe, users, plan, items, key):
    try:
        reqs = _REQS if _REQS is not None else build_requests(items, plan["host"], plan["port"], key)
        ids = [i for i, _ in items]
        rows = []

        async def main():
            await asyncio.gather(*(_user(u, plan, reqs, ids, rows) for u in users))

        try:
            import uvloop
            uvloop.install()
        except ImportError:
            pass
        asyncio.run(main())
        pipe.send(("ok", rows))
    except BaseException as exc:                 # the parent must never wait forever
        pipe.send(("error", f"{type(exc).__name__}: {exc}"))
    finally:
        pipe.close()


def run_level(config, n, run, items, key, host, port, duration_s, timeout_s=60.0, procs=4,
              ramp_s=1.0, events=()):
    """Run one level of n users for duration_s seconds of sending. events = [(offset_s, fn)]: fn(level_start_ms)
    runs in the parent at level_start + offset (used by failover). Returns (level_start_ms, rows sorted by t_start, events_out)."""
    procs = max(1, min(int(procs), n))
    groups = [list(range(n))[i::procs] for i in range(procs)]
    level_start = now_ms()
    plan = {"config": config, "n": n, "run": run, "host": host, "port": port, "timeout_s": timeout_s,
            "level_start_ms": level_start, "send_until_ms": level_start + int(duration_s * 1000),
            "ramp_ms": int(ramp_s * 1000)}
    ctx = _ctx()
    pipes, workers = [], []
    for g in groups:
        parent_end, child_end = ctx.Pipe(duplex=False)
        p = ctx.Process(target=_proc_main, args=(child_end, g, plan, items, key), daemon=True)
        p.start()
        child_end.close()
        pipes.append(parent_end)
        workers.append(p)

    pending_events = sorted(events, key=lambda e: e[0])
    events_out = []
    hard_deadline = time.time() + duration_s + timeout_s + 60
    rows, errors = [], []
    waiting = list(pipes)
    while waiting:
        while pending_events and now_ms() >= level_start + int(pending_events[0][0] * 1000):
            offset, fn = pending_events.pop(0)
            events_out.append(fn(level_start))
        timeout = 0.05 if pending_events else 0.5
        for pipe in mpc.wait(waiting, timeout=timeout):
            try:
                kind, payload = pipe.recv()
            except EOFError:
                kind, payload = "error", "worker exited without a result"
            (rows.extend if kind == "ok" else errors.append)(payload)
            waiting.remove(pipe)
        if time.time() > hard_deadline:
            errors.append(f"{len(waiting)} worker(s) did not finish")
            break
    for p in workers:
        p.join(timeout=5)
        if p.is_alive():
            p.terminate()
    while pending_events:                         # an event scheduled after the last answer still runs
        offset, fn = pending_events.pop(0)
        delay = level_start / 1000.0 + offset - time.time()
        if delay > 0:
            time.sleep(delay)
        events_out.append(fn(level_start))
    if errors:
        raise RuntimeError("load workers failed: " + "; ".join(errors))
    rows.sort(key=lambda r: (r["t_start"], r["user"]))
    return level_start, rows, events_out


def next_runs(raw_path: Path, config: str) -> dict:
    """{n: highest run already in loadgen_raw.jsonl for this config}."""
    import json
    seen = {}
    if raw_path.exists():
        needle = f'"config": "{config}"'
        with open(raw_path, encoding="utf-8") as fh:
            for line in fh:
                if needle not in line:
                    continue
                r = json.loads(line)
                if r.get("config") == config:
                    seen[int(r["n"])] = max(seen.get(int(r["n"]), 0), int(r["run"]))
    return seen


def append_rows(raw_path: Path, rows):
    import json
    import os
    raw_path.parent.mkdir(parents=True, exist_ok=True)
    with open(raw_path, "a", encoding="utf-8") as fh:
        fh.writelines(json.dumps(r, ensure_ascii=False, separators=(", ", ": ")) + "\n" for r in rows)
        fh.flush()
        os.fsync(fh.fileno())
