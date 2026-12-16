#!/usr/bin/env python3
"""Rehearsal stand-in for `cluster.sh stop-gpu1|start-gpu1|model X` against tests/fake_server.py."""
import sys
import urllib.request
from datetime import datetime, timezone


def utc():
    now = datetime.now(timezone.utc)
    return now.strftime("%Y-%m-%dT%H:%M:%S.") + f"{now.microsecond // 1000:03d}Z"


def post(port, path):
    req = urllib.request.Request(f"http://127.0.0.1:{port}{path}", data=b"", method="POST")
    with urllib.request.urlopen(req, timeout=5) as r:
        return r.read()


def main():
    cmd, port = sys.argv[1], int(sys.argv[2])
    if cmd == "stop-gpu1":
        t = utc()
        post(port, "/_admin/stop-gpu1")
        print(f"STOP_UTC={t} STOPPED_UPSTREAMS=127.0.0.1:8201,127.0.0.1:8202,127.0.0.1:8203,127.0.0.1:8204 SIGNAL=KILL")
    elif cmd == "start-gpu1":
        print(f"RESTART_UTC={utc()} PORTS=8201,8202,8203,8204")
        post(port, "/_admin/start-gpu1")
    elif cmd == "model":
        post(port, f"/_admin/model?name={sys.argv[3]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
