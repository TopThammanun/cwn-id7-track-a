"""Test helpers: import path, temporary HW_ROOT, synthetic images/rows (no third-party packages)."""
import os
import sys
import tempfile
from pathlib import Path

AI_DIR = Path(__file__).resolve().parents[1]
if str(AI_DIR) not in sys.path:
    sys.path.insert(0, str(AI_DIR))


class TempHW:
    """with TempHW() as root: ...   sets HW_ROOT to a fresh folder and restores it afterwards."""

    def __enter__(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="hw_test_")
        self.root = Path(self._tmp.name)
        self._old = os.environ.get("HW_ROOT")
        os.environ["HW_ROOT"] = str(self.root)
        return self.root

    def __exit__(self, *exc):
        if self._old is None:
            os.environ.pop("HW_ROOT", None)
        else:
            os.environ["HW_ROOT"] = self._old
        try:
            self._tmp.cleanup()
        except OSError:
            pass


def fake_jpeg(seed: int, size: int = 2048) -> bytes:
    """Bytes that start like a JPEG; content is irrelevant for the fake server."""
    import random
    rnd = random.Random(seed)
    return b"\xff\xd8\xff\xe0" + bytes(rnd.getrandbits(8) for _ in range(size)) + b"\xff\xd9"


def make_hidden(folder: Path, n: int = 12):
    import hashlib
    folder.mkdir(parents=True, exist_ok=True)
    lines = ["id,sha256"]
    ids = []
    for k in range(n):
        item_id = hashlib.sha256(f"item{k}".encode()).hexdigest()[:8]
        data = fake_jpeg(100000 + k)
        (folder / f"{item_id}.jpg").write_bytes(data)
        lines.append(f"{item_id},{hashlib.sha256(data).hexdigest()}")
        ids.append(item_id)
    (folder / "manifest.csv").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return ids
