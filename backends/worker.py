"""Julia and Finesse run in their own processes: one JSON request per line in, one JSON reply per line out."""
import atexit
import base64
import json
import os
import subprocess
import sys
import threading
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
JULIA = ROOT / ".venv-julia"
FINESSE = ROOT / ".venv-finesse"
SEQUENCE = ROOT / ".venv-sequence"
SEQUENCE_PYTHON = SEQUENCE / "Scripts" / "python.exe"
# shortcut: Windows paths and downloads only; add bin/python and the other micromamba builds for Linux or macOS.
FINESSE_PYTHON = FINESSE / "env" / "python.exe"


def ready(name):
    """True once setup_extras.py has finished for this extra."""
    return ({"julia": JULIA, "finesse": FINESSE, "sequence": SEQUENCE}[name] / "ready").exists()


def julia_environment():
    """Keeps Julia, its packages and its project inside this folder."""
    return dict(os.environ, JULIA_DEPOT_PATH=str(JULIA / "depot"), PYTHON_JULIAPKG_PROJECT=str(JULIA / "env"),
                PYTHON_JULIACALL_THREADS="auto", PYTHON_JULIACALL_HANDLE_SIGNALS="yes")


def finesse_environment():
    env = FINESSE_PYTHON.parent
    path = os.pathsep.join(str(p) for p in (env, env / "Library" / "bin", env / "Scripts"))
    return dict(os.environ, PATH=path + os.pathsep + os.environ.get("PATH", ""), MPLBACKEND="Agg", PYTHONNOUSERSITE="1")


def pack(a):
    a = np.ascontiguousarray(a, complex)
    return dict(shape=a.shape, data=base64.b64encode(a.tobytes()).decode())


def unpack(d):
    return np.frombuffer(base64.b64decode(d["data"]), complex).reshape(d["shape"]).copy()


class Worker:
    def __init__(self, name, python, script, environment):
        self.name, self.python, self.script, self.environment = name, python, script, environment
        self.process, self.lock = None, threading.Lock()
        atexit.register(self.stop)

    def stop(self):
        if self.process and self.process.poll() is None:
            self.process.kill()

    def call(self, **request):
        with self.lock:
            if not ready(self.name):
                raise ValueError(f"{self.name.title()} is not set up. Run: .venv\\Scripts\\python setup_extras.py {self.name}")
            if not self.process or self.process.poll() is not None:
                self.process = subprocess.Popen([str(self.python), str(ROOT / "backends" / self.script)], env=self.environment(),
                                                cwd=ROOT / "backends", stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8")
            try:
                self.process.stdin.write(json.dumps(request) + "\n")
                self.process.stdin.flush()
                line = self.process.stdout.readline()
            except OSError:
                line = ""
            if not line:
                self.stop()
                self.process = None
                raise ValueError(f"The {self.name.title()} helper stopped. The server window shows why.")
        reply = json.loads(line)
        if "error" in reply:
            raise ValueError(f"{self.name.title()}: {reply['error']}")
        return reply.get("ok")


def serve(start):
    """The loop inside a helper process. start() loads the library and returns the request handler.
    Anything else printed there goes to the error stream."""
    out = os.fdopen(os.dup(1), "w", encoding="utf-8")
    os.dup2(2, 1)
    sys.stdout = sys.stderr
    handle = start()
    for line in sys.stdin:
        try:
            reply = dict(ok=handle(**json.loads(line)))
        except Exception as e:  # the parent turns this into a normal error message
            reply = dict(error=f"{type(e).__name__}: {e}")
        out.write(json.dumps(reply) + "\n")
        out.flush()


julia = Worker("julia", sys.executable, "julia_worker.py", julia_environment)
finesse = Worker("finesse", FINESSE_PYTHON, "finesse_worker.py", finesse_environment)
sequence = Worker("sequence", SEQUENCE_PYTHON, "sequence_worker.py", lambda: dict(os.environ, PYTHONNOUSERSITE="1", MPLBACKEND="Agg"))
