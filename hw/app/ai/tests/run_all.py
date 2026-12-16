#!/usr/bin/env python3
"""Run every tests/test_*.py without pytest:  python tests/run_all.py [--fast]   (--fast skips the rehearsal)."""
import importlib
import sys
import time
import traceback
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))


def main():
    fast = "--fast" in sys.argv
    passed = failed = 0
    for f in sorted(HERE.glob("test_*.py")):
        if fast and f.stem == "test_rehearsal":
            continue
        mod = importlib.import_module(f.stem)
        for name in sorted(n for n in dir(mod) if n.startswith("test_") and callable(getattr(mod, n))):
            t0 = time.time()
            try:
                getattr(mod, name)()
                passed += 1
                print(f"PASS {f.stem}.{name} ({time.time() - t0:.1f}s)")
            except Exception:
                failed += 1
                print(f"FAIL {f.stem}.{name}")
                traceback.print_exc()
    print(f"\n{passed} passed, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
