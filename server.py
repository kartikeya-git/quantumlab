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

import engine
import optics
import presets

STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
MAX_BODY = 4 << 20


def clean(o):
    """NumPy numbers to plain ones, and non-finite values to null, which is all JSON can carry."""
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if hasattr(o, "item"):
        o = o.item()
    return None if isinstance(o, float) and not math.isfinite(o) else o


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}  # Windows' registry may say text/plain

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
        if self.path == "/api/catalog":
            return self.reply(200, dict(components=optics.CATALOG, fiber=optics.FIBER, presets=presets.PRESETS))
        super().do_GET()

    def do_POST(self):
        if self.path != "/api/simulate":
            return self.reply(404, dict(error="Unknown address"))
        try:
            n = int(self.headers.get("Content-Length", 0))
            if not 0 < n <= MAX_BODY:
                return self.reply(413, dict(error="The setup is too large to simulate"))
            q = json.loads(self.rfile.read(n))
            out = engine.simulate(q["scene"], q.get("settings"))
        except (ValueError, KeyError, TypeError, IndexError, AttributeError) as e:
            traceback.print_exc()
            return self.reply(400, dict(error=str(e) if type(e) is ValueError else f"The setup file is incomplete or damaged ({type(e).__name__}: {e})"))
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
