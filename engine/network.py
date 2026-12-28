"""A two-node fibre link simulated by SeQUeNCe, in its own process and environment."""
import math

from backends.worker import sequence

LIMITS = dict(rate_mhz=(0.001, 1000, 80), mean_photons=(0, 10, 0.1), distance_km=(0, 500, 10), attenuation_db_km=(0, 100, 0.2),
              efficiency=(0, 1, 0.8), dark=(0, 1e6, 100))


def network(request):
    """request: kind ('link' or 'bb84') and the link's numbers."""
    args = {}
    for name, (lo, hi, default) in LIMITS.items():
        v = float(request.get(name, default))
        if not (math.isfinite(v) and lo <= v <= hi):
            raise ValueError(f"{name.replace('_', ' ')} must be between {lo} and {hi}")
        args[name] = v
    kind = request.get("kind", "link")
    if kind == "link":
        args["pulses"] = min(max(int(request.get("pulses", 200000)), 1000), 1_000_000)
    elif kind == "bb84":
        args["polarization_fidelity"] = min(max(float(request.get("polarization_fidelity", 1)), 0), 1)
        args["keys"] = min(max(int(request.get("keys", 5)), 1), 20)
        args["key_bits"] = min(max(int(request.get("key_bits", 128)), 16), 1024)
    else:
        raise ValueError(f"Unknown network experiment {kind!r}")
    return dict(sequence.call(op=kind, **args), kind=kind, provider="SeQUeNCe")
