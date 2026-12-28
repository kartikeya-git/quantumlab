"""Runs inside the SeQUeNCe environment: two network nodes joined by optical fibre."""
import numpy as np

from worker import serve

LIGHT_M_PER_PS = 2.04e-4  # group velocity in silica


def _detect(rate_mhz, mean_photons, length_m, attenuation_db_m, efficiency, dark, pulses, seed):
    """A source, a lossy fibre and a detector, event by event. Returns (clicks, arrival delay in ns)."""
    from sequence.components.detector import Detector
    from sequence.components.light_source import LightSource
    from sequence.components.optical_channel import QuantumChannel
    from sequence.kernel.timeline import Timeline
    from sequence.topology.node import Node

    tl = Timeline()
    a, b = Node("alice", tl, seed=seed), Node("bob", tl, seed=seed + 1)
    source = LightSource("alice.source", tl, frequency=rate_mhz * 1e6, mean_photon_num=mean_photons)
    a.add_component(source)
    detector = Detector("bob.detector", tl, efficiency=efficiency, dark_count=0, count_rate=1e13, time_resolution=1)
    b.add_component(detector)
    b.set_first_component(detector.name)
    fibre = QuantumChannel("fibre", tl, attenuation=attenuation_db_m, distance=length_m, light_speed=LIGHT_M_PER_PS)
    fibre.set_ends(a, "bob")

    class Counter:
        def __init__(self):
            self.times = []

        def trigger(self, _detector, info):
            self.times.append(info["time"])
    counter = Counter()
    detector.attach(counter)

    class Send:  # photons leave the source into the fibre
        def get(self, photon, **kwargs):
            fibre.transmit(photon, a)
    source.add_receiver(Send())
    tl.init()
    source.emit([(1 + 0j, 0j)] * pulses)
    tl.run()
    period = 1e12 / rate_mhz / 1e6
    # one click per period, as the bench counts
    periods = {int(round((t - fibre.delay) / period)) for t in counter.times}
    rng = np.random.default_rng(seed)
    p_dark = 1 - np.exp(-dark / (rate_mhz * 1e6))
    periods |= set(rng.choice(pulses, rng.binomial(pulses, p_dark), replace=False).tolist())
    return len(periods), fibre.delay / 1000


def link(rate_mhz, mean_photons, distance_km, attenuation_db_km, efficiency, dark, pulses=200000, seed=0):
    clicks, delay = _detect(rate_mhz, mean_photons, distance_km * 1000, attenuation_db_km / 1000, efficiency, dark, int(pulses), int(seed))
    return dict(clicks=clicks, pulses=int(pulses), per_pulse=clicks / pulses, rate=clicks / pulses * rate_mhz * 1e6, delay_ns=delay)


def bb84(rate_mhz, mean_photons, distance_km, attenuation_db_km, efficiency, dark, polarization_fidelity=1.0, key_bits=128, keys=5, seed=0):
    """SeQUeNCe's BB84 protocol between two key-distribution nodes."""
    from sequence.components.optical_channel import ClassicalChannel, QuantumChannel
    from sequence.kernel.timeline import Timeline
    from sequence.qkd.BB84 import pair_bb84_protocols
    from sequence.topology.node import QKDNode

    tl = Timeline(int(2e12))  # at most two seconds of link time
    alice = QKDNode("alice", tl, stack_size=1, seed=int(seed))
    bob = QKDNode("bob", tl, stack_size=1, seed=int(seed) + 1)
    pair_bb84_protocols(alice.protocol_stack[0], bob.protocol_stack[0])
    metres = distance_km * 1000
    for src, dst in ((alice, "bob"), (bob, "alice")):
        ClassicalChannel(f"c.{src.name}", tl, distance=metres).set_ends(src, dst)
        QuantumChannel(f"q.{src.name}", tl, attenuation=attenuation_db_km / 1000, distance=metres,
                       polarization_fidelity=polarization_fidelity, light_speed=LIGHT_M_PER_PS).set_ends(src, dst)
    source = alice.components["alice.lightsource"]
    source.frequency, source.mean_photon_num = rate_mhz * 1e6, mean_photons
    for i in range(2):
        bob.components["bob.qsdetector"].set_detector(i, efficiency=efficiency, dark_count=dark, count_rate=int(1e9), time_resolution=10)
    protocol = alice.protocol_stack[0]
    protocol.push(int(key_bits), int(keys))
    tl.init()
    tl.run()
    errors, speed = list(protocol.error_rates), list(protocol.throughputs)
    return dict(keys=len(errors), key_bits=int(key_bits), qber=float(np.mean(errors)) if errors else None,
                bits_per_s=float(np.mean(speed)) if speed else 0.0, latency_s=float(protocol.latency))


if __name__ == "__main__":
    serve(lambda: lambda op, **request: {"link": link, "bb84": bb84}[op](**request))
