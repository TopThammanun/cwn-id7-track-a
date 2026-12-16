"""Identity, paths, ORDER, timestamps and file helpers shared by every GPU-side script.

All paths hang off HW_ROOT (default ~/hw, i.e. /root/hw on the rented box). Tests point HW_ROOT
at a temporary folder.
"""
import csv
import hashlib
import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path

TAG = "hw-7a-u59f6q"
NONCE = "u59f6qdhnzm1"
EXAMINEE = "7a"
SEED = int(hashlib.sha256(NONCE.encode()).hexdigest()[:8], 16)
assert SEED == 1561149612, SEED

# class names of the dataset (data.yaml) -> keys of `answer`
CLASSES = ("coca-cola", "fanta", "sprite")
ANSWER_KEYS = ("cola", "fanta", "sprite")
CLS_TO_KEY = dict(zip(CLASSES, ANSWER_KEYS))

NGINX_URL = "http://127.0.0.1:8080"
SLO_P95_MS = 1000
LOAD_LEVELS = (1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256)

AI_DIR = Path(__file__).resolve().parents[1]


def hw_root() -> Path:
    return Path(os.environ.get("HW_ROOT") or (Path.home() / "hw")).expanduser()


def results_dir() -> Path:
    return hw_root() / "results"


def train_dir() -> Path:
    return results_dir() / "train"


def weights_dir() -> Path:
    return train_dir() / "weights"


def quality_dir() -> Path:
    return results_dir() / "quality"


def serving_dir() -> Path:
    return results_dir() / "serving"


def data_root() -> Path:
    """Dataset lives OUTSIDE results/ (the recorder hashes everything under results/)."""
    return hw_root() / "data"


def work_dataset_dir() -> Path:
    return data_root() / "coolercheck"


def hidden_dir() -> Path:
    return hw_root() / "hidden_eval"


def run_dir() -> Path:
    """Scratch: Ultralytics runs, server logs, pid files, api key copy."""
    return hw_root() / "run"


# ---------------------------------------------------------------- ORDER
def order_ids(ids, nonce: str = NONCE):
    return sorted(ids, key=lambda i: hashlib.sha256(f"{nonce}:{i}".encode()).hexdigest())


def read_manifest(path):
    """manifest.csv -> list of (id, sha256) in file order."""
    with open(path, newline="", encoding="utf-8") as fh:
        return [(row["id"].strip(), row["sha256"].strip().lower()) for row in csv.DictReader(fh)]


def find_item_file(folder: Path, item_id: str) -> Path:
    for ext in (".jpg", ".jpeg", ".png", ".JPG", ".JPEG", ".PNG"):
        p = folder / f"{item_id}{ext}"
        if p.is_file():
            return p
    hits = sorted(q for q in folder.glob(f"{item_id}.*") if q.suffix.lower() != ".csv")
    if not hits:
        raise FileNotFoundError(f"no input file for id {item_id!r} in {folder}")
    return hits[0]


def hidden_items(folder: Path = None):
    """[(id, path)] of the hidden eval set in ORDER."""
    folder = Path(folder or hidden_dir())
    ids = [i for i, _ in read_manifest(folder / "manifest.csv")]
    return [(i, find_item_file(folder, i)) for i in order_ids(ids)]


# ---------------------------------------------------------------- time
def now_ms() -> int:
    return int(time.time() * 1000)


def iso_ms(ms: int) -> str:
    """Integer epoch milliseconds -> '2026-12-20T08:15:30.123Z' (exact, no float rounding)."""
    ms = int(ms)
    sec, rem = divmod(ms, 1000)
    return datetime.fromtimestamp(sec, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%S") + f".{rem:03d}Z"


def utc_now_iso() -> str:
    return iso_ms(now_ms())


def parse_iso_ms(s: str) -> int:
    """'2026-12-20T08:15:30.123Z' -> epoch milliseconds (int)."""
    s = s.strip()
    if s.endswith("Z"):
        s = s[:-1]
    main, _, frac = s.partition(".")
    dt = datetime.strptime(main, "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc)
    frac = (frac + "000")[:3] if frac else "000"
    return int(dt.timestamp()) * 1000 + int(frac)


# ---------------------------------------------------------------- hashing / files
def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path, chunk: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while True:
            b = fh.read(chunk)
            if not b:
                break
            h.update(b)
    return h.hexdigest()


def file_entry(path, name: str = None) -> dict:
    p = Path(path)
    return {"name": name or p.name, "sha256": sha256_file(p), "bytes": p.stat().st_size}


def write_json(path, obj) -> None:
    """Write JSON atomically (tmp + rename) so a reader never sees half a file."""
    p = Path(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(p.name + ".tmp")
    tmp.write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    os.replace(tmp, p)


def read_json(path, default=None):
    p = Path(path)
    if not p.exists():
        return default
    return json.loads(p.read_text(encoding="utf-8"))


def iter_jsonl(path):
    p = Path(path)
    if not p.exists():
        return
    with open(p, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if line:
                yield json.loads(line)


def dumps_line(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(", ", ": ")) + "\n"


# ---------------------------------------------------------------- config / secrets
def load_train_config() -> dict:
    cfg = read_json(train_dir() / "train-config.json")
    if cfg is None:
        raise SystemExit(f"missing {train_dir() / 'train-config.json'} (run train/train.py first)")
    return cfg


def api_key() -> str:
    """AI_API_KEY from the environment, else the copy cluster.sh apikey wrote (chmod 600)."""
    key = os.environ.get("AI_API_KEY", "").strip()
    if not key:
        f = run_dir() / "api_key"
        if f.exists():
            key = f.read_text(encoding="utf-8").strip()
    if not key:
        raise SystemExit("AI_API_KEY is not set (export it, or run: bash serve/cluster.sh apikey)")
    return key


def split_url(url: str):
    """'http://127.0.0.1:8080' -> ('127.0.0.1', 8080)."""
    rest = url.split("://", 1)[-1].rstrip("/")
    host, _, port = rest.partition(":")
    return host, int(port or 80)
