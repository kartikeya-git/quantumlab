"""Feed-forward: a Pockels cell that is switched on by detector clicks.

The bench is solved once with each cell on and once with it off, and every probability is
split by what the trigger detectors did. This is exact as long as the trigger detectors
do not look at light that has already passed the cell.
"""
import itertools
import math

from .pulsed import PulsedMeasurement

MAX_CELLS = 3


def controlled(scene):
    """[(cell, clauses of detector ids)] for every Pockels cell that names a trigger."""
    names = {}
    for c in scene.get("components", []):
        if c.get("type") == "spad":
            names[str(c["id"]).lower()] = str(c["id"])
            if c.get("name"):
                names[str(c["name"]).strip().lower()] = str(c["id"])
    out = []
    for c in scene.get("components", []):
        text = str(c.get("params", {}).get("trigger", "")).strip() if c.get("type") == "pockels" else ""
        if not text:
            continue
        clauses = []
        for part in text.split(","):
            tokens = [t.strip().lower() for t in part.split("+") if t.strip()]
            unknown = [t for t in tokens if t not in names]
            if unknown:
                raise ValueError(f"The Pockels cell is switched by {unknown[0]!r}, which is not a single-photon detector")
            if tokens:
                clauses.append(frozenset(names[t] for t in tokens))
        if clauses:
            out.append((str(c["id"]), clauses))
    if len(out) > MAX_CELLS:
        raise ValueError(f"At most {MAX_CELLS} Pockels cells can be switched by detectors")
    return out


# An event is written as a signed sum of "all these detectors click": {set of ids: coefficient}.
def _both(a, b):
    out = {}
    for (s, x), (t, y) in itertools.product(a.items(), b.items()):
        out[s | t] = out.get(s | t, 0) + x * y
    return {s: x for s, x in out.items() if x}


def _not(a):
    out = {frozenset(): 1}
    for s, x in a.items():
        out[s] = out.get(s, 0) - x
    return {s: x for s, x in out.items() if x}


def _any(clauses):
    none = {frozenset(): 1}
    for clause in clauses:
        none = _both(none, _not({clause: 1}))
    return _not(none)


class FeedForward(PulsedMeasurement):
    def __init__(self, scene, settings, cells):
        super().__init__(scene, settings)  # with every cell on
        self.cells = cells
        fired = [_any(clauses) for _, clauses in cells]
        self.cases = []  # (measurement, event under which that setting of the cells applies)
        for pattern in itertools.product((True, False), repeat=len(cells)):
            off = {cell for (cell, _), on in zip(cells, pattern) if not on}
            if off:
                comps = [dict(c, params=dict(c.get("params", {}), voltage_v=0)) if str(c["id"]) in off else c for c in scene["components"]]
                m = PulsedMeasurement(dict(scene, components=comps), settings)
            else:
                m = self
            event = {frozenset(): 1}
            for t, on in zip(fired, pattern):
                event = _both(event, t if on else _not(t))
            self.cases.append((m, event))
        self._timing()

    def _timing(self):
        for cell, clauses in self.cells:
            c = self.bench.by_id[cell]
            arrive = [g.tmin[i] for g in self.graphs for i, node in enumerate(g.nodes) if node.kind == "free" and node.key[0] == cell]
            triggers = [k for clause in clauses for k in clause if k in self.tref]
            if not arrive or not triggers:
                self.bench.warn("A switched Pockels cell or its trigger detector receives no light.")
                continue
            ready = max(self.tref[k] + self.bench.by_id[k].p["delay_ns"] * 1e-9 for k in triggers) + c.p["response_ns"] * 1e-9
            if min(arrive) < ready:
                self.bench.warn(f"The light reaches the Pockels cell {(ready - min(arrive)) * 1e9:.1f} ns before the cell can switch. "
                                "A real setup needs that much more optical delay before the cell.")
        self.bench.warn("Power, photon flux, images and photon counting show every switched cell turned on.")

    def probability(self, items):
        have = {k for k, _, _ in items}
        total = 0.0
        for m, event in self.cases:
            for extra, sign in event.items():
                more = [(k, m.period(k), m.T) for k in extra if k not in have]
                total += sign * PulsedMeasurement.probability(m, list(items) + more)
        return max(total, 0.0)

    def counting(self):
        return None
