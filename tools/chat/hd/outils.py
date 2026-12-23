"""Outils communs : maillages en tableaux numpy, plaque mince, adoucissement (repris de tools/cheval/hd/cuisson.py)."""

import bpy
import numpy as np


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mesh_of(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(int(i) for i in f) for f in faces])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def normals_of(p, t):
    n = np.zeros_like(p)
    f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    for k in range(3):
        np.add.at(n, t[:, k], f)
    return n / np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]


def edges_of(t):
    e = np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1)
    return np.unique(e, axis=0)


def relax(p, edges, passes, amount=0.5):
    n = len(p)
    deg = np.bincount(edges.ravel(), minlength=n)[:, None]
    for _ in range(passes):
        s = np.stack(
            [np.bincount(edges[:, 0], c[edges[:, 1]], n) + np.bincount(edges[:, 1], c[edges[:, 0]], n) for c in p.T], 1
        )
        p = p + (s / np.maximum(1, deg) - p) * amount
    return p


def thin_plate(a, b):
    """Déformation (noyau r) qui envoie les points a sur les points b."""
    n = len(a)
    k = np.linalg.norm(a[:, None] - a[None], axis=2) + 1e-6 * np.eye(n)
    one = np.hstack([np.ones((n, 1)), a])
    c = np.linalg.solve(np.block([[k, one], [one.T, np.zeros((4, 4))]]), np.vstack([b, np.zeros((4, 3))]))

    def warp(p):
        out = np.empty_like(p)
        for i in range(0, len(p), 20000):
            q = p[i : i + 20000]
            out[i : i + 20000] = (
                np.linalg.norm(q[:, None] - a[None], axis=2) @ c[:n] + np.hstack([np.ones((len(q), 1)), q]) @ c[n:]
            )
        return out

    return warp


def weld(p, digits=5):
    _, first, back = np.unique(p.round(digits), axis=0, return_index=True, return_inverse=True)
    return first, back.ravel()
