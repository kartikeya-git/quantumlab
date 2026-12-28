"""Optical components: catalogue, geometry and physical response.

Conventions
  * Scene files use mm and degrees; everything in here is SI.
  * Fields evolve as exp(i(kz - wt)), so a delay tau multiplies by exp(+i w tau).
  * A component's local +x axis is the direction light travels through it. Sources emit
    along +x, detectors and mirrors face -x.
  * Jones vectors are given in the (H, V) basis of the ray, see `basis`.
"""
import cmath
import math

import numpy as np

import coatings

C = 299792458.0
HBAR = 1.054571817e-34
N_AIR = 1.00027
IN = 12.7e-3  # radius of a one-inch optic


# ---------------------------------------------------------------- materials
def _um2(w):
    return (2 * math.pi * C / np.asarray(w) * 1e6) ** 2


def _sellmeier(terms, base=1.0, ir=0.0):
    """n(w) from n^2 = base + sum B l^2/(l^2 - C) - ir l^2, wavelength in um."""
    def n(w):
        l2 = _um2(w)
        return np.sqrt(base + sum(b * l2 / (l2 - c) for b, c in terms) - ir * l2)
    return n


silica = _sellmeier([(0.6961663, 0.0684043**2), (0.4079426, 0.1162414**2), (0.8974794, 9.896161**2)])
bk7 = _sellmeier([(1.03961212, 0.00600069867), (0.231792344, 0.0200179144), (1.01046945, 103.560653)])
caf2 = _sellmeier([(0.5675888, 0.050263605**2), (0.4710914, 0.1003909**2), (3.8484723, 34.649040**2)])
ktp_y = _sellmeier([(0.83547, 0.04970)], 2.19229, 0.01621)
ktp_z = _sellmeier([(1.06543, 0.05486)], 2.25411, 0.02140)


def _bbo(a, b, c, d):
    return lambda w: np.sqrt(a + b / (_um2(w) - c) - d * _um2(w))


bbo_o = _bbo(2.7359, 0.01878, 0.01822, 0.01354)
bbo_e90 = _bbo(2.3753, 0.01224, 0.01667, 0.01516)


def bbo_e(w, cut=math.radians(42.0)):
    """Extraordinary index at the usual type-II cut angle."""
    return 1 / np.sqrt((math.cos(cut) / bbo_o(w)) ** 2 + (math.sin(cut) / bbo_e90(w)) ** 2)


quartz_o = _sellmeier([(1.07044083, 0.0100585997), (1.10202242, 100.0)], 1.28604141)
quartz_e = _sellmeier([(1.09509924, 0.0102101864), (1.15662475, 100.0)], 1.28851804)
calcite_o = _sellmeier([(0.96464345, 0.0194325203), (1.82831454, 120.0)], 1.73358749)
calcite_e = _sellmeier([(0.82427830, 0.0106689543), (0.14429128, 120.0)], 1.35859695)

GLASS = {"BK7": bk7, "Fused silica": silica, "CaF2": caf2}
BIREFRINGENT = {"Quartz": (quartz_o, quartz_e), "Calcite": (calcite_o, calcite_e),
                "KTP": (ktp_y, ktp_z), "BBO": (bbo_o, bbo_e90)}

SPDC_KINDS = {
    # name: (index of pol 1, index of pol 2)
    "ppKTP type II, collinear": (ktp_y, ktp_z),
    "ppKTP type 0, collinear": (ktp_z, ktp_z),
    "BBO type II, non-collinear": (bbo_o, bbo_e),
    "BBO type I pair, non-collinear": (bbo_o, bbo_o),
}
PUMP_INDEX = {"ppKTP type II, collinear": ktp_y, "ppKTP type 0, collinear": ktp_z,
              "BBO type II, non-collinear": bbo_e, "BBO type I pair, non-collinear": bbo_e}


# ---------------------------------------------------------------- catalogue
# A parameter with an `ideal` value is an imperfection of real hardware: ideal mode uses that value instead.
# Every other parameter is a design choice and counts in both modes.
def num(label, default, lo, hi, step, unit="", ideal=None):
    s = dict(label=label, default=default, min=lo, max=hi, step=step, unit=unit)
    return s if ideal is None else dict(s, ideal=ideal)


def opt(label, default, options, ideal=None):
    s = dict(label=label, default=default, options=list(options))
    return s if ideal is None else dict(s, ideal=ideal)


def text(label, default=""):
    return dict(label=label, default=default, text=True)


INF = math.inf


_wl = lambda d: num("Wavelength", d, 250, 2000, 1, "nm")
_design = num("Design wavelength", 810, 250, 2000, 1, "nm")
_waist = num("Beam waist radius", 1.0, 0.02, 10, 0.05, "mm")
_pol = num("Polarisation angle", 0, -180, 180, 1, "°")
_axis = num("Axis angle", 0, -180, 180, 0.5, "°")
_order = opt("Type", "Zero-order", ["Zero-order", "Achromatic"], ideal="Achromatic")
_piezo = num("Piezo displacement", 0, -1e5, 1e5, 5, "nm")
_roc = num("Radius of curvature (0 = flat)", 0, -1e5, 1e5, 10, "mm")
_eff = lambda d: num("Quantum efficiency", d, 0, 1, 0.01, ideal=1.0)
_T = lambda d: num("Transmission", d, 0, 1, 0.01, ideal=1.0)

CATALOG = {
    # ---- sources
    "laser": dict(label="Laser", group="Sources", params=dict(
        wavelength_nm=_wl(810), detuning_mhz=num("Frequency detuning", 0, -1e6, 1e6, 1, "MHz"),
        power_mw=num("Power", 1, 0, 1e4, 0.1, "mW"),
        linewidth_mhz=num("Linewidth (FWHM)", 1, 0, 1e7, 0.1, "MHz", ideal=0.0), pol_deg=_pol, waist_mm=_waist,
        tem=opt("Beam mode", "TEM00", ["TEM00", "HG10", "HG01", "HG11", "HG20", "HG02", "LG1", "LG-1", "LG2", "LG-2"]),
        pulses=opt("Emission", "continuous", ["continuous", "pulsed"]),
        rep_mhz=num("Pulse rate", 80, 0.001, 10000, 1, "MHz"), pulse_ps=num("Pulse length (FWHM)", 2, 0.02, 1e4, 0.1, "ps"),
        shape=opt("Pulse shape", "Gaussian", ["Gaussian", "sech²"]), chirp=num("Chirp", 0, -100, 100, 0.1, ideal=0.0),
        jitter_ps=num("Pulse timing jitter (FWHM)", 0, 0, 1e4, 1, "ps", ideal=0.0), pick=num("Pulse picker: keep every", 1, 1, 10000, 1))),
    "emitter": dict(label="Single-photon source", group="Sources", params=dict(
        wavelength_nm=_wl(810), lifetime_ns=num("Emitter lifetime", 1, 0.01, 100, 0.1, "ns"),
        rep_mhz=num("Trigger rate", 40, 0.1, 1000, 1, "MHz"), brightness=num("Photons per trigger", 0.3, 0, 1, 0.01, ideal=1.0),
        indist=num("Photon indistinguishability", 0.95, 0, 1, 0.01, ideal=1.0), pol_deg=_pol, waist_mm=_waist)),
    "sld": dict(label="Thermal light (SLD)", group="Sources", params=dict(
        wavelength_nm=_wl(810), bandwidth_nm=num("Bandwidth (FWHM)", 20, 0.001, 100, 1, "nm"),
        power_mw=num("Power", 1e-9, 0, 100, 1e-9, "mW"), waist_mm=_waist)),
    "spdc": dict(label="Photon-pair crystal (SPDC)", group="Sources", params=dict(
        kind=opt("Crystal", "ppKTP type II, collinear", SPDC_KINDS),
        pump_nm=num("Phase-matched pump wavelength", 405, 200, 1500, 1, "nm"),
        length_mm=num("Crystal length", 10, 0.1, 50, 0.5, "mm"),
        brightness=num("Pair rate per mW of pump", 2e5, 0, 1e13, 1e4, "/s"),
        signal_nm=num("Signal wavelength (0 = degenerate)", 0, 0, 2000, 1, "nm"),
        half_angle_deg=num("Emission half-angle (BBO)", 3, 0.5, 10, 0.1, "°"),
        phase_deg=num("Pair phase φ (BBO)", 0, -360, 360, 5, "°"),
        compensated=opt("Walk-off compensated", "no", ["no", "yes"], ideal="yes"), waist_mm=_waist,
        matching=opt("Phase matching", "assumed", ["assumed", "computed from crystal"]),
        cut_deg=num("Optic-axis cut angle (BBO, 0 = usual cut)", 0, 0, 80, 0.01, "°"),
        poling_um=num("Poling period (0 = matched at 25 °C)", 0, 0, 100, 0.001, "µm"),
        temp_c=num("Crystal temperature", 25, -50, 200, 0.5, "°C"),
        brightness_from=opt("Brightness", "as entered", ["as entered", "from nonlinear coefficient"]),
        deff_pm=num("Effective nonlinearity (0 = material value)", 0, 0, 100, 0.1, "pm/V"),
        calibration=num("Brightness calibration factor", 1, 0, 1000, 0.01))),
    "fock": dict(label="Photon-number source", group="Sources", params=dict(
        wavelength_nm=_wl(810), photons=num("Photons per pulse", 1, 1, 6, 1), pulse_ps=num("Pulse length (FWHM)", 2, 0.02, 1e4, 0.1, "ps"),
        rep_mhz=num("Pulse rate", 80, 0.001, 10000, 1, "MHz"), brightness=num("Chance per pulse", 1, 0, 1, 0.01, ideal=1.0),
        pol_deg=_pol, waist_mm=_waist)),
    "entangled": dict(label="Entangled-state source", group="Sources", params=dict(
        state=opt("State", "NOON", ["NOON", "Bell", "GHZ", "W"]), photons=num("Photons (NOON)", 2, 1, 6, 1),
        phase_deg=num("State phase", 0, -360, 360, 5, "°"), wavelength_nm=_wl(810), pulse_ps=num("Pulse length (FWHM)", 2, 0.02, 1e4, 0.1, "ps"),
        rep_mhz=num("Pulse rate", 80, 0.001, 10000, 1, "MHz"), brightness=num("Chance per pulse", 1, 0, 1, 0.01, ideal=1.0), waist_mm=_waist)),
    "shg": dict(label="Frequency doubler (SHG)", group="Sources", params=dict(
        eff=num("Conversion efficiency", 0.01, 0, 100, 0.01, "/W"))),
    # ---- mirrors and splitters
    "mirror": dict(label="Mirror", group="Mirrors and splitters", params=dict(
        R=num("Reflectivity", 0.99, 0, 1, 0.001, ideal=1.0), roc_mm=_roc, piezo_nm=_piezo,
        coating=opt("Coating (replaces reflectivity)", "as set", coatings.KINDS, ideal="as set"),
        design_nm=_design, pairs=num("Stack layer pairs", 10, 1, 30, 1))),
    "coupler": dict(label="Cavity mirror", group="Mirrors and splitters", params=dict(
        R=num("Reflectivity", 0.9, 0, 1, 0.001), loss=num("Loss", 0.0005, 0, 0.5, 0.0005, ideal=0.0), roc_mm=_roc, piezo_nm=_piezo,
        clear_nm=num("Transparent below (0 = never)", 0, 0, 2000, 10, "nm"))),
    "retro": dict(label="Delay stage (retroreflector)", group="Mirrors and splitters", params=dict(
        R=num("Reflectivity", 0.98, 0, 1, 0.001, ideal=1.0), shift_um=num("Stage position", 0, -5e4, 5e4, 1, "µm"))),
    "bs": dict(label="Beam splitter cube", group="Mirrors and splitters", params=dict(
        R=num("Reflectivity", 0.5, 0, 1, 0.01), loss=num("Loss", 0, 0, 0.5, 0.005, ideal=0.0),
        design_nm=_design, slope=num("Reflectivity change per 100 nm", 0, -0.2, 0.2, 0.005, ideal=0.0),
        sp_split=num("Reflectivity s minus p", 0, -0.2, 0.2, 0.005, ideal=0.0),
        sp_phase_deg=num("s−p phase on reflection", 0, -180, 180, 5, "°", ideal=0.0))),
    "pbs": dict(label="Polarising beam splitter", group="Mirrors and splitters", params=dict(
        ext=num("Extinction Tp:Ts", 1000, 1, 1e7, 100, ":1", ideal=INF), rp=num("Reflected p light", 0.005, 0, 0.5, 0.001, ideal=0.0))),
    "dichroic": dict(label="Dichroic mirror (long-pass)", group="Mirrors and splitters", params=dict(
        cut_nm=num("Cut-on wavelength", 600, 250, 2000, 5, "nm"), leak=num("Leakage", 0.005, 0, 0.5, 0.001, ideal=0.0))),
    "grating": dict(label="Diffraction grating", group="Mirrors and splitters", params=dict(
        lines=num("Groove density", 1200, 10, 5000, 10, "/mm"), order=num("Diffraction order", -1, -3, 3, 1),
        eff=num("Efficiency into order", 0.8, 0, 1, 0.01, ideal=1.0))),
    # ---- polarisation
    "hwp": dict(label="Half-wave plate", group="Polarisation", params=dict(angle_deg=_axis, design_nm=_design, kind=_order)),
    "qwp": dict(label="Quarter-wave plate", group="Polarisation", params=dict(angle_deg=_axis, design_nm=_design, kind=_order)),
    "polarizer": dict(label="Polariser", group="Polarisation", params=dict(
        angle_deg=_axis, T=_T(0.95), ext=num("Extinction", 1e5, 1, 1e8, 1000, ":1", ideal=INF))),
    "pockels": dict(label="Pockels cell (EOM)", group="Polarisation", params=dict(
        voltage_v=num("Voltage", 0, -1e4, 1e4, 10, "V"), vpi_v=num("Half-wave voltage", 3000, 1, 1e4, 10, "V"),
        angle_deg=dict(_axis, default=45), design_nm=_design,
        trigger=text("Switched on by detectors (d1+d2, d3)"),
        response_ns=num("Electronics delay when switched", 10, 0, 1e4, 1, "ns", ideal=0.0))),
    "faraday": dict(label="Faraday rotator", group="Polarisation", params=dict(
        rot_deg=num("Rotation", 45, -180, 180, 1, "°"), design_nm=_design)),
    "isolator": dict(label="Optical isolator", group="Polarisation", params=dict(
        T=_T(0.92), iso_db=num("Isolation", 35, 0, 80, 1, "dB", ideal=INF), design_nm=_design)),
    "birefringent": dict(label="Birefringent crystal", group="Polarisation", params=dict(
        material=opt("Material", "KTP", BIREFRINGENT), thickness_mm=num("Thickness", 5, 0.001, 100, 0.1, "mm"), angle_deg=_axis)),
    "displacer": dict(label="Beam displacer", group="Polarisation", params=dict(
        shift_mm=num("Displacement of V light", 4, 0, 10, 0.1, "mm"))),
    # ---- shaping
    "lens": dict(label="Lens", group="Lenses and filters", params=dict(
        f_mm=num("Focal length", 200, -5000, 5000, 5, "mm"), T=_T(0.99),
        faces=opt("Faces", "coated", ["coated", "uncoated"], ideal="coated"))),
    "iris": dict(label="Iris", group="Lenses and filters", params=dict(diameter_mm=num("Opening", 5, 0.01, 25, 0.1, "mm"))),
    "slit": dict(label="Double slit", group="Lenses and filters", params=dict(
        width_um=num("Slit width", 100, 5, 2000, 5, "µm"), sep_um=num("Slit separation", 400, 5, 5000, 10, "µm"),
        marker=opt("Which-path marking", "none", ["none", "H and V polarisers"]))),
    "nd": dict(label="Neutral-density filter", group="Lenses and filters", params=dict(od=num("Optical density", 1, 0, 14, 0.1))),
    "bandpass": dict(label="Band-pass filter", group="Lenses and filters", params=dict(
        center_nm=num("Centre", 810, 250, 2000, 1, "nm"), fwhm_nm=num("Bandwidth (FWHM)", 3, 0.001, 200, 0.5, "nm"),
        T=_T(0.95), od=num("Blocking", 7, 0, 12, 0.5, "OD", ideal=INF))),
    "phase": dict(label="Phase shifter", group="Lenses and filters", params=dict(
        phase_deg=num("Phase", 0, -1e5, 1e5, 5, "°"), design_nm=_design)),
    "spiral": dict(label="Spiral phase plate", group="Beam modes", params=dict(charge=num("Topological charge ℓ", 1, -6, 6, 1))),
    "slm": dict(label="Spatial light modulator", group="Beam modes", params=dict(
        pattern=opt("Pattern", "vortex", ["off", "vortex", "grating", "lens"]), charge=num("Vortex charge", 1, -6, 6, 1),
        period_um=num("Grating period", 2000, 20, 1e6, 100, "µm"), focal_mm=num("Lens focal length", 1000, -1e6, 1e6, 100, "mm"))),
    "qplate": dict(label="Q-plate", group="Beam modes", params=dict(
        q=num("Topological charge q", 0.5, -3, 3, 0.5), retardance_deg=num("Retardance", 180, 0, 360, 5, "°"))),
    "cylens": dict(label="Cylindrical lens", group="Beam modes", params=dict(
        focal_mm=num("Focal length", 1000, -1e6, 1e6, 50, "mm"), axis_deg=num("Focusing direction", 0, -180, 180, 5, "°"))),
    "modeconv": dict(label="π/2 mode converter", group="Beam modes", params=dict(angle_deg=num("Angle", 45, -180, 180, 5, "°"))),
    "modefilter": dict(label="Mode sorter output", group="Beam modes", params=dict(charge=num("Passes orbital angular momentum", 1, -6, 6, 1))),
    "plate": dict(label="Glass plate", group="Lenses and filters", params=dict(
        material=opt("Material", "BK7", GLASS), thickness_mm=num("Thickness", 5, 0.01, 100, 0.1, "mm"),
        faces=opt("Faces", "coated", ["coated", "uncoated"], ideal="coated"))),
    "block": dict(label="Beam block", group="Lenses and filters", params={}),
    # ---- fibre
    "collimator": dict(label="Fibre collimator", group="Fibre optics", ports=[[-30, 0, 0]], params=dict(
        waist_mm=_waist, T=_T(0.95))),
    "fbs": dict(label="Fibre beam splitter", group="Fibre optics", ports=[[-30, 8, 0], [-30, -8, 0], [30, 8, 0], [30, -8, 0]],
                params=dict(R=num("Cross-coupling ratio", 0.5, 0, 1, 0.01), loss=num("Loss", 0.02, 0, 0.9, 0.01, ideal=0.0))),
    "fpc": dict(label="Fibre polarisation controller", group="Fibre optics", ports=[[-60, 0, 0], [60, 0, 0]], params=dict(
        a1=num("λ/4 paddle", 0, -180, 180, 1, "°"), a2=num("λ/2 paddle", 0, -180, 180, 1, "°"),
        a3=num("λ/4 paddle (2)", 0, -180, 180, 1, "°"), design_nm=_design)),
    "fatt": dict(label="Fibre attenuator", group="Fibre optics", ports=[[-20, 0, 0], [20, 0, 0]], params=dict(
        att_db=num("Attenuation", 3, 0, 100, 0.5, "dB"))),
    "fcirc": dict(label="Fibre circulator (1→2→3)", group="Fibre optics", ports=[[-30, 0, 0], [30, 0, 0], [0, -20, 0]], params=dict(
        loss_db=num("Insertion loss", 0.8, 0, 20, 0.1, "dB", ideal=0.0), iso_db=num("Isolation", 45, 0, 80, 1, "dB", ideal=INF))),
    # ---- detectors
    "spad": dict(label="Single-photon detector", group="Detectors", ports=[[53, 0, 0]], params=dict(
        eff=_eff(0.65), dark=num("Dark counts", 100, 0, 1e6, 10, "/s", ideal=0.0), jitter_ps=num("Timing jitter (FWHM)", 350, 0, 1e4, 10, "ps", ideal=0.0),
        dead_ns=num("Dead time", 45, 0, 1e4, 5, "ns", ideal=0.0), delay_ns=num("Electronic delay", 0, -1e5, 1e5, 0.1, "ns"),
        diameter_mm=num("Collection aperture", 10, 0.01, 25, 0.1, "mm"),
        afterpulse=num("Afterpulse probability", 0, 0, 0.5, 0.005, ideal=0.0),
        jitter_tail_ps=num("Jitter tail (exponential)", 0, 0, 1e4, 10, "ps", ideal=0.0),
        gate_ns=num("Gate width (0 = free running)", 0, 0, 1e6, 1, "ns", ideal=0.0),
        gate_mhz=num("Gate rate", 1, 0.001, 1e4, 0.1, "MHz"))),
    "powermeter": dict(label="Power meter", group="Detectors", params=dict(diameter_mm=num("Aperture", 10, 0.1, 25, 0.5, "mm"))),
    "camera": dict(label="Camera", group="Detectors", params=dict(
        sensor_mm=num("Sensor width", 8, 0.1, 25, 0.5, "mm"), exposure_ms=num("Exposure (0 = noiseless)", 0, 0, 1e6, 1, "ms", ideal=0.0),
        qe=num("Quantum efficiency", 0.9, 0, 1, 0.01, ideal=1.0), dark_e=num("Dark current per pixel", 1, 0, 1e6, 0.1, "e⁻/s", ideal=0.0),
        read_e=num("Read noise", 2, 0, 1e4, 0.5, "e⁻", ideal=0.0))),
    "spectrometer": dict(label="Spectrometer", group="Detectors", params=dict(resolution_nm=num("Resolution (0 = perfect)", 0, 0, 100, 0.05, "nm", ideal=0.0))),
    "polarimeter": dict(label="Polarimeter", group="Detectors", params={}),
    "bhd": dict(label="Balanced homodyne detector", group="Detectors", params=dict(
        eff=_eff(0.98), freq_mhz=num("Analysis frequency", 5, 0.001, 1e4, 0.5, "MHz"),
        clearance_db=num("Shot noise above electronics (0 = no noise)", 0, 0, 100, 1, "dB", ideal=0.0))),
}

FIBER = dict(label="Fibre cable", params=dict(
    kind=opt("Fibre", "Polarisation-maintaining", ["Polarisation-maintaining", "Single-mode", "Multimode"]),
    length_m=num("Length", 1, 0.01, 1e5, 0.1, "m"), stretch_um=num("Stretcher", 0, -1e5, 1e5, 0.1, "µm"),
    loss_db_km=num("Attenuation", 3, 0, 100, 0.1, "dB/km", ideal=0.0),
    dispersion=opt("Dispersion", "silica", ["silica", "none"], ideal="none"),
    bend1=num("Bend rotation θ₁ (single-mode)", 20, -180, 180, 1, "°", ideal=0.0), bend2=num("Bend retardance δ (single-mode)", 40, -360, 360, 1, "°", ideal=0.0),
    bend3=num("Bend rotation θ₂ (single-mode)", 10, -180, 180, 1, "°", ideal=0.0)))

# Starting points for real parts: typical catalogue values, not any one maker's datasheet.
PRESETS_TYPICAL = dict(
    laser={"HeNe": dict(wavelength_nm=633, power_mw=2, linewidth_mhz=1400, waist_mm=0.4),
           "Diode laser": dict(wavelength_nm=780, power_mw=50, linewidth_mhz=1, waist_mm=0.6),
           "Narrow fibre laser": dict(wavelength_nm=1550, power_mw=10, linewidth_mhz=0.001, waist_mm=1.0),
           "Ti:sapphire, pulsed": dict(wavelength_nm=800, power_mw=500, pulses="pulsed", rep_mhz=80, pulse_ps=0.12, waist_mm=1.0)},
    mirror={"Dielectric, 810 nm": dict(coating="dielectric stack", design_nm=810, pairs=10),
            "Protected silver": dict(coating="silver", design_nm=633), "Protected gold": dict(coating="gold", design_nm=1550),
            "Protected aluminium": dict(coating="aluminium", design_nm=500)},
    bs={"Cube, 700-900 nm": dict(R=0.5, loss=0.02, design_nm=800, slope=0.03, sp_split=0.05, sp_phase_deg=10)},
    spad={"Silicon photon counter": dict(eff=0.65, dark=100, jitter_ps=350, dead_ns=35, afterpulse=0.005, jitter_tail_ps=200),
          "Superconducting nanowire": dict(eff=0.9, dark=10, jitter_ps=30, dead_ns=20, afterpulse=0, jitter_tail_ps=0),
          "InGaAs, gated": dict(eff=0.2, dark=2000, jitter_ps=200, dead_ns=1000, afterpulse=0.03, gate_ns=5, gate_mhz=10)},
)
for _type, _values in PRESETS_TYPICAL.items():
    CATALOG[_type]["typical"] = _values

DETECTORS = {k for k, v in CATALOG.items() if v["group"] == "Detectors"}


def is_ideal(item, mode):
    """A part's own mode wins over the bench's."""
    own = "theory" if mode == "theory" else item.get("mode") or mode
    if own not in ("ideal", "real", "theory"):
        raise ValueError(f"The mode must be 'ideal', 'real' or 'theory', not {own!r}")
    return own != "real"  # theory mode runs the engine on ideal parts and derives the equations beside it


def params_of(spec, given, ideal=False):
    """Fill defaults and hold every value to its allowed range."""
    out = {}
    for name, s in spec["params"].items():
        v = given.get(name, s["default"])
        if s.get("text"):
            v = str(v)[:200]
        elif "options" in s:
            if v not in s["options"]:
                raise ValueError(f"{spec['label']}: {s['label']} cannot be {v!r}")
        else:
            v = float(v)
            if not math.isfinite(v):
                raise ValueError(f"{spec['label']}: {s['label']} must be a finite number")
            v = min(max(v, s["min"]), s["max"])
        out[name] = s["ideal"] if ideal and "ideal" in s else v
    return out


# ---------------------------------------------------------------- vectors
def unit(v):
    return v / math.sqrt(v @ v)


def cross(a, b):
    return np.array([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]])


def basis(k):
    """Rows are the H and V unit vectors for a ray along k (H x V = k)."""
    h = np.array([-k[1], k[0], 0.0])
    n = math.hypot(h[0], h[1])
    h = h / n if n > 1e-6 else np.array([0.0, 1.0, 0.0])
    return np.array([h, cross(k, h)])


# ---------------------------------------------------------------- transverse beam shape
class Shape:
    """Gaussian beam (1/q = 1/R + i lam/(pi w^2)), optionally cut by one slit."""

    def __init__(self, lam, q, slit=None, abcd=None):
        self.lam, self.q, self.slit, self.abcd = lam, q, slit, abcd

    @classmethod
    def waist(cls, lam, w0):
        return cls(lam, complex(0, -math.pi * w0 * w0 / lam))

    @property
    def w(self):
        return math.sqrt(self.lam / (math.pi * (1 / self.q).imag))

    @property
    def alpha(self):
        return -1j * math.pi / (self.lam * self.q)

    def _step(self, m, q):
        return Shape(self.lam, q, self.slit, None if self.abcd is None else m @ self.abcd)

    def travel(self, d):
        return self._step(np.array([[1, d], [0, 1.0]]), self.q + d)

    def lens(self, f):
        return self._step(np.array([[1, 0], [-1 / f, 1.0]]), 1 / (1 / self.q - 1 / f))

    def cut(self, xc, width, offset):
        """Slit centred at xc; `offset` is the beam centre. Returns (shape, power fraction)."""
        x = xc + width * (np.arange(256) + 0.5 - 128) / 256
        u = (2 * self.alpha.real / math.pi) ** 0.25 * np.exp(-self.alpha * (x - offset) ** 2)
        frac = float((abs(u) ** 2).sum() * width / 256)
        return Shape(self.lam, self.q, (x, u / math.sqrt(max(frac, 1e-300)), width / 256), np.eye(2)), frac

    def fx(self, x):
        if self.slit is None:
            return (2 * self.alpha.real / math.pi) ** 0.25 * np.exp(-self.alpha * x**2)
        xs, us, dx = self.slit
        (a, b), (_, d) = self.abcd
        if abs(b) < 1e-9:
            return np.interp(x, xs * a, us.real, 0, 0) + 1j * np.interp(x, xs * a, us.imag, 0, 0)
        # Collins integral: exact paraxial diffraction through any lens system
        k = math.pi / (self.lam * b)
        kern = np.exp(1j * k * (a * xs**2 - 2 * np.multiply.outer(x, xs) + d * np.asarray(x)[..., None] ** 2))
        return cmath.sqrt(-1j / (self.lam * b)) * (kern @ us) * dx

    def fy(self, y):
        return (2 * self.alpha.real / math.pi) ** 0.25 * np.exp(-self.alpha * y**2)


def overlap(s1, r1, k1, s2, r2, k2):
    """Mode overlap <1|2>; r = centre and k = transverse wavevector, both in-plane 2-vectors."""
    if s1.slit is None and s2.slit is None:
        a1, a2 = s1.alpha.conjugate(), s2.alpha
        a = a1 + a2
        b = 2 * a1 * r1 + 2 * a2 * r2 + 1j * (k2 - k1)
        c = -a1 * (r1 @ r1) - a2 * (r2 @ r2) - 1j * (k2 @ r2) + 1j * (k1 @ r1)
        return 2 / (s1.w * s2.w) / a * cmath.exp((b @ b) / (4 * a) + c)
    half = 5e-3 + max(abs(r1[0]), abs(r2[0]))
    x = np.linspace(-half, half, 4001)
    y = np.linspace(-half, half, 801)
    ex = lambda s, r, k: s.fx(x - r[0]) * np.exp(1j * k[0] * (x - r[0]))
    ey = lambda s, r, k: s.fy(y - r[1]) * np.exp(1j * k[1] * (y - r[1]))
    return complex(np.vdot(ex(s1, r1, k1), ex(s2, r2, k2)) * np.vdot(ey(s1, r1, k1), ey(s2, r2, k2)) * (x[1] - x[0]) * (y[1] - y[0]))


def through(shape, r, a):
    """Fraction of the beam's power inside a round aperture of radius a, beam centred at r."""
    if shape.slit is None:
        d, w = math.hypot(*r), shape.w
        if d < 1e-3 * w:
            return 1 - math.exp(-2 * (a / w) ** 2)
        if d + 3 * w < a:
            return 1.0
    x = (np.arange(-150, 150) + 0.5) * a / 150
    ix, iy = abs(shape.fx(x - r[0])) ** 2, abs(shape.fy(x - r[1])) ** 2
    inside = (x[:, None] ** 2 + x[None, :] ** 2) <= a * a
    return min(1.0, float(ix @ inside @ iy) * (a / 150) ** 2)


# ---------------------------------------------------------------- components
class Surface:
    def __init__(self, name, center, normal, radius, mount=5e-3):
        self.name, self.c, self.n, self.a, self.outer = name, np.array(center, float), np.array(normal, float), radius, radius + mount


class Component:
    def __init__(self, item, mode="real"):
        self.id, self.type = str(item["id"]), item["type"]
        if self.type not in CATALOG:
            raise ValueError(f"Unknown component type {self.type!r}")
        self.ideal = is_ideal(item, mode)
        self.p = params_of(CATALOG[self.type], item.get("params", {}), self.ideal)
        self.pos = np.array([float(v) for v in item["pos"]]) * 1e-3
        yaw, pitch = math.radians(float(item.get("yaw", 0))), math.radians(float(item.get("pitch", 0)))
        cy, sy, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch)
        # columns: local x (optical axis, raised by pitch), y (left), z (up)
        self.R = np.array([[cy * cp, -sy, -cy * sp], [sy * cp, cy, -sy * sp], [sp, 0, cp]])
        if not (np.isfinite(self.pos).all() and np.isfinite(self.R).all()):
            raise ValueError(f"{CATALOG[self.type]['label']}: position and angles must be finite numbers")
        self.x, self.y, self.z = self.R.T
        self.surfaces, self.box = self._geometry()
        r_max = 0.0
        for s in self.surfaces:
            s.c, s.n = self.pos + self.R @ s.c, self.R @ s.n
            d_c = s.c - self.pos
            r_max = max(r_max, math.sqrt(float(d_c @ d_c)) + s.outer)
        if self.box:
            c0, h0 = self.box
            r_max = max(r_max, math.hypot(*c0) + math.hypot(*h0))
        self.bound_r = r_max + 1e-4
        self.bound_r2 = self.bound_r * self.bound_r

    def _geometry(self):
        t, p, back = self.type, self.p, [-1, 0, 0]
        d45 = math.sqrt(0.5)
        if t in ("laser", "sld", "emitter", "fock", "entangled"):
            return [], ([-61e-3, 0, 0], [60e-3, 20e-3, 20e-3])
        if t in ("mirror", "coupler"):
            return [Surface("face", [p["piezo_nm"] * 1e-9, 0, 0], back, IN)], None
        if t == "retro":
            x = p["shift_um"] * 1e-6
            return [Surface("m1", [x, 12.5e-3, 0], [-d45, -d45, 0], IN, 0), Surface("m2", [x, -12.5e-3, 0], [-d45, d45, 0], IN, 0)], None
        if t in ("bs", "pbs"):
            return [Surface("diag", [0, 0, 0], [-d45, d45, 0], IN * 1.3, 0)], None
        if t in ("fbs", "fpc", "fatt", "fcirc"):
            return [], ([0, 0, 0], [20e-3, 12e-3, 8e-3])
        if t == "collimator":
            return [Surface("face", [0, 0, 0], [1, 0, 0], 5.5e-3)], ([-13e-3, 0, 0], [12.9e-3, 8e-3, 8e-3])
        if t == "bhd":
            return ([Surface("A", [0, 25e-3, 0], back, 5e-3, 1e-3), Surface("B", [0, -25e-3, 0], back, 5e-3, 1e-3)],
                    ([25e-3, 0, 0], [24.9e-3, 40e-3, 20e-3]))
        if t in DETECTORS:
            a = p["diameter_mm"] / 2e3 if "diameter_mm" in p else p.get("sensor_mm", 10) / 2e3
            return [Surface("face", [0, 0, 0], back, a)], ([25e-3, 0, 0], [24.9e-3, 20e-3, 20e-3])
        if t == "iris":
            return [Surface("face", [0, 0, 0], back, p["diameter_mm"] / 2e3, 15e-3)], None
        return [Surface("face", [0, 0, 0], back, 0, IN) if t == "block" else Surface("face", [0, 0, 0], back, IN)], None

    def hit(self, o, k):
        """Nearest intersection as (distance, surface or None for an opaque part)."""
        dx = float(self.pos[0] - o[0])
        dy = float(self.pos[1] - o[1])
        dz = float(self.pos[2] - o[2])
        proj = dx * float(k[0]) + dy * float(k[1]) + dz * float(k[2])
        if proj < -self.bound_r:
            return None
        if (dx * dx + dy * dy + dz * dz) - proj * proj > self.bound_r2:
            return None
        best = None
        for s in self.surfaces:
            kn = k @ s.n
            if abs(kn) < 1e-9:
                continue
            t = ((s.c - o) @ s.n) / kn
            if t > 1e-7 and (best is None or t < best[0]):
                r = o + t * k - s.c
                d = math.sqrt(r @ r)
                if d <= s.outer:
                    best = (t, s if d <= s.a else None)
        if self.box:
            lo, ld = self.R.T @ (o - self.pos) - self.box[0], self.R.T @ k
            t0, t1 = -1e9, 1e9
            for i in range(3):
                h = self.box[1][i]
                if abs(ld[i]) < 1e-12:
                    if abs(lo[i]) > h:
                        return best
                    continue
                a, b = sorted(((-h - lo[i]) / ld[i], (h - lo[i]) / ld[i]))
                t0, t1 = max(t0, a), min(t1, b)
            if t1 >= t0 and t0 > 1e-7 and (best is None or t0 < best[0]):
                best = (t0, None)
        return best


class Out:
    """One beam leaving a component. J: 2x2 array or f(w)->(n,2,2); opl: extra optical path, m or f(w)."""

    def __init__(self, pos, k, shape, J, opl=0.0, tag=""):
        self.pos, self.k, self.shape, self.J, self.opl, self.tag = pos, k, shape, J, opl, tag


def _scale(f, M):
    """f(w) * constant matrix, as a function of frequency."""
    return lambda w: np.multiply.outer(f(np.asarray(w)), M)


def _reflect(k, n):
    return unit(k - 2 * (k @ n) * n)


def _sp(k, k2, n, rs, rp):
    """3x3 operator reflecting or transmitting k -> k2 at a surface with normal n."""
    s = cross(n, k)
    m = math.sqrt(s @ s)
    s = s / m if m > 1e-9 else basis(k)[0]
    return rs * np.outer(s, s) + rp * np.outer(cross(s, k2), cross(s, k))


def _transverse(axis, k):
    u = axis - (axis @ k) * k
    return unit(u) if u @ u > 1e-12 else basis(k)[0]


def _axis(c, deg, k):
    a = math.radians(deg)
    u = _transverse(math.cos(a) * c.y + math.sin(a) * c.z, k)
    return u, cross(k, u)


def _retarder(c, k, deg, delta):
    """delta(w) = slow-axis phase minus fast-axis phase; fast axis at `deg`."""
    E = basis(k)
    u, v = _axis(c, deg, k)
    Pu, Pv = E @ np.outer(u, u) @ E.T, E @ np.outer(v, v) @ E.T
    return lambda w: np.multiply.outer(np.exp(-0.5j * delta(np.asarray(w))), Pu) + np.multiply.outer(np.exp(0.5j * delta(np.asarray(w))), Pv)


def _polarizer(c, k, deg, T, ext):
    u, v = _axis(c, deg, k)
    return math.sqrt(T) * np.outer(u, u) + math.sqrt(T / ext) * np.outer(v, v)


def _rotation(axis, a):
    K = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K


def _w0(nm):
    return 2 * math.pi * C / (nm * 1e-9)


def respond(c, s, P, k, shape):
    """Beams produced when a beam travelling along k hits surface s of component c at P."""
    t, p = c.type, c.p
    n = s.n if k @ s.n < 0 else -s.n  # normal facing the incoming ray
    front = k @ s.n < 0
    r3 = P - s.c
    E = basis(k)
    r2 = E @ r3
    same = lambda O: E @ O @ E.T
    I2 = np.eye(2)
    clip = 1.0 if c.ideal else through(shape, r2, s.a)  # an ideal part never clips the beam it acts on
    amp = math.sqrt(clip)

    def bounce(rs, rp, scale=1.0, f=None):
        nn = n
        if p.get("roc_mm"):  # concave (positive radius) curves towards the incoming side
            f = p["roc_mm"] * 1e-3 / 2 * (1 if front else -1)
            nn = unit(n - (r3 - (r3 @ n) * n) / (2 * f))
        k2 = _reflect(k, nn)
        J = basis(k2) @ _sp(k, k2, nn, rs, rp) @ E.T * amp * scale
        return Out(P, k2, shape.lens(f) if f else shape, J)

    if t == "mirror" and p["coating"] != "as set":
        if not front:
            return []
        angle = math.acos(min(abs(k @ n), 1.0))
        unit_s, unit_p = bounce(1, 0), bounce(0, 1)

        def J(w, a=unit_s.J, b=unit_p.J):
            rs, rp = coatings.mirror(p["coating"], 2 * math.pi * C / np.atleast_1d(w), angle, p["design_nm"] * 1e-9, p["pairs"])
            return rs[:, None, None] * a + rp[:, None, None] * b
        return [Out(P, unit_s.k, unit_s.shape, J)]
    if t in ("mirror", "retro"):
        return [bounce(-1, 1, math.sqrt(p["R"]))] if front else []
    if t == "coupler":
        if shape.lam < p["clear_nm"] * 1e-9:
            return [Out(P, k, shape, I2 * amp)]
        R, T = p["R"] * (1 - p["loss"]), (1 - p["R"]) * (1 - p["loss"])
        return [bounce(1j, -1j, math.sqrt(R)), Out(P, k, shape, I2 * math.sqrt(T) * amp)]
    if t == "bs":
        g = lambda w: 2 * IN * (bk7(w) - N_AIR)
        R, T = p["R"] * (1 - p["loss"]), (1 - p["R"]) * (1 - p["loss"])
        if p["slope"] or p["sp_split"] or p["sp_phase_deg"]:  # a real coating: depends on colour and polarisation
            def split(w, sign):
                lam = 2e9 * math.pi * C / np.atleast_1d(w)
                return np.clip(p["R"] + p["slope"] * (lam - p["design_nm"]) / 100 + sign * p["sp_split"] / 2, 0, 1)
            half = cmath.exp(1j * math.radians(p["sp_phase_deg"]) / 2)
            unit_s, unit_p = bounce(1j * half, 0), bounce(0, -1j / half)
            through_s, through_p = same(_sp(k, k, n, 1, 0)) * amp, same(_sp(k, k, n, 0, 1)) * amp
            keep = 1 - p["loss"]
            reflect = lambda w: np.multiply.outer(np.sqrt(split(w, 1) * keep), unit_s.J) + np.multiply.outer(np.sqrt(split(w, -1) * keep), unit_p.J)
            pass_on = lambda w: np.multiply.outer(np.sqrt((1 - split(w, 1)) * keep), through_s) + np.multiply.outer(np.sqrt((1 - split(w, -1)) * keep), through_p)
            return [Out(P, unit_s.k, unit_s.shape, reflect, g), Out(P, k, shape, pass_on, g)]
        o = bounce(1j, -1j, math.sqrt(R))
        o.opl = g
        return [o, Out(P, k, shape, I2 * math.sqrt(T) * amp, g)]
    if t == "pbs":
        g = lambda w: 2 * IN * (bk7(w) - N_AIR)
        tp, rp = math.sqrt(1 - p["rp"]), math.sqrt(p["rp"])
        ts = math.sqrt((1 - p["rp"]) / p["ext"])
        rs = math.sqrt(1 - ts * ts)
        o = bounce(1j * rs, -1j * rp)
        o.opl = g
        return [o, Out(P, k, shape, same(_sp(k, k, n, ts, tp)) * amp, g)]
    if t == "dichroic":
        def T(w):
            lam = 2e9 * math.pi * C / w
            return p["leak"] + (1 - 2 * p["leak"]) / (1 + np.exp(np.clip(-(lam - p["cut_nm"]) / 3, -60, 60)))
        o = bounce(1j, -1j)
        return [Out(P, o.k, o.shape, _scale(lambda w: np.sqrt(1 - T(w)), o.J)), Out(P, k, shape, _scale(lambda w: np.sqrt(T(w)), I2 * amp))]
    if t == "grating":
        if not front:
            return []
        outs, g = [], unit(cross(c.z, s.n))
        for m, e in ((0, 1 - p["eff"]), (int(p["order"]), p["eff"])):
            tang = k - (k @ n) * n + m * shape.lam * p["lines"] * 1e3 * g
            if e > 0 and tang @ tang < 1 and not (m == 0 and outs):
                k2 = unit(tang + math.sqrt(1 - tang @ tang) * n)
                outs.append(Out(P, k2, shape, basis(k2) @ _sp(k, k2, n, -1, 1) @ E.T * amp * math.sqrt(e)))
        return outs
    if t in ("hwp", "qwp", "pockels"):
        w0 = _w0(p["design_nm"])
        ret = {"hwp": math.pi, "qwp": math.pi / 2}.get(t) or 0.0
        if t == "pockels":
            ret = math.pi * p["voltage_v"] / p["vpi_v"]
        J = _retarder(c, k, p["angle_deg"], lambda w: ret * (w / w0 if p.get("kind") != "Achromatic" else np.ones_like(w)))
        return [Out(P, k, shape, lambda w: J(w) * amp)]
    if t == "polarizer":
        return [Out(P, k, shape, same(_polarizer(c, k, p["angle_deg"], p["T"], p["ext"])) * amp)]
    if t in ("faraday", "isolator"):
        turn = math.radians(p.get("rot_deg", 45)) * (p["design_nm"] * 1e-9 / shape.lam) ** 2
        O = _rotation(c.x, turn)  # same sense for both directions: non-reciprocal
        if t == "isolator":
            ext = 10 ** (p["iso_db"] / 10)
            a, b = _polarizer(c, k, 0, 1, ext), _polarizer(c, k, 45, 1, 1e12)
            O = math.sqrt(p["T"]) * (b @ O @ a if k @ c.x > 0 else a @ O @ b)
        return [Out(P, k, shape, same(O) * amp)]
    if t == "birefringent":
        n1, n2 = BIREFRINGENT[p["material"]]
        d = p["thickness_mm"] * 1e-3
        J = _retarder(c, k, p["angle_deg"], lambda w: w / C * d * (n2(w) - n1(w)))
        return [Out(P, k, shape, lambda w: J(w) * amp, lambda w: d * ((n1(w) + n2(w)) / 2 - N_AIR))]
    if t == "displacer":
        u, v = _axis(c, 0, k)
        return [Out(P, k, shape, same(np.outer(u, u)) * amp, tag="o"),
                Out(P + v * (v @ c.z) * p["shift_mm"] * 1e-3 * (1 if k @ c.x > 0 else -1), k, shape, same(np.outer(v, v)) * amp, tag="e")]
    if t == "lens":
        f = p["f_mm"] * 1e-3
        if abs(f) < 1e-3:
            raise ValueError("Lens: focal length must be at least 1 mm in magnitude")
        lateral = r3 - (r3 @ n) * n
        k2 = unit(k / abs(k @ n) - lateral / f)
        out = [Out(P, k2, shape.lens(f), basis(k2) @ E.T * math.sqrt(p["T"]) * amp, -(lateral @ lateral) / (2 * f))]
        if p["faces"] == "uncoated":  # each face reflects about 4 %; the reflection is treated as coming from a flat face
            face = ((bk7(2 * math.pi * C / shape.lam) - 1) / (bk7(2 * math.pi * C / shape.lam) + 1)) ** 2
            out[0].J = out[0].J * float(1 - face)
            out.append(bounce(-1, 1, float(math.sqrt(1 - (1 - face) ** 2))))
        return out
    if t == "iris":
        return [Out(P, k, shape, I2 * amp)]
    if t == "slit":
        outs = []
        for i, sign in enumerate((1, -1)):
            sh, frac = shape.cut(sign * p["sep_um"] * 0.5e-6, p["width_um"] * 1e-6, r2[0])
            J = I2 if p["marker"] == "none" else np.diag([1.0 - i, float(i)])
            outs.append(Out(P - r2[0] * E[0], k, sh, J * math.sqrt(frac), tag="AB"[i]))
        return outs
    if t == "nd":
        return [Out(P, k, shape, I2 * 10 ** (-p["od"] / 2) * amp)]
    if t == "bandpass":
        def f(w):
            x = 2 * (2e9 * math.pi * C / w - p["center_nm"]) / p["fwhm_nm"]
            return np.sqrt(p["T"] * np.maximum(np.exp(-math.log(2) * np.minimum(abs(x), 1e3) ** 6), 10 ** -p["od"]))
        return [Out(P, k, shape, _scale(f, I2 * amp))]
    if t == "phase":
        return [Out(P, k, shape, I2 * amp, p["phase_deg"] / 360 * p["design_nm"] * 1e-9)]
    if t in ("spiral", "slm", "qplate", "cylens", "modeconv", "modefilter"):
        return [Out(P, k, shape, I2 * amp)]  # their action on the beam's shape is computed by engine/modes.py
    if t == "plate":
        g, d, ci = GLASS[p["material"]], p["thickness_mm"] * 1e-3, abs(k @ n)
        n0 = float(g(2 * math.pi * C / shape.lam))
        ct = math.sqrt(1 - (1 - ci * ci) / n0**2)
        side = unit(-n - ci * k) if ci < 1 - 1e-9 else np.zeros(3)
        shift = d * math.sqrt(1 - ci * ci) * (1 - ci / (n0 * ct))
        opl = lambda w: d * (np.sqrt(g(w) ** 2 - 1 + ci * ci) - N_AIR * ci)
        if p["faces"] == "coated":
            return [Out(P + side * shift, k, shape, I2 * amp, opl)]
        # two bare faces: the whole plate is a weak cavity, solved exactly (its sideways walk between reflections is ignored)
        rs, rp = (ci - n0 * ct) / (ci + n0 * ct), (n0 * ci - ct) / (n0 * ci + ct)
        twice = lambda w: np.exp(2j * np.atleast_1d(w) / C * d * np.sqrt(g(np.atleast_1d(w)) ** 2 - 1 + ci * ci))
        passed = lambda r, w: (1 - r * r) / (1 - r * r * twice(w))
        back = lambda r, w: r * (1 - twice(w)) / (1 - r * r * twice(w))
        ghost_s, ghost_p = bounce(1, 0), bounce(0, 1)
        flat_s, flat_p = same(_sp(k, k, n, 1, 0)) * amp, same(_sp(k, k, n, 0, 1)) * amp
        return [Out(P + side * shift, k, shape, lambda w: np.multiply.outer(passed(rs, w), flat_s) + np.multiply.outer(passed(rp, w), flat_p), opl),
                Out(P, ghost_s.k, ghost_s.shape, lambda w: np.multiply.outer(back(rs, w), ghost_s.J) + np.multiply.outer(back(rp, w), ghost_p.J))]
    if t == "spdc":
        n1, n2 = SPDC_KINDS[p["kind"]]
        d = p["length_mm"] * 1e-3
        u, v = _axis(c, 0, k)
        Pu, Pv = same(np.outer(u, u)), same(np.outer(v, v))
        diff = lambda w: np.asarray(w) / C * d * (n2(w) - n1(w)) / 2
        J = lambda w: amp * (np.multiply.outer(np.exp(-1j * diff(w)), Pu) + np.multiply.outer(np.exp(1j * diff(w)), Pv))
        return [Out(P, k, shape, J, lambda w: d * ((n1(w) + n2(w)) / 2 - N_AIR))]
    if t == "shg":
        return [Out(P, k, shape, I2 * amp * getattr(c, "depletion", 1.0))]
    return []


def fiber_ports(c, port, port_waist=None):
    """Couplings inside an all-fibre component: list of (output port, 2x2 or f(w))."""
    t, p, I2 = c.type, c.p, np.eye(2, dtype=complex)
    if t == "fbs":
        k = 1 - p["loss"]
        through_, cross_ = (2, 3) if port < 2 else (0, 1)
        if port % 2:
            through_, cross_ = cross_, through_
        return [(through_, I2 * math.sqrt((1 - p["R"]) * k)), (cross_, 1j * I2 * math.sqrt(p["R"] * k))]
    if t == "fatt":
        return [(1 - port, I2 * 10 ** (-p["att_db"] / 20))]
    if t == "fcirc":
        a, leak = 10 ** (-p["loss_db"] / 20), 10 ** (-p["iso_db"] / 20)
        return [((port + 1) % 3, I2 * (a if port < 2 else leak)), ((port + 2) % 3, I2 * leak)]
    if t == "fpc":
        w0 = _w0(p["design_nm"])

        def plate(a, ret, w):
            a = math.radians(a)
            u, v = np.array([math.cos(a), math.sin(a)]), np.array([-math.sin(a), math.cos(a)])
            ph = np.asarray(ret * np.asarray(w) / w0)
            return np.multiply.outer(np.exp(-0.5j * ph), np.outer(u, u)) + np.multiply.outer(np.exp(0.5j * ph), np.outer(v, v))

        def J(w):
            M = plate(p["a3"], math.pi / 2, w) @ plate(p["a2"], math.pi, w) @ plate(p["a1"], math.pi / 2, w)
            return M if port == 0 else np.swapaxes(M, -1, -2)
        return [(1 - port, J)]
    return []


def fiber_cable(p, forward, w0):
    """(J, optical path) of a cable, both functions of frequency. Reverse travel is the transpose."""
    L = p["length_m"]
    loss = 10 ** (-p["loss_db_km"] * L / 1000 / 20)
    if p["kind"] in ("Single-mode", "Multimode"):
        rot = lambda a: np.array([[math.cos(a), -math.sin(a)], [math.sin(a), math.cos(a)]])
        d = math.radians(p["bend2"]) / 2
        U = rot(math.radians(p["bend3"])) @ np.diag([cmath.exp(-1j * d), cmath.exp(1j * d)]) @ rot(math.radians(p["bend1"]))
        J = loss * (U if forward else U.T)
    else:  # PM fibre: V is the slow axis, birefringence 4e-4
        def J(w):
            ph = np.asarray(w) / C * 4e-4 * L / 2
            return loss * (np.multiply.outer(np.exp(-1j * ph), np.diag([1, 0])) + np.multiply.outer(np.exp(1j * ph), np.diag([0, 1])))
    length = L + p["stretch_um"] * 1e-6
    if p["dispersion"] == "none":  # a pure delay: the phase is a straight line through the value and slope at w0
        h = 1e-4 * w0
        n0 = float(silica(w0))
        slope = float((silica(w0 + h) * (w0 + h) - silica(w0 - h) * (w0 - h)) / (2 * h))
        return J, lambda w: (slope + (n0 - slope) * w0 / np.asarray(w)) * length
    return J, lambda w: silica(w) * length
