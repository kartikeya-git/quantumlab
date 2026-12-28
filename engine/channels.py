"""What each detector surface sees, projected onto orthonormal detection modes."""
import math

import numpy as np

import optics as O

from .util import TWOPI

class Channel:
    """Everything one detector surface pair sees, projected on orthonormal detection modes."""

    def __init__(self, comp, name, places):
        self.comp, self.name, self.places = comp, name, places
        self.maps = {}   # graph id -> (sink nodes, B) with detected modes y = B x
        self.tmin = {}
        self.group = {}  # graph id -> which set of detection modes it shares (one per wavelength)


def make_channel(comp, name, places, graphs, analyser=None):
    """analyser: a Jones vector (H, V); only that polarisation reaches the detector (used for tomography)."""
    ch = Channel(comp, name, places)
    groups = []
    for g in graphs:
        for q in groups:
            if abs(g.lam / q[0].lam - 1) < 0.02:
                q.append(g)
                break
        else:
            groups.append([g])
    for gi, q in enumerate(groups):
        rows = [(g, i) for g in q for i, n in enumerate(g.nodes) if n.kind == "sink" and n.key in places]
        if not rows:
            continue
        G = gram(comp, rows)
        lam, V = np.linalg.eigh(G)
        keep = lam > 1e-9 * max(lam[-1], 1e-30)
        B = np.sqrt(lam[keep])[:, None] * V[:, keep].conj().T
        for g in q:
            at = [r for r, (h, _) in enumerate(rows) if h is g]
            if at:
                part = B[:, [2 * r + s for r in at for s in (0, 1)]]
                if analyser is not None:
                    part = part @ np.kron(np.eye(len(at)), np.outer(analyser, np.conj(analyser)))
                ch.maps[id(g)] = ([rows[r][1] for r in at], part)
                ch.tmin[id(g)] = min(g.tmin[rows[r][1]] for r in at)
                ch.group[id(g)] = gi
    return ch


def _plane(comp, surf, g, n):
    r = n.pos - surf.c
    return np.array([r @ comp.y, r @ comp.z]), TWOPI / g.lam * np.array([n.k @ comp.y, n.k @ comp.z])


def gram(comp, rows):
    """Overlap matrix of the arriving beams on the detector, polarisation included."""
    surf = {s.name: s for s in comp.surfaces}
    info = []
    for g, i in rows:
        n = g.nodes[i]
        if n.k is None:
            info.append(None)
        else:
            s = surf[n.key[1]]
            r, k = _plane(comp, s, g, n)
            info.append((r, k, 1.0 if comp.ideal else math.sqrt(O.through(n.shape, r, s.a)), n))
    G = np.zeros((2 * len(rows),) * 2, complex)
    for a in range(len(rows)):
        for b in range(a, len(rows)):
            A, B = info[a], info[b]
            if A is None or B is None:
                M = np.eye(2) if a == b else np.zeros((2, 2))
            elif a == b:
                M = np.eye(2) * A[2] ** 2
            elif A[3].key != B[3].key:
                continue
            else:
                M = O.overlap(A[3].shape, A[0], A[1], B[3].shape, B[0], B[1]) * (A[3].E @ B[3].E.T) * A[2] * B[2]
            G[2 * a:2 * a + 2, 2 * b:2 * b + 2] = M
            G[2 * b:2 * b + 2, 2 * a:2 * a + 2] = np.conj(M).T
    return G


def stacked(x, nodes, nw, cols, off=0):
    return np.concatenate([np.broadcast_to(x.get(off + i, np.zeros((1, 2, cols))), (nw, 2, cols)) for i in nodes], axis=1)
