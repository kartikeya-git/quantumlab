"""Precision bundle: other libraries recompute parts of the optics, and both numbers are reported.

Each check adds rows: what was compared, by whom, the app's number, the library's and their relative
difference. A check that cannot run says why and never stops the simulation.
"""
import functools
import json
import logging
import math

import numpy as np

import optics as O
from optics import C

from .bench import Bench
from .sources import Laser, Pairs
from .util import TWOPI

# Standard step-index silica fibre near each wavelength: up to nm, core radius um, numerical aperture.
FIBRES = ((600, 1.25, 0.12), (970, 2.2, 0.12), (1270, 3.0, 0.12), (math.inf, 4.1, 0.12))


def row(check, by, app=None, library=None, unit="", difference=None, note=""):
    if difference is None and app is not None and library is not None:
        difference = abs(app - library) / max(abs(app), abs(library), 1e-300)
    number = lambda v: None if v is None else float(v)
    return dict(check=check, by=by, app=number(app), library=number(library), unit=unit, difference=number(difference), note=note)


def _fwhm(x, y):
    above = x[y >= y.max() / 2]
    return float(above[-1] - above[0])


def _name(m, comp):
    return m.names.get(comp.id, comp.id)


# ------------------------------------------------------------------ double slit: diffractio
def slits(m):
    from diffractio.scalar_fields_X import Scalar_field_X

    worst, out = {}, []
    for g in m.graphs:
        for n in g.nodes:
            if n.kind != "sink" or n.shape is None or n.shape.slit is None:
                continue
            comp = m.bench.by_id[n.key[0]]
            (a, length), (c, d) = n.shape.abcd
            if not (length > 0 and abs(a - 1) < 1e-9 and abs(c) < 1e-9 and abs(d - 1) < 1e-9):
                out.append(row(f"Diffraction at {_name(m, comp)}", "diffractio", note="Not checked: there are optics between the slit and the detector."))
                continue
            xs, us, _ = n.shape.slit
            screen = np.linspace(-comp.surfaces[0].a, comp.surfaces[0].a, 2001)
            field = Scalar_field_X(x=xs * 1e6, wavelength=g.lam * 1e6)  # diffractio works in micrometres
            field.u = us.astype(complex)
            ours = np.abs(n.shape.fx(screen)) ** 2
            theirs = np.abs(field.CZT(z=length * 1e6, xout=screen * 1e6, verbose=False).u) ** 2
            diff = float(np.abs(ours / ours.sum() - theirs / theirs.sum()).max() / (ours / ours.sum()).max())
            worst[comp.id] = max(worst.get(comp.id, 0.0), diff)
    return out + [row(f"Diffraction pattern on {_name(m, m.bench.by_id[k])}", "app and diffractio", difference=v,
                      note="Largest difference, as a fraction of the brightest point.") for k, v in worst.items()]


# ------------------------------------------------------------------ iris: POPPY
def irises(m):
    out = []
    for g in m.graphs:
        for j, n in enumerate(g.nodes):
            if n.kind != "free" or m.bench.by_id[n.key[0]].type != "iris" or n.shape.slit is not None:
                continue
            iris = m.bench.by_id[n.key[0]]
            hv = O.basis(n.k)
            hole, at = hv @ (iris.surfaces[0].c - n.pos), iris.surfaces[0].a
            if O.through(n.shape, hole, at) > 0.999:
                continue
            sinks = [g.nodes[e.dst] for e in g.edges if e.src == j and g.nodes[e.dst].kind == "sink"]
            if not sinks:
                out.append(row(f"Diffraction after {_name(m, iris)}", "POPPY", note="Not checked: there are optics between the iris and the detector."))
                continue
            for s in sinks:
                out.append(_iris(m, iris, n, s, hole, at))
    return out


def _iris(m, iris, n, s, hole, radius):
    import astropy.units as u
    import poppy

    comp = m.bench.by_id[s.key[0]]
    surface = next(f for f in comp.surfaces if f.name == s.key[1])
    face, wide = O.basis(n.k) @ (surface.c - s.pos), surface.a
    length, lam, w = float(np.linalg.norm(s.pos - n.pos)), s.shape.lam, n.shape.w
    name = f"Light on {_name(m, comp)} behind {_name(m, iris)}"
    half = max(wide + math.hypot(*face), radius + math.hypot(*hole), 4 * w) + 4 * lam * length / radius
    step = min(radius / 25, w / 10, wide / 25)
    size = 4 * math.ceil(half / step / 2)
    if size > 2048:  # shortcut: a fixed square grid, a scaled propagator would be needed for pinholes
        return row(name, "POPPY", note="Not checked: the opening is too small for the grid.")
    wave = poppy.FresnelWavefront(half / 2 * u.m, wavelength=lam * u.m, npix=size // 2, oversample=2)
    y, x = wave.coordinates()
    wave.wavefront = np.exp(-n.shape.alpha * (x**2 + y**2)) * (np.hypot(x - hole[0], y - hole[1]) <= radius)
    passed = (np.abs(wave.wavefront) ** 2).sum()
    wave.propagate_fresnel(length * u.m)
    y, x = wave.coordinates()
    inside = (np.abs(wave.wavefront) ** 2)[np.hypot(x - face[0], y - face[1]) <= wide].sum()
    return row(name, "app and POPPY", O.through(s.shape, face, wide), inside / passed,
               note="Fraction of the light leaving the iris. The app keeps the beam Gaussian; POPPY computes the diffraction.")


# ------------------------------------------------------------------ fibres: pyMMF
_modes = {}


def fibre_modes(nm):
    """(core radius um, NA, number of modes, effective index, mode field diameter um)."""
    if nm not in _modes:
        # pyMMF's loggers write a pyMMF.log file and chatter unless they look already configured.
        for part in ("core", "modes", "solvers.SI", "solvers.eig2D", "solvers.radial", "solvers.radial_legacy", "solvers.WKB"):
            logger = logging.getLogger("pyMMF." + part)
            logger.handler_set, logger.propagate = True, False
            logger.addHandler(logging.NullHandler())
        import pyMMF

        _, a, na = next(f for f in FIBRES if nm <= f[0])
        clad = float(O.silica(TWOPI * C / (nm * 1e-9)))
        profile = pyMMF.IndexProfile(npoints=64, areaSize=12 * a)
        profile.initStepIndex(n1=math.hypot(clad, na), a=a, NA=na)
        solver = pyMMF.propagationModeSolver()
        solver.setIndexProfile(profile)
        solver.setWL(nm / 1000)
        modes = solver.solve(mode="SI", n_jobs=1)
        best = int(np.argmax(modes.betas))
        power = np.abs(modes.profiles[best].reshape(64, 64)) ** 2
        x, y = np.meshgrid(*[np.linspace(-6 * a, 6 * a, 64)] * 2)
        mfd = 2 * math.sqrt(2 * float((power * (x**2 + y**2)).sum() / power.sum()))
        _modes[nm] = (a, na, int(modes.number), float(modes.betas[best] * nm / 1000 / TWOPI), mfd)
    return _modes[nm]


def fibres(m):
    out, seen = [], set()
    for g in m.graphs:
        for n in g.nodes:
            if n.kind != "fiber" or n.flux < 0.1:
                continue
            cable, nm = m.bench.cables[n.key[0]][0], round(g.lam * 1e9)
            if (cable, nm) in seen:
                continue
            seen.add((cable, nm))
            a, na, count, neff, mfd = fibre_modes(nm)
            name = f"Fibre {cable} at {nm} nm"
            what = f"Assumes a step-index fibre with a {2 * a:g} um core and NA {na:g}."
            out.append(row(f"{name}: guided modes", "app and pyMMF", 1, count, note=what))
            out.append(row(f"{name}: effective index", "app and pyMMF", float(O.silica(g.w0)), neff, note="The app uses the index of the glass."))
            out.append(row(f"{name}: mode field diameter", "pyMMF", library=mfd, unit="um", note=what))
    return out


# ------------------------------------------------------------------ pair crystals: SPDCalc and NeedALight
PPKTP = {"ppKTP type II, collinear": "Type2_e_eo", "ppKTP type 0, collinear": "Type0_o_oo"}  # SPDCalc's "o" is our z
BBO = {"BBO type II, non-collinear": "Type2_e_eo", "BBO type I pair, non-collinear": "Type1_e_oo"}


def _spdc(p, kind, pm, theta):
    import spdcalc

    cfg = json.loads(spdcalc.SPDC.default().to_json())
    signal = p["signal_nm"] or 2 * p["pump_nm"]
    cfg["crystal"].update(kind=kind, pm_type=pm, theta_deg=theta, phi_deg=0.0, length_um=p["length_mm"] * 1000)
    cfg["pump"].update(wavelength_nm=p["pump_nm"])
    cfg["signal"].update(wavelength_nm=signal)
    cfg["idler"].update(wavelength_nm=1 / (1 / p["pump_nm"] - 1 / signal))
    return spdcalc.SPDC.from_json(json.dumps(cfg))


def _schmidt(amplitude):
    s = np.linalg.svd(amplitude, compute_uv=False) ** 2
    return float(s.sum() ** 2 / (s**2).sum())


@functools.lru_cache(maxsize=64)
def purity(pump_nm, signal_nm, length_mm, kind, points=161):
    """Heralded-photon purity 1/K with a pulsed pump of the best of a few bandwidths, two ways.

    Type II only. Degenerate type 0 photons move at one speed, so a linear model has no answer for them.
    """
    p = dict(pump_nm=pump_nm, signal_nm=signal_nm, length_mm=length_mm)
    import spdcalc

    from third_party.needalight.spdc import SPulsed_lin

    setup = _spdc(p, "KTP", PPKTP[kind], 90.0).with_optimum_periodic_poling()
    ws, wi = setup.signal_frequency_rad_per_s, setup.idler_frequency_rad_per_s
    config = json.loads(setup.to_json())
    offsets = np.linspace(-1e14, 1e14, 8001)
    n1, n2 = O.SPDC_KINDS[kind]
    k = lambda n, w: n(w) * w / C
    length = p["length_mm"] * 1e-3
    matched = np.sinc((k(n1, ws + offsets) + k(n2, wi - offsets) - k(n1, ws) - k(n2, wi)) * length / TWOPI) ** 2
    spread = _fwhm(offsets, matched)
    best = None
    for nm in (0.02, 0.05, 0.1, 0.3):
        config["pump"]["bandwidth_nm"] = nm
        setup = spdcalc.SPDC.from_json(json.dumps(config))
        dw = TWOPI * C * nm * 1e-9 / (p["pump_nm"] * 1e-9) ** 2
        half = 3 * max(spread, dw)
        area = spdcalc.FrequencySpace((ws - half, ws + half, points), (wi - half, wi + half, points))
        amp = np.array(setup.joint_spectrum().jsa_range(area)).reshape(points, points)
        K = _schmidt(amp)
        if best is None or K < best[0]:
            best = (K, nm, dw, half)
    K, nm, dw, half = best

    def slowness(n, w):  # ps per mm
        h = 1e-4 * w
        return float((k(n, w + h) - k(n, w - h)) / (2 * h)) * 1e9

    vs, vi, vp = 1 / slowness(n1, ws), 1 / slowness(n2, wi), 1 / slowness(n1, ws + wi)  # the pump is polarised like photon 1
    W = np.linspace(-half, half, points) * 1e-12
    pump = lambda o: 1e-3 * np.exp(-2 * math.log(2) * o**2 / (dw * 1e-12) ** 2)
    other = SPulsed_lin(vs, vi, vp, pump, [1], p["length_mm"], p["length_mm"], W)[3]
    return 1 / K, 1 / float(np.real(other)), nm


def crystals(m):
    out, seen = [], set()
    for f in m.gauss:
        if not isinstance(f, Pairs):
            continue
        for q in f.procs:
            c = q["c"]
            if c.id in seen:
                continue
            seen.add(c.id)
            name, kind, p = _name(m, c), c.p["kind"], c.p
            if kind in BBO:
                angle = _spdc(p, "BBO_1", BBO[kind], 35.0).with_optimum_crystal_theta().crystal_theta_deg
                out.append(row(f"{name}: cut angle for collinear phase matching", "SPDCalc", library=angle, unit="deg"))
                continue
            setup = _spdc(p, "KTP", PPKTP[kind], 90.0).with_optimum_periodic_poling()
            out.append(row(f"{name}: poling period", "SPDCalc", library=setup.poling_period_um, unit="um"))
            mismatch = f._match(c)[0]
            W = np.linspace(-0.05, 0.05, 20001) * f.ws
            ours = _fwhm(W, np.sinc(mismatch(W) / math.pi) ** 2)
            w1, w2 = setup.signal_frequency_rad_per_s, setup.idler_frequency_rad_per_s
            coarse = W[::5]
            dk = np.array([setup.delta_k(w1 + o, w2 - o)[2] for o in coarse])
            theirs = _fwhm(coarse, np.sinc(dk * p["length_mm"] * 1e-3 / TWOPI) ** 2)
            nm = lambda width: width / TWOPI / C * (TWOPI * C / f.ws) ** 2 * 1e9
            out.append(row(f"{name}: emission bandwidth", "app and SPDCalc", nm(ours), nm(theirs), "nm"))
            if "type II" not in kind:
                continue
            a, b, width = purity(p["pump_nm"], p["signal_nm"], p["length_mm"], kind)
            out.append(row(f"{name}: best heralded-photon purity", "NeedALight and SPDCalc", b, a,
                           note=f"Pulsed pump {width:g} nm wide, no filters. NeedALight linearises the dispersion."))
    return out


# ------------------------------------------------------------------ cavities: Finesse
def _cavities(m):
    """Pairs of mirrors facing each other with nothing in between."""
    mirrors = [c for c in m.bench.comps if c.type == "coupler"]  # plain mirrors let nothing through
    for i, a in enumerate(mirrors):
        for b in mirrors[i + 1:]:
            sa, sb = a.surfaces[0], b.surfaces[0]
            d = sb.c - sa.c
            length = float(np.linalg.norm(d))
            if length == 0:
                continue
            d = d / length
            if min(abs(d @ sa.n), abs(d @ sb.n)) < 1 - 1e-9:  # a coating works from either side
                continue
            between = [c.hit(sa.c + d * 1e-6, d) for c in m.bench.comps if c not in (a, b)]
            if not any(h and h[0] < length for h in between):
                yield a, b, length


def resonances(transmission, fsr):
    """(free spectral range, linewidth, peak) of transmission(array of detunings in Hz)."""
    x = np.linspace(0, 2.5 * fsr, 20001)
    y = transmission(x)
    tops = [i for i in range(1, len(x) - 1) if y[i] >= y[i - 1] and y[i] > y[i + 1] and y[i] > y.max() / 2][:2]
    if len(tops) < 2:
        raise ValueError("no two resonances were found")

    def refine(at, span):
        for _ in range(5):
            z = np.linspace(at - span, at + span, 201)
            v = transmission(z)
            at, span = float(z[np.argmax(v)]), float(z[1] - z[0])
        return at, float(v.max())

    (p1, top), (p2, _) = (refine(x[i], x[1]) for i in tops)

    def edge(sign):
        inside, outside = 0.0, fsr / 2
        for _ in range(50):
            mid = (inside + outside) / 2
            if transmission(np.array([p1 + sign * mid]))[0] > top / 2:
                inside = mid
            else:
                outside = mid
        return inside

    return p2 - p1, edge(1) + edge(-1), top


def cavity_model(a, b, length, lam, mode):
    """The app's own transmission through the two mirrors alone, as a function of detuning."""
    part = lambda i, t, x, yaw, params: dict(id=i, type=t, pos=[x, 0, 0], yaw=yaw, params=params)
    mm = length * 1e3
    bench = Bench(dict(version=2, components=[
        part("in", "laser", -100, 0, dict(wavelength_nm=lam * 1e9, linewidth_mhz=0, power_mw=1)),
        part("a", a.type, 0, 0, a.p), part("b", b.type, mm, 180, b.p),
        part("out", "powermeter", mm + 100, 0, {})]), mode)
    laser = Laser(bench, bench.by_id["in"])
    sink = laser.graphs[1].sinks("out")

    def transmission(hz):
        x = laser.solve1(TWOPI * hz, sink)
        return sum((np.abs(x[i]) ** 2).sum(axis=(1, 2)) for i in sink) / laser.flux

    return transmission


_finesse = {}


def _ask_finesse(request):
    from backends.worker import finesse

    key = json.dumps(request, sort_keys=True)
    if key not in _finesse:
        if len(_finesse) > 200:
            _finesse.clear()
        _finesse[key] = finesse.call(**request)
    return _finesse[key]


def cavities(m):
    from backends.worker import ready

    out = []
    for a, b, length in _cavities(m):
        name = f"Cavity {_name(m, a)} and {_name(m, b)}"
        if not ready("finesse"):
            out.append(row(name, "Finesse", note="Not checked: Finesse is not set up (setup_extras.py finesse)."))
            continue
        lam = next((l.graphs[1].lam for l in m.lasers if l.graphs[1].lam >= max(a.p["clear_nm"], b.p["clear_nm"]) * 1e-9), None)
        if lam is None:  # no laser, or the mirrors are transparent at its wavelength
            continue
        mirror = lambda c: dict(R=c.p["R"], loss=c.p["loss"], roc=c.p["roc_mm"] / 1000)
        theirs = _ask_finesse(dict(op="cavity", first=mirror(a), second=mirror(b), length=length, wavelength=lam, index=O.N_AIR))
        fsr, width, peak = resonances(cavity_model(a, b, length, lam, "real"), C / (2 * O.N_AIR * length))
        out.append(row(f"{name}: free spectral range", "app and Finesse", fsr / 1e6, theirs["fsr"] / 1e6, "MHz"))
        out.append(row(f"{name}: linewidth", "app and Finesse", width / 1e6, theirs["fwhm"] / 1e6, "MHz"))
        out.append(row(f"{name}: peak transmission", "app and Finesse", peak, theirs["peak"]))
        if theirs.get("waist"):
            out.append(row(f"{name}: waist of its own mode", "Finesse", library=theirs["waist"] * 1e6, unit="um"))
    return out


def checks(scene, m):
    m.names = {str(i["id"]): i.get("name") or str(i["id"]) for i in scene.get("components", [])}
    out = []
    for check in (slits, irises, fibres, crystals, cavities):
        try:
            out += check(m)
        except Exception as e:  # a second opinion must never take the result down with it
            out.append(row(check.__name__.title(), "Precision bundle", note=f"This check failed: {e}"))
    return out
