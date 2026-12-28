"""Every built-in experiment must give the results saved before the engine was changed.

Re-save (only when a change in the physics is intended): python tests/test_reference.py
"""
import copy
import gzip
import json
import math
import os
import sys

import pytest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import engine
from presets import PRESETS

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "reference.json.gz")


def plain(o):
    """NumPy numbers to plain ones, rounded so the file stays small."""
    if isinstance(o, dict):
        return {str(k): plain(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [plain(v) for v in o]
    if hasattr(o, "item"):
        o = o.item()
    if isinstance(o, float):
        return float(f"{o:.10g}") if math.isfinite(o) else None
    return o


def results(p, **settings):
    """The experiment as it opens, and again at one point in the middle of its sweep."""
    out = [engine.simulate(p["scene"], dict(p["settings"], **settings))]
    s = p["sweep"]
    if s:
        scene = copy.deepcopy(p["scene"])
        for x in scene["components"] + scene["fibers"]:
            if x["id"] == s["comp"]:
                x["params"][s["param"]] = s["start"] + (s["stop"] - s["start"]) * 0.37
        out.append(engine.simulate(scene, dict(p["settings"], **settings)))
    return plain(out)


def differences(a, b, path=""):
    if isinstance(a, dict) and isinstance(b, dict):
        for k in a:  # new keys may be added to results; saved ones must survive unchanged
            if k not in b:
                yield f"{path}/{k} is missing"
            else:
                yield from differences(a[k], b[k], f"{path}/{k}")
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            yield f"{path}: {len(a)} items became {len(b)}"
        else:
            for i, (x, y) in enumerate(zip(a, b)):
                yield from differences(x, y, f"{path}/{i}")
    elif isinstance(a, float) and isinstance(b, (int, float)):
        tol = 2e-4 if "/image/" in path else 1e-6 * max(abs(a), abs(b)) + 1e-15
        if abs(a - b) > tol:
            yield f"{path}: {a!r} became {b!r}"
    elif a != b:
        yield f"{path}: {a!r} became {b!r}"


def saved():
    with gzip.open(FILE, "rt", encoding="utf8") as f:
        return json.load(f)


@pytest.mark.parametrize("preset", PRESETS, ids=[p["id"] for p in PRESETS])
def test_unchanged(preset):
    bad = list(differences(saved()[preset["id"]], results(preset)))
    assert not bad, f"{len(bad)} values changed, first: " + "; ".join(bad[:5])


if __name__ == "__main__":
    with gzip.open(FILE, "wt", encoding="utf8") as f:
        json.dump({p["id"]: results(p) for p in PRESETS}, f, separators=(",", ":"))
    print(f"saved {len(PRESETS)} experiments, {os.path.getsize(FILE) / 1024:.0f} KB")
