"""Pose la vache de GSCreations sur le squelette du jeu et lui donne les poids de la nôtre.

blender -b --factory-startup --python ajuster.py -- <dossier de travail> <reference.glb>
Source : « Cow Skin », GSCreations (Sketchfab), CC BY 4.0 : sa forme et ses UV seulement (ni sa photo, ni ses yeux).
Lit base.json (sortir.mjs) ; écrit haute.json, lu par alleger.mjs puis par cuire.py.

1. La référence est déformée (plaque mince, reperes.py) : attitude, longueurs et membres du jeu, dont les os ne bougent pas.
2. Retouches : coude et chignon adoucis, toupillon de la queue (la référence a une queue nue).
3. Poids : pris au point le plus proche de l'ancienne peau, puis adoucis ; cornes et mâchoire refaites.
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
sys.path.append(str(Path(__file__).parents[2] / 'cheval' / 'hd'))
sys.dont_write_bytecode = True
import reperes as R  # noqa: E402
from cuisson import relax, smooth  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
WORK, SOURCE = Path(ARGS[0]), ARGS[1]
BODY = 'Line01'
SKIN_PASSES = 40  # adoucissement des poids (mailles d'un centimètre)
LEG_BONES = ('scap', 'humerus', 'radius', 'metacarpus', 'toes', 'femur', 'tibia', 'metatarsus', 'htoes')
MOUTH = dict(z=(0.985, 1.125), y=(0.915, 0.99), x=0.085)


def reference():
    """Sommets (coutures d'UV gardées), UV et triangles de la robe, dans le repère du jeu."""
    bpy.ops.import_scene.gltf(filepath=SOURCE)
    ob = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith(BODY))
    me = ob.data
    p = np.array([ob.matrix_world @ v.co for v in me.vertices])
    p = np.stack([p[:, 0], p[:, 2] - R.REF_FLOOR, -p[:, 1]], 1) * R.REF_SCALE
    me.calc_loop_triangles()
    tri = np.array([t.vertices[:] for t in me.loop_triangles])
    loops = np.array([t.loops[:] for t in me.loop_triangles])
    uv = np.zeros((len(me.loops), 2))
    me.uv_layers[0].data.foreach_get('uv', flat := np.empty(len(me.loops) * 2, np.float32))
    uv[:] = flat.reshape(-1, 2)
    # (un sommet par couple position-UV)
    key = np.hstack([tri.reshape(-1, 1), np.round(uv[loops.ravel()] * 16384).astype(np.int64)])
    _, first, index = np.unique(key, axis=0, return_index=True, return_inverse=True)
    out_uv = uv[loops.ravel()][first]
    out_uv[:, 1] = 1 - out_uv[:, 1]
    return p[tri.ravel()[first]], out_uv, index.reshape(-1, 3)


def weld_of(p):
    _, first, weld = np.unique(np.round(p * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    return first, weld.ravel()


def edges_of(tri):
    e = np.sort(np.vstack([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1)
    return np.unique(e[e[:, 0] != e[:, 1]], axis=0)


def normals_of(p, tri):
    a = p[tri]
    n = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0])
    out = np.zeros_like(p)
    for k in range(3):
        np.add.at(out, tri[:, k], n)
    return out / np.maximum(1e-12, np.linalg.norm(out, axis=1, keepdims=True))


def pieces(n, edges):
    """Numéro de morceau de chaque sommet."""
    label = np.arange(n)
    while True:
        low = np.minimum(label[edges[:, 0]], label[edges[:, 1]])
        new = label.copy()
        np.minimum.at(new, edges[:, 0], low)
        np.minimum.at(new, edges[:, 1], low)
        new = new[new]
        if (new == label).all():
            return label
        label = new


def soften(p, edges, weight, passes):
    for _ in range(passes):
        p = p + (relax(p, edges, 1) - p) * weight[:, None]
    return p


def retouch(p, edges, horn):
    """Coude, chignon et toupillon."""
    ax = np.abs(p[:, 0])
    elbow = smooth(0.08, 0.17, p[:, 2]) * (1 - smooth(0.38, 0.48, p[:, 2])) * smooth(0.62, 0.7, p[:, 1]) * (1 - smooth(0.84, 0.94, p[:, 1])) * smooth(0.1, 0.17, ax)
    p = soften(p, edges, elbow * ~horn, 120)
    ring = 1 - smooth(0.045, 0.08, np.linalg.norm(np.stack([ax, p[:, 1], p[:, 2]], 1) - RING, axis=1))
    p = soften(p, edges, ring * ~horn, 14)
    # (œil un peu plus ouvert et mufle plus large que sur la référence)
    side = np.sign(p[:, 0])[:, None] * (1, 0, 0) + (0, 1, 1)
    from_eye = p - EYE * side
    p = p + from_eye * (0.17 * (1 - smooth(0.036, 0.075, np.linalg.norm(from_eye, axis=1))) * ~horn)[:, None]
    p[:, 0] *= 1 + 0.12 * smooth(1.02, 1.12, p[:, 2])
    tail = (ax < 0.03) & (p[:, 2] < -1.03) & (p[:, 1] < 0.8)
    y = p[:, 1]
    grow = 1 + 2.3 * smooth(0.74, 0.56, y) - 2.4 * smooth(0.5, 0.385, y)
    for k, c in ((0, 0.0), (2, np.interp(y, [0.39, 0.8], [-1.09, -1.12]))):
        angle = np.arctan2(p[:, 2] + 1.1, p[:, 0])
        lock = 1 + 0.12 * np.sin(angle * 5 + y * 26) * smooth(0.66, 0.55, y)
        p[:, k] = np.where(tail, c + (p[:, k] - c) * grow * lock, p[:, k])
    return p


EYE = np.array([0.0957, 1.245, 0.9041])
RING = np.array([0.128, 1.39, 0.8])


def transferred(p, n, base):
    """Poids au point le plus proche de l'ancienne peau, du même côté du corps et tourné pareil."""
    q = np.array(base['pos'])
    tri = np.array(base['index']).reshape(-1, 3)
    # (dents et langue de l'ancien modèle écartées)
    inside = (np.abs(q[:, 0]) < 0.07) & (q[:, 1] > 0.915) & (q[:, 1] < 1.01) & (q[:, 2] > 0.78) & (q[:, 2] < 1.1)
    tri = tri[~inside[tri].all(1)]
    nb = len(base['names'])
    w = np.zeros((len(q), nb))
    for k in range(4):
        np.add.at(w, (np.arange(len(q)), np.array(base['joints'])[:, k]), np.array(base['weights'])[:, k])
    tree = BVHTree.FromPolygons([tuple(v) for v in q], tri.tolist())
    out = np.zeros((len(p), nb))
    for i in range(len(p)):
        best = None
        near = tree.find_nearest_range(Vector(p[i]), 0.09) or [tree.find_nearest(Vector(p[i]))]
        for co, no, f, d in near:
            side = no.dot(Vector(n[i]))
            score = d + 0.05 * (1 - side) + (0.2 if co.x * p[i, 0] < -1e-4 and p[i, 1] < 0.6 else 0)
            if best is None or score < best[0]:
                best = (score, co, f)
        a, b, c = q[tri[best[2]]]
        co = np.array(best[1])
        m = np.linalg.lstsq(np.vstack([np.stack([a, b, c], 1), np.ones(3)]), np.append(co, 1), rcond=None)[0]
        m = np.clip(m, 0, 1)
        out[i] = (m / m.sum()) @ w[tri[best[2]]]
    return out


def jaw_share(p, n, edges, tree):
    """Part de la mâchoire à l'avant de la bouche : 1 sur la lèvre du bas et le plancher, 0 sur la lèvre du haut et le palais."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    box = (z > MOUTH['z'][0]) & (z < MOUTH['z'][1]) & (y > MOUTH['y'][0]) & (y < MOUTH['y'][1]) & (x < MOUTH['x'])
    inner = np.zeros(len(p), bool)
    for i in np.flatnonzero(box):
        hit = tree.ray_cast(Vector(p[i] + n[i] * 1e-3), Vector(n[i]), 0.07)
        inner[i] = hit[0] is not None and hit[1].dot(Vector(n[i])) < 0
    floor = inner & (n[:, 1] > 0.4) & (x < 0.05)
    palate = inner & (n[:, 1] < -0.4) & (x < 0.05)
    chin = ~inner & (n[:, 1] < -0.6) & (x < 0.045) & (z > 0.9) & (z < 1.085) & (y < 0.94)
    face = (~inner & (y > 0.985)) | (z > 1.135)
    value = np.where(floor | chin, 1.0, np.where(palate | face, 0.0, 0.5))
    fixed = floor | chin | palate | face
    near = (z > 0.86) & (y < 1.05)
    for _ in range(1500):
        new = relax(value[:, None], edges, 1, 1.0)[:, 0]
        value = np.where(fixed | ~near, value, new)
    print('bouche : plancher', floor.sum(), 'palais', palate.sum(), 'menton', chin.sum())
    return value, inner


def tail_weights(p, w, base, bone):
    """Queue libre : chaque hauteur entre les deux os qui l'encadrent (le toupillon suit le dernier)."""
    hanging = (np.abs(p[:, 0]) < 0.08) & (p[:, 2] < -1.03) & (p[:, 1] < 1.15) & (w[:, [bone[f'tail{k}'] for k in range(1, 7)]].sum(1) > 0.5)
    tops = [base['heads'][bone[f'tail{k}']][1] for k in range(1, 7)]
    middle = [(a + b) / 2 for a, b in zip(tops, tops[1:] + [0.36])]
    w[hanging] = 0
    for k in range(6):
        w[hanging, bone[f'tail{k + 1}']] = np.interp(p[hanging, 1], middle[::-1], np.eye(6)[k][::-1])


def udder_share(p, bone, w):
    """Part de la mamelle : le sac entre les cuisses et ses trayons, fondu dans le ventre."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    bag = (1 - smooth(0.6, 0.69, y)) * smooth(-0.93, -0.86, z) * (1 - smooth(-0.6, -0.53, z)) * (1 - smooth(0.1, 0.13, x))
    leg = sum(w[:, bone[nm + s]] for nm in ('tibia', 'metatarsus', 'htoes') for s in 'LR')
    return bag * (1 - smooth(0.25, 0.6, leg))


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    base = json.loads((WORK / 'base.json').read_text())
    names = base['names']
    bone = {nm: i for i, nm in enumerate(names)}
    raw, uv, index = reference()
    first, weld = weld_of(raw)
    tri = weld[index]
    ok = (tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 2] != tri[:, 0])
    index, tri = index[ok], tri[ok]
    edges = edges_of(tri)
    p = R.warp(raw[first])
    part = pieces(len(p), edges)
    size = np.bincount(part, minlength=len(p))[part]
    horn = size < size.max()
    p = retouch(p, edges, horn)
    n = normals_of(p, tri)
    tree = BVHTree.FromPolygons([tuple(v) for v in p], tri.tolist())

    w = transferred(p, n, base)
    horns = [bone['hornL'], bone['hornR']]
    head = bone['head']
    w[:, head] += w[:, horns].sum(1)
    w[:, horns] = 0
    # (gauche et droite ne se mêlent pas sur les membres ; les oreilles gardent leur base)
    w = relax(w, edges, SKIN_PASSES)
    for side, sign in (('L', 1), ('R', -1)):
        wrong = (p[:, 0] * sign < -0.004) & (p[:, 1] < 0.62)
        for nm in LEG_BONES:
            w[wrong, bone[nm + side]] = 0
    jaw, inner = jaw_share(p, n, edges, tree)
    tail_weights(p, w, base, bone)
    bag = udder_share(p, bone, w)
    w *= (1 - bag)[:, None]
    w[:, bone['udder']] += bag
    front = smooth(0.93, 1.0, p[:, 2]) * (p[:, 1] < 1.2)
    headish = w[:, head] + w[:, bone['jaw']]
    share = w[:, bone['jaw']] / np.maximum(1e-6, headish) * (1 - front) + jaw * front
    share = np.where(p[:, 2] > 1.135, 0, share)
    w[:, bone['jaw']] = headish * share
    w[:, head] = headish * (1 - share)
    w[horn] = 0
    w[horn & (p[:, 0] > 0), horns[0]] = 1
    w[horn & (p[:, 0] < 0), horns[1]] = 1

    order = np.argsort(-w, 1)[:, :4]
    top = np.take_along_axis(w, order, 1)
    top[top < 0.01] = 0
    top /= top.sum(1, keepdims=True)
    base_horn = {s: p[horn & (np.sign(p[:, 0]) == k)] for s, k in (('hornL', 1), ('hornR', -1))}
    heads = {s: q[np.argsort(np.abs(q[:, 0]))[:24]].mean(0).tolist() for s, q in base_horn.items()}
    (WORK / 'haute.json').write_text(json.dumps({
        'pos': p[weld].round(6).tolist(), 'nor': n[weld].round(5).tolist(), 'uv': uv.round(6).tolist(), 'index': index.ravel().tolist(),
        'joints': order[weld].tolist(), 'weights': top[weld].round(5).tolist(), 'horn': horn[weld].astype(int).tolist(),
        'inner': inner[weld].astype(int).tolist(), 'hornHeads': heads,
    }))
    print('haute :', len(index), 'triangles', heads)


main()
