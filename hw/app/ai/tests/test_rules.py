"""R1-R4 + G7: every row of the boundary table and every minimum test case of problem 10 §5 and §9."""
import re

import _util  # noqa: F401
from common.rules import status

BOUNDARY_TABLE = [
    # R1 T = 20
    ("a7_f6_s6", "WARN"), ("a8_f6_s6", "OK"), ("a9_f6_s6", "OK"),
    # R1 T = 10
    ("a3_f3_s3", "ALERT"), ("a4_f3_s3", "WARN"), ("a5_f3_s3", "WARN"),
    # R2 N = 1
    ("a12_f12_s0", "ALERT"), ("a12_f12_s1", "WARN"), ("a12_f12_s2", "WARN"),
    # R3 N = 3
    ("a12_f12_s2", "WARN"), ("a12_f12_s3", "OK"), ("a12_f12_s4", "OK"),
    # R4 T = 45
    ("a20_f18_s6", "OK"), ("a20_f19_s6", "OK"), ("a20_f20_s6", "INVALID"),
    # R4 T = 1
    ("a0_f0_s0", "INVALID"), ("a1_f0_s0", "ALERT"), ("a1_f1_s0", "ALERT"),
]

PRIORITY = [("a0_f0_s0", "INVALID"), ("a30_f15_s1", "INVALID"), ("a3_f3_s3", "ALERT")]


def counts(name):
    a, f, s = map(int, re.fullmatch(r"a(\d+)_f(\d+)_s(\d+)", name).groups())
    return a, f, s


def test_boundary_table():
    for name, want in BOUNDARY_TABLE:
        assert status(*counts(name)) == want, (name, status(*counts(name)), want)


def test_priority_g7():
    for name, want in PRIORITY:
        assert status(*counts(name)) == want, name


def test_minimum_cases_section9():
    # TC-R1-1..6: T = 9 10 11 19 20 21
    for name, want in zip(["a3_f3_s3", "a4_f3_s3", "a5_f3_s3", "a7_f6_s6", "a8_f6_s6", "a9_f6_s6"],
                          ["ALERT", "WARN", "WARN", "WARN", "OK", "OK"]):
        assert status(*counts(name)) == want, name
    assert status(12, 12, 0) == "ALERT"                                   # TC-R2-1
    for n, want in zip([1, 2, 3, 4], ["WARN", "WARN", "OK", "OK"]):        # TC-R3-1..4
        assert status(12, 12, n) == want, n
    for name, want in zip(["a0_f0_s0", "a1_f0_s0", "a1_f1_s0", "a20_f18_s6", "a20_f19_s6", "a20_f20_s6"],
                          ["INVALID", "ALERT", "ALERT", "OK", "OK", "INVALID"]):   # TC-R4-1..6
        assert status(*counts(name)) == want, name
    assert status(8, 8, 8) == "OK"                                        # TC-MOCK-1 default a8_f8_s8


def test_exhaustive_against_spec():
    rank = {"OK": 0, "WARN": 1, "ALERT": 2, "INVALID": 3}
    for a in range(0, 50):
        for f in range(0, 50):
            for s in (0, 1, 2, 3, 4, 10, 30):
                t, n = a + f + s, min(a, f, s)
                want = "OK" if t >= 20 else "WARN" if t >= 10 else "ALERT"
                if n == 0:
                    want = max(want, "ALERT", key=rank.get)
                elif n <= 2:
                    want = max(want, "WARN", key=rank.get)
                if t == 0 or t > 45:
                    want = "INVALID"
                assert status(a, f, s) == want, (a, f, s)
