"""Phase matching and pair brightness from the crystal's own numbers.

Collinear crystals are periodically poled: dk = kp - ks - ki - 2 pi / period.
BBO pairs leave at angles fixed by momentum conservation and the optic-axis cut.
Brightness is the single-mode result of coupled-wave theory with equal beam waists
(as in Ling et al. 2008, Bennink 2010): R = integral of (g L sinc(dk L / 2))^2 df.
"""
import math

import optics as O
from optics import C

EPS0 = 8.8541878128e-12
DEFF = {"ppKTP type II, collinear": 2 / math.pi * 3.64, "ppKTP type 0, collinear": 2 / math.pi * 16.9,
        "BBO type II, non-collinear": 1.36, "BBO type I pair, non-collinear": 1.75}  # pm/V, typical
# temperature slopes of the refractive index per kelvin, typical values
THERMAL = {O.bbo_o: -9.3e-6, O.bbo_e: -16.6e-6, O.ktp_y: 1.3e-5, O.ktp_z: 1.6e-5}
EXPANSION = 6.7e-6  # of KTP along the poling direction, per kelvin


def indices(c):
    """(pump, signal, idler) index functions of a crystal at its temperature (idler and signal in SPDC_KINDS order)."""
    kind = c.p["kind"]
    n1, n2 = O.SPDC_KINDS[kind]
    np_ = O.PUMP_INDEX[kind]
    if c.p["matching"] == "assumed":
        return np_, n1, n2
    dT = c.p["temp_c"] - 25
    cut = math.radians(c.p["cut_deg"] or (29.2 if "type I pair" in kind else 42.5))  # usual cuts for 405 nm

    def heated(n):
        slope = THERMAL[n]
        if n is O.bbo_e and "BBO" in kind:
            return lambda w: n(w, cut) + slope * dT
        return lambda w: n(w) + slope * dT
    return heated(np_), heated(n1), heated(n2)


def solve(c, wp, ws, wi):
    """(dk at the centre wavelengths, external half-angle in radians or None, warning or None)."""
    if c.p["matching"] == "assumed":
        return 0.0, None, None
    np_, ns, ni = indices(c)
    kp, ks, ki = (float(n(w)) * w / C for n, w in ((np_, wp), (ns, ws), (ni, wi)))
    if "non-collinear" not in c.p["kind"]:
        period = c.p["poling_um"] * 1e-6
        if not period:  # cut to match at room temperature
            n0 = O.PUMP_INDEX[c.p["kind"]], *O.SPDC_KINDS[c.p["kind"]]
            k0 = [float(n(w)) * w / C for n, w in zip(n0, (wp, ws, wi))]
            period = 2 * math.pi / (k0[0] - k0[1] - k0[2])
        period *= 1 + EXPANSION * (c.p["temp_c"] - 25)
        return kp - ks - ki - 2 * math.pi / period, None, None
    cos_s = (kp**2 + ks**2 - ki**2) / (2 * kp * ks)
    cos_i = (kp**2 + ki**2 - ks**2) / (2 * kp * ki)
    if not (cos_s < 1 and cos_i < 1):  # even collinear pairs cannot conserve momentum
        return kp - ks - ki, 0.0, "This BBO cut angle is too small to phase match: no cone of pairs is emitted."
    outside = [math.asin(min(1.0, float(n(w)) * math.sqrt(1 - x * x))) for n, w, x in ((ns, ws, cos_s), (ni, wi, cos_i))]
    return 0.0, sum(outside) / 2, None


def poling_period(c, wp, ws, wi):
    n0 = O.PUMP_INDEX[c.p["kind"]], *O.SPDC_KINDS[c.p["kind"]]
    k = [float(n(w)) * w / C for n, w in zip(n0, (wp, ws, wi))]
    return 2 * math.pi / (k[0] - k[1] - k[2])


def brightness(c, wp, ws, wi, sinc_integral):
    """Pairs per second per mW of pump into the crystal's beam waist."""
    np_, ns, ni = indices(c)
    w0 = c.p["waist_mm"] * 1e-3
    d = (c.p["deff_pm"] or DEFF[c.p["kind"]]) * 1e-12
    field2 = 2 * 1e-3 / (float(np_(wp)) * EPS0 * C) * 8 / (9 * math.pi * w0**2)  # effective pump field squared at 1 mW
    g = d / C * math.sqrt(ws * wi / (float(ns(ws)) * float(ni(wi))) * field2)
    return (g * c.p["length_mm"] * 1e-3) ** 2 * sinc_integral * c.p["calibration"]
