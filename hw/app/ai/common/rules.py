"""Status rules R1-R4 + G7 of problem 10 (CoolerCheck).

T = cola + fanta + sprite, N = min(cola, fanta, sprite)
  R1  T >= 20 -> OK · 10 <= T <= 19 -> WARN · T < 10 -> ALERT
  R2  N = 0 -> ALERT
  R3  N = 1 or 2 -> at least WARN
  R4  T = 0 or T > 45 -> INVALID
  G7  INVALID > ALERT > WARN > OK
"""

OK, WARN, ALERT, INVALID = "OK", "WARN", "ALERT", "INVALID"
_RANK = {OK: 0, WARN: 1, ALERT: 2, INVALID: 3}


def status(cola: int, fanta: int, sprite: int) -> str:
    cola, fanta, sprite = int(cola), int(fanta), int(sprite)
    t = cola + fanta + sprite
    n = min(cola, fanta, sprite)
    found = []
    if t == 0 or t > 45:                     # R4
        found.append(INVALID)
    if t >= 20:                              # R1
        found.append(OK)
    elif t >= 10:
        found.append(WARN)
    else:
        found.append(ALERT)
    if n == 0:                               # R2
        found.append(ALERT)
    elif n <= 2:                             # R3
        found.append(WARN)
    return max(found, key=_RANK.__getitem__)  # G7


def status_of(counts) -> str:
    """counts = {"cola", "fanta", "sprite"}; None (failed answer) -> None."""
    if counts is None:
        return None
    return status(counts["cola"], counts["fanta"], counts["sprite"])
