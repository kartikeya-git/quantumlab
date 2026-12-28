"""The Precision bundle's second opinions must agree with the app, or with each other."""
import pytest

import engine
from backends.worker import ready
from presets import PRESETS, c

PRESET = {p["id"]: p for p in PRESETS}


def rows(scene, settings=()):
    out = engine.simulate(scene, dict(settings, bundle="precision"))["checks"]
    assert not [r for r in out if "failed" in r["note"]], out
    return {r["check"]: r for r in out}


def test_slit_pattern_matches_diffractio():
    found = rows(PRESET["slit"]["scene"])
    assert found["Diffraction pattern on Camera"]["difference"] < 1e-4


def test_iris_diffraction_from_poppy():
    scene = dict(components=[c("l", "laser", -300, 0), c("i", "iris", 0, 0, diameter_mm=1.0), c("pm", "powermeter", 500, 0, diameter_mm=2.0)])
    r = rows(scene)["Light on pm behind i"]
    # POPPY against a Hankel-transform integral of the same opening gives 0.911; the app has no diffraction here (0.853)
    assert r["library"] == pytest.approx(0.911, abs=0.003) and r["app"] == pytest.approx(0.853, abs=0.003)


def test_fibre_and_crystal():
    found = rows(PRESET["fibre"]["scene"], PRESET["fibre"]["settings"])
    assert found["Fibre f1 at 810 nm: guided modes"]["library"] == 1
    assert found["Fibre f1 at 810 nm: effective index"]["difference"] < 0.003
    assert found["Fibre f1 at 810 nm: mode field diameter"]["library"] == pytest.approx(5.5, abs=0.3)
    assert found["Pair crystal: poling period"]["library"] == pytest.approx(10.0, abs=0.3)  # the usual ppKTP value
    assert found["Pair crystal: emission bandwidth"]["difference"] < 0.1
    assert found["Pair crystal: best heralded-photon purity"]["difference"] < 0.05


@pytest.mark.skipif(not ready("finesse"), reason="Finesse is not set up: setup_extras.py finesse")
@pytest.mark.parametrize("roc", [0, 200])
def test_cavity_matches_finesse(roc):
    scene = dict(components=[c("l", "laser", -300, 0, linewidth_mhz=0), c("c1", "coupler", 0, 0, R=0.95, roc_mm=roc),
                             c("c2", "coupler", 100, 0, 180, R=0.9, loss=0.01), c("pm", "powermeter", 300, 0)])
    found = rows(scene)
    for what in ("free spectral range", "linewidth", "peak transmission"):
        assert found[f"Cavity c1 and c2: {what}"]["difference"] < 1e-6
    if roc:
        assert found["Cavity c1 and c2: waist of its own mode"]["library"] == pytest.approx(160.55, abs=0.1)
