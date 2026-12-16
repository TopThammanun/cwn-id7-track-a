"""Problem 10 §6 metrics: the worked example, null answers, rounding."""
import _util  # noqa: F401
from common.metrics import pct1, score


def c(a, f, s):
    return {"cola": a, "fanta": f, "sprite": s}


def test_worked_example():
    pairs = [(c(8, 6, 5), c(8, 6, 6)), (c(12, 11, 0), c(12, 12, 0)), (c(3, 3, 4), c(3, 3, 3)),
             (c(10, 9, 8), c(10, 9, 8))]
    s = score(pairs)
    assert s["n"] == 4 and s["status_matches"] == 2
    assert s["status_agreement"] == 50.0
    assert s["wape_sprite"] == 11.8
    assert s["wape_total"] == 3.8
    assert s["wape_cola"] == 0.0
    assert s["wape_fanta"] == 3.3                 # 1 / (6 + 12 + 3 + 9) * 100


def test_null_answer_is_mismatch_and_zero():
    # truth T=0 would give INVALID == INVALID if null were counted as zeros; it must still be a mismatch
    s = score([(None, c(0, 0, 0)), (None, c(5, 5, 5))])
    assert s["status_matches"] == 0 and s["status_agreement"] == 0.0
    assert s["wape_cola"] == 100.0 and s["wape_total"] == 100.0
    assert s["null_answers"] == 2


def test_half_up_rounding():
    assert pct1(1, 8) == 12.5          # 12.5 exactly
    assert pct1(1, 400) == 0.3         # 0.25 -> 0.3 (half up, not banker's)
    assert pct1(3, 80) == 3.8          # 3.75 -> 3.8
    assert pct1(0, 0) is None
    assert pct1(161, 200) == 80.5


def test_wape_undefined_when_no_truth():
    s = score([(c(1, 0, 0), c(0, 0, 0))])
    assert s["wape_cola"] is None and s["wape_total"] is None
