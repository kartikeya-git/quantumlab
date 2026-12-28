"""Joint spectra of photon pairs: phase matching, Schmidt modes, and high gain."""
import math

import numpy as np
from scipy.linalg import expm

from optics import C


def index(n, w):
    return n(w) * w / C


def mismatch(q, pairs, Ws, Wi):
    """dk L / 2 of one down-conversion process at signal and idler offsets (broadcast), zero at the centre."""
    wp, ws, wi = pairs.wp, pairs.ws, pairs.wi
    kp = q["np"]
    dk = q["dk0"] + (index(kp, wp + Ws + Wi) - index(kp, wp)) - (index(q["ns"], ws + Ws) - index(q["ns"], ws)) - (index(q["ni"], wi + Wi) - index(q["ni"], wi))
    return dk * q["L"] / 2


def joint_amplitude(q, pairs, pump, Ws, Wi):
    """f(Ws, Wi) with |f|^2 (dW/2pi)^2 = pairs per pulse. pump(Wp): amplitude in sqrt(mW s) per sqrt(rad/s / 2pi)."""
    S, I = Ws[:, None], Wi[None, :]
    half = mismatch(q, pairs, S, I)
    f = math.sqrt(q["share"] * q["c"].p["brightness"] / q["S"]) * np.exp(1j * q["phase"]) * pump(S + I) * np.sinc(half / math.pi) * np.exp(1j * half)
    if not q["comp"]:
        f = f * np.exp(0.5j * (index(q["ns"], pairs.ws + S) + index(q["ni"], pairs.wi + I)) * q["L"])
    return f


def schmidt_number(f):
    s = np.linalg.svd(f, compute_uv=False) ** 2
    return float(s.sum() ** 2 / (s**2).sum()) if s.sum() > 0 else 1.0


def takagi(F):
    """F = U diag(s) U^T for complex symmetric F, s >= 0 descending. Robust for equal values."""
    F = (F + F.T) / 2
    n = len(F)
    values, vectors = np.linalg.eigh(np.block([[F.real, F.imag], [F.imag, -F.real]]))
    values, vectors = values[::-1][:n], vectors[:, ::-1][:, :n]
    return np.clip(values, 0, None), vectors[:n] + 1j * vectors[n:]


def high_gain(q, pairs, pump, W):
    """Moments of signal and idler after integrating the coupled equations through the crystal.

    Linear dispersion about the centre (NeedALight's propagator). The pump is scaled so that at weak
    pumping there are as many pairs as joint_amplitude gives, which is what the crystal's brightness states.
    Returns (N_signal, N_idler, M) in the frequency-bin basis of W: N[i,j] = <a_j+ a_i>, M[i,j] = <a_i b_j>.
    """
    from third_party.needalight.spdc import Prop_precal
    from third_party.needalight.utils import phases
    dw, n, L = W[1] - W[0], len(W), q["L"]

    def slow(nk, w):
        h = 1e-4 * w
        return float(index(nk, w + h) - index(nk, w - h)) / (2 * h)
    ss, si, sp = slow(q["ns"], pairs.ws), slow(q["ni"], pairs.wi), slow(q["np"], pairs.wp)

    def moments(scale):
        _, T, _ = Prop_precal(1 / ss, 1 / si, 1 / sp, L, W, lambda x: scale * pump(x), n=1)
        T = phases(T, (ss - sp) * W, (si - sp) * W, L)
        Uss, Usi, Uis = T[:n, :n], T[:n, n:], T[n:, :n]
        return Usi @ Usi.conj().T, (Uis @ Uis.conj().T).conj(), Uss @ Uis.conj().T

    target = float((np.abs(joint_amplitude(q, pairs, pump, W, W)) ** 2).sum()) * (dw / (2 * math.pi)) ** 2
    if target <= 0:
        return None
    probe = 1.0
    for _ in range(3):  # at negligible gain the number of pairs is proportional to the pump power
        got = float(np.trace(moments(probe)[0]).real)
        if got <= 0:
            return None
        probe *= math.sqrt(1e-8 / got)
    got = float(np.trace(moments(probe)[0]).real)
    Ns, Ni, M = moments(probe * math.sqrt(target / got))
    # the same exit-face convention as joint_amplitude: half the crystal of relative delay
    ds, di = np.exp(-0.5j * (ss - sp) * W * L), np.exp(-0.5j * (si - sp) * W * L)
    if not q["comp"]:
        ds = ds * np.exp(0.5j * index(q["ns"], pairs.ws + W) * L)
        di = di * np.exp(0.5j * index(q["ni"], pairs.wi + W) * L)
    M = -1j * np.exp(1j * q["phase"]) * ds[:, None] * M * di[None, :]
    return ds[:, None] * Ns * ds.conj()[None, :], di[:, None] * Ni * di.conj()[None, :], M
