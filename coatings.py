"""Mirror coatings against wavelength: thin films by the transfer-matrix method (time dependence exp(-i w t))."""
import numpy as np

HIGH, LOW, GLASS = 2.10, 1.46, 1.52  # tantala, silica, substrate

# Approximate complex refractive indices of the metals, (nm, n, k), after the tables of Johnson & Christy and Rakic.
METALS = dict(
    silver=[(400, 0.05, 1.93), (500, 0.05, 3.13), (633, 0.056, 4.28), (800, 0.04, 5.45), (1064, 0.05, 7.4), (1550, 0.14, 11.3)],
    gold=[(400, 1.47, 1.95), (500, 0.97, 1.87), (633, 0.20, 3.09), (800, 0.16, 4.9), (1064, 0.26, 7.0), (1550, 0.52, 10.7)],
    aluminium=[(400, 0.49, 4.86), (500, 0.77, 6.08), (633, 1.37, 7.62), (800, 2.80, 8.45), (1064, 1.2, 10.3), (1550, 1.44, 16.0)],
)
KINDS = ["as set", "dielectric stack", *METALS]


def stack(lam, angle, layers, substrate):
    """(rs, rp, Ts, Tp) of thin films [(index, thickness in m)] on a substrate, from air. lam: array of wavelengths in m."""
    lam = np.atleast_1d(lam)
    sin = np.sin(angle)

    def cos(n):
        c = np.sqrt(1 - (sin / n) ** 2 + 0j)
        return np.where((n * c).imag < 0, -c, c)  # the wave decays into an absorbing medium

    out = []
    for p in (False, True):
        admit = lambda n: n / cos(n) if p else n * cos(n)
        b, c = np.ones(len(lam), complex), np.full(len(lam), 1, complex) * admit(substrate)
        for n, d in reversed(layers):
            delta = 2 * np.pi * n * d * cos(n) / lam
            eta = admit(n)
            b, c = np.cos(delta) * b - 1j * np.sin(delta) / eta * c, -1j * eta * np.sin(delta) * b + np.cos(delta) * c
        first = admit(1.0)
        r = (first * b - c) / (first * b + c)
        T = 4 * first * np.real(admit(substrate)) / np.abs(first * b + c) ** 2
        out.append((-r if p else r, np.real(T)))  # the usual convention: a perfect metal has rs = -1, rp = +1
    return out[0][0], out[1][0], out[0][1], out[1][1]


def mirror(kind, lam, angle, design, pairs):
    """(rs, rp) arrays of a coated mirror at wavelengths lam (m) and the angle of incidence."""
    quarter = lambda n: design / (4 * n * np.sqrt(1 - (np.sin(angle) / n) ** 2))  # tuned for the angle it is used at
    if kind == "dielectric stack":
        layers = [(HIGH, quarter(HIGH)), (LOW, quarter(LOW))] * int(pairs) + [(HIGH, quarter(HIGH))]
        return stack(lam, angle, layers, GLASS)[:2]
    table = np.array(METALS[kind]).T
    nm = np.atleast_1d(lam) * 1e9
    index = np.interp(nm, table[0], table[1]) + 1j * np.interp(nm, table[0], table[2])
    return stack(lam, angle, [(LOW, 2 * quarter(LOW))], index)[:2]  # a half-wave silica layer protects the metal
