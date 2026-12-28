"""Tests for QuantumLab v3 FastAPI + WebSocket bridge and < 16 ms geometry-only trace."""
import time
from fastapi.testclient import TestClient

import api
import engine
import presets


def test_trace_fast_speed_and_geometry():
    mz = next(p for p in presets.PRESETS if p["id"] == "mz")
    # Warm-up once
    out = engine.trace_fast(mz["scene"])
    assert len(out["beams"]) >= 6
    t0 = time.perf_counter()
    for _ in range(10):
        out = engine.trace_fast(mz["scene"])
    avg_ms = (time.perf_counter() - t0) * 1000 / 10
    assert avg_ms < 16.0, f"trace_fast took {avg_ms:.2f} ms (target < 16 ms)"


def test_fastapi_rest_and_security():
    client = TestClient(api.app, base_url="http://127.0.0.1:8765")
    r = client.get("/api/catalog")
    assert r.status_code == 200
    data = r.json()
    assert len(data["presets"]) >= 14
    assert "isolator" in data["components"]

    mz = next(p for p in presets.PRESETS if p["id"] == "mz")
    r2 = client.post("/api/trace", json={"scene": mz["scene"]})
    assert r2.status_code == 200 and len(r2.json()["beams"]) >= 6

    # Foreign origin refused
    r3 = client.post("/api/trace", json={"scene": mz["scene"]}, headers={"Origin": "http://evil.example"})
    assert r3.status_code == 403

    # Non-JSON refused
    r4 = client.post("/api/trace", content="hello", headers={"Content-Type": "text/plain"})
    assert r4.status_code == 415


def test_fastapi_websocket_trace_and_simulate():
    client = TestClient(api.app, base_url="http://127.0.0.1:8765")
    mz = next(p for p in presets.PRESETS if p["id"] == "mz")
    hdrs = {"host": "127.0.0.1:8765", "origin": "http://127.0.0.1:8765"}
    with client.websocket_connect("/ws", headers=hdrs) as ws:
        ws.send_json({"type": "trace", "id": 1, "scene": mz["scene"]})
        msg = ws.receive_json()
        assert msg["type"] == "trace_result" and msg["id"] == 1
        assert len(msg["data"]["beams"]) >= 6

        ws.send_json({"type": "simulate", "id": 2, "scene": mz["scene"], "settings": {"bundle": "standard"}})
        sim = ws.receive_json()
        assert sim["type"] == "simulate_result" and sim["id"] == 2
        assert sim["data"]["detectors"]["d1"]["rate"] > 1e6

        # Streaming parameter sweep over WebSocket
        ws.send_json({
            "type": "sweep",
            "id": 3,
            "scene": mz["scene"],
            "settings": {"bundle": "standard"},
            "comp": "phase",
            "param": "phase_deg",
            "start": 0,
            "stop": 360,
            "steps": 9,
            "watch": ["d1", "d2"],
        })
        last = None
        while True:
            last = ws.receive_json()
            if last["type"] == "sweep_result" and last["done"]:
                break
        assert last["id"] == 3 and len(last["data"]["points"]) == 9

        # Circuits + per-layer quantum state snapshots over WebSocket
        bell = {"qubits": 2, "ops": [{"gate": "h", "qubits": [0]}, {"gate": "cx", "qubits": [0, 1]}]}
        ws.send_json({"type": "circuit", "id": 4, "circuit": bell, "settings": {"bundle": "standard", "mode": "ideal", "shots": 100}})
        cres = ws.receive_json()
        assert cres["type"] == "circuit_result" and cres["id"] == 4
        assert len(cres["data"]["distribution"]) == 2

        ws.send_json({"type": "circuit_layers", "id": 5, "circuit": bell, "settings": {"mode": "real", "noise": {"p2": 0.05}}})
        lres = ws.receive_json()
        assert lres["type"] == "circuit_layers_result" and lres["id"] == 5
        assert lres["data"]["supported"] is True
        assert len(lres["data"]["layers"]) == 3  # |00>, after H, after CX
        assert lres["data"]["ideal_distribution"] is not None
