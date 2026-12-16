"""Minimal asyncio HTTP/1.1 client (standard library only) used by the eval scripts, loadgen and failover.

Why not a library: we need the exact time of the FIRST response byte (t_first), a hard total timeout,
and no hidden retries. Timestamps are integer epoch milliseconds (common.hw.now_ms).
"""
import asyncio
import json

from .hw import now_ms


def build_post(host: str, port: int, path: str, body: bytes, headers: dict) -> bytes:
    head = [f"POST {path} HTTP/1.1", f"Host: {host}:{port}", f"Content-Length: {len(body)}"]
    head += [f"{k}: {v}" for k, v in headers.items()]
    return ("\r\n".join(head) + "\r\n\r\n").encode("latin-1") + body


def build_get(host: str, port: int, path: str, headers: dict = None) -> bytes:
    head = [f"GET {path} HTTP/1.1", f"Host: {host}:{port}"]
    head += [f"{k}: {v}" for k, v in (headers or {}).items()]
    return ("\r\n".join(head) + "\r\n\r\n").encode("latin-1")


def detect_request(host: str, port: int, key: str, item_id: str, filename: str, data: bytes) -> bytes:
    """The /v1/detect request of the API contract (JSON body with the original image bytes in base64)."""
    import base64
    body = json.dumps({"id": item_id, "filename": filename,
                       "image_b64": base64.b64encode(data).decode("ascii")}).encode("utf-8")
    return build_post(host, port, "/v1/detect", body, {
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "X-Attempt": "1",
    })


class Result:
    __slots__ = ("status", "headers", "body", "t_first", "t_end", "error")

    def __init__(self, status=0, headers=None, body=b"", t_first=None, t_end=None, error=None):
        self.status = status
        self.headers = headers or {}
        self.body = body
        self.t_first = t_first
        self.t_end = t_end
        self.error = error

    @property
    def request_id(self):
        return self.headers.get("x-request-id") or None

    @property
    def upstream(self):
        return self.headers.get("x-upstream") or None


class _Stale(Exception):
    """A reused keep-alive connection was closed by the server before any response byte."""


def _parse_head(head: bytes):
    lines = head.decode("latin-1").split("\r\n")
    parts = lines[0].split(" ", 2)
    if len(parts) < 2 or not parts[0].startswith("HTTP/"):
        raise ValueError(f"bad status line {lines[0]!r}")
    status = int(parts[1])
    headers = {}
    for line in lines[1:]:
        if not line:
            continue
        k, _, v = line.partition(":")
        k = k.strip().lower()
        v = v.strip()
        headers[k] = f"{headers[k]}, {v}" if k in headers else v
    return status, headers


async def _read_body(reader, status: int, headers: dict):
    """-> (body, must_close)"""
    if status in (204, 304) or 100 <= status < 200:
        return b"", False
    te = headers.get("transfer-encoding", "").lower()
    if "chunked" in te:
        parts = []
        while True:
            size = int((await reader.readline()).split(b";")[0].strip() or b"0", 16)
            if size == 0:
                while (await reader.readline()) not in (b"\r\n", b"\n", b""):
                    pass                                      # trailers
                break
            parts.append(await reader.readexactly(size))
            await reader.readexactly(2)
        return b"".join(parts), False
    if "content-length" in headers:
        return await reader.readexactly(int(headers["content-length"])), False
    return await reader.read(), True                          # delimited by close


class Conn:
    """One client connection; keep_alive=False opens a fresh TCP connection for every request."""

    def __init__(self, host: str, port: int, keep_alive: bool = True):
        self.host = host
        self.port = port
        self.keep_alive = keep_alive
        self.reader = None
        self.writer = None
        self.resent = 0

    def close(self):
        if self.writer is not None:
            try:
                self.writer.transport.abort()
            except Exception:
                pass
        self.reader = self.writer = None

    async def _exchange(self, req: bytes, marks: dict):
        reused = self.writer is not None
        if not reused:
            self.reader, self.writer = await asyncio.open_connection(self.host, self.port, limit=1 << 20)
        try:
            self.writer.write(req)
            await self.writer.drain()
            first = await self.reader.read(1)
            if not first:
                raise ConnectionResetError("connection closed before the response")
        except (OSError, asyncio.IncompleteReadError) as exc:
            if reused:
                self.close()
                raise _Stale() from exc
            raise
        marks["t_first"] = now_ms()
        head = first + await self.reader.readuntil(b"\r\n\r\n")
        status, headers = _parse_head(head)
        body, must_close = await _read_body(self.reader, status, headers)
        marks["t_end"] = now_ms()
        if must_close or not self.keep_alive or headers.get("connection", "").lower() == "close":
            self.close()
        return status, headers, body

    async def request(self, req: bytes, timeout: float) -> Result:
        marks = {}
        t0 = now_ms()
        try:
            try:
                status, headers, body = await asyncio.wait_for(self._exchange(req, marks), timeout)
            except _Stale:
                self.resent += 1
                left = max(0.001, timeout - (now_ms() - t0) / 1000.0)
                status, headers, body = await asyncio.wait_for(self._exchange(req, marks), left)
            return Result(status, headers, body, marks.get("t_first"), marks.get("t_end"), None)
        except asyncio.TimeoutError:
            self.close()
            return Result(0, None, b"", marks.get("t_first"), None, f"timeout after {timeout:g}s")
        except (OSError, EOFError, asyncio.IncompleteReadError, asyncio.LimitOverrunError, ValueError,
                _Stale) as exc:
            self.close()
            return Result(0, None, b"", marks.get("t_first"), None, f"{type(exc).__name__}: {exc}"[:300])


async def get_json(host: str, port: int, path: str, timeout: float = 10.0):
    """GET -> (status, headers, parsed JSON or None)."""
    conn = Conn(host, port, keep_alive=False)
    res = await conn.request(build_get(host, port, path, {"Connection": "close"}), timeout)
    try:
        data = json.loads(res.body) if res.body else None
    except ValueError:
        data = None
    return res.status, res.headers, data
