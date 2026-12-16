#!/usr/bin/env python3
"""Run the REAL serve/server.py with a stub detector (no torch / ultralytics / cv2) for offline rehearsal.

  MODEL_NAME=trained CONF_THRESHOLD=0.35 IMGSZ=960 MAX_BATCH=8 MAX_WAIT_MS=20 PORT=18101 python tests/stub_server.py

The stub decodes nothing: width/height are fixed 1920x1080 for any non-empty bytes that start like a
JPEG/PNG; predict() sleeps a little per batch and returns deterministic boxes (common.detect post-processing).
"""
import hashlib
import os
import random
import sys
import time
from pathlib import Path

AI_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI_DIR / "serve"))
sys.path.insert(0, str(AI_DIR))

import server  # noqa: E402
from common.detect import boxes_from_arrays  # noqa: E402


class StubImage:
    def __init__(self, data: bytes):
        self.key = hashlib.sha256(data).hexdigest()


class StubDetector:
    names = {0: "coca-cola", 1: "fanta", 2: "sprite"}

    def predict(self, images):
        time.sleep(0.002 + 0.0005 * len(images))
        out = []
        for im in images:
            rnd = random.Random(im.key if isinstance(im, StubImage) else "warmup")
            n = rnd.randint(0, 40)
            xyxy = [[rnd.uniform(0, 1800), rnd.uniform(0, 900), 0, 0] for _ in range(n)]
            for b in xyxy:
                b[2], b[3] = b[0] + 60, b[1] + 150
            confs = [rnd.uniform(0.05, 0.99) for _ in range(n)]
            clss = [rnd.randint(0, 2) for _ in range(n)]
            out.append(boxes_from_arrays(xyxy, confs, clss, self.names))
        return out

    def warmup_image(self):
        return None


def stub_decode(data: bytes):
    if not (data.startswith(b"\xff\xd8") or data.startswith(b"\x89PNG")):
        return None, 0, 0
    return StubImage(data), 1920, 1080


server.make_detector = StubDetector
server.decode_image = stub_decode

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(server.app, host="127.0.0.1", port=int(os.environ.get("PORT", "18101")), log_level="warning",
                access_log=False, timeout_keep_alive=120, backlog=2048)
