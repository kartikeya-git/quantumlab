"""Small shared helpers."""
import math

import numpy as np

TWOPI = 2 * math.pi
MAX_NODES = 500
MAX_GRID = 1 << 16
FREE_END = 1.2  # how far an unobstructed beam is drawn, m

def erf(x):  # Abramowitz & Stegun 7.1.26, |error| < 1.5e-7
    t = 1 / (1 + 0.3275911 * np.abs(x))
    y = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * np.exp(-np.minimum(x * x, 700))
    return np.sign(x) * y


def partitions(s):
    if len(s) == 1:
        yield [s]
        return
    first, rest = s[0], s[1:]
    for p in partitions(rest):
        yield [(first,)] + p
        for i in range(len(p)):
            yield p[:i] + [(first,) + p[i]] + p[i + 1:]


def shift(v, s):
    """Delay a (time, modes) array by s samples, filling with zeros."""
    out = np.zeros_like(v)
    if s >= 0:
        out[s:] = v[: len(v) - s]
    else:
        out[:s] = v[-s:]
    return out
