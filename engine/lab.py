"""A bench over lab time: mirrors and fibres drift and shake, counts wander, and a lock can hold one fringe."""
import copy
import math
import zlib

import numpy as np

MOVING = ("mirror", "coupler", "retro")


def motion(scene, times, drift_nm_s, vibration_nm, seed):
    """{component or fibre id: displacement in nm at each time}: a steady thermal drift plus a few vibration tones."""
    out = {}
    for item in [c for c in scene.get("components", []) if c.get("type") in MOVING] + list(scene.get("fibers", [])):
        rng = np.random.default_rng([zlib.crc32(str(item.get("id")).encode()), int(seed)])
        d = rng.normal() * drift_nm_s * times
        for _ in range(4):  # four tones, together of the asked root-mean-square size
            d = d + vibration_nm * math.sqrt(0.5) * np.sin(2 * math.pi * rng.uniform(0.3, 30) * times + rng.uniform(0, 2 * math.pi))
        out[item["id"]] = d
    return out


def moved(scene, shifts):
    """A copy of the scene with every mirror and fibre displaced by shifts[id] nanometres."""
    s = copy.deepcopy(scene)
    for c in s.get("components", []):
        if c["id"] in shifts and c.get("type") in MOVING:
            p = c.setdefault("params", {})
            key, scale = ("shift_um", 1e-3) if c["type"] == "retro" else ("piezo_nm", 1.0)
            p[key] = float(p.get(key, 0)) + shifts[c["id"]] * scale
    for f in s.get("fibers", []):
        if f.get("id") in shifts:
            p = f.setdefault("params", {})
            p["stretch_um"] = float(p.get("stretch_um", 0)) + shifts[f["id"]] * 1e-3
    return s


def lab(request):
    """request: scene, settings, duration_s, points, drift_nm_s, vibration_nm, seed and optionally lock {detector, mirror, gain}."""
    from . import measure

    scene, settings = request["scene"], dict(request.get("settings") or {}, fast=True, coincidences=[])
    settings.pop("histogram", None)
    settings.pop("sweep", None)

    def number(name, default, lo, hi):
        v = float(request.get(name, default))
        if not (math.isfinite(v) and lo <= v <= hi):
            raise ValueError(f"{name.replace('_', ' ')} must be between {lo} and {hi}")
        return v
    duration = number("duration_s", 10, 1e-3, 1e5)
    points = int(number("points", 100, 2, 400))
    drift = number("drift_nm_s", 10, 0, 1e4)
    vibration = number("vibration_nm", 5, 0, 1e4)
    seed = int(number("seed", 1, 0, 1e9))
    notes = []
    if (settings.get("mode") or scene.get("mode") or "real") in ("ideal", "theory"):
        drift = vibration = 0.0
        notes.append("Ideal mode: nothing drifts or shakes.")
    times = np.linspace(0, duration, points)
    shifts = motion(scene, times, drift, vibration, seed)

    def read(s):
        d = measure(s, settings).detectors()
        return {k: float(v["rate"] if "rate" in v else v.get("power_w") if not isinstance(v.get("power_w"), list) else 0.0) for k, v in d.items()}

    now = [{k: v[i] for k, v in shifts.items()} for i in range(points)]
    free = [read(moved(scene, s)) for s in now]
    out = dict(t=times.tolist(), signals={k: [r[k] for r in free] for k in free[0]}, notes=notes)
    notes.append("Each point is a settled reading; vibrations faster than the sampling look random.")

    lock = request.get("lock")
    if not lock:
        return out
    det, mirror, gain = lock.get("detector"), lock.get("mirror"), float(lock.get("gain", 0.7))
    part = next((c for c in scene.get("components", []) if c["id"] == mirror and c.get("type") in ("mirror", "coupler")), None)
    if det not in free[0] or part is None:
        raise ValueError("A lock needs a detector to read and a mirror with a piezo to move")
    if not 0 < gain <= 1.5:
        raise ValueError("The lock gain must be between 0 and 1.5")
    # sweep the piezo over one fringe, then lock to the middle of its rising side
    lam = next((float(c.get("params", {}).get("wavelength_nm", 810)) for c in scene["components"] if c.get("type") == "laser"), 810.0)
    sweep = np.linspace(0, lam, 65)
    fringe = np.array([read(moved(scene, {mirror: p}))[det] for p in sweep])
    lo, hi = fringe.min(), fringe.max()
    if hi - lo <= 1e-6 * max(hi, 1e-30):
        raise ValueError("Moving that mirror does not change that detector's signal, so there is nothing to lock to")
    target = (lo + hi) / 2
    i = next(i for i in range(len(sweep) - 1) if fringe[i] < target <= fringe[i + 1])
    p0 = float(np.interp(target, fringe[i:i + 2], sweep[i:i + 2]))
    step = 1.0
    slope = (read(moved(scene, {mirror: p0 + step}))[det] - read(moved(scene, {mirror: p0 - step}))[det]) / (2 * step)
    if slope <= 0:
        raise ValueError("The fringe is too sharp to lock with this sweep")
    correction, locked, piezo, loose = 0.0, [], [], []
    for s in now:
        total = dict(s, **{mirror: s[mirror] + p0 + correction})
        value = read(moved(scene, total))[det]
        locked.append(value)
        piezo.append(p0 + correction)
        loose.append(read(moved(scene, dict(s, **{mirror: s[mirror] + p0})))[det])
        correction -= gain * float(np.clip((value - target) / slope, -lam / 16, lam / 16))  # acts at the next reading
    out["lock"] = dict(detector=det, mirror=mirror, target=float(target), locked=locked, unlocked=loose, piezo_nm=piezo,
                       rms_locked=float(np.sqrt(np.mean((np.array(locked[1:]) - target) ** 2))),
                       rms_unlocked=float(np.sqrt(np.mean((np.array(loose[1:]) - target) ** 2))))
    return out
