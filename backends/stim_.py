"""Stim provider: Clifford circuits with Pauli noise, up to thousands of qubits, by sampling."""
import math

import numpy as np
import stim

PLAIN = {"id": "I", "x": "X", "y": "Y", "z": "Z", "h": "H", "s": "S", "sdg": "S_DAG", "sx": "SQRT_X", "sxdg": "SQRT_X_DAG",
         "cx": "CX", "cy": "CY", "cz": "CZ", "swap": "SWAP", "iswap": "ISWAP"}
QUARTERS = {"rz": ["I", "S", "Z", "S_DAG"], "p": ["I", "S", "Z", "S_DAG"], "u1": ["I", "S", "Z", "S_DAG"],
            "rx": ["I", "SQRT_X", "X", "SQRT_X_DAG"], "ry": ["I", "SQRT_Y", "Y", "SQRT_Y_DAG"]}


def _turns(angle, unit):
    """angle / unit if it is a whole number, else None."""
    k = angle / unit
    return round(k) if abs(k - round(k)) < 1e-9 else None


def _names(op, params):
    """[(stim instruction, qubits)] equal to the gate up to a global phase, or None if it is not Clifford."""
    q = op.qubits
    extra = len(op.controls) - {"cx": 1, "cy": 1, "cz": 1, "cp": 1, "cu1": 1, "crz": 1}.get(op.name, 0)
    if op.matrix is not None or extra:
        return None
    if op.name in PLAIN:
        return [(PLAIN[op.name], q)]
    if op.name in QUARTERS:
        k = _turns(params[0], math.pi / 2)
        return None if k is None else [(QUARTERS[op.name][k % 4], q)]
    if op.name in ("cp", "cu1"):
        k = _turns(params[0], math.pi)
        return None if k is None else [("CZ", q)] if k % 2 else []
    if op.name == "crz":
        k = _turns(params[0], math.pi)
        if k is None:
            return None
        return [[], [("S_DAG", q[:1]), ("CZ", q)], [("Z", q[:1])], [("S", q[:1]), ("CZ", q)]][k % 4]
    if op.name in ("u", "u3", "u2"):
        theta, phi, lam = params if len(params) == 3 else [math.pi / 2, *params]
        steps = [_turns(a, math.pi / 2) for a in (lam, theta, phi)]
        if None in steps:
            return None
        return [(QUARTERS[g][k % 4], q) for g, k in zip(("rz", "ry", "rz"), steps)]
    return None


def translate(circuit, params, noise):
    """(stim.Circuit, {classical bit: measurement record index}, readout rate) or raises ValueError."""
    out, record, taken = stim.Circuit(), {}, 0
    p1, p2, ro = noise.get("p1", 0), noise.get("p2", 0), noise.get("readout", 0)
    if noise.get("t1_us") or noise.get("t2_us"):
        raise ValueError("Stim cannot model T1 / T2 decay")
    for op, pr in zip(circuit.ops, params):
        if op.kind == "noise":
            if op.name == "amplitude_damp" or op.cond:
                raise ValueError("Stim models Pauli noise only")
            p = float(pr[0])
            if op.name == "phase_damp":
                p = (1 - math.sqrt(1 - p)) / 2  # the same channel written as a phase flip
            out.append({"bit_flip": "X_ERROR", "phase_flip": "Z_ERROR", "phase_damp": "Z_ERROR", "depolarize": "DEPOLARIZE1"}[op.name], op.targets, p)
            continue
        if op.kind == "measure":
            if op.cond:
                raise ValueError("Stim cannot make a measurement conditional")
            out.append("M", op.targets, ro)
            record[op.bit], taken = taken, taken + 1
            continue
        if op.kind == "reset":
            if op.cond:
                raise ValueError("Stim cannot make a reset conditional")
            out.append("R", op.targets)
            continue
        if op.cond:
            (bits, value) = op.cond
            if len(bits) != 1 or op.name not in ("x", "y", "z"):
                raise ValueError("Stim can only condition X, Y or Z on a single bit")
            gate = op.name.upper()
            if not value:  # "if the bit is 0": always apply, then undo when it is 1
                out.append(gate, op.targets)
            if bits[0] in record:
                out.append(f"C{gate}", [stim.target_rec(record[bits[0]] - taken), op.targets[0]])
            continue
        names = _names(op, pr)
        if names is None:
            raise ValueError(f"{op.name} with these values is not a Clifford gate, which is all Stim can run")
        for name, q in names:
            out.append(name, q)
        rate = p1 if len(op.qubits) == 1 else p2
        if rate:
            out.append("DEPOLARIZE1", op.qubits, rate)
    return out, record, ro


def run(circuit, params, noise, shots, seed, observables, options):
    program, record, ro = translate(circuit, params, noise)
    program.append("I", [circuit.n - 1])  # so that untouched qubits still exist
    measured = bool(record)
    sampled = program.copy()
    if not measured:
        sampled.append("M", range(circuit.n), ro)
        record = {q: q for q in range(circuit.n)}
    width = circuit.bits if measured else circuit.n
    rows = sampled.compile_sampler(seed=seed).sample(shots)
    bits = np.zeros((shots, width), bool)
    for b, r in record.items():
        bits[:, b] = rows[:, r]
    keys, counts = np.unique(bits, axis=0, return_counts=True)
    out = dict(counts={"".join("1" if v else "0" for v in k): int(c) for k, c in zip(keys, counts)})
    if observables:
        if measured or noise or any(op.kind != "gate" or op.cond for op in circuit.ops):
            raise ValueError("Stim gives expectation values for noiseless circuits without measurements")
        sim = stim.TableauSimulator()
        sim.do(program)
        out["expectations"] = [int(sim.peek_observable_expectation(stim.PauliString(p.replace("I", "_")))) for p in observables]
    return out
