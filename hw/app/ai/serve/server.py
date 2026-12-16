"""CoolerCheck detect API: FastAPI + YOLO11s with single-thread micro-batching (one process = one GPU slot).

  POST /v1/detect  {"id", "filename", "image_b64"}  ->
       {"model", "raw": {"boxes": [{"cls", "conf", "xyxy"}], "conf_threshold", "imgsz"}, "width", "height",
        "infer_ms", "batch_size", "queue_ms"}
  GET  /health     -> {"status": "ok", "model", "gpu", ...}   (503 while loading; the port opens after warm-up)

Requests go into a queue; ONE worker thread owns the model. It takes the first waiting image plus every
image that arrives within MAX_WAIT_MS, up to MAX_BATCH, into one model call (MAX_BATCH=1 = no batching).
boxes = every box with conf >= 0.10 (4 decimals), xyxy in original-image pixels; the caller counts the
boxes with conf >= conf_threshold. The API key is checked by NGINX; set API_KEY to check it here too.

Environment: MODEL_PATH, MODEL_NAME (baseline|trained), CONF_THRESHOLD, IMGSZ, MAX_BATCH, MAX_WAIT_MS,
PORT, CUDA_VISIBLE_DEVICES, HW_GPU (index reported in /health), GPU_MEM_FRACTION, API_KEY (optional).
Run: uvicorn server:app --app-dir serve --host 127.0.0.1 --port $PORT --workers 1
"""
import asyncio
import base64
import binascii
import hmac
import json
import os
import queue
import sys
import threading
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common.detect import MAX_DET, NMS_IOU, PREDICT_CONF, boxes_from_result, model_class_names  # noqa: E402

MODEL_PATH = os.environ.get("MODEL_PATH", "best.pt")
MODEL_NAME = os.environ.get("MODEL_NAME") or ("baseline" if "baseline" in Path(MODEL_PATH).name else "trained")
CONF_THRESHOLD = round(float(os.environ.get("CONF_THRESHOLD", "nan")), 2)
IMGSZ = int(os.environ.get("IMGSZ", "960"))
MAX_BATCH = max(1, int(os.environ.get("MAX_BATCH", "1")))
MAX_WAIT_MS = float(os.environ.get("MAX_WAIT_MS", "0")) if MAX_BATCH > 1 else 0.0
PORT = int(os.environ.get("PORT", "0"))
GPU_INDEX = int(os.environ.get("HW_GPU") or (os.environ.get("CUDA_VISIBLE_DEVICES", "0").split(",")[0] or 0))
GPU_MEM_FRACTION = float(os.environ.get("GPU_MEM_FRACTION", "0") or 0)
API_KEY = os.environ.get("API_KEY", "")
MAX_BODY_BYTES = 32 * 1024 * 1024

if not 0.10 <= CONF_THRESHOLD <= 0.90:
    raise SystemExit(f"CONF_THRESHOLD must be 0.10..0.90, got {os.environ.get('CONF_THRESHOLD')!r}")


class YoloDetector:
    """Ultralytics model wrapper; only the worker thread calls it."""

    def __init__(self):
        import torch
        from ultralytics import YOLO

        self.device = "cuda:0" if torch.cuda.is_available() else "cpu"
        if self.device != "cpu" and 0 < GPU_MEM_FRACTION < 1:
            torch.cuda.set_per_process_memory_fraction(GPU_MEM_FRACTION, 0)
        self.model = YOLO(MODEL_PATH)
        self.model.to(self.device)
        self.names = model_class_names(self.model.names)

    def predict(self, images):
        results = self.model.predict(images, imgsz=IMGSZ, conf=PREDICT_CONF, iou=NMS_IOU, max_det=MAX_DET,
                                     device=self.device, verbose=False)
        return [boxes_from_result(r, self.names) for r in results]

    def warmup_image(self):
        import numpy as np
        return np.random.default_rng(0).integers(0, 255, (1080, 1920, 3), dtype=np.uint8)


def make_detector():
    return YoloDetector()


def decode_image(data: bytes):
    """bytes -> (image, width, height); image None when the bytes are not a readable image."""
    import cv2
    import numpy as np
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        return None, 0, 0
    return img, int(img.shape[1]), int(img.shape[0])


class Job:
    __slots__ = ("image", "loop", "future", "t_enqueue")

    def __init__(self, image, loop):
        self.image = image
        self.loop = loop
        self.future = loop.create_future()
        self.t_enqueue = time.perf_counter()


def _resolve(future, value, exc):
    if future.done():
        return
    if exc is not None:
        future.set_exception(exc)
    else:
        future.set_result(value)


class InferenceWorker(threading.Thread):
    def __init__(self):
        super().__init__(name="inference-worker", daemon=True)
        self.jobs = queue.Queue()
        self.ready = threading.Event()
        self.error = None
        self.detector = None
        self.warmup_ms = {}
        self.batches = 0
        self.images = 0

    def _load_and_warmup(self):
        self.detector = make_detector()
        dummy = self.detector.warmup_image()
        self.detector.predict([dummy])
        for n in range(1, MAX_BATCH + 1):          # every batch size this process can produce
            t0 = time.perf_counter()
            self.detector.predict([dummy] * n)
            self.warmup_ms[n] = round((time.perf_counter() - t0) * 1000, 1)

    def _take_batch(self):
        first = self.jobs.get()
        if first is None:
            return None
        batch = [first]
        if MAX_BATCH > 1:
            deadline = time.perf_counter() + MAX_WAIT_MS / 1000.0
            while len(batch) < MAX_BATCH:
                remaining = deadline - time.perf_counter()
                try:
                    job = self.jobs.get_nowait() if remaining <= 0 else self.jobs.get(timeout=remaining)
                except queue.Empty:
                    break
                if job is None:
                    self.jobs.put(None)
                    break
                batch.append(job)
        return batch

    def run(self):
        try:
            self._load_and_warmup()
        except Exception as exc:
            self.error = f"{type(exc).__name__}: {exc}"
            self.ready.set()
            return
        self.ready.set()
        while True:
            batch = self._take_batch()
            if batch is None:
                return
            t0 = time.perf_counter()
            try:
                boxes = self.detector.predict([j.image for j in batch])
                infer_ms = round((time.perf_counter() - t0) * 1000, 1)
                self.batches += 1
                self.images += len(batch)
                for job, bx in zip(batch, boxes):
                    out = {"boxes": bx, "infer_ms": infer_ms, "batch_size": len(batch),
                           "queue_ms": round((t0 - job.t_enqueue) * 1000, 1)}
                    job.loop.call_soon_threadsafe(_resolve, job.future, out, None)
            except Exception as exc:
                for job in batch:
                    job.loop.call_soon_threadsafe(_resolve, job.future, None, exc)


worker = InferenceWorker()


@asynccontextmanager
async def lifespan(_app):
    worker.start()
    await asyncio.to_thread(worker.ready.wait)     # uvicorn binds the port only after this returns
    if worker.error:
        raise RuntimeError(f"model startup failed: {worker.error}")
    yield
    worker.jobs.put(None)


app = FastAPI(title="CoolerCheck detect", lifespan=lifespan)


def _err(status: int, detail: str):
    return JSONResponse({"detail": detail}, status_code=status)


@app.get("/health")
async def health():
    ok = worker.ready.is_set() and worker.error is None and worker.is_alive()
    body = {"status": "ok" if ok else "loading", "model": MODEL_NAME, "gpu": GPU_INDEX, "port": PORT,
            "conf_threshold": CONF_THRESHOLD, "imgsz": IMGSZ, "max_batch": MAX_BATCH, "max_wait_ms": MAX_WAIT_MS,
            "queue_len": worker.jobs.qsize(), "batches": worker.batches, "images": worker.images,
            "model_path": Path(MODEL_PATH).name}
    return JSONResponse(body, status_code=200 if ok else 503)


@app.post("/v1/detect")
async def detect(request: Request):
    if API_KEY:
        scheme, _, token = request.headers.get("authorization", "").partition(" ")
        if scheme.lower() != "bearer" or not hmac.compare_digest(token.strip().encode(), API_KEY.encode()):
            return _err(401, "missing or invalid API key")
    body = await request.body()
    if len(body) > MAX_BODY_BYTES:
        return _err(413, "body too large")
    try:
        payload = json.loads(body)
        data = base64.b64decode(payload["image_b64"], validate=False)
    except (ValueError, KeyError, TypeError, binascii.Error) as exc:
        return _err(400, f"bad request body: {type(exc).__name__}")
    if not data:
        return _err(400, "empty image")
    image, width, height = await asyncio.to_thread(decode_image, data)
    if image is None:
        return _err(400, "image_b64 is not a readable JPG/PNG")
    job = Job(image, asyncio.get_running_loop())
    worker.jobs.put(job)
    try:
        out = await job.future
    except Exception as exc:
        return _err(500, f"inference failed: {type(exc).__name__}")
    return {
        "model": MODEL_NAME,
        "raw": {"boxes": out["boxes"], "conf_threshold": CONF_THRESHOLD, "imgsz": IMGSZ},
        "width": width,
        "height": height,
        "infer_ms": out["infer_ms"],
        "batch_size": out["batch_size"],
        "queue_ms": out["queue_ms"],
    }
