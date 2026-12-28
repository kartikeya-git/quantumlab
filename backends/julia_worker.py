"""Runs in its own process: Julia through juliacall, with Yao.jl for gates and QuantumToolbox.jl for states."""
import numpy as np

from worker import pack, serve, unpack

CODE = """
using LinearAlgebra, Yao
import QuantumToolbox as QT

function ql_apply!(state::Vector{ComplexF64}, M, targets, controls, n)
    block = matblock(Matrix{ComplexF64}(M))
    where = Tuple(Int(q) for q in targets)
    on = Tuple(Int(q) for q in controls)
    gate = isempty(on) ? put(Int(n), where => block) : control(Int(n), on, where => block)
    apply!(ArrayReg(state), gate)
    return nothing
end

function ql_solve(A, B)
    a = permutedims(Array{ComplexF64}(A), (2, 3, 1))
    b = permutedims(Array{ComplexF64}(B), (2, 3, 1))
    x = similar(b)
    Threads.@threads for w in axes(a, 3)
        x[:, :, w] = a[:, :, w] \\ b[:, :, w]
    end
    return permutedims(x, (3, 1, 2))
end

function ql_metrics(rho, n)
    r = QT.Qobj(Matrix{ComplexF64}(rho); dims = ntuple(_ -> 2, Int(n)))
    return (real(QT.purity(r)), real(QT.entropy_vn(r; base = 2)), n == 2 ? real(QT.concurrence(r)) : -1.0)
end
"""


def start():
    from juliacall import Main as jl

    jl.seval(CODE)
    states = {}
    Vector = jl.seval("Vector{ComplexF64}")

    def initial(out, n):
        s = np.zeros(1 << n, complex)
        s[0] = 1
        states[out] = Vector(s)

    def apply(s, M, targets, controls, n):
        jl.ql_apply_b(states[s], unpack(M), targets, controls, n)  # juliacall spells ! as _b

    def combine(out, value):
        states[out] = Vector(value)

    def metrics(rho, n):
        purity, entropy, concurrence = jl.ql_metrics(unpack(rho), n)
        return dict(purity=purity, entropy=entropy, concurrence=None if concurrence < 0 else concurrence)

    operations = dict(
        initial=initial, apply=apply, metrics=metrics,
        copy=lambda out, s: combine(out, np.asarray(states[s])),
        scale=lambda out, s, re, im: combine(out, np.asarray(states[s]) * complex(re, im)),
        add=lambda out, s, t: combine(out, np.asarray(states[s]) + np.asarray(states[t])),
        array=lambda s: pack(np.asarray(states[s])),
        solve=lambda A, B: pack(np.asarray(jl.ql_solve(unpack(A), unpack(B)))),
    )

    def handle(op, free=(), **request):
        for i in free:
            states.pop(i, None)
        return operations[op](**request)

    return handle


if __name__ == "__main__":
    serve(start)
