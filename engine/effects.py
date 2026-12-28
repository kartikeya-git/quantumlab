"""Imperfections of the detection chain, applied to what the solvers computed. All are off in ideal mode."""
import math

import numpy as np

import optics as O


def _duty(p):
    """Fraction of the time a gated detector is listening."""
    return min(1.0, p["gate_ns"] * p["gate_mhz"] * 1e-3) if p["gate_ns"] > 0 else 1.0


def _tail(counts, width, tau, later):
    """Smear a histogram by an exponential delay of the click (towards later times, or earlier)."""
    n = len(counts)
    edges = (np.arange(n + 1) - 0.5) * width
    kernel = -np.diff(np.exp(-np.clip(edges, 0, None) / tau))
    return np.convolve(counts, kernel)[:n] if later else np.convolve(counts[::-1], kernel)[:n][::-1]


LIMITS = dict(  # incident power in watts above which typical real parts are in trouble
    spad=(1e-3, "would damage a typical single-photon detector"),
    camera=(1e-2, "is far more than a typical camera sensor takes"),
    spectrometer=(1e-2, "is far more than a typical fibre spectrometer takes"),
    powermeter=(0.5, "is above a typical photodiode head's limit; a thermal head is needed"))


def hazards(m, out):
    for k, c in m.bench.by_id.items():
        if c.type not in LIMITS or c.ideal:
            continue
        power = out["detectors"].get(k, {}).get("power_w")
        limit, text = LIMITS[c.type]
        if isinstance(power, float) and power > limit:
            m.bench.hazard(f"{O.CATALOG[c.type]['label']}: {power * 1e3:.3g} mW {text}.")


def apply(m, out, pulsed):
    comps = m.bench.by_id
    hazards(m, out)
    spads = {k for k, c in comps.items() if c.type == "spad"}
    for k in spads:
        p, d = comps[k].p, out["detectors"][k]
        if not pulsed:  # pulsed light arrives inside the gates; continuous light only counts while they are open
            d["rate"] *= _duty(p)
        d["rate"] *= 1 + p["afterpulse"]
    if any(comps[k].p["afterpulse"] for k in spads):
        m.bench.warn("Afterpulses raise the count rates. Coincidence rates leave them out.")
    duty = {k: _duty(comps[k].p) for k in spads}
    if not pulsed and any(v < 1 for v in duty.values()):
        for c in out["coincidences"]:
            f = min(duty[k] for k in c["ids"])  # the gates of different detectors open together
            for key in ("rate", "accidental"):
                c[key] *= f
        h = out.get("histogram")
        if h:
            f = min(duty[k] for k in h["ids"])
            h["rate"], h["flat"] = [x * f for x in h["rate"]], h["flat"] * f
    h = out.get("histogram")
    if h:
        width = h["t_ns"][1] - h["t_ns"][0]
        for k, later in zip(h["ids"], (False, True)):  # a late start click shortens the measured delay
            tau = comps[k].p["jitter_tail_ps"] * 1e-3
            if tau > 0:
                h["rate"] = _tail(np.asarray(h["rate"]), width, tau, later).tolist()

    for k, c in comps.items():
        d = out["detectors"].get(k)
        if d is None:
            continue
        if c.type == "bhd" and c.p["clearance_db"] > 0:
            e = 10 ** (-c.p["clearance_db"] / 10)
            total = lambda db: 10 * math.log10((10 ** (db / 10) + e) / (1 + e))
            if d.get("noise_db") is not None:
                d["noise_db"] = total(d["noise_db"])
            if d.get("spectrum"):
                d["spectrum"]["db"] = [total(v) for v in d["spectrum"]["db"]]
        if c.type == "spectrometer" and c.p["resolution_nm"] > 0 and d.get("spectrum"):
            d["spectrum"] = [_blur(q, c.p["resolution_nm"]) for q in d["spectrum"]]
        if c.type == "camera" and c.p["exposure_ms"] > 0 and d.get("camera"):
            _expose(d["camera"], c.p)


def _blur(q, fwhm):
    """One spectral line or band as an instrument of finite resolution records it."""
    s = fwhm / 2.3548200450309493
    nm = np.array([q["nm"]] if q["kind"] == "line" else q["nm"], float)
    y = np.array([1.0] if q["kind"] == "line" else q["s"], float)
    x = np.linspace(nm.min() - 3 * s, nm.max() + 3 * s, min(max(int((nm.max() - nm.min() + 6 * s) / (s / 4)), 81), 1200))
    out = np.exp(-0.5 * ((x[:, None] - nm[None, :]) / s) ** 2) @ y
    return dict(kind="band", nm=x.tolist(), s=(out / max(out.max(), 1e-300)).tolist(), flux=q["flux"])


def _expose(camera, p):
    """Turn the ideal rate image into one exposure with shot noise, dark current and read noise."""
    n = camera["size"]
    shape = np.asarray(camera["image"], float).reshape(n, n)
    light = shape / max(shape.sum(), 1e-300) * camera["rate"] * p["exposure_ms"] * 1e-3 * p["qe"]
    dark = p["dark_e"] * p["exposure_ms"] * 1e-3
    rng = np.random.default_rng(1)  # the same picture every time the same bench is computed
    big = light + dark > 1e12
    counts = np.where(big, light + dark, rng.poisson(np.minimum(light + dark, 1e12)))
    frame = counts - dark + rng.normal(0, p["read_e"], shape.shape)
    peak = float(light.max())
    camera.update(image=(np.clip(frame, 0, None) / max(frame.max(), 1e-300)).round(4).ravel().tolist(),
                  exposure_ms=p["exposure_ms"], peak_electrons=peak,
                  peak_snr=peak / math.sqrt(peak + dark + p["read_e"] ** 2) if peak else 0.0)
