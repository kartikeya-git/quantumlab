"""Theory mode against textbook formulas and against the numeric engine with ideal parts."""
import math

import pytest
import sympy as sp

import engine
import presets
from circuits import spec
from engine.theory import circuit, model, theory

BY_ID = {p["id"]: p for p in presets.PRESETS}
FAST = ["mz", "eraser", "slit", "whitelight", "cavity", "fibre", "antibunching", "heralded", "heralded_mz", "hom", "bell", "franson"]


def results(name, **settings):
    return {r["key"]: r for r in theory(BY_ID[name]["scene"], settings)["results"]}


@pytest.mark.parametrize("name", FAST)
def test_same_shares_of_light_as_the_ideal_engine(name):
    p = BY_ID[name]
    got = engine.simulate(dict(p["scene"], mode="ideal"), dict(p["settings"], mode="ideal", fast=True))["detectors"]
    exact = {k[2:]: r["number"] for k, r in results(name).items() if k.startswith("n:")}
    measured = {k: got[k].get("photon_flux", got[k].get("rate")) for k in exact}
    a, b = sum(exact.values()), sum(measured.values())
    for k in exact:
        assert exact[k] / a == pytest.approx(measured[k] / b, abs=2e-3)


def test_mach_zehnder_fringe():
    plot = theory(BY_ID["mz"]["scene"], dict(plot=dict(symbol=r"\varphi", lo=0, hi=2 * math.pi, keys=["n:d1"])))["plot"]
    assert plot["y"][0] == pytest.approx([math.cos(x / 2) ** 2 for x in plot["x"]], abs=1e-9)


def test_hong_ou_mandel_and_bell():
    assert results("hom")["c:d1+d2"]["number"] == pytest.approx(0, abs=1e-9)
    assert results("antibunching")["c:d1+d2"]["number"] == 0
    assert "2.8284" in theory(BY_ID["bell"]["scene"])["bell"][-1]


def test_cavity_is_the_airy_formula():
    plot = theory(BY_ID["cavity"]["scene"], dict(plot=dict(symbol=r"\varphi", lo=0, hi=2 * math.pi, keys=["n:pm"])))["plot"]
    r2 = 0.95  # both mirrors
    assert plot["y"][0] == pytest.approx([(1 - r2) ** 2 / (1 + r2 * r2 + 2 * r2 * math.cos(x)) for x in plot["x"]], rel=1e-6)


def test_squeezed_quadrature():
    s = 0.5
    assert results("squeezing")["V"]["number"] == pytest.approx(math.exp(-2 * s), rel=1e-6)


def test_real_parts_do_not_change_theory_and_theory_runs_ideal():
    scene = dict(BY_ID["mz"]["scene"], mode="theory")
    scene["components"] = [dict(c, mode="real") for c in scene["components"]]
    a = engine.simulate(scene, dict(fast=True))["detectors"]
    b = engine.simulate(dict(BY_ID["mz"]["scene"], mode="ideal"), dict(fast=True))["detectors"]
    assert a["d1"]["power_w"] == pytest.approx(b["d1"]["power_w"])
    assert theory(scene)["results"][0]["number"] == pytest.approx(1)


def test_model_view_and_refusal_to_invent_one():
    assert len(model(dict(BY_ID["mz"]["scene"], mode="real"), {})["steps"]) == 8
    assert model(BY_ID["hom"]["scene"], {})["steps"] == []


def test_circuit_bell_state():
    d = circuit(spec.build(dict(qubits=2, ops=[dict(gate="h", qubits=[0]), dict(gate="cx", qubits=[0, 1])])))
    assert d["steps"][-1]["state"] == [r"|\psi\rangle=\frac{\sqrt{2}}{2}|00\rangle+\frac{\sqrt{2}}{2}|11\rangle"]


def test_server_route():
    import server
    out = server.equations(dict(what="circuit", circuit=dict(qubits=1, ops=[dict(gate="h", qubits=[0])])))
    assert len(out["steps"]) == 1
    assert server.ROUTES["/api/equations"] is server.equations
