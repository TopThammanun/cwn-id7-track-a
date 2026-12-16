"""End-to-end rehearsal (~40 s): the real CLI scripts against tests/fake_server.py (NGINX stand-in) and the
real serve/server.py with a stub detector. Short level durations via the rehearsal-only flags."""
import asyncio
import json
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

import _util
from _util import TempHW, fake_jpeg, make_hidden

PY = sys.executable
AI = _util.AI_DIR
KEY = "test-key-0123456789"


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def wait_port(port, timeout=20):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.5):
                return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError(f"port {port} did not open")


def run(args, env, check=True):
    p = subprocess.run([PY, *args], cwd=AI, env=env, capture_output=True, text=True, timeout=180)
    if check and p.returncode != 0:
        raise AssertionError(f"{args} rc={p.returncode}\n{p.stdout}\n{p.stderr}")
    return p


def env_for(root):
    e = dict(os.environ)
    e.update({"HW_ROOT": str(root), "AI_API_KEY": KEY, "PYTHONIOENCODING": "utf-8"})
    return e


def start(args, env):
    return subprocess.Popen([PY, *args], cwd=AI, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)


def log_index(path):
    out = {}
    for line in Path(path).read_text().splitlines():
        p = line.split("|")
        out.setdefault(p[0], []).append(p)
    return out


def test_server_stub_microbatching():
    from common import httpc
    port = free_port()
    env = dict(os.environ, MODEL_NAME="trained", CONF_THRESHOLD="0.35", IMGSZ="960", MAX_BATCH="8",
               MAX_WAIT_MS="30", PORT=str(port), HW_GPU="1", API_KEY=KEY)
    proc = start(["tests/stub_server.py"], env)
    try:
        wait_port(port)

        async def go():
            st, _, health = await httpc.get_json("127.0.0.1", port, "/health")
            assert st == 200 and health["status"] == "ok" and health["model"] == "trained" and health["gpu"] == 1
            assert health["conf_threshold"] == 0.35 and health["imgsz"] == 960 and health["max_batch"] == 8

            async def one(k, key=KEY, data=None):
                conn = httpc.Conn("127.0.0.1", port, keep_alive=False)
                req = httpc.detect_request("127.0.0.1", port, key, f"id{k}", f"f{k}.jpg",
                                           data if data is not None else fake_jpeg(k))
                return await conn.request(req, 10)

            res = await asyncio.gather(*(one(k) for k in range(16)))
            bodies = [json.loads(r.body) for r in res]
            assert all(r.status == 200 for r in res)
            b = bodies[0]
            assert set(b) >= {"model", "raw", "width", "height", "infer_ms"} and b["model"] == "trained"
            assert b["raw"]["conf_threshold"] == 0.35 and b["raw"]["imgsz"] == 960
            assert (b["width"], b["height"]) == (1920, 1080)
            for body in bodies:
                for box in body["raw"]["boxes"]:
                    assert box["cls"] in ("coca-cola", "fanta", "sprite") and box["conf"] >= 0.1
                    assert box["conf"] == round(box["conf"], 4) and len(box["xyxy"]) == 4
            assert max(bd["batch_size"] for bd in bodies) > 1           # micro-batching happened
            assert (await one(99, key="wrong-key-000000000")).status == 401
            assert (await one(98, data=b"not an image")).status == 400
            conn = httpc.Conn("127.0.0.1", port, keep_alive=False)
            bad = httpc.build_post("127.0.0.1", port, "/v1/detect", b'{"id": 1, "image_b64": "%%%"}',
                                   {"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"})
            assert (await conn.request(bad, 5)).status == 400
            # deterministic: same bytes -> same boxes
            again = await one(3)
            assert json.loads(again.body)["raw"]["boxes"] == bodies[3]["raw"]["boxes"]

        asyncio.run(go())
    finally:
        proc.terminate()
        proc.wait(5)


def test_full_rehearsal():
    with TempHW() as root:
        env = env_for(root)
        ids = make_hidden(root / "hidden_eval", 12)
        # training artefacts the GPU scripts read
        from test_prepare_data import make_export
        src = root / "data" / "soda-bottles-4"
        make_export(src)
        run(["train/prepare_data.py", "--src", str(src), "--expect-train", "6", "--expect-val", "4"], env)
        (root / "results" / "train" / "train-config.json").write_text(json.dumps(
            {"tag": "hw-7a-u59f6q", "conf_threshold": 0.35, "image_size": 960}))
        port = free_port()
        url = f"http://127.0.0.1:{port}"
        log = root / "results" / "serving" / "nginx_access.log"
        log.parent.mkdir(parents=True, exist_ok=True)
        fake = start(["tests/fake_server.py", "--port", str(port), "--key", KEY, "--log", str(log),
                      "--model", "baseline", "--latency-ms", "5", "--per-inflight-ms", "4",
                      "--fail-ids", ids[5], "--hang-ids", ids[7], "--hang-s", "4"], env)
        try:
            wait_port(port)
            # ---- eval (hidden): baseline, then trained after the model switch
            p = run(["eval/eval_hidden.py", "--model", "trained", "--url", url, "--timeout", "2"], env, check=False)
            assert p.returncode != 0 and "do not match" in (p.stdout + p.stderr)           # preflight refuses
            run(["eval/eval_hidden.py", "--model", "baseline", "--url", url, "--timeout", "2"], env)
            run(["tests/fake_ctl.py", "model", str(port), "trained"], env)
            run(["eval/eval_hidden.py", "--model", "trained", "--url", url, "--timeout", "2"], env)
            q = root / "results" / "quality"
            for name, model in (("baseline_predictions.jsonl", "baseline"), ("predictions.jsonl", "trained")):
                rows = [json.loads(x) for x in (q / name).read_text().splitlines()]
                assert len(rows) == 12 and {r["id"] for r in rows} == set(ids)
                for r in rows:
                    assert list(r) == ["tag", "id", "model", "request_id", "x_upstream", "t_send", "t_recv",
                                       "status", "raw", "answer", "error"]
                    assert r["model"] == model and r["tag"] == "hw-7a-u59f6q"
                failed = {r["id"]: r for r in rows if r["answer"] is None}
                assert set(failed) == {ids[5], ids[7]}
                assert failed[ids[5]]["status"] == 500 and failed[ids[5]]["error"].startswith("http_500")
                assert failed[ids[7]]["status"] == 0 and "timeout" in failed[ids[7]]["error"]
                assert failed[ids[7]]["request_id"] is None
            # no resend without --resume / --force
            p = run(["eval/eval_hidden.py", "--model", "trained", "--url", url], env, check=False)
            assert p.returncode != 0 and "--resume" in (p.stdout + p.stderr)
            p = run(["eval/eval_hidden.py", "--model", "trained", "--url", url, "--resume"], env)
            assert "12 ids already" in p.stdout and len((q / "predictions.jsonl").read_text().splitlines()) == 12

            # ---- eval (validation) + score
            run(["tests/fake_ctl.py", "model", str(port), "baseline"], env)
            run(["eval/eval_val.py", "--model", "baseline", "--url", url], env)
            run(["tests/fake_ctl.py", "model", str(port), "trained"], env)
            run(["eval/eval_val.py", "--model", "trained", "--url", url], env)
            run(["eval/eval_val.py", "--model", "trained", "--url", url], env)        # re-run replaces
            vrows = [json.loads(x) for x in (root / "results/train/val_predictions.jsonl").read_text().splitlines()]
            assert len(vrows) == 8 and all("truth" in r for r in vrows)
            assert sorted(r["model"] for r in vrows) == ["baseline"] * 4 + ["trained"] * 4
            p = run(["eval/score_val.py"], env)
            vs = json.loads((root / "results/train/val_summary.json").read_text())
            assert vs["trained"]["n"] == 4 and vs["baseline"]["n"] == 4 and not vs["trained"]["problems"]
            assert "status_agreement" in p.stdout

            # ---- load: a fake without injected failures, same access log (appended)
            fake.terminate()
            fake.wait(5)
            fake = start(["tests/fake_server.py", "--port", str(port), "--key", KEY, "--log", str(log),
                          "--model", "trained", "--latency-ms", "5", "--per-inflight-ms", "4"], env)
            wait_port(port)
            # short levels; latency grows 4 ms per request in flight -> the 40 ms SLO fails at higher N
            run(["loadgen/loadgen.py", "--config", "c3", "--url", url, "--levels", "1,2,4,8,16,32",
                 "--warmup", "0.5", "--measure", "1.5", "--slo-ms", "40", "--procs", "2", "--pause", "0.2"], env)
            raw = root / "results" / "serving" / "loadgen_raw.jsonl"
            rows = [json.loads(x) for x in raw.read_text().splitlines()]
            need = {"tag", "request_id", "x_upstream", "status", "error", "config", "n", "run", "user", "item_id",
                    "level_start", "t_start", "t_first", "t_end"}
            assert all(need <= set(r) for r in rows)
            ns = sorted({r["n"] for r in rows})
            summ = json.loads((root / "results/serving/summary.json").read_text())
            passes = [lv["pass"] for lv in summ["c3"]["levels"]]
            assert passes[-2:] == [False, False] and len(passes) == len(ns) and ns[0] == 1
            assert summ["c3"]["capacity"] == max(lv["n"] for lv in summ["c3"]["levels"] if lv["pass"])
            # user formula: user u request j -> ORDER[(u + j) % len]
            from common.hw import order_ids
            order = order_ids(ids)
            n2 = sorted((r for r in rows if r["n"] == 2 and r["user"] == 1), key=lambda r: r["t_start"])
            assert [r["item_id"] for r in n2[:3]] == [order[(1 + j) % 12] for j in range(3)]
            # a repeated level gets run 2 and does not change the summary (first run only)
            run(["loadgen/loadgen.py", "--config", "c3", "--url", url, "--levels", "1", "--warmup", "0.5",
                 "--measure", "1.5", "--slo-ms", "40", "--procs", "1"], env)
            rows = [json.loads(x) for x in raw.read_text().splitlines()]
            assert {r["run"] for r in rows if r["n"] == 1} == {1, 2}
            summ2 = json.loads((root / "results/serving/summary.json").read_text())
            assert summ2["c3"]["levels"][0]["requests"] == summ["c3"]["levels"][0]["requests"]

            # ---- failover: 90 s x 0.1, GPU 1 group stops at 3 s
            fo = run(["loadgen/failover.py", "--url", url, "--scale", "0.1", "--warmup", "0.5", "--measure", "1.5",
                      "--slo-ms", "40", "--procs", "2",
                      "--stop-cmd", f'"{PY}" tests/fake_ctl.py stop-gpu1 {port}',
                      "--restart-cmd", f'"{PY}" tests/fake_ctl.py start-gpu1 {port}'], env)
            tl = json.loads((root / "results/serving/failover_timeline.json").read_text())
            assert set(tl) >= {"tag", "t0_utc", "stop_utc", "restart_utc", "stopped_upstreams", "n_users"}
            from common.hw import parse_iso_ms
            t0, stop, rs = (parse_iso_ms(tl[k]) for k in ("t0_utc", "stop_utc", "restart_utc"))
            assert 2800 <= stop - t0 <= 3500 and rs - t0 >= 9000
            assert tl["stopped_upstreams"] == [f"127.0.0.1:820{k}" for k in range(1, 5)]
            frows = [json.loads(x) for x in raw.read_text().splitlines() if '"config": "failover"' in x]
            assert frows and all(r["n"] == tl["n_users"] for r in frows)
            late = [r for r in frows if parse_iso_ms(r["t_start"]) - t0 > 4000]
            assert late and all(":82" not in (r["x_upstream"] or "") for r in late)
            summ3 = json.loads((root / "results/serving/summary.json").read_text())
            assert summ3["failover"]["errors_40_90"] == 0 and summ3["failover"]["pass"] is True
            assert "pass=True" in fo.stdout

            # ---- K7-style cross check of every request id against the access log
            idx = log_index(log)
            all_rows = rows + frows
            for name in ("baseline_predictions.jsonl", "predictions.jsonl"):
                all_rows += [dict(r, t_end=r["t_recv"]) for r in map(json.loads, (q / name).read_text().splitlines())]
            for r in all_rows:
                if r["request_id"] is None:
                    continue
                hits = idx.get(r["request_id"], [])
                assert len(hits) == 1, r["request_id"]
                assert hits[0][2] == (r["x_upstream"] or "-")
                assert abs(round(float(hits[0][1]) * 1000) - parse_iso_ms(r["t_end"])) <= 2000
            p = run(["eval/selfcheck.py", "--warmup", "0.5", "--measure", "1.5", "--fo-scale", "0.1"], env,
                    check=False)
            assert "request_ids checked" in p.stdout and "found 0x" not in p.stdout, p.stdout
        finally:
            fake.terminate()
            fake.wait(5)
