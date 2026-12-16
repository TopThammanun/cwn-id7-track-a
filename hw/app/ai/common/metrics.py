"""Quality metrics of problem 10 §6, computed with exact rational arithmetic.

status_agreement = images whose status(answer) == status(truth) / M * 100
wape_<cls>       = sum |answer - truth| / sum truth * 100   (per class, over all images)
wape_total       = sum |T_answer - T_truth| / sum T_truth * 100
All rounded to 1 decimal, half up. A null answer counts as a status mismatch and as 0 of every class.
"""
from collections import Counter
from fractions import Fraction
from math import floor

from .hw import ANSWER_KEYS
from .rules import status_of

ZERO = {k: 0 for k in ANSWER_KEYS}


def pct1(num: int, den: int):
    """num / den * 100 rounded to 1 decimal, half up; None when den == 0."""
    if den == 0:
        return None
    tenths = floor(Fraction(num * 1000, den) + Fraction(1, 2))
    return tenths / 10


def score(pairs) -> dict:
    """pairs = iterable of (answer or None, truth). Returns the metrics of §6 plus counts."""
    m = matches = 0
    abs_err = Counter()
    truth_sum = Counter()
    abs_err_t = truth_t = 0
    nulls = 0
    transitions = Counter()
    for answer, truth in pairs:
        m += 1
        st_truth = status_of(truth)
        if answer is None:
            nulls += 1
            pred = ZERO
            st_pred = None                      # always a mismatch
        else:
            pred = answer
            st_pred = status_of(answer)
        if st_pred is not None and st_pred == st_truth:
            matches += 1
        transitions[f"{st_truth}->{st_pred or 'NULL'}"] += 1
        for k in ANSWER_KEYS:
            abs_err[k] += abs(int(pred[k]) - int(truth[k]))
            truth_sum[k] += int(truth[k])
        t_pred = sum(int(pred[k]) for k in ANSWER_KEYS)
        t_true = sum(int(truth[k]) for k in ANSWER_KEYS)
        abs_err_t += abs(t_pred - t_true)
        truth_t += t_true
    out = {
        "n": m,
        "status_matches": matches,
        "status_agreement": pct1(matches, m),
    }
    for k in ANSWER_KEYS:
        out[f"wape_{k}"] = pct1(abs_err[k], truth_sum[k])
    out["wape_total"] = pct1(abs_err_t, truth_t)
    out["null_answers"] = nulls
    out["status_transitions"] = dict(sorted(transitions.items()))
    return out
