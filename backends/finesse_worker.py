"""Runs inside the Finesse environment: a two-mirror cavity, solved by Finesse 3."""
import warnings

import finesse
import numpy as np
from finesse.analysis.actions import Xaxis
from finesse.components import Cavity

from worker import serve


def cavity(first, second, length, wavelength, index):
    """first and second are the mirrors: power reflectivity R, fractional loss, radius of curvature in m (0 = flat)."""
    r = lambda m: m["R"] * (1 - m["loss"])
    t = lambda m: (1 - m["R"]) * (1 - m["loss"])
    model = finesse.Model()
    model.parse(f"""
    l l1 P=1
    s s0 l1.p1 m1.p1 L=0
    m m1 R={r(first)!r} T={t(first)!r}
    s sc m1.p2 m2.p1 L={length!r} nr={index!r}
    m m2 R={r(second)!r} T={t(second)!r}
    pd trans m2.p2.o
    """)
    model.lambda0 = wavelength

    def sweep(start, stop, points):
        out = model.run(Xaxis(model.l1.f, "lin", float(start), float(stop), points))
        return np.asarray(out.x1), np.abs(out["trans"])

    fsr = 299792458.0 / (2 * index * length)

    def peak(at, span):
        for _ in range(5):
            x, y = sweep(at - span, at + span, 200)
            at, span = x[np.argmax(y)], x[1] - x[0]
        return float(at), float(y.max())

    x, y = sweep(0.5 * fsr, 1.5 * fsr, 20000)
    next_peak = peak(x[np.argmax(y)], x[1] - x[0])[0]
    x, y = sweep(-0.01 * fsr, 0.01 * fsr, 20000)
    zero, top = peak(x[np.argmax(y)], x[1] - x[0])
    x, y = sweep(zero, zero + fsr / 2, 200000)
    i = int(np.argmax(y < top / 2))
    half = np.interp(top / 2, [y[i], y[i - 1]], [x[i], x[i - 1]]) - zero
    result = dict(fsr=next_peak - zero, fwhm=2 * float(half), peak=top, waist=None)

    if first["roc"] or second["roc"]:  # a flat pair has no mode of its own
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            if first["roc"]:
                model.m1.Rc = -first["roc"]  # concave towards the inside of the cavity
            if second["roc"]:
                model.m2.Rc = second["roc"]
            model.add(Cavity("c1", model.m1.p2.o))
            if model.c1.is_stable:
                result["waist"] = float(model.c1.w0[0])
                result["gouy_deg"] = float(model.c1.gouy[0])
    return result


if __name__ == "__main__":
    serve(lambda: lambda op, **request: {"cavity": cavity}[op](**request))
