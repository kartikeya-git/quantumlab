# QuantumLab

A 3D optical table that simulates quantum-optics experiments. Python does the physics, the browser shows the bench.

## Run

Double-click `start.bat` (or run `.\start.bat`). It opens http://127.0.0.1:8765. It needs Python 3.10 or newer; the first run installs NumPy into `.venv`.

## Use

- Pick a ready-made experiment at the top, or press **New** and click components from the left onto the table.
- To connect a fibre, click a brass port, then the port it goes to.
- Select a part to change its settings. Drag to move it. `R` turns, `W`/`E` switch move/rotate, `D` duplicates, `Del` deletes, `F` fits the view, `L` toggles room lights.
- **Counts** shows detector rates and coincidences, **Timing** the start-stop histogram, **Sweep** steps one setting and plots the result, **Bell test** measures the CHSH value.
- **Save** / **Open** store a setup as a JSON file.

## What is simulated

- Every beam is traced in 3D as a Gaussian beam, so misalignment, lenses, apertures and fibre coupling matter.
- The whole optical network is solved at each frequency, so cavities and loops are exact, not counted round trip by round trip.
- Pair crystals produce Gaussian (squeezed) states. Single-photon emitters use photon wavefunctions. Detectors have efficiency, dark counts, jitter and dead time.
- Material dispersion uses published Sellmeier equations.

## Limits

This is a model, not your lab. Do not use it to predict absolute numbers for real hardware without calibrating.

- Continuous-wave pumps only; no pulsed lasers.
- One transverse mode (TEM00). A cavity keeps the beam shape of the first pass, it does not find its own eigenmode.
- Pair brightness and component losses are numbers you set, not derived from first principles.
- Frequency doubling assumes perfect phase matching.
- Coincidences of 2 to 4 detectors. For 3 or more, the window must be longer than the photon coherence time.
- No atoms, no Kerr effect, no temperature or vibration drift.

## Check the physics

```powershell
.venv\Scripts\python test_physics.py
```

Compares the engine with closed-form results (Malus, Fabry–Pérot, Hong–Ou–Mandel, Bell, Franson, squeezing and others).

## Files

`optics.py` components, `engine.py` physics, `presets.py` experiments, `server.py` web server, `static/` interface (Three.js is included, so it works offline).
