"""Checks the engine against results known in closed form. Run: python test_physics.py [name ...]"""
import copy
import math
import sys
import time

import numpy as np

import engine
import optics as O
from presets import PRESETS, c, cable, pump

P = {p["id"]: p for p in PRESETS}
IDEAL = dict(dark=0, dead_ns=0, eff=1, jitter_ps=0)


def run(comps, fibers=(), fast=True, **settings):
    return engine.simulate(dict(components=comps, fibers=list(fibers)), dict(settings, fast=fast))


def preset(id, changes=None, fast=True, **settings):
    p = copy.deepcopy(P[id])
    for x in p["scene"]["components"] + p["scene"]["fibers"]:
        x["params"].update((changes or {}).get(x["id"], {}))
        x["params"].update((changes or {}).get("*" + x.get("type", "cable"), {}))
    return engine.simulate(p["scene"], dict(p["settings"], fast=fast, **settings))


def near(a, b, tol, what=""):
    assert abs(a - b) <= tol, f"{what}: got {a:.6g}, expected {b:.6g} ± {tol:g}"


def visibility(v):
    return (max(v) - min(v)) / (max(v) + min(v))


def laser(x=-300, y=0, yaw=0, id="laser", **p):
    return c(id, "laser", x, y, yaw, **{**dict(wavelength_nm=810, power_mw=1e-9, linewidth_mhz=0), **p})


def test_malus():
    for a in (0, 30, 45, 90):
        r = run([laser(), c("p", "polarizer", 0, 0, angle_deg=a, T=1, ext=1e8), c("d", "powermeter", 200, 0)])
        near(r["detectors"]["d"]["power_w"] / 1e-12, math.cos(math.radians(a)) ** 2, 1e-6, f"Malus {a}")


def test_waveplates():
    f = lambda t, a: run([laser(), c("w", t, 0, 0, angle_deg=a), c("d", "polarimeter", 200, 0)])["detectors"]["d"]["stokes"]
    near(f("hwp", 22.5)[2], 1, 1e-9, "HWP turns H to +45")
    near(abs(f("qwp", 45)[3]), 1, 1e-9, "QWP makes circular light")
    # double pass through a quarter-wave plate turns H into V: all light leaves the PBS sideways
    r = run([laser(), c("b", "pbs", 0, 0, ext=1e7, rp=0), c("q", "qwp", 60, 0, angle_deg=45), c("m", "mirror", 150, 0, R=1), c("d", "powermeter", 0, -200, -90)])
    near(r["detectors"]["d"]["power_w"] / 1e-12, 1, 1e-3, "PBS + QWP double pass")


def test_isolator_is_one_way():
    f = lambda yaw, pol: run([laser(pol_deg=pol), c("i", "isolator", 0, 0, yaw), c("d", "powermeter", 200, 0)])["detectors"]["d"]["power_w"] / 1e-12
    near(f(0, 0), 0.92, 1e-6, "forward")
    assert max(f(180, a) for a in (0, 45, 90, -45)) < 1e-3


def test_mach_zehnder_unitary_and_visible():
    s = []
    for ph in np.linspace(0, 360, 13):
        r = preset("mz", {"phase": dict(phase_deg=ph), "*mirror": dict(R=1), "*spad": IDEAL, "laser": dict(linewidth_mhz=0)})
        a, b = r["detectors"]["d1"]["rate"], r["detectors"]["d2"]["rate"]
        near((a + b) / (1e-12 / (O.HBAR * O._w0(810))), 1, 1e-6, "energy conservation")
        s.append(a / (a + b))
        near(s[-1], (1 + math.cos(math.radians(ph))) / 2 if s[0] > 0.5 else (1 - math.cos(math.radians(ph))) / 2, 1e-6, "MZ fringe")


def test_eraser():
    v = lambda ang: visibility([preset("eraser", {"phase": dict(phase_deg=p), "eraser": dict(angle_deg=ang), "*spad": IDEAL})["detectors"]["d1"]["rate"] for p in range(0, 360, 30)])
    assert v(0) < 1e-3 and v(45) > 0.99


def test_misalignment_kills_fringes():
    """Tilting one end mirror gives V = exp(-(k w tilt)^2/2) for equal Gaussian beams, here from a 2-beam Michelson."""
    def f(tilt):
        out = []
        for p in range(0, 420, 35):
            r = run([laser(-200, waist_mm=1), c("b", "bs", 0, 0), c("m1", "mirror", 100, 0, tilt, R=1, piezo_nm=p), c("m2", "mirror", 0, 100, 90, R=1), c("d", "spad", 0, -60, -90, **IDEAL, diameter_mm=25)])
            out.append(r["detectors"]["d"]["rate"])
        return visibility(out)
    near(f(0), 1, 0.01, "aligned")
    th = 0.005
    k, w, a = 2 * math.pi / 810e-9, 1e-3, math.radians(2 * th)
    near(f(th), math.exp(-((k * w * a) ** 2) / 8), 0.02, "tilted")


def test_coherence_length():
    """Fringe visibility of light with a Gaussian spectrum falls as exp(-(sigma tau)^2/2)."""
    d = 6000e-9
    v = visibility([preset("whitelight", {"m1": dict(piezo_nm=d * 1e9 + x, R=1), "m2": dict(R=1), "*spad": IDEAL})["detectors"]["d1"]["rate"] for x in range(-210, 211, 15)])
    sig = 2 * math.pi * O.C / 810e-9**2 * 20e-9 / 2.35482
    near(v, math.exp(-((sig * 2 * d / O.C) ** 2) / 2), 0.01, "white light")
    # laser: 100 MHz line, 1.2 m of extra fibre-free path
    def f(ph):
        return run([laser(-300, linewidth_mhz=200), c("b", "bs", 0, 0), c("m1", "mirror", 700, 0, R=1, piezo_nm=ph), c("m2", "mirror", 0, 100, 90, R=1), c("d", "spad", 0, -100, -90, **IDEAL, diameter_mm=25)])["detectors"]["d"]["rate"]
    s = 2 * math.pi * 200e6 / 2.35482
    near(visibility([f(x) for x in range(0, 420, 20)]), math.exp(-((s * 1.2 * O.N_AIR / O.C) ** 2) / 2), 0.02, "laser linewidth")


def test_fabry_perot():
    R, L = 0.95, 0.1
    fsr = O.C / (2 * L * O.N_AIR) / 1e6
    det = np.linspace(0, fsr, 401)
    t = np.array([preset("cavity", {"laser": dict(detuning_mhz=d, linewidth_mhz=0), "*coupler": dict(R=R, loss=0)})["detectors"]["pm"]["power_w"] / 1e-3 for d in det])
    i = t.argmax()
    F = 4 * R / (1 - R) ** 2
    # beams spread slightly on each round trip, but the cavity mode is held fixed, so Airy applies
    phase = 2 * np.pi * (det - det[i]) / fsr
    best = min((np.abs(t - 1 / (1 + F * np.sin((phase + e) / 2) ** 2)).max(), e) for e in np.linspace(-0.02, 0.02, 401))
    assert best[0] < 0.01, best
    near(t.min(), 1 / (1 + F), 1e-5, "off resonance")


def test_pair_rates():
    """10 % / 20 % lossy arms: singles R*eta, coincidences R*eta1*eta2, plus accidentals R1 R2 W."""
    base = [pump(-300, power_mw=2), c("x", "spdc", -200, 0, brightness=1e5), c("f", "bandpass", -100, 0, center_nm=810, fwhm_nm=60, T=1, od=12), c("f2", "bandpass", -60, 0, center_nm=810, fwhm_nm=60, T=1), c("b", "pbs", 0, 0, ext=1e7, rp=0),
            c("d1", "spad", 200, 0, **{**IDEAL, "eff": 0.5}), c("d2", "spad", 0, 200, 90, **{**IDEAL, "eff": 0.2})]
    r = run(base, coincidences=[["d1", "d2"]], window_ns=2)
    near(r["detectors"]["d1"]["rate"] / 1e5, 1, 0.01, "singles")
    near(r["detectors"]["d2"]["rate"] / 4e4, 1, 0.01, "singles")
    near(r["coincidences"][0]["rate"] / (2e4 + 1e5 * 4e4 * 2e-9), 1, 0.01, "coincidences")


def test_hom_dip():
    v = [preset("hom", {"retro1": dict(shift_um=s), "*spad": dict(IDEAL, eff=0.5), "*pbs": dict(ext=1e7, rp=0), "*mirror": dict(R=1), "*retro": dict(R=1)})["coincidences"][0] for s in range(-800, 801, 40)]
    v = np.array([q["rate"] - q["accidental"] for q in v])
    far = v[[0, 1, -2, -1]].mean()
    assert v.min() / far < 0.02, f"dip only reaches {v.min() / far:.3f}"
    near(v[0] / v[-1], 1, 0.02, "flat outside the dip")


def test_hom_of_consecutive_photons():
    """Two photons of one emitter, one delayed by a trigger period: coincidence probability (1 - V)/2."""
    T = 5e-9
    n = float(O.silica(O._w0(810)))
    h = 1e-3
    ng = n + (float(O.silica(O._w0(810) * (1 + h))) - float(O.silica(O._w0(810) * (1 - h)))) / (2 * h)
    def f(V):
        comps = [c("s", "emitter", -200, 0, rep_mhz=200, brightness=1, lifetime_ns=0.3, indist=V), c("col", "collimator", 0, 0, 180, T=1), c("a", "fbs", 200, 0, loss=0), c("b", "fbs", 400, 0, loss=0),
                 c("d1", "spad", 600, 50, 180, **IDEAL), c("d2", "spad", 600, -50, 180, **IDEAL)]
        fib = [cable("i", ("col", 0), ("a", 0), length_m=1, loss_db_km=0), cable("s", ("a", 2), ("b", 0), length_m=1, loss_db_km=0), cable("l", ("a", 3), ("b", 1), length_m=1 + T * O.C / ng, loss_db_km=0),
               cable("o1", ("b", 2), ("d1", 0), length_m=1, loss_db_km=0), cable("o2", ("b", 3), ("d2", 0), length_m=1, loss_db_km=0)]
        return run(comps, fib, coincidences=[["d1", "d2"]], window_ns=3.6)["coincidences"][0]["rate"] * T
    # per period: early photon long arm, late photon short arm (1/4) meet; same-photon terms absent
    near(f(0), 0.125, 0.004, "distinguishable")
    near(f(1), 0.0, 0.004, "identical")


def test_antibunching():
    r = preset("antibunching", {"*spad": IDEAL}, fast=False)
    h = r["histogram"]
    t, v = np.array(h["t_ns"]), np.array(h["rate"])
    peak = lambda t0: v[np.abs(t - t0) < 10].sum()
    assert peak(0) < 1e-3 * peak(25)
    near(peak(25), peak(-25), 0.01 * peak(25), "symmetric")
    I = r["detectors"]["d1"]["rate"]
    near(peak(25) / (I * I / 40e6), 1, 0.01, "side peak area")
    # a dim laser on the same splitter stays at g2 = 1
    q = run([laser(), c("b", "bs", 0, 0), c("d1", "spad", 200, 0, **IDEAL), c("d2", "spad", 0, 200, 90, **IDEAL)], coincidences=[["d1", "d2"]])
    near(q["coincidences"][0]["g2"], 1, 1e-9, "laser g2")


def test_thermal_bunching():
    """Narrow thermal light: g2(0) = 1 + 1/2 when unpolarised, 2 when polarised."""
    def f(*extra):
        comps = [c("s", "sld", -300, 0, bandwidth_nm=0.001, power_mw=1e-9), *extra, c("b", "bs", 0, 0), c("d1", "spad", 200, 0, **IDEAL), c("d2", "spad", 0, 200, 90, **IDEAL)]
        return run(comps, coincidences=[["d1", "d2"]], window_ns=0.01)["coincidences"][0]["g2"]
    near(f(), 1.5, 0.01, "unpolarised")
    near(f(c("p", "polarizer", -100, 0)), 2.0, 0.01, "polarised")


def test_heralded_g2():
    r = preset("heralded", {"*spad": dict(IDEAL, jitter_ps=100)})
    g = next(q for q in r["coincidences"] if len(q["ids"]) == 3)
    assert 0 < g["heralded_g2"] < 0.02, g


def chsh(id, a=("polA", "polB"), **ch):
    def E(x, y):
        n = {}
        for i, j in ((0, 0), (0, 90), (90, 0), (90, 90)):
            r = preset(id, {a[0]: dict(angle_deg=x + i), a[1]: dict(angle_deg=y + j), "*spad": IDEAL, **ch})["coincidences"][0]
            n[i, j] = r["rate"] - r["accidental"]
        return (n[0, 0] + n[90, 90] - n[0, 90] - n[90, 0]) / sum(n.values())
    best = 0
    for sgn in (1, -1):
        for off in (0, 90):
            q = [E(x, sgn * y + off) for x, y in ((0, 22.5), (0, 67.5), (45, 22.5), (45, 67.5))]
            best = max(best, abs(q[0] - q[1] + q[2] + q[3]))
    return best


def test_bell_bbo():
    near(chsh("bell"), 2 * math.sqrt(2), 0.02, "CHSH")
    # one crystal only (pump along V) gives a product state, which cannot violate S = 2
    assert chsh("bell", pump=dict(pol_deg=90)) < 2.001


def test_bell_sagnac():
    s = chsh("sagnac", **{"*pbs": dict(ext=1e7, rp=0), "*dichroic": dict(leak=0)})
    assert s > 2.7, s


def test_franson():
    k = [preset("franson", {"aL": dict(stretch_um=x), "*spad": dict(IDEAL, jitter_ps=100)})["coincidences"][0] for x in np.linspace(0, 1.2, 25)]
    v = [q["rate"] - q["accidental"] for q in k]
    assert visibility(v) > 0.95, visibility(v)
    s = [preset("franson", {"aL": dict(stretch_um=x)})["detectors"]["dA"]["rate"] for x in np.linspace(0, 1.2, 13)]
    assert visibility(s) < 0.02, "singles must not show fringes"


def test_fibre_delay():
    r = preset("fibre", fast=False)
    h = r["histogram"]
    t = h["t_ns"][int(np.argmax(h["rate"]))]
    w = O._w0(810)
    ng = float(O.silica(w)) + w * (float(O.silica(w * 1.001)) - float(O.silica(w * 0.999))) / (0.002 * w)
    near(ng, 1.4671, 0.001, "group index of silica at 810 nm")
    near(t, (5 * ng + 0.0) / O.C * 1e9, 0.35, "arrival delay")


def test_squeezing():
    """Cavity squeezer against exact input-output theory for quadrature gain e^{+-r} per round trip."""
    R1, R2 = 0.9995, 0.9
    def V(r):
        d = 1 - math.sqrt(R1 * R2) * math.exp(r)
        return ((1 - R2) * math.sqrt(R1) * math.exp(r) / d - math.sqrt(R2)) ** 2 + (1 - R1) * (1 - R2) * math.exp(2 * r) / d**2

    def extremes(piezo, scale=1.0):  # noise is a sinusoid in twice the oscillator phase, so three phases fix it
        n = [10 ** (preset("squeezing", {"c2": dict(piezo_nm=float(piezo)), "opo": dict(brightness=6e7 * scale), "lo": dict(phase_deg=p), "bhd": dict(eff=1, freq_mhz=0.01)})["detectors"]["bhd"]["noise_db"] / 10) for p in (0, 60, 120)]
        m = sum(n) / 3
        amp = math.sqrt(sum((v - m) ** 2 for v in n) * 2 / 3)
        return m - amp, m + amp

    def gain(s, a):  # (1 - S-)/(S+ - 1) does not depend on the detection efficiency
        lo, hi = 1e-6, -0.5 * math.log(R1 * R2) - 1e-6
        for _ in range(60):
            r = (lo + hi) / 2
            lo, hi = (r, hi) if (1 - V(-r)) / (V(r) - 1) > (1 - s) / (a - 1) else (lo, r)
        return r, (a - 1) / (V(r) - 1)

    here = next(q["params"]["piezo_nm"] for q in P["squeezing"]["scene"]["components"] if q["id"] == "c2")
    piezo = min(np.arange(here - 6, here + 6.1, 1), key=lambda z: extremes(z)[0])
    near(piezo, here, 2, "the preset sits on resonance")
    s, a = extremes(piezo)
    r1, eta = gain(s, a)
    r2, _ = gain(*extremes(piezo, 0.25))
    print(f"   {10 * math.log10(s):.2f} dB / {10 * math.log10(a):+.2f} dB, gain r = {r1:.4f}, total efficiency {eta:.3f}")
    near(r1 / r2, 2, 0.03, "gain grows with the square root of pump power")
    assert 0.93 < eta <= 1.001 and s < 0.3


def test_single_pass_squeezing_is_pure():
    """Vacuum squeezing of a single crystal pass: S+- = exp(+-2r) with r = kappa L."""
    comps = [laser(-400, id="l", wavelength_nm=1064, power_mw=1000, pol_deg=90, waist_mm=1.8), c("t", "bs", -300, 0, R=0.01), c("s", "shg", -200, 0, eff=1), c("g", "bandpass", -150, 0, center_nm=532, fwhm_nm=10, T=1, od=12),
             c("x", "spdc", -100, 0, kind="ppKTP type 0, collinear", pump_nm=532, brightness=1e10, waist_mm=1.8), c("ir", "bandpass", 0, 0, center_nm=1064, fwhm_nm=40, T=1, od=12),
             c("m1", "mirror", -300, 150, 135, R=1), c("lo", "phase", 0, 150, design_nm=1064), c("m2", "mirror", 250, 150, 45, R=1), c("b", "bs", 250, 0, 90), c("m", "mirror", 250, -50, -135, R=1), c("bhd", "bhd", 450, -25, eff=1, freq_mhz=1)]
    db = []
    for p in np.arange(0, 180, 2.0):
        comps[7]["params"]["phase_deg"] = p
        db.append(run(comps)["detectors"]["bhd"]["noise_db"])
    s, a = 10 ** (min(db) / 10), 10 ** (max(db) / 10)
    print(f"   {min(db):.2f} dB / {max(db):+.2f} dB")
    assert min(db) < -1
    near(s * a, 1, 0.03, "pure state")


def test_double_slit():
    r = preset("slit", fast=False)["detectors"]["cam"]["camera"]
    img = np.array(r["image"]).reshape(r["size"], -1)
    row = img[r["size"] // 2]
    x = np.linspace(-r["width_mm"] / 2, r["width_mm"] / 2, r["size"])
    want = np.cos(np.pi * 0.4 * x / (633e-6 * 900)) ** 2 * np.sinc(0.1 * x / (633e-6 * 900)) ** 2
    assert np.abs(row / row.max() - want).max() < 0.08, np.abs(row / row.max() - want).max()


def test_fibre_coupling():
    """A mode-matched beam couples fully; a w/2 offset leaves exp(-(d/w)^2) of the power."""
    f = lambda y: run([laser(-100, waist_mm=1), c("k", "collimator", 0, y, 180, waist_mm=1, T=1), c("d", "spad", 200, 100, **IDEAL)], [cable("f", ("k", 0), ("d", 0), loss_db_km=0)])["detectors"]["d"]["rate"]
    n = 1e-12 / (O.HBAR * O._w0(810))
    near(f(0) / n, 1, 0.001, "matched")
    near(f(0.5) / f(0), math.exp(-0.25), 0.002, "offset")


def test_bad_input():
    for bad in ([dict(id="a", type="nope", pos=[0, 0, 0])], [c("a", "laser", float("nan"), 0)], [c("a", "bs", 0, 0), c("a", "bs", 50, 0)]):
        try:
            run(bad)
        except ValueError:
            continue
        raise AssertionError("accepted a broken scene")


if __name__ == "__main__":
    names = [n for n in list(globals()) if n.startswith("test_") and (len(sys.argv) < 2 or any(a in n for a in sys.argv[1:]))]
    failed = 0
    for n in names:
        t = time.time()
        try:
            globals()[n]()
            print(f"ok    {n[5:]} ({time.time() - t:.1f} s)", flush=True)
        except Exception as e:
            failed += 1
            print(f"FAIL  {n[5:]}: {type(e).__name__}: {e}", flush=True)
    print(f"{len(names) - failed} of {len(names)} passed")
    sys.exit(bool(failed))
