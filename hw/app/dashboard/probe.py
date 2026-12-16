#!/usr/bin/env python3
"""Live Training Dashboard probe.

Runs on the rented GPU box (server.mjs pipes this file into `ssh ... python3 -`) or
locally against a fake box directory in demo mode (`--home demo-box --fake-gpu --fake-sha`).
Prints one JSON object per line: kind "fast" (phase, evidence sha, nvidia-smi) and
kind "slow" (train-log / val-log curves, eval progress). Read-only: it never writes a file.
"""
import argparse
import csv
import datetime as dt
import hashlib
import io
import json
import math
import os
import subprocess
import sys
import time

SMI_PATHS = ("/usr/bin/nvidia-smi", "/usr/local/nvidia/bin/nvidia-smi", "/usr/local/bin/nvidia-smi")
SMI_QUERY = "index,uuid,name,utilization.gpu,memory.used,memory.total,power.draw,temperature.gpu"
MANIFEST_CANDIDATES = ("hw/results/quality/manifest.csv", "hidden_eval/manifest.csv",
                       "hw/hidden_eval/manifest.csv", "hw/data/hidden_eval/manifest.csv")
EVAL_FILES = (("val", "hw/results/train/val_predictions.jsonl"),
              ("baseline", "hw/results/quality/baseline_predictions.jsonl"),
              ("trained", "hw/results/quality/predictions.jsonl"))
VAST_START = "evidence/evidence/live/vast_instance_start.json"
VAST_KEEP = ("id", "label", "num_gpus", "gpu_name", "dph_total", "start_date", "actual_status")
MAX_POINTS = 300
TAIL_LINES = 5


def num(v):
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


def parse_iso(s):
    try:
        return dt.datetime.strptime(s[:23], "%Y-%m-%dT%H:%M:%S.%f").replace(tzinfo=dt.timezone.utc).timestamp()
    except (TypeError, ValueError):
        try:
            return dt.datetime.strptime(s[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=dt.timezone.utc).timestamp()
        except (TypeError, ValueError):
            return None


class Tail:
    """Reads only the bytes appended since the last call; resets when the file shrinks."""

    def __init__(self, path):
        self.path = path
        self.off = 0
        self.buf = b""

    def new_lines(self):
        try:
            size = os.path.getsize(self.path)
        except OSError:
            if self.off:
                self.off, self.buf = 0, b""
                return None, True
            return None, False
        reset = size < self.off
        if reset:
            self.off, self.buf = 0, b""
        if size == self.off:
            return [], reset
        with open(self.path, "rb") as f:
            f.seek(self.off)
            data = f.read(size - self.off)
        self.off += len(data)
        parts = (self.buf + data).split(b"\n")
        self.buf = parts.pop()
        return [p.decode("utf-8", "replace").rstrip("\r") for p in parts if p.strip()], reset


class CsvLog:
    def __init__(self, path):
        self.tail = Tail(path)
        self.header = None
        self.rows = []
        self.raw_tail = []
        self.exists = False

    def update(self):
        lines, reset = self.tail.new_lines()
        if reset:
            self.header, self.rows, self.raw_tail = None, [], []
        if lines is None:
            self.exists = False
            return
        self.exists = True
        for line in lines:
            cells = next(csv.reader(io.StringIO(line)))
            if self.header is None:
                if "step" in cells or "epoch" in cells:
                    self.header = [c.strip() for c in cells]
                    continue
                self.header = ["tag", "ts_utc", "step", "epoch", "train_loss", "lr", "gpu_mem_mb"]
            self.rows.append(dict(zip(self.header, cells)))
            self.raw_tail.append(line)
        self.raw_tail = self.raw_tail[-TAIL_LINES:]


def downsample(rows, xkey, ykey):
    pts = [(num(r.get(xkey)), num(r.get(ykey))) for r in rows]
    pts = [(x, y) for x, y in pts if x is not None and y is not None]
    if not pts:
        return {"x": [], "mean": [], "min": [], "max": [], "bucket": 1}
    b = max(1, math.ceil(len(pts) / MAX_POINTS))
    out = {"x": [], "mean": [], "min": [], "max": [], "bucket": b}
    for i in range(0, len(pts), b):
        chunk = pts[i:i + b]
        ys = [p[1] for p in chunk]
        out["x"].append(chunk[-1][0])
        out["mean"].append(round(sum(ys) / len(ys), 6))
        out["min"].append(round(min(ys), 6))
        out["max"].append(round(max(ys), 6))
    return out


class EvalFile:
    def __init__(self, path):
        self.path = path
        self.tail = Tail(path)
        self.reset()

    def reset(self):
        self.lines = 0
        self.bad = 0
        self.latest_ok = {}
        self.upstream = {}
        self.recv = []
        self.models = {}

    def update(self):
        lines, reset = self.tail.new_lines()
        if reset:
            self.reset()
        if lines is None:
            return
        for line in lines:
            self.lines += 1
            try:
                r = json.loads(line)
            except ValueError:
                self.bad += 1
                continue
            ok = r.get("status") == 200 and r.get("error") in (None, "") and r.get("answer") is not None
            self.latest_ok[str(r.get("id"))] = ok
            m = str(r.get("model") or "?")
            self.models[m] = self.models.get(m, 0) + 1
            if ok:
                up = str(r.get("x_upstream") or "-")
                self.upstream[up] = self.upstream.get(up, 0) + 1
            t = parse_iso(r.get("t_recv") or "")
            if t:
                self.recv.append(t)
        self.recv = self.recv[-2000:]

    def summary(self, now):
        if not os.path.exists(self.path) and not self.lines:
            return None
        answered = len(self.latest_ok)
        errors = sum(1 for v in self.latest_ok.values() if not v)
        last = max(self.recv) if self.recv else None
        per_min = sum(1 for t in self.recv if now - 60 <= t <= now + 5)
        return {"lines": self.lines, "answered": answered, "errors": errors, "bad_json": self.bad,
                "by_upstream": dict(sorted(self.upstream.items())), "models": self.models,
                "last_recv": last, "per_min": per_min}


def find_smi():
    for p in SMI_PATHS:
        if os.path.isfile(p):
            return p
    return "nvidia-smi"


def read_gpus(smi):
    try:
        out = subprocess.run([smi, "--query-gpu=" + SMI_QUERY, "--format=csv,noheader,nounits"],
                             capture_output=True, text=True, timeout=10)
    except Exception as e:  # noqa: BLE001
        return [], "nvidia-smi: %s" % e
    gpus = []
    for line in out.stdout.strip().splitlines():
        p = [x.strip() for x in line.split(",")]
        if len(p) < 8:
            continue
        gpus.append({"index": int(p[0]), "uuid": p[1], "name": p[2], "util": num(p[3]),
                     "mem_used": num(p[4]), "mem_total": num(p[5]), "power": num(p[6]), "temp": num(p[7])})
    return gpus, (None if gpus else ("nvidia-smi: " + (out.stderr.strip()[:200] or "no GPU")))


def fake_gpus(phase, now):
    busy = {"train": (93, 90), "eval": (62, 58), "serve": (20, 18), "load": (85, 83), "failover": (70, 10)}
    base = busy.get(phase, (1, 0))
    gpus = []
    for i in range(2):
        wobble = 6 * math.sin(now / (7.0 + i * 3)) + 3 * math.sin(now / 2.3 + i)
        util = max(0, min(100, round(base[i] + (wobble if base[i] > 5 else 0))))
        used = 18240 + i * 512 + round(40 * math.sin(now / 5)) if base[i] > 5 else 3
        gpus.append({"index": i, "uuid": "GPU-demo%04d-0000-0000-0000-00000000000%d" % (i, i),
                     "name": "NVIDIA GeForce RTX 4090", "util": util, "mem_used": used,
                     "mem_total": 24564, "power": round(60 + 3.6 * util, 1), "temp": round(38 + util * 0.3)})
    return gpus, None


def instance_id():
    keys = ("CONTAINER_ID", "VAST_CONTAINERLABEL")
    for k in keys:
        if os.environ.get(k):
            return os.environ[k].replace("C.", "")
    for path, sep in (("/proc/1/environ", "\0"), ("/etc/environment", "\n")):
        try:
            with open(path, "rb") as f:
                items = f.read().decode("utf-8", "replace").split(sep)
        except OSError:
            continue
        for item in items:
            k, _, v = item.strip().partition("=")
            if k in keys and v:
                return v.strip().strip('"').replace("C.", "")
    return None


class Probe:
    def __init__(self, a):
        self.a = a
        self.home = os.path.abspath(os.path.expanduser(a.home))
        self.smi = find_smi()
        self.inst = a.instance_id or (None if a.fake_gpu else instance_id())
        self.train = CsvLog(self.p("hw/results/train/train-log.csv"))
        self.val = CsvLog(self.p("hw/results/train/val-log.csv"))
        self.evals = {k: EvalFile(self.p(rel)) for k, rel in EVAL_FILES}
        self.manifest = None

    def p(self, rel):
        return os.path.join(self.home, *rel.split("/"))

    def phase(self):
        try:
            with open(self.p("hw/PHASE")) as f:
                return f.read().strip() or "unknown"
        except OSError:
            return "unknown"

    def sha(self):
        if self.a.fake_sha:
            return hashlib.sha1(str(int(time.time() // 600)).encode()).hexdigest()[:7]
        try:
            r = subprocess.run(["git", "-C", self.p("evidence"), "rev-parse", "--short", "HEAD"],
                               capture_output=True, text=True, timeout=10)
            return r.stdout.strip() or None
        except Exception:  # noqa: BLE001
            return None

    def fast(self):
        now = time.time()
        phase = self.phase()
        gpus, err = fake_gpus(phase, now) if self.a.fake_gpu else read_gpus(self.smi)
        return {"k": "fast", "t": now, "phase": phase, "sha": self.sha(), "instance_id": self.inst,
                "gpus": gpus, "gpu_err": err}

    def manifest_total(self):
        paths = [os.path.expanduser(self.a.manifest)] if self.a.manifest else [self.p(c) for c in MANIFEST_CANDIDATES]
        for path in paths:
            try:
                with open(path, "r", encoding="utf-8", errors="replace") as f:
                    lines = [ln for ln in f.read().splitlines() if ln.strip()]
            except OSError:
                continue
            n = len(lines) - (1 if lines and lines[0].lower().startswith("id") else 0)
            return {"total": n, "path": os.path.relpath(path, self.home).replace(os.sep, "/")}
        return {"total": None, "path": None}

    def vast_start(self):
        """Only whitelisted, non-secret fields of vast_instance_start.json (label, GPUs, $/hr, start)."""
        try:
            with open(self.p(VAST_START), "r", encoding="utf-8") as f:
                j = json.load(f)
        except (OSError, ValueError):
            return None
        if isinstance(j, dict) and isinstance(j.get("instances"), (dict, list)):
            j = j["instances"]
        if isinstance(j, list):
            j = j[0] if j else None
        if not isinstance(j, dict):
            return None
        return {k: j.get(k) for k in VAST_KEEP}

    def slow(self):
        now = time.time()
        self.train.update()
        self.val.update()
        for e in self.evals.values():
            e.update()
        rows = self.train.rows
        last = rows[-1] if rows else None
        val_rows = [{"epoch": num(r.get("epoch")), "step": num(r.get("step")), "val_loss": num(r.get("val_loss")),
                     "val_metric": num(r.get("val_metric")), "ts_utc": r.get("ts_utc")} for r in self.val.rows]
        return {"k": "slow", "t": now, "vast_start": self.vast_start(),
                "train": {"exists": self.train.exists, "rows": len(rows), "last": last,
                          "first_ts": rows[0].get("ts_utc") if rows else None,
                          "loss": downsample(rows, "step", "train_loss"), "tail": self.train.raw_tail},
                "val": {"exists": self.val.exists, "rows": val_rows[-200:]},
                "eval": {"manifest": self.manifest_total(),
                         "files": {k: e.summary(now) for k, e in self.evals.items()}}}


def emit(obj):
    sys.stdout.write(json.dumps(obj, separators=(",", ":")) + "\n")
    sys.stdout.flush()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--home", default="~", help="box home directory (fake box dir in demo mode)")
    ap.add_argument("--gpu-interval", type=float, default=3.0)
    ap.add_argument("--log-interval", type=float, default=10.0)
    ap.add_argument("--once", action="store_true")
    ap.add_argument("--max-hours", type=float, default=12.0)
    ap.add_argument("--manifest", default="")
    ap.add_argument("--instance-id", default="")
    ap.add_argument("--fake-gpu", action="store_true")
    ap.add_argument("--fake-sha", action="store_true")
    a = ap.parse_args()
    pr = Probe(a)
    if a.once:
        emit(pr.fast())
        emit(pr.slow())
        return
    stop = time.time() + a.max_hours * 3600
    next_fast = next_slow = 0.0
    while time.time() < stop:
        now = time.time()
        if now >= next_fast:
            next_fast = now + a.gpu_interval
            emit(pr.fast())
        if now >= next_slow:
            next_slow = now + a.log_interval
            emit(pr.slow())
        time.sleep(0.2)


if __name__ == "__main__":
    try:
        main()
    except (BrokenPipeError, KeyboardInterrupt):
        pass
