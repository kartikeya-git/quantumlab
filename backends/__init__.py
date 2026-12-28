"""Swappable providers for each job, grouped into bundles.

A provider is one module here. Libraries are imported when first used, so a missing one
disables one option and nothing else.

Dense circuit providers (numpy, numba, sympy, qutip, deepquantum) share a small interface used by
circuits/run.py: math, matrix, initial, apply, copy, scale, add, array.
Large-circuit providers (stim, quimb) run a whole circuit themselves.
"""
import contextlib
import contextvars
import importlib
import importlib.util

PROVIDERS = {  # name: package that has to be installed
    "numpy": "numpy", "numba": "numba", "sympy": "sympy", "qutip": "qutip",
    "deepquantum": "deepquantum", "stim": "stim", "quimb": "quimb", "julia": "juliacall",
}
SOLVERS = ("numpy", "numba", "julia")  # providers that can solve the bench network numerically

# What each bundle uses for each job. The detector, source and part physics is the app's own NumPy code in all of them.
JOBS = {"network": "Solve the optical network", "formula": "Formulas", "circuits": "Circuits", "checks": "Optics second opinions",
        "states": "States from the bench", "verify": "Verify"}
_SHARED = dict(formula="SymPy", states="NumPy", checks="none")


def _bundle(label, about, solve, circuit, uses, formula=None, checks=False):
    return dict(label=label, about=about, solve=solve, circuit=circuit, formula=formula, checks=checks, uses=dict(_SHARED, **uses))


BUNDLES = {
    "standard": _bundle("Standard", "NumPy. Everyday work.", "numpy", "numpy",
                        dict(network="NumPy", circuits="NumPy", verify="Numba for the bench, QuTiP for circuits")),
    "fast": _bundle("Fast", "Numba, with Stim and quimb for large circuits.", "numba", "fast",
                    dict(network="Numba", circuits="Numba, then Stim or quimb when large", verify="NumPy, or Stim against quimb")),
    "precision": _bundle("Precision", "NumPy, with other optics libraries checking the bench.", "numpy", "numpy",
                         dict(network="NumPy", circuits="NumPy", verify="Numba for the bench, QuTiP for circuits",
                              checks="diffractio (slits), POPPY (irises), pyMMF (fibres), SPDCalc and NeedALight (pair crystals), Finesse (cavities)"),
                         checks=True),
    "exact": _bundle("Exact", "SymPy: formulas and exact values for small systems.", "numpy", "sympy",
                     dict(network="NumPy", circuits="SymPy", verify="Numba for the bench, NumPy for circuits"), formula="sympy"),
    "julia": _bundle("Julia", "Julia does the linear algebra and, with Yao.jl, the circuits. Slow to start.", "julia", "julia",
                     dict(network="Julia LinearAlgebra", circuits="Yao.jl", states="NumPy, checked by QuantumToolbox.jl",
                          verify="NumPy")),
}


def installed():
    from .worker import ready
    return [n for n, package in PROVIDERS.items() if importlib.util.find_spec(package) and (n != "julia" or ready("julia"))]


def load(name):
    if name not in PROVIDERS:
        raise ValueError(f"There is no provider called {name!r}")
    try:
        return importlib.import_module(f".{name}_", __name__)
    except ImportError as e:
        raise ValueError(f"{name} is not installed, so this option is unavailable ({e})") from e


def bundle(name):
    if name not in BUNDLES:
        raise ValueError(f"There is no bundle called {name!r}")
    return BUNDLES[name]


_solver = contextvars.ContextVar("solver", default="numpy")


@contextlib.contextmanager
def using_solver(name):
    """Every network solve inside this block goes to the named provider."""
    if name not in SOLVERS:
        raise ValueError(f"{name} cannot solve the bench network numerically")
    token = _solver.set(name)
    try:
        yield
    finally:
        _solver.reset(token)


def solve(A, B):
    """Batched A x = B with A (n, m, m) and B (n, m, k)."""
    return load(_solver.get()).solve(A, B)
