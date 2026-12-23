"""Peau de la vache (basse.json, déjà allégée) → peau du taureau, sur son squelette et sa carrure.

blender -b --factory-startup --python taureau.py -- <dossier de la vache> <dossier du taureau>
Lit base.json des deux (sortir.mjs) et le basse.json du taureau (alleger.mjs) ; réécrit celui-ci : positions, normales, poids.

La carrure (garrot, crête de l'encolure, poitrail, flancs) est relevée par rayons sur l'ancienne peau du taureau.
"""
import json
import sys
from pathlib import Path

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.append(str(Path(__file__).parents[2] / 'cheval' / 'hd'))
sys.dont_write_bytecode = True
from cuisson import relax, smooth  # noqa: E402

COW, BULL = (Path(a) for a in sys.argv[sys.argv.index('--') + 1:][:2])
# longueur : z de la vache → z du taureau
ALONG = np.array([(-1.13, -1.19), (-0.94, -1.05), (-0.5, -0.55), (0.0, -0.05), (0.27, 0.19), (0.5, 0.46), (0.62, 0.6)])
SLICES = np.arange(-0.9, 0.63, 0.1)
HEIGHTS = (0.3, 0.45, 0.6, 0.75, 0.88)
EYE_FROM, EYE_TO = np.array([0, 1.245, 0.9041]), np.array([0, 1.275, 0.935])
HEAD_SCALE = np.array([1.17, 1.1, 1.1])
HEAD_POINTS = [(0, 1.42, 0.79), (0, 1.3, 0.94), (0, 1.16, 1.05), (0, 1.05, 1.165), (0, 0.98, 1.12), (0, 0.92, 1.0), (0.14, 1.2, 0.9),
               (0.1, 1.05, 1.03), (0.145, 1.3, 0.85), (0.13, 1.39, 0.8), (0.15, 1.31, 0.74), (0.3, 1.3, 0.74), (0.27, 1.5, 0.87), (0.12, 1.02, 0.86)]
# membres : hauteur, centre (x, z) de la vache → du taureau
FRONT = [(0.0, 0.25, 0.345, 0.169, 0.275), (0.05, 0.25, 0.335, 0.169, 0.262), (0.12, 0.248, 0.305, 0.166, 0.214), (0.2, 0.245, 0.295, 0.161, 0.204),
         (0.35, 0.23, 0.262, 0.158, 0.2), (0.5, 0.212, 0.248, 0.168, 0.195)]
HIND = [(0.0, 0.156, -0.893, 0.168, -0.996), (0.05, 0.156, -0.903, 0.168, -1.018), (0.12, 0.156, -0.93, 0.164, -1.08), (0.2, 0.157, -0.945, 0.16, -1.097),
        (0.35, 0.158, -0.962, 0.158, -1.1), (0.45, 0.165, -0.95, 0.165, -1.08)]
HEEL, SKIN_PASSES = 0.005, 10
BELLY_DROP = 0.003  # (couché, le ventre touche l'herbe)
REACH, LEG_WIDTH = 0.05, 1.02
BAG_CENTRE = np.array([0, 0.6, -0.75])
POUCH_CENTRE, POUCH_HALF = np.array([0, 0.675, -0.83]), np.array([0.075, 0.125, 0.1])


def skin(m):
    p, tri = np.array(m['pos'], float), np.array(m['index']).reshape(-1, 3)
    return p, tri, BVHTree.FromPolygons([tuple(v) for v in p], tri.tolist())


def hit(tree, o, d):
    return tree.ray_cast(Vector(o), Vector(d))[0]


def pairs(cow, bull):
    out = [(np.array(p, float), EYE_TO + (np.array(p) - EYE_FROM) * HEAD_SCALE) for p in HEAD_POINTS]
    for rows in (FRONT, HIND):
        for y, x, z, tx, tz in rows:
            for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                off = np.array([dx, 0, dz]) * REACH
                out.append((np.array([x, y, z]) + off, np.array([tx, y, tz]) + off * LEG_WIDTH))
    for z in SLICES:
        to = np.interp(z, *ALONG.T)
        top = [hit(t, (0, 3, s), (0, -1, 0)).y for t, s in ((cow, z), (bull, to))]
        low = [hit(t, (0, 0.4, s), (0, 1, 0)).y for t, s in ((cow, z), (bull, to))]
        if z < -0.52:  # (mamelle et bourses : le ventre passe au-dessus)
            low = [0.62, 0.66]
        out.append((np.array([0, top[0], z]), np.array([0, top[1], to])))
        out.append((np.array([0, low[0], z]), np.array([0, low[1] - BELLY_DROP, to])))
        for f in HEIGHTS:
            y = [a + (b - a) * f for a, b in zip(low, top)]
            sides = [hit(t, (2, h, s), (-1, 0, 0)) for t, h, s in ((cow, y[0], z), (bull, y[1], to))]
            if all(sides):
                out.append(tuple(np.array(s) for s in sides))
    out += [(np.array(a, float), np.array(b, float)) for a, b in (
        ((0, 1.3, -1.085), (0, 1.395, -1.12)), ((0, 1.12, -1.125), (0, 1.2, -1.185)), ((0, 0.8, -1.12), (0, 0.85, -1.19)), ((0, 0.39, -1.09), (0, 0.4, -1.19)),
        ((0.168, 0.545, -1.055), (0.168, 0.57, -1.175)), ((0.17, 0.47, -0.86), (0.17, 0.5, -0.985)))]
    flip = np.array([-1, 1, 1])
    out += [(a * flip, b * flip) for a, b in out if abs(a[0]) > 1e-6]
    return np.array([a for a, _ in out]), np.array([b for _, b in out])


def warp(p, a, b, soft=2e-3):
    n = len(a)
    k = np.linalg.norm(a[:, None] - a[None], axis=2) - soft * np.eye(n)
    one = np.hstack([np.ones((n, 1)), a])
    c = np.linalg.solve(np.block([[k, one], [one.T, np.zeros((4, 4))]]), np.vstack([b, np.zeros((4, 3))]))
    return np.linalg.norm(p[:, None] - a[None], axis=2) @ c[:n] + np.hstack([np.ones((len(p), 1)), p]) @ c[n:]


def dense(m, count):
    w = np.zeros((len(m['pos']), count))
    for k in range(4):
        np.add.at(w, (np.arange(len(w)), np.array(m['joints'])[:, k]), np.array(m['weights'], float)[:, k])
    return w


def normals(p, tri):
    face = np.cross(p[tri[:, 1]] - p[tri[:, 0]], p[tri[:, 2]] - p[tri[:, 0]])
    _, same = np.unique(p.round(5), axis=0, return_inverse=True)
    same = same.ravel()
    total = np.zeros((same.max() + 1, 3))
    for k in range(3):
        np.add.at(total, same[tri[:, k]], face)
    n = total[same]
    return n / np.maximum(1e-9, np.linalg.norm(n, axis=1, keepdims=True))


def main():
    low = json.loads((BULL / 'basse.json').read_text())
    cow_base, base = (json.loads((d / 'base.json').read_text()) for d in (COW, BULL))
    p0, tri, cow_tree = skin(low)
    old, old_tri, bull_tree = skin(base)
    # mamelle et trayons → bourses : un sac rond et lisse sous les cuisses
    names, cow_names = base['names'], cow_base['names']
    bone = {nm: i for i, nm in enumerate(names)}
    was = dense(low, len(cow_names))
    cw = {nm: was[:, i] for i, nm in enumerate(cow_names)}
    bag = smooth(0.1, 0.7, cw['udder'])
    a, b = pairs(cow_tree, bull_tree)
    p = warp(p0, a, b)
    ray = p0 - BAG_CENTRE
    ray[:, 1] = np.minimum(ray[:, 1], 0)
    ray /= np.maximum(1e-6, np.linalg.norm(ray, axis=1, keepdims=True))
    p += bag[:, None] * (POUCH_CENTRE + ray * POUCH_HALF - p)

    source = dense(base, len(names))
    w = np.zeros((len(p), len(names)))
    for i, q in enumerate(p):
        co, _, f, _ = bull_tree.find_nearest(Vector(q))
        t = old_tri[f]
        if co.x * q[0] < 0 and q[1] < 0.6:
            t = t[:1]
        d = 1 / (1e-4 + np.linalg.norm(old[t] - np.array(co), axis=1))
        w[i] = (d / d.sum()) @ source[t]
    # tête, mâchoire, oreilles, cornes et queue : parts de la vache
    own = ['head', 'jaw', 'earL', 'earR', 'hornL', 'hornR', 'eyeL', 'eyeR']
    face = sum(cw[nm] for nm in own[:6])
    rest = np.delete(np.arange(len(names)), [bone[nm] for nm in own])
    body = w[:, rest] / np.maximum(1e-6, w[:, rest].sum(1, keepdims=True))
    lost = w[:, rest].sum(1) < 1e-3
    body[lost] = 0
    body[lost, list(rest).index(bone['neck3'])] = 1
    w[:] = 0
    w[:, rest] = body * (1 - face)[:, None]
    for nm in own[:6]:
        w[:, bone[nm]] = cw[nm]
    tail = sum(cw[f'tail{k}'] for k in range(1, 7)) * smooth(1.33, 1.2, p[:, 1])
    tops = [base['heads'][bone[f'tail{k}']][1] for k in range(1, 6)]
    middle = [(s + t) / 2 for s, t in zip(tops, tops[1:] + [0.4])]
    w *= (1 - tail)[:, None]
    for k in range(5):
        w[:, bone[f'tail{k + 1}']] += tail * np.interp(p[:, 1], middle[::-1], np.eye(5)[k][::-1])
    pouch = bag * smooth(0.0, 0.5, -ray[:, 1])
    w[:, bone['pelvis']] += w[:, bone['scrotum']]
    w[:, bone['scrotum']] = 0
    w *= (1 - pouch)[:, None]
    w[:, bone['scrotum']] = pouch
    edges = np.unique(np.sort(np.vstack([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1), axis=0)
    free = (np.array(low['horn']) == 0) & (face < 0.5) & (p[:, 1] > 0.6)
    w = np.where(free[:, None], relax(w, edges, SKIN_PASSES), w)
    # (sommets des coutures d'UV : même place, mêmes poids)
    _, same = np.unique(p0.round(5), axis=0, return_inverse=True)
    same = same.ravel()
    mean = np.zeros((same.max() + 1, w.shape[1]))
    np.add.at(mean, same, w)
    w = mean[same]
    # (petites parts retirées en douceur : coupées net à quatre os par sommet, elles pliaient l'épaule tête baissée)
    w = np.maximum(0, w - np.sort(w, 1)[:, -5:-4])
    order = np.argsort(-w, 1)[:, :4]
    top = np.take_along_axis(w, order, 1)
    top[top < 0.02 * top.sum(1, keepdims=True)] = 0
    top /= top.sum(1, keepdims=True)
    horn_heads = {nm: warp(np.array([at], float), a, b)[0].tolist() for nm, at in low['hornHeads'].items()}
    p[:, 1] -= p[:, 1].min()
    # (talons arrondis : ils passaient sous le sol quand le taureau se couche)
    p[:, 1] += HEEL * smooth(-1.02, -1.045, p[:, 2]) * (1 - smooth(0.02, 0.05, p[:, 1]))
    low['from'] = {'pos': low['pos'], 'nor': low['nor']}  # (cartes peintes dans cette pose)
    low.update(pos=p.round(6).tolist(), nor=normals(p, tri).round(5).tolist(), joints=order.tolist(), weights=top.round(5).tolist(), hornHeads=horn_heads)
    low['eye'] = {'at': (EYE_TO + (np.array([0.0957, 1.2452, 0.9042]) - EYE_FROM) * HEAD_SCALE).tolist(), 'r': 0.0377 * HEAD_SCALE[1], 'rings': 4, 'turns': 10}
    (BULL / 'basse.json').write_text(json.dumps(low))
    print('taureau :', len(p), 'sommets', p.min(0).round(3), p.max(0).round(3), horn_heads)


main()
