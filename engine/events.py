"""Time-tagged detector events sampled from the computed probabilities, and a chain that processes them.

Pulsed light: how often each set of detectors fires together in a clock period is exact.
Continuous light: single and pairwise rates are exact; three-fold coincidences and above are approximate.
"""
import itertools
import math

import numpy as np

from .pulsed import PulsedMeasurement

FWHM = 2.3548200450309493
MAX_EVENTS = 400_000
MAX_DETECTORS = 8


def _spads(scene, detectors):
    spads = [str(c["id"]) for c in scene.get("components", []) if c.get("type") == "spad"]
    ids = [str(d) for d in detectors] if detectors else spads[:MAX_DETECTORS]
    if not 1 <= len(ids) <= MAX_DETECTORS or len(set(ids)) != len(ids) or not set(ids) <= set(spads):
        raise ValueError(f"Choose one to {MAX_DETECTORS} single-photon detectors")
    return ids


def _smear(rng, p, n):
    """Timing errors of n clicks of one detector, in seconds, plus its electronic delay."""
    out = rng.normal(0, p["jitter_ps"] / FWHM * 1e-12, n) + p["delay_ns"] * 1e-9
    if p["jitter_tail_ps"] > 0:
        out += rng.exponential(p["jitter_tail_ps"] * 1e-12, n)
    return out


def _pulsed(m, ids, seconds, rng):
    comps = m.bench.by_id
    n = len(ids)
    everything = {k: (k, m.period(k), m.T) for k in ids}
    all_fire = {s: (m.probability([everything[k] for k in s]) if s else 1.0)
                for r in range(n + 1) for s in itertools.combinations(ids, r)}
    exact = {}  # exactly this set fires: Moebius inversion of "at least these"
    for s in all_fire:
        rest = [k for k in ids if k not in s]
        total = 0.0
        for r in range(len(rest) + 1):
            for extra in itertools.combinations(rest, r):
                total += (-1) ** r * all_fire[tuple(k for k in ids if k in s or k in extra)]
        exact[s] = max(total, 0.0)
    per_click = sum(len(s) * p for s, p in exact.items()) * m.rate
    asked, cut = seconds, ""
    seconds = min(seconds, MAX_EVENTS / max(per_click, 1e-300))
    if seconds < asked:
        cut = f" Recording stopped after {seconds:.3g} s of the {asked:g} s asked for: at most {MAX_EVENTS} clicks are kept."
    periods = max(int(seconds * m.rate), 1)

    shape = {}  # when inside the period light arrives at each detector
    weights = m.state.mean_matrix().diagonal().real
    for k in ids:
        I = sum(((np.abs(v) ** 2).sum(axis=1) @ weights for v in m.Y[k].values()), np.zeros(m.n)) * m.period(k)
        dark = m.dark(k, m.T)
        lit = 1 - min(dark / max(all_fire[(k,)], 1e-300), 1) if I.sum() > 0 else 0.0
        shape[k] = (np.cumsum(I) / I.sum() if I.sum() > 0 else None), lit
    times = {k: [] for k in ids}
    patterns = [s for s, p in exact.items() if s and p > 0]
    chance = np.array([exact[s] for s in patterns])
    total = float(chance.sum())
    if patterns:  # each clock period shows one pattern, so periods are drawn without repeats
        clicked = rng.binomial(periods, min(total, 1.0))
        pulses = rng.choice(periods, clicked, replace=False)
        which = rng.choice(len(patterns), clicked, p=chance / total)
    for index, s in enumerate(patterns):
        pulse = pulses[which == index]
        count = len(pulse)
        for k in s:
            cdf, lit = shape[k]
            start = m.tref.get(k, 0.0)
            when = start + m.T * rng.random(count) - m.T / 2  # dark counts come at any time
            if cdf is not None:
                lights = rng.random(count) < lit
                at = np.searchsorted(cdf, rng.random(int(lights.sum())))
                when[lights] = m.times(k)[np.minimum(at, m.n - 1)] + m.dt * (rng.random(len(at)) - 0.5)
            times[k].append(pulse * m.T + when + _smear(rng, comps[k].p, count))
    note = "How often detectors fire together in one period is exact; arrival times within a period are drawn for each detector on its own."
    return times, periods / m.rate, note + cut


def _steady(measure, scene, settings, ids, seconds, rng):
    pairs = [list(p) for p in itertools.combinations(ids, 2)]
    m = measure(scene, dict(settings, fast=True, histogram=None, coincidences=pairs))
    comps = m.bench.by_id
    duty = {k: min(1.0, comps[k].p["gate_ns"] * comps[k].p["gate_mhz"] * 1e-3) if comps[k].p["gate_ns"] > 0 else 1.0 for k in ids}
    dead = {k: comps[k].p["dead_ns"] * 1e-9 for k in ids}
    # rates before dead time: dead time is applied to the stream itself
    found = m.detectors()
    raw = {k: found[k]["rate"] / max(1 - found[k]["rate"] * dead[k], 1e-6) * duty[k] for k in ids}
    together = {}
    for c in m.coincidences():
        a, b = c["ids"]
        live = 1 / (1 + raw[a] * dead[a]) / (1 + raw[b] * dead[b])
        together[a, b] = max(c["rate"] - c["accidental"], 0) / live * min(duty[a], duty[b])
    for k in ids:  # a detector cannot take part in more pairs than it has clicks
        total = sum(v for p, v in together.items() if k in p)
        if total > raw[k]:
            for p in together:
                if k in p:
                    together[p] *= raw[k] / total
    asked, cut = seconds, ""
    seconds = min(seconds, MAX_EVENTS / max(sum(raw.values()), 1e-300))
    if seconds < asked:
        cut = f" Recording stopped after {seconds:.3g} s of the {asked:g} s asked for: at most {MAX_EVENTS} clicks are kept."
    arrival = {k: min(getattr(m.chans[k], "tmin", {}).values(), default=0.0) for k in ids}
    times = {k: [] for k in ids}
    for (a, b), rate in together.items():
        count = rng.poisson(rate * seconds)
        born = rng.random(count) * seconds
        for k in (a, b):
            times[k].append(born + arrival[k] + _smear(rng, comps[k].p, count))
    for k in ids:
        alone = max(raw[k] - sum(v for p, v in together.items() if k in p), 0)
        count = rng.poisson(alone * seconds)
        times[k].append(rng.random(count) * seconds)
    note = "Single and pairwise rates are exact; coincidences of three or more detectors are approximate for continuous light."
    return times, seconds, note + cut


def _detector(rng, p, t):
    """Dead time and afterpulses on one detector's click stream."""
    dead = p["dead_ns"] * 1e-9
    if p["afterpulse"] > 0:
        more = t[rng.random(len(t)) < p["afterpulse"]]
        t = np.sort(np.concatenate([t, more + dead + rng.exponential(50e-9, len(more))]))
    if dead <= 0 or len(t) < 2:
        return t
    keep, last = np.zeros(len(t), bool), -math.inf
    for i, v in enumerate(t):
        if v - last >= dead:
            keep[i], last = True, v
    return t[keep]


def sample(measure, scene, settings, detectors=None, seconds=1.0, seed=0):
    """Sorted click times per detector for one run of the experiment."""
    if not 0 < float(seconds) <= 1e6:
        raise ValueError("The run time must be between 0 and a million seconds")
    ids = _spads(scene, detectors)
    rng = np.random.default_rng(int(seed))
    m = measure(scene, dict(settings, fast=True, histogram=None, coincidences=[]))
    if isinstance(m, PulsedMeasurement):
        times, seconds, note = _pulsed(m, ids, float(seconds), rng)
    else:
        times, seconds, note = _steady(measure, scene, settings, ids, float(seconds), rng)
    streams = {k: _detector(rng, m.bench.by_id[k].p, np.sort(np.concatenate(v) if v else np.empty(0))) for k, v in times.items()}
    return streams, seconds, list(dict.fromkeys(m.bench.warnings + [note]))


# ------------------------------------------------------------------ the processing chain
def near(a, b, window):
    """For each time in a: is there one in b within window / 2?"""
    if not len(b):
        return np.zeros(len(a), bool)
    return np.searchsorted(b, a - window / 2, "left") < np.searchsorted(b, a + window / 2, "right")


def process(streams, seconds, nodes):
    """Run a chain of blocks over click streams. Each block reads detectors or earlier blocks.

    detector, delay, gate, coincidence, veto, herald give streams; count and histogram give numbers.
    """
    if len(nodes) > 64:
        raise ValueError("At most 64 blocks in one chain")
    made, out = {}, {}

    def stream(ref, block):
        if ref not in made:
            raise ValueError(f"Block {block!r} reads {ref!r}, which is not an earlier stream")
        return made[ref]

    def positive(node, key, default=None):
        v = float(node.get(key, default) if node.get(key, default) is not None else math.nan)
        if not (0 < v < 1e15):
            raise ValueError(f"Block {node.get('id')!r} needs a positive {key}")
        return v

    for node in nodes:
        name, op = str(node.get("id")), node.get("op")
        if name in made or name in out:
            raise ValueError(f"Two blocks are called {name!r}")
        if op == "detector":
            d = str(node.get("detector"))
            if d not in streams:
                raise ValueError(f"No events were recorded for detector {d!r}")
            made[name] = streams[d]
        elif op == "delay":
            made[name] = stream(node.get("input"), name) + float(node.get("ns", 0)) * 1e-9
        elif op == "gate":
            t = stream(node.get("input"), name)
            width, period = positive(node, "width_ns") * 1e-9, positive(node, "period_ns") * 1e-9
            made[name] = t[np.mod(t - float(node.get("start_ns", 0)) * 1e-9, period) < width]
        elif op in ("coincidence", "herald"):
            inputs = node.get("inputs") or [node.get("input"), node.get("by")]
            if len(inputs) < 2:
                raise ValueError(f"Block {name!r} needs two or more streams")
            window = positive(node, "window_ns") * 1e-9
            first = stream(inputs[0], name)
            keep = np.ones(len(first), bool)
            for ref in inputs[1:]:
                keep &= near(first, stream(ref, name), window)
            made[name] = first[keep]
        elif op == "veto":
            t = stream(node.get("input"), name)
            made[name] = t[~near(t, stream(node.get("by"), name), positive(node, "window_ns") * 1e-9)]
        elif op == "histogram":
            a, b = stream(node.get("start"), name), stream(node.get("stop"), name)
            span, bins = positive(node, "range_ns", 20) * 1e-9, min(max(int(node.get("bins", 200)), 2), 2000)
            lo, hi = np.searchsorted(b, a - span), np.searchsorted(b, a + span)
            if int((hi - lo).sum()) > 5_000_000:
                raise ValueError("Too many start-stop pairs: shorten the histogram range")
            index = np.concatenate([np.arange(i, j) for i, j in zip(lo, hi)]) if len(a) else np.empty(0, int)
            delays = b[index.astype(int)] - np.repeat(a, hi - lo)
            counts, edges = np.histogram(delays, bins=bins, range=(-span, span))
            out[name] = dict(op=op, t_ns=((edges[1:] + edges[:-1]) / 2 * 1e9).tolist(), counts=counts.tolist())
            continue
        elif op == "count":
            t = stream(node.get("input"), name)
            out[name] = dict(op=op, counts=len(t), rate=len(t) / seconds, error=math.sqrt(len(t)) / seconds)
            continue
        else:
            raise ValueError(f"Unknown block {op!r}")
        out[name] = dict(op=op, counts=len(made[name]), rate=len(made[name]) / seconds)
    return out


def events(request):
    """request: scene, settings, detectors (default all), seconds, seed, chain (list of blocks), tags (bool)."""
    from . import measure
    from .states import engine_context
    scene, settings = request["scene"], request.get("settings") or {}
    with engine_context(settings):
        streams, seconds, warnings = sample(measure, scene, settings, request.get("detectors"), request.get("seconds", 1.0),
                                            request.get("seed", 0))
    out = dict(duration_s=seconds, detectors=list(streams), warnings=warnings,
               counts={k: len(v) for k, v in streams.items()})
    if request.get("chain"):
        out["chain"] = process(streams, seconds, request["chain"])
    if request.get("tags", True):
        t = np.concatenate(list(streams.values())) if streams else np.empty(0)
        ch = np.concatenate([np.full(len(v), i) for i, v in enumerate(streams.values())]) if streams else np.empty(0)
        order = np.argsort(t, kind="stable")[:100_000]
        out.update(times_ps=np.round(t[order] * 1e12).astype(np.int64).tolist(), channels=ch[order].astype(int).tolist())
    return out
