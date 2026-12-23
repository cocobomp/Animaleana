"""Pose le maillage du jeu sur l'anatomie d'un meilleur cheval, puis cuit sa peau dans les UV du jeu.

blender -b -t 6 --factory-startup --python ajuster.py -- <dossier de travail> <reference.glb> [--apercu]
Source : « FREE Horse 3D model », DinoReplicas (Sketchfab), CC BY 4.0. Lit base.json (sortir.mjs) ; écrit sommets.json, normale-objet.f32, occlusion.f32, cavite.f32 (lus par appliquer.mjs).

1. La référence est déformée (plaque mince, reperes.py) pour prendre la place, l'attitude et les longueurs du cheval du
   jeu : le squelette, les poids et les allures restent valables.
2. Les sommets du jeu glissent sur cette peau, de moins en moins retenus par leurs voisins. Queue et paupières ne bougent
   pas (le jeu les anime à partir des sommets d'origine).
3. La référence, subdivisée, est la version haute définition : normales et occlusion cuites.
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
import reperes as R  # noqa: E402
from cuisson import bake, coords, edges_of, material, mesh_of, normals, relax, set_coords, smooth  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
WORK, SOURCE = Path(ARGS[0]), ARGS[1]
COAT = 'Object_3'  # (robe de la référence ; les autres objets : yeux, dents, sabots, socle)
HOOVES = 'Object_6'
EYE_R = 0.039
MUZZLE_Z = 1.22  # (bout de la tête : bouche et naseaux)
STEPS = [40, 40, 25, 25, 12, 12, 6, 6, 4, 4, 3, 3, 3]  # adoucissement du glissement, passe après passe
CALM_PASSES = 12  # adoucissement du glissement sous les sangles


def reference():
    """Robe et sabots de la référence, dans le repère du jeu (y vers le haut)."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=SOURCE)
    new = [o for o in bpy.data.objects if o not in before]
    verts, faces = [], []
    for name in (COAT, HOOVES):
        o = next(o for o in new if o.name == name)
        p = np.array([o.matrix_world @ v.co for v in o.data.vertices])
        n = sum(len(v) for v in verts)
        verts.append(np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1))
        faces += [tuple(i + n for i in f.vertices) for f in o.data.polygons]
    for o in new:
        bpy.data.objects.remove(o)
    p = np.vstack(verts)
    _, first, weld = np.unique(np.round(p * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    weld = weld.ravel()
    faces = [tuple(weld[list(f)]) for f in faces]
    return p[first], [f for f in faces if len(set(f)) == len(f)]


def flatten_sheath(p, edges):
    """Ventre lisse, sans fourreau."""
    w = smooth(-0.95, -0.85, p[:, 2]) * (1 - smooth(-0.6, -0.5, p[:, 2])) * (1 - smooth(1.2, 1.26, p[:, 1])) * (1 - smooth(0.09, 0.14, np.abs(p[:, 0])))
    for _ in range(300):
        p = p + (relax(p, edges, 1) - p) * w[:, None]
    return p


def warp(p):
    """Plaque mince (noyau r) passant par les points de reperes.py et leurs miroirs."""
    a, b = [], []
    for s, t in R.PAIRS:
        a.append(s)
        b.append(t)
        if s[0]:
            a.append((-s[0], *s[1:]))
            b.append((-t[0], *t[1:]))
    a, b = np.array(a), np.array(b)
    n = len(a)
    k = np.linalg.norm(a[:, None] - a[None], axis=2) + 1e-4 * np.eye(n)
    one = np.hstack([np.ones((n, 1)), a])
    m = np.block([[k, one], [one.T, np.zeros((4, 4))]])
    c = np.linalg.solve(m, np.vstack([b, np.zeros((4, 3))]))
    return np.linalg.norm(p[:, None] - a[None], axis=2) @ c[:n] + np.hstack([np.ones((len(p), 1)), p]) @ c[n:]


def guide(high):
    """Peau où glissent les sommets du jeu : naseaux bouchés en douceur, sans l'intérieur de la bouche (ils s'y perdraient)."""
    v, edges = coords(high.data), edges_of(high.data)
    hole = np.linalg.norm(np.abs(v) * [1, 1, 0] + v * [0, 0, 1] - np.array(R.NOSTRIL_TO), axis=1)
    w = (1 - smooth(0.035, 0.055, hole))[:, None]
    for _ in range(70):
        v = v + (relax(v, edges, 1) - v) * w
    tree = BVHTree.FromPolygons([tuple(p) for p in v], [tuple(f.vertices) for f in high.data.polygons])
    keep = []
    for f in high.data.polygons:
        ids = list(f.vertices)
        c = v[ids].mean(0)
        n = Vector(np.cross(v[ids[1]] - v[ids[0]], v[ids[2]] - v[ids[0]])).normalized()
        mouth = c[2] > MUZZLE_Z and hole[ids].min() > 0.05
        if not (mouth and tree.ray_cast(Vector(c) + n * 1e-3, n, 0.12)[0]):
            keep.append(tuple(ids))
    return BVHTree.FromPolygons([tuple(p) for p in v], keep)


def nearest(tree, p, n):
    """Point de la peau le plus proche dont la normale regarde du même côté."""
    out = p.copy()
    ok = np.zeros(len(p))
    for i in range(len(p)):
        best = None
        for co, no, _, d in tree.find_nearest_range(Vector(p[i]), 0.12):
            side = no.dot(Vector(n[i]))
            if side < 0.25:
                continue
            score = d * (1.6 - 0.6 * side)
            if best is None or score < best[0]:
                best = (score, co)
        if best:
            out[i] = best[1]
            ok[i] = 1
    return out, ok


def slide(low, tree, edges, hold):
    """Glisse les sommets sur la peau ; hold : part libre de chaque sommet."""
    for passes in STEPS:
        p = coords(low.data)
        q, ok = nearest(tree, p, normals(low.data))
        d = (q - p) * ok[:, None]
        d = relax(np.hstack([d, ok[:, None]]), edges, passes)
        move = d[:, :3] / np.maximum(0.2, d[:, 3:])
        set_coords(low.data, p + move * hold[:, None])
        print('écart moyen', np.linalg.norm((q - p)[ok > 0], axis=1).mean().round(5), 'sans appui', int((ok == 0).sum()))


def distance_to_line(q, a, b):
    """Distance de chaque sommet au segment a-b (z, y), vu de profil."""
    zy = q[:, [2, 1]] - a
    along = np.clip(zy @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(zy - along[:, None] * (b - a), axis=1)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    p, faces = reference()
    high = mesh_of('haute', p, faces)
    set_coords(high.data, warp(flatten_sheath(p, edges_of(high.data))))
    for poly in high.data.polygons:
        poly.use_smooth = True

    d = json.loads((WORK / 'base.json').read_text())
    raw = np.array(d['pos'])
    index = np.array(d['index']).reshape(-1, 3)
    _, first, weld = np.unique(np.round(raw * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    weld = weld.ravel()
    skin = mesh_of('peau', raw[first], [f for f in weld[index].tolist() if len(set(f)) == 3])
    q = np.abs(raw[first]) * [1, 1, 0] + raw[first] * [0, 0, 1]
    eye = np.linalg.norm(q - np.array(R.EYE_TO), axis=1) / EYE_R
    tail, ear = np.zeros(len(first)), np.zeros(len(first))
    np.maximum.at(tail, weld, np.array(d['tail']))
    np.maximum.at(ear, weld, np.array(d['ear']))
    free = smooth(1.4, 3.6, eye) * (1 - smooth(0.05, 0.5, tail))
    tree = guide(high)
    # (passage de sangle : comme avant, la sous-ventrière du jeu y est ajustée au plus près)
    girth = smooth(-0.4, -0.2, q[:, 2]) * (1 - smooth(0.3, 0.42, q[:, 2])) * (1 - smooth(1.05, 1.25, q[:, 1])) * smooth(0.66, 0.76, q[:, 1])
    # (crête et dessus de la tête : crinière, toupet et son ombre y sont posés au millimètre)
    crest = smooth(0.2, 0.5, q[:, 2]) * (1 - smooth(1.25, 1.4, q[:, 2])) * smooth(1.6, 1.8, q[:, 1]) * (1 - smooth(0.12, 0.25, q[:, 0])) * (1 - smooth(0.3, 0.8, ear))
    # (passage de la têtière et de la sous-gorge : licol et filet y sont ajustés au plus près)
    a, b = np.array(R.THROATLATCH[0]), np.array(R.THROATLATCH[1])
    strap = 1 - smooth(0.05, 0.14, distance_to_line(q, a, b))
    # (derrière les oreilles, sous la têtière : comme avant)
    poll = strap * smooth(1.6, 1.72, q[:, 1]) * (1 - smooth(0.5, 0.9, ear))
    # (ligne du dessus, du garrot à la queue : comme avant, la selle et la taille de chaque race y sont réglées)
    top = (1 - smooth(0.55, 0.7, q[:, 2])) * smooth(1.36, 1.5, q[:, 1])
    # (lèvres jointives : leurs deux bords ne glissent guère, sinon la bouche bâille)
    a, b = np.array(R.LIPS[0]), np.array(R.LIPS[1])
    lips = 1 - smooth(0.006, 0.045, distance_to_line(q, a, b))
    # (naseau : la fente du maillage est menée au centre de celui de la référence, puis tenue)
    slit = np.exp(-(np.linalg.norm(q - np.array(R.SLIT), axis=1) / 0.03) ** 2)
    shift = (np.array(R.NOSTRIL_TO) - np.array(R.SLIT)) * slit[:, None]
    shift[:, 0] *= np.sign(raw[first][:, 0])
    set_coords(skin.data, raw[first] + shift)
    free *= 1 - np.max([girth, crest, poll, 0.85 * lips, 0.85 * slit], axis=0)
    start, edges = coords(skin.data), edges_of(skin.data)
    slide(skin, tree, edges, free)
    # (sous les sangles de la tête et au coin des lèvres : glissement adouci, sans pli où une lanière entrerait)
    corner = 1 - smooth(0.02, 0.07, np.linalg.norm(q[:, [2, 1]] - np.array(R.LIPS[0]), axis=1))
    move = coords(skin.data) - start
    calm = np.maximum(strap, corner)[:, None]
    for _ in range(CALM_PASSES):
        move += (relax(move, edges, 1) - move) * calm
    move[:, :2] *= 1 - top[:, None]
    set_coords(skin.data, start + move)

    pos, nor = coords(skin.data)[weld], normals(skin.data)[weld]
    keep = smooth(1.3, 3.2, eye)[weld]
    nose = 1 - smooth(0.03, 0.05, np.linalg.norm(np.abs(pos) * [1, 1, 0] + pos * [0, 0, 1] - np.array(R.NOSTRIL_TO), axis=1))
    low = mesh_of('legere', pos, index.tolist())
    uvs = np.array(d['uv'])[index.ravel()]
    uvs[:, 1] = 1 - uvs[:, 1]
    low.data.uv_layers.new(name='uv').data.foreach_set('uv', uvs.astype(np.float32).ravel())
    low.data.shade_smooth()
    low.data.normals_split_custom_set_from_vertices([tuple(v) for v in nor])
    low.data.materials.append(material('legere'))
    (WORK / 'sommets.json').write_text(json.dumps({'pos': pos.round(6).tolist(), 'nor': nor.round(5).tolist(), 'keep': keep.round(4).tolist(), 'nose': nose.round(4).tolist()}))
    skin.hide_render = True
    high.modifiers.new('sub', 'SUBSURF').render_levels = 2
    high.modifiers['sub'].levels = 2
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    if '--apercu' in ARGS:
        from apercu import render
        low.hide_render = True
        render(high, d, WORK, 'haute')
        high.hide_render, low.hide_render = True, False
        render(low, d, WORK, 'legere')
        return
    bake(WORK, high, low, 'normale-objet', 'NORMAL', material('plein'), 4)
    bake(WORK, high, low, 'occlusion', 'EMIT', material('large', 0.16), 12)
    bake(WORK, high, low, 'cavite', 'EMIT', material('fine', 0.022), 12)


main()
