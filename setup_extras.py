"""Sets up the optional tools, each in its own folder inside this one. Run it once:

    .venv\\Scripts\\python setup_extras.py julia finesse sequence

julia    Julia itself with Yao.jl and QuantumToolbox.jl, for the Julia bundle. About 2.7 GB on disk.
finesse  micromamba and a conda-forge environment with Finesse 3, for the Precision bundle's cavity check. About 1.9 GB.
sequence SeQUeNCe and its dependencies (about 120 packages), for the two-node network link. About 0.5 GB.
"""
import os
import shutil
import subprocess
import sys
import urllib.request

from backends.worker import FINESSE, FINESSE_PYTHON, JULIA, SEQUENCE, SEQUENCE_PYTHON, finesse_environment, julia_environment

MICROMAMBA = "https://github.com/mamba-org/micromamba-releases/releases/latest/download/micromamba-win-64"
JULIA_PACKAGES = {"Yao": "5872b779-8223-5990-8dd0-5abbb0748c8c",  # ids from Julia's General registry
                  "QuantumToolbox": "6c2fb7c5-b903-41d2-bc5e-5a7c320b9fab"}


def julia():
    JULIA.mkdir(exist_ok=True)
    add = "import juliapkg\n" + "".join(f"juliapkg.add({n!r}, {u!r})\n" for n, u in JULIA_PACKAGES.items())
    load = "juliapkg.resolve()\nfrom juliacall import Main\nMain.seval('using LinearAlgebra, Yao, QuantumToolbox')\nprint(Main.seval('string(VERSION)'))\n"
    subprocess.run([sys.executable, "-c", add + load], env=julia_environment(), check=True)
    (JULIA / "ready").write_text("ok\n")


def finesse():
    FINESSE.mkdir(exist_ok=True)
    mamba = FINESSE / "micromamba.exe"
    if not mamba.exists():
        print("Downloading micromamba from", MICROMAMBA)
        partial = mamba.with_suffix(".part")
        urllib.request.urlretrieve(MICROMAMBA, partial)
        partial.replace(mamba)
    subprocess.run([str(mamba), "create", "-y", "-r", str(FINESSE / "root"), "-p", str(FINESSE / "env"),
                    "--override-channels", "-c", "conda-forge", "python=3.12", "finesse=3.0.3"], check=True)
    subprocess.run([str(FINESSE_PYTHON), "-c", "import finesse; print(finesse.__version__)"], env=finesse_environment(), check=True)
    shutil.rmtree(FINESSE / "root", ignore_errors=True)  # the download cache; the environment does not need it
    (FINESSE / "ready").write_text("ok\n")


def sequence():
    uv = shutil.which("uv")
    if uv:
        subprocess.run([uv, "venv", str(SEQUENCE), "--python", f"{sys.version_info[0]}.{sys.version_info[1]}", "--allow-existing"], check=True)
        subprocess.run([uv, "pip", "install", "--python", str(SEQUENCE_PYTHON), "sequence==1.3.1"], check=True)
    else:
        subprocess.run([sys.executable, "-m", "venv", str(SEQUENCE)], check=True)
        subprocess.run([str(SEQUENCE_PYTHON), "-m", "pip", "install", "sequence==1.3.1"], check=True)
    subprocess.run([str(SEQUENCE_PYTHON), "-c", "import sequence"], check=True)
    (SEQUENCE / "ready").write_text("ok\n")


if __name__ == "__main__":
    wanted = sys.argv[1:]
    if not wanted or set(wanted) - {"julia", "finesse", "sequence"} or os.name != "nt":
        sys.exit(__doc__)
    for name in wanted:
        {"julia": julia, "finesse": finesse, "sequence": sequence}[name]()
        print(name, "is set up")
