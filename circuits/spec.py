"""A quantum circuit: what it may contain, how it is read from JSON or OpenQASM 2, and its gate matrices.

Qubit 0 is the leftmost bit of a basis label. Rotations follow exp(-i angle sigma / 2).
Parameters may be numbers or short expressions such as "pi/4" or "theta/2". They are read with a
small parser and never executed as code, because circuits arrive from files and over HTTP.
"""
import ast
import math
import re
from dataclasses import dataclass

import numpy as np

MAX_QUBITS = 2000
MAX_OPS = 50_000
MAX_BITS = 2000


# ------------------------------------------------------------------ gate matrices, for any math namespace
def _phase(m, a):
    return [[1, 0], [0, m.exp(m.I * a)]]


def _rx(m, a):
    c, s = m.cos(a / 2), m.sin(a / 2)
    return [[c, -m.I * s], [-m.I * s, c]]


def _ry(m, a):
    c, s = m.cos(a / 2), m.sin(a / 2)
    return [[c, -s], [s, c]]


def _rz(m, a):
    return [[m.exp(-m.I * a / 2), 0], [0, m.exp(m.I * a / 2)]]


def _u(m, theta, phi, lam):
    c, s = m.cos(theta / 2), m.sin(theta / 2)
    return [[c, -m.exp(m.I * lam) * s], [m.exp(m.I * phi) * s, m.exp(m.I * (phi + lam)) * c]]


def _h(m):
    h = m.number(1) / m.sqrt(m.number(2))
    return [[h, h], [h, -h]]


def _sx(m, sign):
    a, b = (m.number(1) + sign * m.I) / 2, (m.number(1) - sign * m.I) / 2
    return [[a, b], [b, a]]


def _rzz(m, a):
    lo, hi = m.exp(-m.I * a / 2), m.exp(m.I * a / 2)
    return [[lo, 0, 0, 0], [0, hi, 0, 0], [0, 0, hi, 0], [0, 0, 0, lo]]


_X = lambda m: [[0, 1], [1, 0]]
_Y = lambda m: [[0, -m.I], [m.I, 0]]
_Z = lambda m: [[1, 0], [0, -1]]
_SWAP = lambda m: [[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]]

# name: (control qubits, target qubits, parameters, matrix on the targets)
GATES = {
    "id": (0, 1, 0, lambda m: [[1, 0], [0, 1]]), "x": (0, 1, 0, _X), "y": (0, 1, 0, _Y), "z": (0, 1, 0, _Z), "h": (0, 1, 0, _h),
    "s": (0, 1, 0, lambda m: _phase(m, m.pi / 2)), "sdg": (0, 1, 0, lambda m: _phase(m, -m.pi / 2)),
    "t": (0, 1, 0, lambda m: _phase(m, m.pi / 4)), "tdg": (0, 1, 0, lambda m: _phase(m, -m.pi / 4)),
    "sx": (0, 1, 0, lambda m: _sx(m, 1)), "sxdg": (0, 1, 0, lambda m: _sx(m, -1)),
    "rx": (0, 1, 1, _rx), "ry": (0, 1, 1, _ry), "rz": (0, 1, 1, _rz), "p": (0, 1, 1, _phase), "u1": (0, 1, 1, _phase),
    "u2": (0, 1, 2, lambda m, p, l: _u(m, m.pi / 2, p, l)), "u3": (0, 1, 3, _u), "u": (0, 1, 3, _u),
    "swap": (0, 2, 0, _SWAP), "iswap": (0, 2, 0, lambda m: [[1, 0, 0, 0], [0, 0, m.I, 0], [0, m.I, 0, 0], [0, 0, 0, 1]]),
    "rzz": (0, 2, 1, _rzz),
    "cx": (1, 1, 0, _X), "cy": (1, 1, 0, _Y), "cz": (1, 1, 0, _Z), "ch": (1, 1, 0, _h),
    "cp": (1, 1, 1, _phase), "cu1": (1, 1, 1, _phase), "crx": (1, 1, 1, _rx), "cry": (1, 1, 1, _ry), "crz": (1, 1, 1, _rz), "cu3": (1, 1, 3, _u),
    "ccx": (2, 1, 0, _X), "ccz": (2, 1, 0, _Z), "cswap": (1, 2, 0, _SWAP),
}


def _flip(pauli):
    return lambda m, p: [[[m.sqrt(1 - p) * v for v in row] for row in [[1, 0], [0, 1]]], [[m.sqrt(p) * v for v in row] for row in pauli(m)]]


# name: Kraus operators of a one-qubit noise channel with strength p
NOISE = {
    "bit_flip": _flip(_X),
    "phase_flip": _flip(_Z),
    "depolarize": lambda m, p: [[[m.sqrt(1 - p), 0], [0, m.sqrt(1 - p)]]] + [[[m.sqrt(p / 3) * v for v in row] for row in P(m)] for P in (_X, _Y, _Z)],
    "amplitude_damp": lambda m, p: [[[1, 0], [0, m.sqrt(1 - p)]], [[0, m.sqrt(p)], [0, 0]]],
    "phase_damp": lambda m, p: [[[1, 0], [0, m.sqrt(1 - p)]], [[0, 0], [0, m.sqrt(p)]]],
}


# ------------------------------------------------------------------ expressions
def evaluate(value, m, values=None):
    """A number or a short expression in the math namespace m. Unknown names become symbols if m has them."""
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if not math.isfinite(value):
            raise ValueError("A parameter must be a finite number")
        return m.number(value)
    if not isinstance(value, str) or len(value) > 200:
        raise ValueError("A parameter must be a number or a short expression")
    try:
        tree = ast.parse(value.strip(), mode="eval").body
    except (SyntaxError, ValueError, RecursionError):
        raise ValueError(f"Cannot read the expression {value!r}") from None

    def walk(node):
        v = read(node)
        if getattr(m, "bounded", False) and not abs(v) <= 1e15:  # also catches nan
            raise ValueError(f"The expression {value!r} grows too large")
        return v

    def read(node):
        if isinstance(node, ast.Constant) and type(node.value) in (int, float) and abs(node.value) <= 1e12:
            return m.number(node.value)
        if isinstance(node, ast.Name) and len(node.id) <= 30:
            if node.id == "pi":
                return m.pi
            if node.id == "i":
                return m.I
            if values and node.id in values:
                return evaluate(values[node.id], m)
            if m.symbol:
                return m.symbol(node.id)
            raise ValueError(f"{node.id} has no value. Give it one, or use the Exact bundle to keep it as a symbol")
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            return walk(node.operand) if isinstance(node.op, ast.UAdd) else -walk(node.operand)
        if isinstance(node, ast.BinOp):
            if isinstance(node.op, ast.Pow):  # no towers of powers: they would never finish
                power = node.right.operand if isinstance(node.right, ast.UnaryOp) else node.right
                small = isinstance(power, ast.Constant) and type(power.value) in (int, float) and abs(power.value) <= 8
                if not small or any(isinstance(n, ast.Pow) for n in ast.walk(node.left)):
                    raise ValueError(f"Powers must be simple and small: {value!r}")
                return walk(node.left) ** walk(node.right)
            a, b = walk(node.left), walk(node.right)
            if isinstance(node.op, ast.Add):
                return a + b
            if isinstance(node.op, ast.Sub):
                return a - b
            if isinstance(node.op, ast.Mult):
                return a * b
            if isinstance(node.op, ast.Div):
                if b == 0:
                    raise ValueError(f"Division by zero in {value!r}")
                return a / b
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in ("sqrt", "sin", "cos", "exp") and len(node.args) == 1 and not node.keywords:
            return getattr(m, node.func.id)(walk(node.args[0]))
        raise ValueError(f"Not allowed in an expression: {value!r}")

    try:
        return walk(tree)
    except (OverflowError, ZeroDivisionError, RecursionError):
        raise ValueError(f"Cannot evaluate {value!r}") from None


# ------------------------------------------------------------------ circuit
@dataclass
class Op:
    kind: str                 # gate | noise | measure | reset
    name: str
    targets: tuple
    controls: tuple = ()
    params: tuple = ()
    cond: tuple = None        # (classical bits, value), bit 0 of value belongs to the first bit
    bit: int = None           # classical bit written by a measurement
    matrix: list = None       # custom unitary, entries as numbers or expressions

    @property
    def qubits(self):
        return self.controls + self.targets


@dataclass
class Circuit:
    n: int
    ops: list
    bits: int
    values: dict


def _index(v, limit, what):
    if not isinstance(v, int) or isinstance(v, bool) or not 0 <= v < limit:
        raise ValueError(f"{what} {v!r} does not exist")
    return v


def _unitary(matrix, k, values):
    if not isinstance(matrix, list) or len(matrix) != 1 << k or any(not isinstance(r, list) or len(r) != 1 << k for r in matrix):
        raise ValueError(f"A custom gate on {k} qubit(s) needs a {1 << k} x {1 << k} matrix")
    probe = _Numbers
    U = np.array([[evaluate(v, probe, values) for v in row] for row in matrix], complex)
    if not np.allclose(U.conj().T @ U, np.eye(len(U)), atol=1e-9):
        raise ValueError("A custom gate's matrix must be unitary")
    return matrix


class _Numbers:  # plain Python math, for checking
    pi, I, symbol, number, bounded = math.pi, 1j, None, complex, True
    sqrt, sin, cos, exp = (staticmethod(f) for f in (np.sqrt, np.sin, np.cos, np.exp))


class _Probe(_Numbers):  # every angle is tried as plain numbers first: exact arithmetic would hang on exp(exp(100))
    symbol = staticmethod(lambda name: 0.7368)


def build(data):
    """Circuit from {"qubits": n, "ops": [...], "values": {...}}, checking everything."""
    if not isinstance(data, dict):
        raise ValueError("A circuit is an object with 'qubits' and 'ops'")
    n = data.get("qubits")
    if not isinstance(n, int) or isinstance(n, bool) or not 1 <= n <= MAX_QUBITS:
        raise ValueError(f"A circuit needs 1 to {MAX_QUBITS} qubits")
    raw = data.get("ops", [])
    if not isinstance(raw, list) or len(raw) > MAX_OPS:
        raise ValueError(f"A circuit may have up to {MAX_OPS} operations")
    values = data.get("values") or {}
    if not isinstance(values, dict):
        raise ValueError("'values' maps parameter names to numbers")
    ops, bits = [], 0
    for item in raw:
        if not isinstance(item, dict):
            raise ValueError("Each operation is an object with 'gate' and 'qubits'")
        name = item.get("gate")
        if name == "barrier":
            continue
        qubits = tuple(_index(q, n, "Qubit") for q in item.get("qubits", ()))
        if len(set(qubits)) != len(qubits):
            raise ValueError(f"{name}: each qubit may appear once")
        params = tuple(item.get("params") or ())
        cond = None
        if item.get("if") is not None:
            c = item["if"]
            where = [c["bit"]] if "bit" in c else c["bits"]
            where = tuple(_index(b, MAX_BITS, "Classical bit") for b in where)
            cond = (where, _index(c["value"], 1 << len(where), "Condition value"))
            bits = max(bits, max(where, default=-1) + 1)
        if name == "measure":
            if len(qubits) != 1:
                raise ValueError("A measurement acts on one qubit")
            bit = _index(item.get("bit", qubits[0]), MAX_BITS, "Classical bit")
            bits = max(bits, bit + 1)
            ops.append(Op("measure", name, qubits, cond=cond, bit=bit))
        elif name == "reset":
            if len(qubits) != 1:
                raise ValueError("A reset acts on one qubit")
            ops.append(Op("reset", name, qubits, cond=cond))
        elif name in NOISE:
            if len(qubits) != 1 or len(params) != 1:
                raise ValueError(f"{name} acts on one qubit with one strength")
            p = evaluate(params[0], _Numbers, values).real
            if not 0 <= p <= 1:
                raise ValueError(f"{name}: the strength must be between 0 and 1")
            ops.append(Op("noise", name, qubits, params=params, cond=cond))
        else:
            extra = tuple(_index(q, n, "Qubit") for q in item.get("controls", ()))
            if name == "unitary":
                nc, nt, np_ = 0, len(qubits), 0
                if not 1 <= nt <= 4:
                    raise ValueError("A custom gate acts on 1 to 4 qubits")
                matrix = _unitary(item.get("matrix"), nt, values)
            elif name in GATES:
                nc, nt, np_, _ = GATES[name]
                matrix = None
            else:
                raise ValueError(f"Unknown gate {name!r}")
            if len(qubits) != nc + nt or len(params) != np_:
                raise ValueError(f"{name} takes {nc + nt} qubit(s) and {np_} parameter(s)")
            controls, targets = extra + qubits[:nc], qubits[nc:]
            if len(set(controls + targets)) != len(controls + targets):
                raise ValueError(f"{name}: each qubit may appear once")
            for p in params:
                evaluate(p, _Probe, values)
            ops.append(Op("gate", name, targets, controls, params, cond, matrix=matrix))
    return Circuit(n, ops, bits, values)


def matrix_of(op, m, values):
    """The operation's matrix on its target qubits, in the math namespace m."""
    if op.matrix is not None:
        return [[evaluate(v, m, values) for v in row] for row in op.matrix]
    return GATES[op.name][3](m, *(evaluate(p, m, values) for p in op.params))


# ------------------------------------------------------------------ OpenQASM 2
def _split(text):
    """Split at commas that are not inside brackets."""
    out, depth, last = [], 0, 0
    for i, ch in enumerate(text):
        depth += ch in "(["
        depth -= ch in ")]"
        if ch == "," and depth == 0:
            out.append(text[last:i])
            last = i + 1
    return [p.strip() for p in out + [text[last:]] if p.strip()]


def from_qasm(text):
    """The dictionary form of an OpenQASM 2 program (without custom gate definitions)."""
    if not isinstance(text, str) or len(text) > 1_000_000:
        raise ValueError("The OpenQASM program is missing or too long")
    text = re.sub(r"//[^\n]*", "", text)
    if re.search(r"(^|;)\s*(gate|opaque)\b", text):
        raise ValueError("Custom gate definitions in OpenQASM are not supported")
    qregs, cregs, ops, n, bits = {}, {}, [], 0, 0

    def wires(arg, regs):
        m = re.fullmatch(r"(\w+)\s*(?:\[\s*(\d+)\s*\])?", arg)
        if not m or m[1] not in regs:
            raise ValueError(f"OpenQASM: unknown register in {arg!r}")
        start, size = regs[m[1]]
        if m[2] is None:
            return list(range(start, start + size))
        if int(m[2]) >= size:
            raise ValueError(f"OpenQASM: {arg} is outside its register")
        return [start + int(m[2])]

    for line in (s.strip() for s in text.split(";")):
        if not line or line.startswith(("OPENQASM", "include")):
            continue
        if len(line) > 1000:  # the patterns below slow down badly on huge statements
            raise ValueError("OpenQASM: a statement is too long")
        cond = None
        m = re.match(r"if\s*\(\s*(\w+)\s*==\s*(\d{1,9})\s*\)\s*(.*)", line, re.S)
        if m:
            cond, line = dict(bits=wires(m[1], cregs), value=int(m[2])), m[3]
        m = re.fullmatch(r"(qreg|creg)\s+(\w+)\s*\[\s*(\d{1,4})\s*\]", line)
        if m:
            size = int(m[3])
            if m[1] == "qreg":
                qregs[m[2]], n = (n, size), n + size
            else:
                cregs[m[2]], bits = (bits, size), bits + size
            if n > MAX_QUBITS or bits > MAX_BITS:
                raise ValueError("OpenQASM: too many qubits or bits")
            continue
        m = re.fullmatch(r"measure\s+(.+?)\s*->\s*(.+)", line, re.S)
        if m:
            q, c = wires(m[1].strip(), qregs), wires(m[2].strip(), cregs)
            if len(q) != len(c):
                raise ValueError("OpenQASM: a measurement needs as many bits as qubits")
            ops += [dict(gate="measure", qubits=[a], bit=b, **({"if": cond} if cond else {})) for a, b in zip(q, c)]
            continue
        m = re.fullmatch(r"([A-Za-z_]\w*)\s*(?:\((.*)\))?\s*([^()]+)", line, re.S)
        if not m:
            raise ValueError(f"OpenQASM: cannot read {line[:60]!r}")
        name = {"U": "u3", "CX": "cx"}.get(m[1], m[1])
        if name == "barrier":
            continue
        params = _split(m[2] or "")
        args = [wires(a, qregs) for a in _split(m[3])]
        width = max((len(a) for a in args), default=0)
        if any(len(a) not in (1, width) for a in args):
            raise ValueError(f"OpenQASM: register sizes differ in {line[:60]!r}")
        for i in range(width):  # a whole register as an argument repeats the gate along it
            op = dict(gate=name, qubits=[a[i % len(a)] for a in args])
            if params:
                op["params"] = params
            if cond:
                op["if"] = cond
            ops.append(op)
        if len(ops) > MAX_OPS:
            raise ValueError("OpenQASM: too many operations")
    if not n:
        raise ValueError("OpenQASM: the program declares no qubits")
    return dict(qubits=n, ops=ops)


def to_qasm(circuit):
    """OpenQASM 2. Each classical bit gets its own register, so that one-bit conditions can be written."""
    out = ['OPENQASM 2.0;', 'include "qelib1.inc";', f"qreg q[{circuit.n}];"]
    out += [f"creg c{b}[1];" for b in range(circuit.bits)]
    for op in circuit.ops:
        if op.kind == "noise" or op.matrix is not None:
            raise ValueError("Noise and custom gates have no OpenQASM 2 form")
        prefix = ""
        if op.cond:
            where, value = op.cond
            if len(where) != 1:
                raise ValueError("Conditions on several bits have no form in this export")
            prefix = f"if(c{where[0]}=={value}) "
        if op.kind == "measure":
            out.append(f"{prefix}measure q[{op.targets[0]}] -> c{op.bit}[0];")
            continue
        if op.kind == "gate" and len(op.controls) != GATES[op.name][0]:
            raise ValueError("Extra control qubits have no OpenQASM 2 form")
        params = f"({','.join(str(p) for p in op.params)})" if op.params else ""
        out.append(f"{prefix}{op.name}{params} {','.join(f'q[{q}]' for q in op.qubits)};")
    return "\n".join(out) + "\n"
