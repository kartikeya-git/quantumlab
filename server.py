"""Local web server for QuantumLab. Run: python server.py [--port 8765] [--no-browser]"""
import argparse
import json
import math
import os
import threading
import traceback
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

import backends
import engine
import optics
import presets
from circuits import run as circuits, spec
from engine.analysis import analyse
from engine.events import events
from engine.lab import lab
from engine.network import network
from engine.states import state as bench_state

STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
MAX_BODY = 4 << 20
ONE_CIRCUIT = threading.Lock()  # a large circuit can use gigabytes, so they queue


def clean(o):
    """NumPy numbers to plain ones, and non-finite values to null, which is all JSON can carry."""
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if hasattr(o, "item"):
        o = o.item()
    return None if isinstance(o, float) and not math.isfinite(o) else o


def simulate_bench(q):
    return engine.simulate(q["scene"], q.get("settings"))


def trace_bench(q):
    return engine.trace_fast(q["scene"], q.get("settings"))


def simulate_circuit(q):
    with ONE_CIRCUIT:
        return circuits.simulate(q)


def convert(q):
    """OpenQASM to the circuit form, or back."""
    if q.get("check"):
        spec.build(q["circuit"])
        return dict(circuit=q["circuit"])
    if "qasm" in q:
        circuit = spec.from_qasm(q["qasm"])
        spec.build(circuit)
        return dict(circuit=circuit)
    return dict(qasm=spec.to_qasm(spec.build(q["circuit"])))


def equations(req):
    """what: 'theory' (textbook derivation), 'model' (the engine's matrices) or 'circuit'."""
    from engine import theory  # SymPy is only loaded when equations are wanted
    if req["what"] == "circuit":
        return theory.circuit(spec.build(req["circuit"]))
    run = theory.theory if req["what"] == "theory" else theory.model
    return run(req["scene"], req.get("settings") or {})


ROUTES = {"/api/simulate": simulate_bench, "/api/trace": trace_bench, "/api/state": bench_state, "/api/circuit": simulate_circuit, "/api/qasm": convert,
          "/api/events": events, "/api/analyse": analyse, "/api/network": network, "/api/lab": lab,
          "/api/equations": equations}


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}  # Windows' registry may say text/plain

    def parse_request(self):
        """Only this computer's own pages may talk to the server, so other websites cannot drive it."""
        if not super().parse_request():
            return False
        port = self.server.server_address[1]
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}  # anything else is a name rebound to this address
        origin = self.headers.get("Origin")
        if self.headers.get("Host") in hosts and (origin is None or origin in {f"http://{h}" for h in hosts}):
            return True
        self.drain()
        self.send_error(403, "This address is only for QuantumLab's own pages")
        return False

    def drain(self):
        """Read a refused body: closing with it unread can reset the connection on Windows, losing the answer."""
        try:
            left = min(int(self.headers.get("Content-Length", 0)), 2 * MAX_BODY)
        except ValueError:
            return
        while left > 0 and (got := self.rfile.read(min(left, 1 << 16))):
            left -= len(got)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def reply(self, code, data):
        body = json.dumps(clean(data), allow_nan=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        common = dict(bundles=backends.BUNDLES, jobs=backends.JOBS, installed=backends.installed())
        if self.path == "/api/catalog":
            return self.reply(200, dict(common, components=optics.CATALOG, fiber=optics.FIBER, presets=presets.PRESETS))
        if self.path == "/api/circuit":
            return self.reply(200, dict(common, gates={k: v[:3] for k, v in spec.GATES.items()}, noise=list(spec.NOISE)))
        clean_path = self.path.split("?", 1)[0]
        if clean_path == "/circuit.html":
            self.send_response(302)
            self.send_header("Location", "/circuits")
            self.end_headers()
            return
        if clean_path in ("/", "/index.html", "/circuits", "/studio", "/studio/"):
            self.path = "/studio/index.html"
        elif clean_path.startswith("/assets/"):
            self.path = f"/studio{clean_path}"
        super().do_GET()

    def do_POST(self):
        route = ROUTES.get(self.path)
        if not route:
            self.drain()
            return self.reply(404, dict(error="Unknown address"))
        # a page on another site cannot send this type without asking first, and we never say yes
        if self.headers.get_content_type() != "application/json":
            self.drain()
            return self.reply(415, dict(error="Send JSON"))
        try:
            n = int(self.headers.get("Content-Length", 0))
            if not 0 < n <= MAX_BODY:
                self.drain()
                return self.reply(413, dict(error="The request is too large"))
            out = route(json.loads(self.rfile.read(n)))
        except (ValueError, KeyError, TypeError, IndexError, AttributeError) as e:
            traceback.print_exc()
            return self.reply(400, dict(error=str(e) if type(e) is ValueError else f"The file is incomplete or damaged ({type(e).__name__}: {e})"))
        except MemoryError:
            return self.reply(500, dict(error="Not enough memory for this. Use fewer qubits or the Fast bundle."))
        except Exception as e:
            traceback.print_exc()
            return self.reply(500, dict(error=f"The simulation failed: {e}"))
        try:
            self.reply(200, out)
        except ConnectionError:
            pass  # the page moved on to a newer request

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-browser", action="store_true")
    a = ap.parse_args()
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), partial(Handler, directory=STATIC))
    url = f"http://127.0.0.1:{a.port}"
    print(f"QuantumLab is running at {url}  (Ctrl+C to stop)", flush=True)
    if not a.no_browser:
        threading.Timer(0.5, webbrowser.open, [url]).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
