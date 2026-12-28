"""Ready-made experiments. Positions in mm, angles in degrees, beam height 100 mm."""


def c(id, type, x, y, yaw=0, name=None, **params):
    return dict(id=id, type=type, name=name, pos=[x, y, 100], yaw=yaw, pitch=0, params=params)


def cable(id, a, b, **params):
    return dict(id=id, a=list(a), b=list(b), params=params)


def exp(id, title, about, components, fibers=(), coincidences=(), histogram=None, sweep=None, **settings):
    return dict(id=id, title=title, about=about, scene=dict(components=components, fibers=list(fibers)),
                settings=dict(dict(coincidences=[list(g) for g in coincidences], histogram=histogram, window_ns=2, range_ns=20), **settings), sweep=sweep)


def sweep(comp, param, start, stop, steps, watch):
    return dict(comp=comp, param=param, start=start, stop=stop, steps=steps, watch=watch)


def pump(x, y=0, yaw=0, **k):
    return c("pump", "laser", x, y, yaw, "Pump laser", **{**dict(wavelength_nm=405, power_mw=5, linewidth_mhz=1), **k})


def mach_zehnder(extra=(), **laser):
    return [
        c("laser", "laser", -350, 0, name="Laser", **{**dict(wavelength_nm=810, power_mw=1e-9, linewidth_mhz=1), **laser}),
        c("bs1", "bs", -150, 0, name="Splitter 1"), c("phase", "phase", 0, 0, name="Phase"),
        c("m1", "mirror", 100, 0, -45), c("m2", "mirror", -150, 150, 135), c("bs2", "bs", 100, 150, name="Splitter 2"),
        c("d1", "spad", 300, 150, name="Detector 1"), c("d2", "spad", 100, 350, 90, name="Detector 2"), *extra]


def pair_line(filter_nm=3, **crystal):
    return [pump(-450), c("crystal", "spdc", -300, 0, name="Pair crystal", **crystal),
            c("filter", "bandpass", -200, 0, name="Pair filter", center_nm=810, fwhm_nm=filter_nm, od=12)]


def bbo_arm(tag, sign):
    import math
    a = math.radians(3 * sign)
    at = lambda d: (-350 + d * math.cos(a), d * math.sin(a), 3 * sign)
    return [c("pol" + tag, "polarizer", *at(500), name="Polariser " + tag), c("f" + tag, "bandpass", *at(560), center_nm=810, fwhm_nm=10, od=12),
            c("d" + tag, "spad", *at(650), name="Detector " + tag)]


def franson_arm(tag, x, y, yaw):
    return [c("col" + tag, "collimator", x, y, yaw + 180, name="Collimator " + tag)]


PRESETS = [
    exp("mz", "Mach–Zehnder with very dim light",
        "A laser dimmed to about four million photons per second. Sweep the phase to move the counts between the two detectors. A dimmed laser is not a single-photon source: for that, see the antibunching and heralded experiments.",
        mach_zehnder(), sweep=sweep("phase", "phase_deg", 0, 720, 49, ["d1", "d2"])),
    exp("eraser", "Quantum eraser",
        "A half-wave plate marks one arm with vertical polarisation, so the fringes vanish. Turn the eraser polariser to 45° and they come back.",
        mach_zehnder([c("mark", "hwp", -75, 150, name="Which-path marker", angle_deg=45), c("eraser", "polarizer", 200, 150, name="Eraser", angle_deg=45)]),
        sweep=sweep("phase", "phase_deg", 0, 720, 49, ["d1", "d2"])),
    exp("slit", "Double slit with very dim light",
        "A very dim laser lights two slits, and the camera registers one click at a time. Set the slit's which-path marking to see the fringes disappear. The source is a dimmed laser, not single photons.",
        [c("laser", "laser", -450, 0, name="Laser", wavelength_nm=633, power_mw=1e-12, waist_mm=0.8), c("slit", "slit", -300, 0, name="Double slit", width_um=100, sep_um=400),
         c("cam", "camera", 600, 0, name="Camera", sensor_mm=10)]),
    exp("whitelight", "White-light Michelson",
        "Thermal light with 20 nm bandwidth is coherent over only about 15 µm. Fringes appear only while both arms have the same length.",
        [c("sld", "sld", -300, 0, name="Broadband source", power_mw=1e-9), c("bs", "bs", 0, 0, name="Splitter"), c("m1", "mirror", 200, 0, name="Scanned mirror"),
         c("m2", "mirror", 0, 200, 90, name="Fixed mirror"), c("d1", "spad", 0, -200, -90, name="Detector")],
        sweep=sweep("m1", "piezo_nm", -15000, 15000, 401, ["d1"])),
    exp("cavity", "Fabry–Pérot cavity",
        "Two 95 % mirrors 100 mm apart. Light passes only at the cavity's resonances, spaced by the free spectral range of 1.5 GHz.",
        [c("laser", "laser", -300, 0, name="Laser", wavelength_nm=810, power_mw=1, linewidth_mhz=0.1), c("c1", "coupler", 0, 0, name="Cavity mirror 1", R=0.95),
         c("c2", "coupler", 100, 0, 180, name="Cavity mirror 2", R=0.95), c("pm", "powermeter", 300, 0, name="Power meter")],
        sweep=sweep("laser", "detuning_mhz", 0, 3500, 351, ["pm"])),
    exp("fibre", "Time of flight in a fibre",
        "Both photons of a pair are born together. One goes through 5 m of fibre and clicks about 24 ns later, which the start-stop histogram shows directly.",
        pair_line() + [c("pbs", "pbs", 0, 0, name="Pair splitter"), c("d1", "spad", 0, 150, 90, name="Start"), c("col", "collimator", 150, 0, 180, name="Collimator"),
                       c("d2", "spad", 200, 200, name="Stop")],
        [cable("f1", ("col", 0), ("d2", 0), length_m=5)], [("d1", "d2")], ["d1", "d2"], range_ns=40, raw_delay=True),
    exp("antibunching", "Antibunching of a single-photon source",
        "A triggered emitter sends one photon at a time into a splitter. Both detectors never click in the same trigger period, so the centre peak is missing.",
        [c("dot", "emitter", -250, 0, name="Quantum dot"), c("bs", "bs", 0, 0, name="Splitter"), c("d1", "spad", 200, 0, name="Detector 1"), c("d2", "spad", 0, 200, 90, name="Detector 2")],
        (), [("d1", "d2")], ["d1", "d2"], range_ns=110, window_ns=10),
    exp("heralded", "Heralded single photon",
        "One photon of each pair announces the other. Splitter outputs A and B then almost never click together, with a heralded g² far below 1.",
        pair_line() + [c("pbs", "pbs", 0, 0, name="Pair splitter"), c("h", "spad", 0, 200, 90, name="Herald"), c("bs", "bs", 150, 0, name="Splitter"),
                       c("a", "spad", 300, 0, name="Detector A"), c("b", "spad", 150, 200, 90, name="Detector B")],
        (), [("h", "a"), ("h", "b"), ("h", "a", "b")], ["h", "a"]),
    exp("heralded_mz", "Single-photon interference",
        "Down-conversion as a single-photon source: each herald click announces one photon in the interferometer. Sweep the phase and the heralded counts move between the detectors, while A and B almost never click together.",
        pair_line() + [c("pbs", "pbs", 0, 0, name="Pair splitter"), c("h", "spad", 0, 200, 90, name="Herald"), c("bs1", "bs", 150, 0, name="Splitter 1"),
                       c("phase", "phase", 300, 0, name="Phase", phase_deg=90), c("m1", "mirror", 400, 0, -45), c("m2", "mirror", 150, 150, 135), c("bs2", "bs", 400, 150, name="Splitter 2"),
                       c("a", "spad", 600, 150, name="Detector A"), c("b", "spad", 400, 350, 90, name="Detector B")],
        (), [("h", "a"), ("h", "b"), ("h", "a", "b")], ["h", "a"], sweep("phase", "phase_deg", 0, 720, 49, ["h+a", "h+b"])),
    exp("hom", "Hong–Ou–Mandel dip",
        "Two identical photons meet on a splitter and always leave together. Sweep the delay stage: coincidences vanish when both arrive at the same time.",
        pair_line() + [c("pbs", "pbs", -100, 0, name="Pair splitter"), c("retro1", "retro", 200, -12.5, name="Delay stage"), c("m1", "mirror", 50, -25, -135),
                       c("hwp", "hwp", -100, 75, 90, name="Rotate V to H", angle_deg=45), c("retro2", "retro", -87.5, 325, 90, name="Fixed arm"), c("m2", "mirror", -75, 150, -135),
                       c("bs", "bs", 50, 150, name="Splitter"), c("d1", "spad", 250, 150, name="Detector 1"), c("d2", "spad", 50, 350, 90, name="Detector 2")],
        (), [("d1", "d2")], ["d1", "d2"], sweep("retro1", "shift_um", -800, 800, 81, ["d1+d2"])),
    exp("bell", "Bell test with a BBO pair",
        "Two crossed crystals emit polarisation-entangled pairs at ±3°. Run the Bell test on both polarisers: S above 2 rules out local hidden variables.",
        [pump(-500, power_mw=20, pol_deg=45), c("bbo", "spdc", -350, 0, name="Entangled-pair crystal", kind="BBO type I pair, non-collinear", length_mm=0.5, brightness=2e4),
         c("dump", "block", 400, 0, name="Pump dump")] + bbo_arm("A", 1) + bbo_arm("B", -1),
        (), [("dA", "dB")], ["dA", "dB"], sweep("polB", "angle_deg", 0, 180, 37, ["dA+dB"])),
    exp("sagnac", "Sagnac entangled-photon source",
        "The pump circles the loop both ways and drives one crystal from both sides. The two pair amplitudes overlap at the splitter and leave it entangled.",
        [pump(-100, -150, 90, power_mw=2, pol_deg=45), c("dm", "dichroic", -100, 0, 135, name="Pump mirror"), c("pbs", "pbs", 0, 0, name="Loop splitter"),
         c("m1", "mirror", 200, 0, -45), c("m2", "mirror", 200, 200, 45), c("m3", "mirror", 0, 200, 135), c("crystal", "spdc", 100, 200, name="Pair crystal"),
         c("flip", "hwp", 0, 100, 90, name="Dual-wavelength plate", angle_deg=45, kind="Achromatic"),
         c("polA", "polarizer", -200, 0, 180, name="Polariser A"), c("fA", "bandpass", -250, 0, 180, center_nm=810, fwhm_nm=3, od=12), c("dA", "spad", -325, 0, 180, name="Detector A"),
         c("polB", "polarizer", 0, -100, -90, name="Polariser B"), c("fB", "bandpass", 0, -150, -90, center_nm=810, fwhm_nm=3, od=12), c("dB", "spad", 0, -225, -90, name="Detector B")],
        (), [("dA", "dB")], ["dA", "dB"], sweep("polB", "angle_deg", 0, 180, 37, ["dA+dB"])),
    exp("franson", "Franson interferometer in fibre",
        "Each photon enters its own unbalanced fibre interferometer, too long for it to interfere with itself. Only the pair interferes: stretch one fibre and watch the centre peak.",
        pair_line(0.5, brightness=1e6) + [c("pbs", "pbs", -100, 0, name="Pair splitter"),
            c("colA", "collimator", 0, 0, 180, name="Collimator A"), c("a1", "fbs", 125, 0, name="Fibre splitter A1"), c("a2", "fbs", 350, 0, name="Fibre splitter A2"), c("dA", "spad", 450, 75, 180, name="Detector A"),
            c("colB", "collimator", -100, 100, -90, name="Collimator B"), c("b1", "fbs", 125, 175, name="Fibre splitter B1"), c("b2", "fbs", 350, 175, name="Fibre splitter B2"), c("dB", "spad", 450, 250, 180, name="Detector B")],
        [cable("a0", ("colA", 0), ("a1", 0), length_m=0.3), cable("aS", ("a1", 2), ("a2", 0), length_m=0.3), cable("aL", ("a1", 3), ("a2", 1), length_m=0.9), cable("aD", ("a2", 2), ("dA", 0), length_m=0.3),
         cable("b0", ("colB", 0), ("b1", 0), length_m=0.3), cable("bS", ("b1", 2), ("b2", 0), length_m=0.3), cable("bL", ("b1", 3), ("b2", 1), length_m=0.9), cable("bD", ("b2", 2), ("dB", 0), length_m=0.3)],
        [("dA", "dB")], ["dA", "dB"], sweep("aL", "stretch_um", 0, 1.2, 49, ["dA+dB"]), window_ns=1, range_ns=6),
    exp("squeezing", "Squeezed light and homodyne detection",
        "A doubled laser pumps a crystal inside a cavity. Sweep the local oscillator's phase: the noise drops below the shot-noise level of ordinary light.",
        [c("laser", "laser", -500, 0, name="Laser", wavelength_nm=1064, power_mw=500, linewidth_mhz=0.001, pol_deg=90), c("tap", "bs", -400, 0, name="Oscillator tap", R=0.02),
         c("shg", "shg", -300, 0, name="Frequency doubler", eff=0.5), c("green", "bandpass", -200, 0, name="Keep 532 nm", center_nm=532, fwhm_nm=10, od=12),
         c("c1", "coupler", -100, 0, name="Cavity mirror 1", R=0.9995, loss=0, clear_nm=700), c("opo", "spdc", -50, 0, name="Squeezing crystal", kind="ppKTP type 0, collinear", pump_nm=532, brightness=6e7),
         c("c2", "coupler", 0, 0, 180, name="Cavity mirror 2", R=0.9, loss=0, clear_nm=700, piezo_nm=42), c("ir", "bandpass", 100, 0, name="Keep 1064 nm", center_nm=1064, fwhm_nm=40, T=0.99, od=12),
         c("l1", "mirror", -400, 150, 135), c("lo", "phase", -100, 150, name="Oscillator phase", design_nm=1064),
         c("l2", "mirror", 250, 150, 45), c("bs", "bs", 250, 0, 90, name="Splitter"), c("m", "mirror", 250, -50, -135), c("bhd", "bhd", 450, -25, name="Homodyne detector")],
        sweep=sweep("lo", "phase_deg", 0, 360, 73, ["bhd"])),
]
