"""Send items through NGINX (/v1/detect) and write one predictions.jsonl line per item.

Rules (README · การวัดคุณภาพบนชุดวัดผลลับ): items in the given order, 1 request per item, `concurrency`
requests in flight, 60 s timeout, never retried, failures are written with answer = null.
Each line is written and flushed as soon as its answer arrives.
"""
import asyncio
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from common import httpc  # noqa: E402
from common.detect import count_answer  # noqa: E402
from common.hw import TAG, dumps_line, iso_ms, now_ms, split_url  # noqa: E402

FIELDS = ("tag", "id", "model", "request_id", "x_upstream", "t_send", "t_recv", "status", "raw",
          "answer", "error")


def parse_response(res):
    """httpc.Result -> (raw, answer, error, server_model). answer is counted from raw.conf_threshold."""
    if res.error is not None:
        return {}, None, res.error, None
    if res.status != 200:
        snippet = res.body[:200].decode("utf-8", "replace").strip()
        return {}, None, f"http_{res.status}: {snippet}", None
    try:
        data = json.loads(res.body)
        raw = data["raw"]
        boxes = raw["boxes"]
        conf_threshold = float(raw["conf_threshold"])
        for b in boxes:
            float(b["conf"])
            b["cls"]
    except (ValueError, KeyError, TypeError) as exc:
        return {}, None, f"bad_response: {type(exc).__name__}: {exc}"[:300], None
    return raw, count_answer(boxes, conf_threshold), None, data.get("model")


async def run(items, model: str, out_path: Path, url: str, key: str, concurrency: int = 4,
              timeout: float = 60.0, extra=None, progress_every: int = 25) -> dict:
    """items = [(id, path)] in send order. extra(id) -> dict of extra fields (e.g. truth)."""
    host, port = split_url(url)
    queue = asyncio.Queue()
    for it in items:
        queue.put_nowait(it)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    stats = {"sent": 0, "ok": 0, "errors": 0, "model_mismatch": 0, "upstreams": {}}
    fh = open(out_path, "a", encoding="utf-8")

    async def worker():
        while True:
            try:
                item_id, path = queue.get_nowait()
            except asyncio.QueueEmpty:
                return
            data = Path(path).read_bytes()
            req = httpc.detect_request(host, port, key, item_id, Path(path).name, data)
            conn = httpc.Conn(host, port, keep_alive=False)
            t_send = now_ms()
            res = await conn.request(req, timeout)
            conn.close()
            t_recv = res.t_end if res.t_end is not None else now_ms()
            raw, answer, error, server_model = parse_response(res)
            if server_model is not None and server_model != model:
                stats["model_mismatch"] += 1
            row = {
                "tag": TAG, "id": item_id, "model": model,
                "request_id": res.request_id, "x_upstream": res.upstream,
                "t_send": iso_ms(t_send), "t_recv": iso_ms(t_recv),
                "status": int(res.status), "raw": raw, "answer": answer, "error": error,
            }
            if extra is not None:
                row.update(extra(item_id))
            fh.write(dumps_line(row))
            fh.flush()
            stats["sent"] += 1
            stats["ok" if error is None else "errors"] += 1
            up = res.upstream or "-"
            stats["upstreams"][up] = stats["upstreams"].get(up, 0) + 1
            if progress_every and stats["sent"] % progress_every == 0:
                print(f"[eval] {model}: {stats['sent']}/{len(items)} errors={stats['errors']}", flush=True)

    try:
        await asyncio.gather(*(worker() for _ in range(concurrency)))
    finally:
        fh.close()
    return stats


async def preflight(url: str, model: str, conf_threshold=None, imgsz=None, tries: int = 24):
    """GET /health through NGINX several times: every answering upstream must serve `model` with the
    conf_threshold / imgsz of train-config.json. Nothing is sent to /v1/detect before this passes."""
    host, port = split_url(url)
    seen = {}
    for _ in range(tries):
        status, headers, data = await httpc.get_json(host, port, "/health")
        if status != 200 or not isinstance(data, dict):
            raise SystemExit(f"preflight: GET {url}/health -> {status} {data}")
        up = headers.get("x-upstream", "?")
        seen[up] = (data.get("model"), data.get("conf_threshold"), data.get("imgsz"))
    want = (model,
            None if conf_threshold is None else float(conf_threshold),
            None if imgsz is None else int(imgsz))
    bad = {}
    for up, (m, c, s) in seen.items():
        got = (m, None if want[1] is None else float(c or -1), None if want[2] is None else int(s or -1))
        if got != want:
            bad[up] = (m, c, s)
    if bad:
        raise SystemExit(f"preflight: upstreams do not match (want model/conf/imgsz {want}): {bad}\n"
                         f"  -> bash serve/cluster.sh model {model}")
    return seen


def existing_ids(path: Path, model: str = None):
    ids = set()
    if path.exists():
        with open(path, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if line:
                    row = json.loads(line)
                    if model is None or row.get("model") == model:
                        ids.add(row["id"])
    return ids
