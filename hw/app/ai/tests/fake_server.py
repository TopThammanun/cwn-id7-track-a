#!/usr/bin/env python3
"""Offline stand-in for the GPU side (standard library only).

--mode nginx    : behaves like NGINX :8080 in front of 8 upstreams (127.0.0.1:8101-8104, 8201-8204):
                  API-key check, least_conn choice, X-Request-Id / X-Upstream headers, hw access log,
                  POST /_admin/stop-gpu1 (in-flight requests on 82xx are "retried" on 81xx like
                  proxy_next_upstream), POST /_admin/model?name=baseline|trained
--mode upstream : behaves like serve/server.py on $PORT (used behind a real nginx in the docker rehearsal)

Latency = --latency-ms + --per-inflight-ms x requests in flight (so higher N can miss a small SLO).
Detections are deterministic per item id (sha256), counts 0-15 per class, conf 0.05-0.99.
"""
import argparse
import asyncio
import base64
import hashlib
import json
import os
import random
import time
import uuid

TAG = "hw-7a-u59f6q"


def detections(item_id: str, model: str):
    rnd = random.Random(int(hashlib.sha256(f"{model}:{item_id}".encode()).hexdigest()[:12], 16))
    boxes = []
    for cls in ("coca-cola", "fanta", "sprite"):
        for _ in range(rnd.randint(0, 15)):
            x, y = rnd.uniform(0, 1800), rnd.uniform(0, 1000)
            conf = round(rnd.uniform(0.10, 0.99), 4)
            boxes.append({"cls": cls, "conf": conf, "xyxy": [round(x, 1), round(y, 1), round(x + 60, 1),
                                                              round(y + 150, 1)]})
    boxes.sort(key=lambda b: -b["conf"])
    return boxes


class State:
    def __init__(self, a):
        self.a = a
        self.model = a.model
        self.alive = [8101, 8201, 8102, 8202, 8103, 8203, 8104, 8204] if a.mode == "nginx" else []
        self.inflight = {p: 0 for p in self.alive}
        self.rr = 0
        self.total_inflight = 0
        self.stopped = False
        self.log = open(a.log, "a", encoding="utf-8") if a.log else None
        self.fail_ids = set(filter(None, a.fail_ids.split(",")))
        self.hang_ids = set(filter(None, a.hang_ids.split(",")))

    def pick(self):
        least = min(self.inflight[p] for p in self.alive)
        cands = [p for p in self.alive if self.inflight[p] == least]
        p = cands[self.rr % len(cands)]
        self.rr += 1
        return p


async def read_request(reader):
    line = await reader.readline()
    if not line:
        return None
    method, path, _ = line.decode("latin-1").split(" ", 2)
    headers = {}
    while True:
        h = await reader.readline()
        if h in (b"\r\n", b"\n", b""):
            break
        k, _, v = h.decode("latin-1").partition(":")
        headers[k.strip().lower()] = v.strip()
    body = await reader.readexactly(int(headers.get("content-length", "0") or 0))
    return method, path, headers, body


def response(status: int, obj, extra=None):
    body = (json.dumps(obj) if not isinstance(obj, bytes) else obj.decode()).encode()
    reason = {200: "OK", 400: "Bad Request", 401: "Unauthorized", 404: "Not Found", 500: "Internal Server Error",
              502: "Bad Gateway"}.get(status, "X")
    head = [f"HTTP/1.1 {status} {reason}", "Content-Type: application/json", f"Content-Length: {len(body)}",
            "Connection: keep-alive"]
    for k, v in (extra or {}).items():
        if v:
            head.append(f"{k}: {v}")
    return ("\r\n".join(head) + "\r\n\r\n").encode() + body


async def handle_detect(st: State, headers, body):
    a = st.a
    payload = json.loads(body)
    data = base64.b64decode(payload["image_b64"])
    item_id = payload["id"]
    if not data:
        return 400, {"detail": "empty"}
    if item_id in st.fail_ids:
        return 500, {"detail": "injected failure"}
    delay = (a.latency_ms + a.per_inflight_ms * st.total_inflight) / 1000.0
    if item_id in st.hang_ids:
        delay = a.hang_s
    await asyncio.sleep(delay)
    return 200, {"model": st.model, "raw": {"boxes": detections(item_id, st.model),
                                            "conf_threshold": a.conf, "imgsz": a.imgsz},
                 "width": 1920, "height": 1080, "infer_ms": round(delay * 1000, 1)}


async def serve_nginx(st: State, method, path, headers, body):
    rid = uuid.uuid4().hex
    t0 = time.time()
    upstream = ""
    if path == "/health" and method == "GET":
        p = st.pick()
        upstream = f"127.0.0.1:{p}"
        status, obj = 200, {"status": "ok", "model": st.model, "gpu": 0 if p < 8200 else 1, "port": p,
                            "conf_threshold": st.a.conf, "imgsz": st.a.imgsz}
    elif path == "/v1/detect" and method == "POST":
        if headers.get("authorization") != f"Bearer {st.a.key}":
            status, obj = 401, {"detail": "missing or invalid API key"}
        else:
            p = st.pick()
            st.inflight[p] += 1
            st.total_inflight += 1
            try:
                status, obj = await handle_detect(st, headers, body)
            finally:
                st.inflight[p] -= 1
                st.total_inflight -= 1
            upstream = f"127.0.0.1:{p}"
            if p not in st.alive:                       # its GPU died meanwhile: NGINX retried elsewhere
                q = st.pick()
                upstream = f"127.0.0.1:{p}, 127.0.0.1:{q}"
    elif path == "/_admin/stop-gpu1" and method == "POST":
        st.alive = [p for p in st.alive if p < 8200]
        st.stopped = True
        return response(200, {"stopped": [f"127.0.0.1:{p}" for p in (8201, 8202, 8203, 8204)]})
    elif path.startswith("/_admin/start-gpu1") and method == "POST":
        st.alive = [8101, 8201, 8102, 8202, 8103, 8203, 8104, 8204]
        return response(200, {"ok": True})
    elif path.startswith("/_admin/model") and method == "POST":
        st.model = path.split("name=", 1)[1]
        return response(200, {"model": st.model})
    else:
        status, obj = 404, {"detail": "not found"}
    t1 = time.time()
    if st.log:
        st.log.write(f"{rid}|{t1:.3f}|{upstream or '-'}|{t1 - t0:.3f}|{t1 - t0:.3f}|{status}|{method}|"
                     f"{path.split('?')[0]}|{TAG}\n")
        st.log.flush()
    return response(status, obj, {"X-Request-Id": rid, "X-Upstream": upstream})


async def serve_upstream(st: State, method, path, headers, body):
    if path == "/health":
        return response(200, {"status": "ok", "model": os.environ.get("MODEL_NAME", st.model),
                              "gpu": int(os.environ.get("HW_GPU", "0")), "port": st.a.port,
                              "conf_threshold": float(os.environ.get("CONF_THRESHOLD", st.a.conf)),
                              "imgsz": int(os.environ.get("IMGSZ", st.a.imgsz)),
                              "max_batch": int(os.environ.get("MAX_BATCH", "1")), "queue_len": 0, "images": 0})
    if path == "/v1/detect" and method == "POST":
        st.total_inflight += 1
        try:
            status, obj = await handle_detect(st, headers, body)
        finally:
            st.total_inflight -= 1
        if status == 200:
            obj["model"] = os.environ.get("MODEL_NAME", st.model)
            obj["raw"]["conf_threshold"] = float(os.environ.get("CONF_THRESHOLD", st.a.conf))
        return response(status, obj)
    return response(404, {"detail": "not found"})


async def main_async(a):
    st = State(a)
    handler = serve_nginx if a.mode == "nginx" else serve_upstream

    async def client(reader, writer):
        try:
            while True:
                req = await read_request(reader)
                if req is None:
                    break
                writer.write(await handler(st, *req))
                await writer.drain()
        except (ConnectionError, asyncio.IncompleteReadError, ValueError):
            pass
        finally:
            writer.close()

    server = await asyncio.start_server(client, a.host, a.port, backlog=4096)
    print(f"fake {a.mode} listening on {a.host}:{a.port}", flush=True)
    async with server:
        await server.serve_forever()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", choices=("nginx", "upstream"), default="nginx")
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", "18080")))
    ap.add_argument("--key", default="test-key-0123456789")
    ap.add_argument("--model", default="trained")
    ap.add_argument("--conf", type=float, default=0.35)
    ap.add_argument("--imgsz", type=int, default=960)
    ap.add_argument("--latency-ms", type=float, default=5.0)
    ap.add_argument("--per-inflight-ms", type=float, default=0.0)
    ap.add_argument("--log", default=None)
    ap.add_argument("--fail-ids", default="")
    ap.add_argument("--hang-ids", default="")
    ap.add_argument("--hang-s", type=float, default=5.0)
    a = ap.parse_args()
    try:
        asyncio.run(main_async(a))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
