"""Runs a circuit on the provider that the chosen bundle names, and reads out the results.

Dense providers hold the whole state. A noisy circuit is a density matrix, kept as a state on twice
as many bits (kets then bras). Measurements split the state into unnormalised branches, so the
probability of a branch is simply its weight and nothing is ever divided.
"""
import math
import time

import numpy as np

import backends

from . import spec

LIMITS = {"numpy": (26, 12), "numba": (27, 13), "sympy": (16, 6), "qutip": (16, 8), "deepquantum": (24, 12),
          "julia": (22, 10)}  # qubits: (vector, matrix)
LARGE = ("stim", "quimb")
MAX_WORK = 4e10        # operations x amplitudes; more would take many minutes
MAX_BRANCHES = 1024
MAX_SHOTS = 1_000_000
MAX_TABLE = 24         # classical bits kept as one probability table
SYMPY_SECONDS = 60
SHOWN = 256
P0, P1, X = [[1, 0], [0, 0]], [[0, 0], [0, 1]], [[0, 1], [1, 0]]
PAULI = {"X": lambda m: X, "Y": lambda m: [[0, -m.I], [m.I, 0]], "Z": lambda m: [[1, 0], [0, -1]]}


def _number(v, lo, hi, what):
    try:
        v = float(v)
    except (TypeError, ValueError):
        raise ValueError(f"{what} must be a number") from None
    if not lo <= v <= hi:
        raise ValueError(f"{what} must be between {lo:g} and {hi:g}")
    return v


def _noise(given):
    """Real-hardware imperfections, with the zero ones left out."""
    given = given or {}
    out = {k: _number(given.get(k) or 0, 0, 1, k) for k in ("p1", "p2", "readout")}
    out.update({k: _number(given.get(k) or 0, 0, 1e12, k) for k in ("t1_us", "t2_us")})
    out = {k: v for k, v in out.items() if v}
    if out.get("t1_us") and out.get("t2_us", 0) > 2 * out["t1_us"]:
        raise ValueError("T2 cannot be longer than twice T1")
    if out.get("t1_us") or out.get("t2_us"):
        out["gate1_ns"] = _number(given.get("gate1_ns", 35), 0, 1e9, "gate1_ns")
        out["gate2_ns"] = _number(given.get("gate2_ns", 300), 0, 1e9, "gate2_ns")
    return out


def _needs_density(circuit, noise):
    return any(op.kind == "noise" for op in circuit.ops) or any(noise.get(k) for k in ("p1", "p2", "t1_us", "t2_us"))


def _numeric_params(circuit):
    math_ns = backends.load("numpy").math
    out = []
    for op in circuit.ops:
        values = [complex(spec.evaluate(p, math_ns, circuit.values)) for p in op.params]
        if any(abs(v.imag) > 1e-12 for v in values):
            raise ValueError(f"{op.name}: parameters must be real")
        out.append([v.real for v in values])
    return out


def _choose(bundle, circuit, noise):
    name = bundle["circuit"]
    if name != "fast":
        return name
    if circuit.n <= LIMITS["numba"][_needs_density(circuit, noise)]:
        return "numba"
    try:
        backends.load("stim").translate(circuit, _numeric_params(circuit), noise)
        return "stim"
    except ValueError:
        return "quimb"


# ------------------------------------------------------------------ reading a numeric state
def _probs(a, n, density):
    return a.reshape(1 << n, 1 << n).diagonal().real.clip(0) if density else np.abs(a) ** 2


def _reduced(a, q, n, density):
    l, r = 1 << q, 1 << (n - 1 - q)
    if density:
        return np.einsum("aibajb->ij", a.reshape(l, 2, r, l, 2, r))
    v = np.moveaxis(a.reshape(l, 2, r), 1, 0).reshape(2, -1)
    return v @ v.conj().T


def _expectation(B, state, pauli, n, density):
    t = B.copy(state)
    bits = 2 * n if density else n
    for q, c in enumerate(pauli):
        if c != "I":
            t = B.apply(t, B.matrix(PAULI[c](B.math)), [q], [], bits)
    if density:
        return float(np.trace(B.array(t).reshape(1 << n, 1 << n)).real)
    return float(np.vdot(B.array(state), B.array(t)).real)


# ------------------------------------------------------------------ dense simulation
def _deferred(circuit):
    """Measurements nothing later depends on. Their outcomes are read off the final state."""
    out, qubits, read, written = set(), set(), set(), set()
    for i in range(len(circuit.ops) - 1, -1, -1):
        op = circuit.ops[i]
        if op.kind == "measure" and not op.cond and op.targets[0] not in qubits and op.bit not in read and op.bit not in written:
            out.add(i)
        qubits.update(op.qubits)
        read.update(op.cond[0] if op.cond else ())
        if op.kind == "measure":
            written.add(op.bit)
    return out


def _evolve(B, engine, circuit, noise, density, deferred):
    """[(classical bits, state)] at the end of the circuit."""
    n, m = circuit.n, B.math
    total = 2 * n if density else n

    def unitary(state, M, targets, controls=()):
        state = B.apply(state, B.matrix(M), list(targets), list(controls), total)
        if density:
            state = B.apply(state, B.matrix([[v.conjugate() for v in row] for row in M]), [t + n for t in targets], [c + n for c in controls], total)
        return state

    def channel(state, kraus, q):
        S = [[sum(K[i // 2][j // 2] * K[i % 2][j % 2].conjugate() for K in kraus) for j in range(4)] for i in range(4)]
        return B.apply(state, B.matrix(S), [q, q + n], [], total)

    def wear(state, op):
        """What an imperfect gate does to the qubits it touches.
        shortcut: idle qubits do not decay; add scheduling if circuit depth matters."""
        one = len(op.qubits) == 1
        for q in op.qubits:
            rate = noise.get("p1" if one else "p2")
            if rate:
                state = channel(state, spec.NOISE["depolarize"](m, m.number(rate)), q)
            t1, t2 = noise.get("t1_us"), noise.get("t2_us")
            t = noise.get("gate1_ns" if one else "gate2_ns", 0) * 1e-3
            if t1:
                state = channel(state, spec.NOISE["amplitude_damp"](m, m.number(1 - math.exp(-t / t1))), q)
            if t2:  # pure dephasing on top of what energy decay already causes
                extra = max(1 / t2 - (1 / (2 * t1) if t1 else 0), 0)
                state = channel(state, spec.NOISE["phase_damp"](m, m.number(1 - math.exp(-2 * t * extra))), q)
        return state

    def empty(state):
        if engine == "sympy":
            return not B.probabilities(state, n, density)
        return _probs(B.array(state), n, density).sum() < 1e-24

    branches = [((0,) * circuit.bits, B.initial(total))]
    started = time.perf_counter()
    for index, op in enumerate(circuit.ops):
        if index in deferred:
            continue
        if engine == "sympy" and time.perf_counter() - started > SYMPY_SECONDS:
            raise ValueError("SymPy needed more than a minute: exact arithmetic only suits small circuits")
        out = []
        for bits, state in branches:
            if op.cond and sum(bits[b] << i for i, b in enumerate(op.cond[0])) != op.cond[1]:
                out.append((bits, state))
            elif op.kind == "gate":
                state = unitary(state, spec.matrix_of(op, m, circuit.values), op.targets, op.controls)
                out.append((bits, wear(state, op) if noise else state))
            elif op.kind == "noise":
                out.append((bits, channel(state, spec.NOISE[op.name](m, spec.evaluate(op.params[0], m, circuit.values)), op.targets[0])))
            elif op.kind == "reset" and density:
                out.append((bits, channel(state, [P0, [[0, 1], [0, 0]]], op.targets[0])))
            else:  # measurement, or a reset of a pure state
                for outcome, P in ((0, P0), (1, P1)):
                    part = unitary(B.copy(state), P, op.targets)
                    if empty(part):
                        continue
                    if op.kind == "reset":
                        out.append((bits, unitary(part, X, op.targets) if outcome else part))
                        continue
                    wrong = noise.get("readout", 0)
                    for seen, chance in ((outcome, 1 - wrong), (1 - outcome, wrong)):
                        if chance:
                            b = list(bits)
                            b[op.bit] = seen
                            weighed = part if chance == 1 else B.scale(part, m.number(chance) if density else m.sqrt(m.number(chance)))
                            out.append((tuple(b), weighed))
        if density:  # branches that recorded the same bits can be added together
            merged = {}
            for bits, state in out:
                merged[bits] = B.add(merged[bits], state) if bits in merged else state
            out = list(merged.items())
        branches = out
        if len(branches) > MAX_BRANCHES:
            raise ValueError("Too many measurement outcomes to follow exactly; use the Fast bundle")
    return branches


def _sample(table, width, shots, seed):
    p = table / table.sum()
    counts = np.random.default_rng(seed).multinomial(shots, p)
    hit = np.nonzero(counts)[0]
    hit = hit[np.argsort(-counts[hit], kind="stable")][:SHOWN]
    return {format(i, f"0{width}b"): int(counts[i]) for i in hit}


def _numeric_results(B, circuit, noise, density, branches, deferred, shots, seed, observables):
    n = circuit.n
    states = [(bits, B.array(s)) for bits, s in branches]
    measured = any(op.kind == "measure" for op in circuit.ops)
    where = {circuit.ops[i].bit: circuit.ops[i].targets[0] for i in deferred}  # classical bit: qubit
    if measured:
        width = circuit.bits
        if width > MAX_TABLE:
            raise ValueError(f"More than {MAX_TABLE} classical bits: use the Fast bundle")
        table = np.zeros((2,) * width)
        qubits = [where[b] for b in sorted(where)]
        wrong = noise.get("readout", 0)
        for bits, a in states:
            p = _probs(a, n, density).reshape((2,) * n).sum(axis=tuple(q for q in range(n) if q not in qubits))
            p = np.transpose(p, [sorted(qubits).index(q) for q in qubits])  # axes in classical-bit order
            for axis in range(len(qubits) if wrong else 0):
                p = np.moveaxis(np.tensordot(np.array([[1 - wrong, wrong], [wrong, 1 - wrong]]), p, axes=(1, axis)), 0, axis)
            table[tuple(slice(None) if b in where else bits[b] for b in range(width))] += p
        table = table.ravel()
    else:
        width = n
        table = sum(_probs(a, n, density) for _, a in states)
    top = np.argpartition(-table, min(SHOWN, len(table)) - 1)[:SHOWN]
    top = sorted(top[table[top] > 1e-14], key=lambda i: (-round(float(table[i]), 12), i))
    out = dict(distribution=[dict(bits=format(i, f"0{width}b"), p=float(table[i])) for i in top],
               outcomes=int((table > 1e-14).sum()), bits_are="classical" if measured else "qubits", _table=table, _width=width)
    if shots:
        out["shots"] = _sample(table, width, shots, seed)
    if not density and len(states) == 1:
        a = states[0][1]
        big = np.nonzero(np.abs(a) > 1e-12)[0]
        out["amplitudes"] = len(big)
        big = np.sort(big[np.argsort(-np.abs(a[big]), kind="stable")][:SHOWN])
        out["statevector"] = [dict(basis=format(i, f"0{n}b"), re=float(a[i].real), im=float(a[i].imag)) for i in big]
    if n <= 5:
        d = 1 << n
        rho = sum(a.reshape(d, d) if density else np.outer(a, a.conj()) for _, a in states)
        out["density_matrix"] = dict(re=rho.real.round(12).tolist(), im=rho.imag.round(12).tolist())
    if n <= 20:
        out["bloch"] = []
        for q in range(n):
            r = sum(_reduced(a, q, n, density) for _, a in states)
            out["bloch"].append([float(2 * r[0, 1].real), float(-2 * r[0, 1].imag), float((r[0, 0] - r[1, 1]).real)])
    if observables:
        out["expectations"] = [sum(_expectation(B, s, p, n, density) for _, s in branches) for p in observables]
    return out


def _exact_results(B, circuit, noise, density, branches, deferred, shots, seed, observables):
    import sympy as sp

    n, m = circuit.n, B.math
    measured = any(op.kind == "measure" for op in circuit.ops)
    where = [(circuit.ops[i].bit, circuit.ops[i].targets[0]) for i in deferred]
    width = circuit.bits if measured else n
    wrong = m.number(noise["readout"]) if noise.get("readout") else 0
    table = {}
    for bits, state in branches:
        for i, p in B.probabilities(state, n, density).items():
            if not measured:
                outcomes = [(format(i, f"0{n}b"), p)]
            else:
                outcomes = [(list(bits), p)]
                for b, q in where:
                    seen = (i >> (n - 1 - q)) & 1
                    split = []
                    for key, v in outcomes:
                        for value, chance in ((seen, 1 - wrong), (1 - seen, wrong)):
                            if chance != 0:
                                k = list(key)
                                k[b] = value
                                split.append((k, v * chance))
                    outcomes = split
                outcomes = [("".join(map(str, k)), v) for k, v in outcomes]
            for key, v in outcomes:
                table[key] = table.get(key, 0) + v
    table = {k: sp.expand(v) for k, v in table.items()}
    symbolic = any(v.free_symbols for v in table.values())
    number = None if symbolic else {k: float(sp.re(sp.N(v))) for k, v in table.items()}
    order = sorted(table, key=(lambda k: k) if symbolic else (lambda k: (-round(number[k], 12), k)))[:SHOWN]
    out = dict(distribution=[dict(bits=k, p=None if symbolic else number[k], exact=B.show(table[k])[0]) for k in order],
               outcomes=len(table), bits_are="classical" if measured else "qubits", _table=number, _width=width)
    if shots and not symbolic:
        keys = sorted(table)
        p = np.array([number[k] for k in keys])
        counts = np.random.default_rng(seed).multinomial(shots, p / p.sum())
        out["shots"] = {k: int(c) for k, c in sorted(zip(keys, counts), key=lambda kc: -kc[1])[:SHOWN] if c}
    if not density and len(branches) == 1:
        state = branches[0][1]
        out["amplitudes"] = len(state)
        out["statevector"] = []
        for i in sorted(state)[:SHOWN]:
            text, v = B.show(state[i])
            out["statevector"].append(dict(basis=format(i, f"0{n}b"), exact=text, re=v.real if v is not None else None, im=v.imag if v is not None else None))
    if n <= 4:
        d = 1 << n
        rho = {}
        for _, state in branches:
            for key, v in B.density_entries(state, n, density).items():
                rho[key] = rho.get(key, 0) + v
        out["density_matrix"] = dict(exact=[[B.show(sp.expand(rho.get((i, j), sp.S.Zero)))[0] for j in range(d)] for i in range(d)])
    out["bloch"], out["bloch_exact"] = [], []
    for q in range(n):
        r = sp.zeros(2, 2)
        for _, state in branches:
            r += sp.Matrix(B.reduced(state, q, n, density))
        shown = [B.show(sp.expand(v)) for v in (r[0, 1] + r[1, 0], sp.I * (r[0, 1] - r[1, 0]), r[0, 0] - r[1, 1])]
        out["bloch_exact"].append([t for t, _ in shown])
        out["bloch"].append([v.real if v is not None else None for _, v in shown])
    if observables:
        shown = []
        for pauli in observables:
            gates = [(q, B.matrix(PAULI[c](m))) for q, c in enumerate(pauli) if c != "I"]
            shown.append(B.show(sum((B.expectation(s, gates, n, density) for _, s in branches), sp.S.Zero)))
        out["expectations"] = [v.real if v is not None else None for _, v in shown]
        out["expectations_exact"] = [t for t, _ in shown]
    return out


def _run(engine, circuit, noise, shots, seed, observables, settings):
    B = backends.load(engine)
    if engine in LARGE:
        shots = shots or 1000
        if shots * circuit.n > 2e8:
            raise ValueError("Too many shots for this many qubits; use fewer")
        if engine == "stim":
            r = B.run(circuit, _numeric_params(circuit), noise, shots, seed, observables, settings)
        else:
            math_ns = backends.load("numpy").math
            matrices = [np.array(spec.matrix_of(op, math_ns, circuit.values), complex) if op.kind == "gate" else None for op in circuit.ops]
            if _needs_density(circuit, noise) or noise:
                raise ValueError("The quimb provider does not model noise")
            r = B.run(circuit, matrices, noise, shots, seed, observables, settings)
        counts = r.pop("counts")
        order = sorted(counts, key=lambda k: (-counts[k], k))[:SHOWN]
        measured = any(op.kind == "measure" for op in circuit.ops)
        return dict(r, sampled=True, distribution=[dict(bits=k, p=counts[k] / shots) for k in order],
                    shots={k: counts[k] for k in order}, outcomes=len(counts), bits_are="classical" if measured else "qubits",
                    _table={k: c / shots for k, c in counts.items()}, _width=len(order[0]) if order else 0)
    density = _needs_density(circuit, noise)
    limit = LIMITS[engine][density]
    if circuit.n > limit:
        raise ValueError(f"{engine} holds at most {limit} qubits as a {'density matrix' if density else 'state vector'}. "
                         "The Fast bundle runs larger circuits if they use only Clifford gates or stay weakly entangled.")
    if len(circuit.ops) * 2.0 ** (2 * circuit.n if density else circuit.n) > MAX_WORK:
        raise ValueError("This circuit is too long for its size to simulate exactly")
    deferred = _deferred(circuit)
    branches = _evolve(B, engine, circuit, noise, density, deferred)
    results = _exact_results if engine == "sympy" else _numeric_results
    return dict(results(B, circuit, noise, density, branches, deferred, shots, seed, observables), density=density, sampled=False)


def _at(table, key):
    if isinstance(table, dict):
        return table.get(key, 0.0)
    return float(table[int(key, 2)]) if key else float(table[0])


def _verify(engine, circuit, noise, first, shots, seed, settings):
    """The same circuit on a second provider."""
    if first["_table"] is None:
        return dict(engine="numpy", error="results with symbols cannot be compared numerically")
    if engine in LARGE:
        other = "numpy" if circuit.n <= 20 else {"stim": "quimb", "quimb": "stim"}[engine]
    elif engine == "numpy":
        fits = circuit.n <= LIMITS["qutip"][_needs_density(circuit, noise)]
        other = "qutip" if fits and "qutip" in backends.installed() else "numba"
    else:
        other = "numpy"
    try:
        second = _run(other, circuit, noise, shots, seed + 1, [], settings)
    except ValueError as e:
        return dict(engine=other, error=str(e))
    a, b = first["_table"], second["_table"]
    if first["_width"] != second["_width"]:
        return dict(engine=other, error="The two providers report different numbers of bits")
    if not isinstance(a, dict) and not isinstance(b, dict):
        difference = float(np.abs(a - b).max())
    else:
        keys = set(a if isinstance(a, dict) else b) | {d["bits"] for d in first["distribution"] + second["distribution"]}
        difference = max(abs(_at(a, k) - _at(b, k)) for k in keys)
    sampled = first["sampled"] or second["sampled"]
    return dict(engine=other, max_difference=difference, sampled=sampled, expected_noise=2 / math.sqrt(shots or 1000) if sampled else 0.0)


def simulate(request):
    """request: {"circuit": {...}} or {"qasm": "..."}, and "settings": bundle, engine, mode, noise, shots, seed, verify, observables."""
    data = request.get("circuit") or spec.from_qasm(request.get("qasm"))
    circuit = spec.build(data)
    settings = request.get("settings") or {}
    mode = settings.get("mode") or "real"
    if mode not in ("real", "ideal"):
        raise ValueError(f"The mode must be 'ideal' or 'real', not {mode!r}")
    noise = _noise(settings.get("noise")) if mode == "real" else {}
    if mode == "ideal":
        circuit.ops = [op for op in circuit.ops if op.kind != "noise"]
    shots = int(_number(settings.get("shots") or 0, 0, MAX_SHOTS, "shots"))
    seed = int(_number(settings.get("seed") or 0, 0, 2**31, "seed"))
    observables = settings.get("observables") or []
    if not isinstance(observables, list) or len(observables) > 64 or any(not isinstance(p, str) or len(p) != circuit.n or set(p) - set("IXYZ") for p in observables):
        raise ValueError("Each observable is one of I, X, Y, Z for every qubit, such as ZZI")
    bundle = backends.bundle(settings.get("bundle") or "standard")
    engine = settings.get("engine") or _choose(bundle, circuit, noise)
    if engine not in LIMITS and engine not in LARGE:
        raise ValueError(f"There is no provider called {engine!r}")
    started = time.perf_counter()
    with np.errstate(all="ignore"):
        out = _run(engine, circuit, noise, shots, seed, observables, settings)
        if settings.get("verify"):
            out["verify"] = _verify(engine, circuit, noise, out, shots, seed, settings)
    del out["_table"], out["_width"]
    out.update(engine=engine, mode=mode, qubits=circuit.n, classical_bits=circuit.bits, noise=noise, seconds=time.perf_counter() - started)
    return out
