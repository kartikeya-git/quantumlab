"""quimb provider: the state as a matrix product state. Large circuits work while entanglement stays low."""
import numpy as np
import quimb.tensor as qtn

PAULI = {"X": np.array([[0, 1], [1, 0]]), "Y": np.array([[0, -1j], [1j, 0]]), "Z": np.diag([1, -1])}
MAX_BOND = 256


def sample(psi, shots, seed, chunk=10_000):
    """Bits of a matrix product state, one row per shot. quimb draws one shot at a time, about
    30 ms each on 100 qubits, so all shots are walked along the chain together here."""
    psi = psi.canonicalize(0)  # a copy, centred on site 0: everything right of a site drops out of the probabilities
    psi.permute_arrays("lpr")
    sites = [np.asarray(a) for a in psi.arrays]
    sites[0] = sites[0][None]
    sites[-1] = sites[-1][..., None]
    rng = np.random.default_rng(seed)
    out = np.empty((shots, len(sites)), np.int8)
    for start in range(0, shots, chunk):
        n = min(chunk, shots - start)
        rows, left = np.arange(n), np.ones((n, 1))
        for i, A in enumerate(sites):
            v = np.einsum("sl,lpr->spr", left, A, optimize=True)
            p = (np.abs(v) ** 2).sum(2)
            bit = (rng.random(n) * p.sum(1) >= p[:, 0]).astype(np.int8)
            out[start:start + n, i] = bit
            left = v[rows, bit] / np.sqrt(p[rows, bit])[:, None]
    return out


def run(circuit, matrices, noise, shots, seed, observables, options):
    if noise:
        raise ValueError("The quimb provider does not model noise")
    measured = {}  # classical bit: qubit
    used = set()
    for op in circuit.ops:
        if op.kind == "measure" and op.cond is None:
            measured[op.bit] = op.targets[0]
            used.add(op.targets[0])
        elif op.kind != "gate" or op.cond or used & set(op.qubits):
            raise ValueError("The quimb provider takes gates, then measurements at the end")
        if len(op.qubits) > 4:
            raise ValueError("The quimb provider takes gates on at most 4 qubits")
    bond = min(int(options.get("max_bond") or MAX_BOND), 1024)
    state = qtn.CircuitMPS(circuit.n, max_bond=bond)
    for op, M in zip(circuit.ops, matrices):
        if op.kind != "gate":
            continue
        if op.controls:
            dim = len(M) << len(op.controls)
            full = np.eye(dim, dtype=complex)
            full[dim - len(M):, dim - len(M):] = M
            M = full
        state.apply_gate_raw(np.asarray(M, complex), op.qubits)
    bits = sample(state.psi, shots, seed)
    if measured:
        classical = np.zeros((shots, circuit.bits), np.int8)
        for b, q in measured.items():
            classical[:, b] = bits[:, q]
        bits = classical
    keys, numbers = np.unique(bits, axis=0, return_counts=True)
    out = dict(counts={"".join(map(str, k)): int(c) for k, c in zip(keys, numbers)})
    fidelity = float(np.real(state.fidelity_estimate()))
    if fidelity < 0.999999:
        out["warning"] = f"The state was compressed to fit (estimated fidelity {fidelity:.4f})"
    if observables:
        values = []
        for p in observables:
            where = [q for q, c in enumerate(p) if c != "I"]
            if len(where) > 8:
                raise ValueError("The quimb provider takes observables on at most 8 qubits")
            G = np.eye(1)
            for q in where:
                G = np.kron(G, PAULI[p[q]])
            values.append(float(np.real(state.local_expectation(G, tuple(where)))) if where else 1.0)
        out["expectations"] = values
    return out
