"""Identity, ORDER, timestamps, box floor and conf_threshold counting."""
import hashlib

import _util  # noqa: F401
from common import hw
from common.detect import (THRESHOLDS, answer_from_raw, boxes_from_arrays, canonical_class, count_answer,
                           model_class_names)


def test_identity():
    assert hw.TAG == "hw-7a-u59f6q" and hw.NONCE == "u59f6qdhnzm1"
    assert hw.SEED == int(hashlib.sha256(b"u59f6qdhnzm1").hexdigest()[:8], 16) == 1561149612


def test_order_deterministic():
    ids = [f"{k:08x}" for k in range(200)]
    o1 = hw.order_ids(ids)
    o2 = hw.order_ids(list(reversed(ids)))
    assert o1 == o2 and sorted(o1) == sorted(ids)
    want = sorted(ids, key=lambda i: hashlib.sha256(f"u59f6qdhnzm1:{i}".encode()).hexdigest())
    assert o1 == want
    assert hw.order_ids(ids, nonce="other") != o1
    # loadgen formula: user u, request j -> ORDER[(u + j) % len]
    assert [o1[(3 + j) % 200] for j in range(3)] == o1[3:6]


def test_iso_ms_roundtrip():
    ms = 1797950825635
    s = hw.iso_ms(ms)
    assert s.endswith("Z") and len(s) == 24 and s[19] == "."
    assert hw.parse_iso_ms(s) == ms
    assert hw.iso_ms(1797950825000).endswith(".000Z")
    assert hw.parse_iso_ms("2026-12-20T08:15:30.123Z") - hw.parse_iso_ms("2026-12-20T08:15:29.999Z") == 124


def test_conf_threshold_counting():
    boxes = [{"cls": "coca-cola", "conf": 0.2499, "xyxy": [0, 0, 1, 1]},
             {"cls": "coca-cola", "conf": 0.25, "xyxy": [0, 0, 1, 1]},
             {"cls": "fanta", "conf": 0.2501, "xyxy": [0, 0, 1, 1]},
             {"cls": "sprite", "conf": 0.15, "xyxy": [0, 0, 1, 1]},
             {"cls": "sprite", "conf": 0.9, "xyxy": [0, 0, 1, 1]}]
    assert count_answer(boxes, 0.25) == {"cola": 1, "fanta": 1, "sprite": 1}
    assert count_answer(boxes, 0.15) == {"cola": 2, "fanta": 1, "sprite": 2}
    assert count_answer(boxes, 0.90) == {"cola": 0, "fanta": 0, "sprite": 1}
    assert answer_from_raw({"boxes": boxes, "conf_threshold": 0.1}) == {"cola": 2, "fanta": 1, "sprite": 2}
    # every sweep threshold is exactly representable as 2 decimals
    assert [round(t, 2) for t in THRESHOLDS][:3] == [0.1, 0.15, 0.2] and len(THRESHOLDS) == 17


def test_raw_floor_and_names():
    names = {0: "coca-cola", 1: "fanta", 2: "sprite"}
    out = boxes_from_arrays([[1.04, 2, 3, 4]] * 4, [0.09996, 0.1, 0.0999, 0.5], [0, 1, 2, 2], names)
    assert [b["conf"] for b in out] == [0.5, 0.1, 0.1]           # 0.09996 rounds to 0.1 -> kept, 0.0999 dropped
    assert out[0]["cls"] == "sprite" and out[0]["xyxy"] == [1.0, 2.0, 3.0, 4.0]
    assert canonical_class("Coca-Cola") == "coca-cola" and canonical_class("cocacola") == "coca-cola"
    assert canonical_class("soda-bottles") is None
    m = model_class_names({0: "coca-cola", 1: "fanta", 2: "sprite"})
    assert m == names
    try:
        model_class_names({0: "bottle"})
        raise AssertionError("missing classes must raise")
    except ValueError:
        pass
