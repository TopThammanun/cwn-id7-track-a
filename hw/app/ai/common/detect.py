"""Box post-processing and answer counting shared by the server, threshold selection and eval.

The server, select_threshold.py and every caller must agree bit for bit:
  raw.boxes  = every box whose conf, rounded to 4 decimals, is >= 0.10
  answer[k]  = number of boxes of class k with rounded conf >= conf_threshold
Comparisons are done in integer units of 1e-4 so 0.15 vs 0.1500 can never differ by float noise.
"""
from .hw import ANSWER_KEYS, CLASSES, CLS_TO_KEY

RAW_CONF_FLOOR = 0.10
PREDICT_CONF = 0.09       # NMS pre-filter just below the floor; the floor is applied on the rounded conf
NMS_IOU = 0.7
MAX_DET = 300
THRESHOLDS = tuple(t / 100 for t in range(10, 91, 5))    # 0.10 ... 0.90 step 0.05

_ALIASES = {
    "coca-cola": "coca-cola", "coca cola": "coca-cola", "cocacola": "coca-cola", "coca_cola": "coca-cola",
    "coke": "coca-cola", "cola": "coca-cola",
    "fanta": "fanta",
    "sprite": "sprite",
}


def canonical_class(name):
    """Dataset/model class name -> 'coca-cola' | 'fanta' | 'sprite' | None (resolved by name, not by id)."""
    if name is None:
        return None
    key = str(name).strip().lower().replace("_", "-")
    return _ALIASES.get(key) or _ALIASES.get(key.replace("-", " "))


def conf_units(x) -> int:
    return int(round(float(x) * 10000))


def boxes_from_arrays(xyxy, confs, clss, names) -> list:
    """Model outputs (original-image pixels) -> raw.boxes, sorted by conf (high first)."""
    floor_u = conf_units(RAW_CONF_FLOOR)
    out = []
    for b, p, c in zip(xyxy, confs, clss):
        cls = canonical_class(names.get(int(c)) if isinstance(names, dict) else names[int(c)])
        if cls is None:
            continue
        conf = round(float(p), 4)
        if conf_units(conf) < floor_u:
            continue
        out.append({"cls": cls, "conf": conf, "xyxy": [round(float(v), 1) for v in b]})
    out.sort(key=lambda d: -d["conf"])
    return out


def boxes_from_result(result, names) -> list:
    """One Ultralytics Results object -> raw.boxes."""
    b = result.boxes
    if b is None or len(b) == 0:
        return []
    return boxes_from_arrays(b.xyxy.cpu().numpy().tolist(), b.conf.cpu().numpy().tolist(),
                             b.cls.cpu().numpy().astype(int).tolist(), names)


def count_answer(boxes, conf_threshold) -> dict:
    thr = conf_units(conf_threshold)
    out = {k: 0 for k in ANSWER_KEYS}
    for box in boxes:
        key = CLS_TO_KEY.get(box.get("cls"))
        if key is not None and conf_units(box["conf"]) >= thr:
            out[key] += 1
    return out


def answer_from_raw(raw) -> dict:
    """Recompute `answer` from a raw object exactly the way the checker does (K9)."""
    return count_answer(raw["boxes"], raw["conf_threshold"])


def model_class_names(names) -> dict:
    """Ultralytics model.names -> {id: canonical name} for the 3 known classes; raises if one is missing."""
    items = list(names.items() if isinstance(names, dict) else enumerate(names))
    out = {int(i): canonical_class(n) for i, n in items}
    missing = [c for c in CLASSES if c not in out.values()]
    if missing:
        raise ValueError(f"model classes {dict(items)} miss {missing}")
    return out
