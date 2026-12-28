"""The server answers its own pages and refuses everyone else."""
import http.client
import json
import threading
from functools import partial
from http.server import ThreadingHTTPServer

import pytest

import server


@pytest.fixture(scope="module")
def ask():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(server.Handler, directory=server.STATIC))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_address[1]

    def send(path, body=None, **headers):
        con = http.client.HTTPConnection("127.0.0.1", port, timeout=60)
        data = None if body is None else json.dumps(body)
        headers = {k.replace("_", "-"): v.format(port=port) for k, v in headers.items()}
        if data is not None:
            headers.setdefault("Content-Type", "application/json")
        con.request("GET" if data is None else "POST", path, data, headers)
        r = con.getresponse()
        return r.status, r.read()

    yield send
    srv.shutdown()


def test_own_pages_are_served(ask):
    assert ask("/")[0] == 200
    assert set(json.loads(ask("/api/circuit")[1])["bundles"]) == {"standard", "fast", "precision", "exact", "julia"}
    bell = dict(circuit=dict(qubits=2, ops=[dict(gate="h", qubits=[0]), dict(gate="cx", qubits=[0, 1])]), settings=dict(shots=10))
    status, body = ask("/api/circuit", bell, Origin="http://127.0.0.1:{port}")
    assert status == 200 and sum(json.loads(body)["shots"].values()) == 10
    status, body = ask("/api/qasm", bell, Host="localhost:{port}")
    assert status == 200 and "cx q[0],q[1];" in json.loads(body)["qasm"]
    mz = next(p for p in server.presets.PRESETS if p["id"] == "mz")
    status, body = ask("/api/state", dict(scene=mz["scene"], kind="polarisation", detectors=["d1"]))
    assert status == 200 and json.loads(body)["purity"] > 0.999


@pytest.mark.parametrize("path,headers,want", [
    ("/api/qasm", dict(Origin="http://example.com"), 403),
    ("/api/qasm", dict(Host="attacker.example:{port}"), 403),
    ("/api/qasm", dict(Content_Type="text/plain"), 415),
    ("/api/nothing", {}, 404),
])
def test_others_are_refused(ask, path, headers, want):
    assert ask(path, dict(qasm="qreg q[1];"), **headers)[0] == want


def test_mistakes_get_a_message(ask):
    status, body = ask("/api/circuit", dict(circuit=dict(qubits=1, ops=[dict(gate="nope", qubits=[0])])))
    assert status == 400 and "Unknown gate" in json.loads(body)["error"]


@pytest.mark.parametrize("headers,want", [(dict(Origin="http://example.com"), 403), (dict(Content_Type="text/plain"), 415)])
def test_refusal_reaches_a_large_request(ask, headers, want):
    """An unread body would reset the connection on Windows and lose the answer."""
    assert ask("/api/qasm", dict(qasm="x" * 4_000_000), **headers)[0] == want
