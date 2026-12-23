"""Cartes de la vache dans les UV de la référence : relief, grain et régions.

blender -b --factory-startup --python peindre.py -- <dossier de travail> <masque de l'ancienne robe.png>
Lit base.json et haute.json ; écrit normale.f32 (repère du jeu, 3 canaux), grain.f32 (couleur linéaire, 3) et
masque.f32 (3 : taches, peau nue, couleurs gardées), 1024 × 1024, avec couvert.u8 (texels couverts).

Le maillage allégé garde les UV de la référence : son relief fin s'y dessine directement, sans lancer de rayons.
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.append(str(Path(__file__).parents[2] / 'cheval' / 'hd'))
sys.dont_write_bytecode = True
from cuisson import relax, smooth  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
WORK, OLD_MASK = Path(ARGS[0]), ARGS[1]
SIZE = 1024
RAYS, NEAR, WIDE = 40, 0.035, 0.3
EYE = np.array([0.0957, 1.245, 0.9041])
MOUTH_COLOR = np.array([0.30, 0.085, 0.075])
HOLE_COLOR = np.array([0.018, 0.010, 0.009])
FUR = dict(body=0.0011, leg=0.0007)  # hauteur du poil (m)


def noise(q):
    """Bruit de valeurs lissé, 0 à 1."""
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                c = i + (dx, dy, dz)
                h = (c[:, 0] * 73856093) ^ (c[:, 1] * 19349663) ^ (c[:, 2] * 83492791)
                h = ((h ^ (h >> 13)) * 1274126177) & 0x7FFFFFFF
                w = np.abs(1 - dx - f[:, 0]) * np.abs(1 - dy - f[:, 1]) * np.abs(1 - dz - f[:, 2])
                out = out + w * (h % 65536) / 65535
    return out


def occlusion(p, n, tree):
    """Part de ciel vue de chaque sommet, à courte et à longue portée."""
    k = np.arange(RAYS) + 0.5
    r, a = np.sqrt(k / RAYS), k * 2.399963
    disk = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - k / RAYS)], 1)
    out = np.ones((len(p), 2))
    for i in range(len(p)):
        t = np.cross(n[i], (0, 1, 0) if abs(n[i][1]) < 0.9 else (1, 0, 0))
        t /= np.linalg.norm(t)
        ways = disk @ np.stack([t, np.cross(n[i], t), n[i]])
        o = Vector(p[i] + n[i] * 1e-3)
        d = [h if h is not None else 9 for h in (tree.ray_cast(o, Vector(w), WIDE)[3] for w in ways)]
        d = np.array(d)
        out[i] = 1 - np.mean(d < NEAR), 1 - np.mean(np.clip(1 - d / WIDE, 0, 1))
    return out


def rasterize(uv, tri, values):
    """Valeurs des sommets portées aux texels couverts."""
    out = np.zeros((SIZE, SIZE, values.shape[1]), np.float32)
    seen = np.zeros((SIZE, SIZE), bool)
    t2 = uv[tri] * SIZE - 0.5
    lo = np.maximum(0, np.floor(t2.min(1))).astype(int)
    hi = np.minimum(SIZE - 1, np.ceil(t2.max(1))).astype(int)
    for k, (a, b, c) in enumerate(t2):
        area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(area) < 1e-9:
            continue
        x, y = np.meshgrid(np.arange(lo[k, 0], hi[k, 0] + 1), np.arange(lo[k, 1], hi[k, 1] + 1))
        w0 = ((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / area
        w1 = ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / area
        ok = (w0 > -0.02) & (w1 > -0.02) & (w0 + w1 < 1.02)
        if ok.any():
            w = np.stack([w0[ok], w1[ok], 1 - w0[ok] - w1[ok]], 1)
            out[y[ok], x[ok]] = w @ values[tri[k]]
            seen[y[ok], x[ok]] = True
    return out, seen


def old_spots(p, base):
    """Champ des taches de l'ancienne robe au point le plus proche."""
    img = bpy.data.images.load(OLD_MASK)
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    px = np.array(img.pixels[:], np.float32).reshape(h, w, -1)[::-1]
    q, uv = np.array(base['pos']), np.array(base['uv'])
    tri = np.array(base['index']).reshape(-1, 3)
    mouth = px[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1), 2] > 0.5
    tri = tri[~mouth[tri].any(1)]
    tree = BVHTree.FromPolygons([tuple(v) for v in q], tri.tolist())
    out = np.zeros(len(p))
    for i in range(len(p)):
        co, _, f, _ = tree.find_nearest(Vector(p[i]))
        a, b, c = q[tri[f]]
        m = np.clip(np.linalg.lstsq(np.vstack([np.stack([a, b, c], 1), np.ones(3)]), np.append(np.array(co), 1), rcond=None)[0], 0, 1)
        u, v = (m / m.sum()) @ uv[tri[f]]
        out[i] = px[min(h - 1, max(0, int(v * h))), min(w - 1, max(0, int(u * w))), 0]
    return out


def main():
    base = json.loads((WORK / 'base.json').read_text())
    high = json.loads((WORK / 'haute.json').read_text())
    names = base['names']
    p, n, uv = (np.array(high[k]) for k in ('pos', 'nor', 'uv'))
    tri = np.array(high['index']).reshape(-1, 3)
    joints, weights = np.array(high['joints']), np.array(high['weights'])
    _, first, weld = np.unique(np.round(p * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    weld = weld.ravel()

    def share(*start):
        hit = np.array([nm.startswith(start) for nm in names])
        return (weights * hit[joints]).sum(1)

    tree = BVHTree.FromPolygons([tuple(v) for v in p], tri.tolist())
    ao = occlusion(p[first], n[first], tree)
    e = weld[np.vstack([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])]
    e = np.unique(np.sort(e[e[:, 0] != e[:, 1]], 1), axis=0)
    ao = relax(ao, e, 2)[weld]
    spots = old_spots(p[first], base)[weld]
    leg = share('radius', 'metacarpus', 'toes', 'tibia', 'metatarsus', 'htoes')
    fields = np.column_stack([
        p, n, ao, spots, np.array(high['inner']), np.array(high['horn']), share('ear'), leg, share('toes', 'htoes'), share('head', 'jaw'), share('udder'),
    ])
    grid, seen = rasterize(uv, tri, fields)
    f = grid[seen].astype(np.float64)
    q, no, near, wide, spot, inner, horn, ear, leg, toes, head, udder = f[:, :3], f[:, 3:6], f[:, 6], f[:, 7], *f[:, 8:].T
    no /= np.maximum(1e-6, np.linalg.norm(no, axis=1, keepdims=True))
    x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    wave = noise(q * 60)

    # régions : mufle, intérieur de l'oreille, bord des paupières ; bouche et fond des naseaux
    front = (z - 1.129) - 0.35 * (y - 1.0) + (wave - 0.5) * 0.006
    front -= 0.03 * smooth(0.045, 0.085, x) * (1 - smooth(0.965, 0.99, y))
    muzzle = smooth(-0.003, 0.003, front) * (1 - inner)
    conch = smooth(0.35, 0.65, ear) * smooth(0.05, 0.35, no[:, 2] * 0.8 + (1 - near) * 0.7) * smooth(0.0, 0.25, no[:, 2] + 0.2)
    lid = 1 - smooth(0.0415, 0.046, np.linalg.norm(np.stack([x, y, z], 1) - EYE, axis=1))
    skin = np.maximum(np.maximum(muzzle, conch * 0.9), lid)
    hole = smooth(1.09, 1.11, z) * smooth(0.955, 0.965, y) * (1 - smooth(0.5, 0.74, near)) * (1 - inner)
    keep = np.maximum(inner, hole)
    hoof = smooth(0.4, 0.8, toes) * (1 - smooth(0.06, 0.09, y))
    fur = (1 - skin) * (1 - horn) * (1 - hoof) * (1 - keep) * (1 - 0.85 * smooth(0.3, 0.6, udder))

    # hauteurs : poil couché vers l'arrière et le bas, grain du mufle, stries de corne et d'onglon
    lay = np.stack([np.zeros(len(q)), -0.35 - 0.65 * leg, -(1 - 0.9 * leg)], 1)
    lay /= np.linalg.norm(lay, axis=1, keepdims=True)

    def height(s):
        along = (s * lay).sum(1, keepdims=True)
        flat = s - lay * along * 0.86
        locks = noise(flat * 75 + 3) * 0.6 + noise(flat * 150) * 0.4
        out = locks * fur * (FUR['body'] * (1 - leg) + FUR['leg'] * leg) * (1 - 0.35 * head)
        out += (1 - np.abs(noise(s * 190) * 2 - 1)) * muzzle * 0.0007
        r = np.linalg.norm(np.stack([np.abs(s[:, 0]) - 0.133, s[:, 1] - 1.391, s[:, 2] - 0.806], 1), axis=1)
        out += np.sin(r * 420 + noise(s * 40) * 5) * horn * 0.0004 * (1 - smooth(0.05, 0.12, r))
        return out + noise(s * (40, 420, 40)) * hoof * 0.0005

    step = 1.2e-3
    slope = np.stack([(height(q + d) - height(q - d)) / (2 * step) for d in np.eye(3) * step], 1)
    slope -= no * (slope * no).sum(1, keepdims=True)
    bumped = no - slope
    bumped /= np.linalg.norm(bumped, axis=1, keepdims=True)

    # grain : 0,5 en moyenne ; mèches fines, creux assombris
    flat = q - lay * (q * lay).sum(1, keepdims=True) * 0.86
    hair = noise(flat * 85 + 3) * 0.5 + noise(flat * 170) * 0.5 - 0.5
    tone = 0.5 * (1 + hair * 0.34 * fur + ((noise(q * 14) - 0.5) * 0.12 + (noise(q * (5, 7, 5) + 9) - 0.5) * 0.14) * fur + (noise(q * 230) - 0.5) * 0.3 * muzzle)
    tone *= (0.62 + 0.38 * near) * (0.85 + 0.15 * wide)
    tone[fur > 0.5] *= 0.5 / tone[fur > 0.5].mean()
    color = np.repeat(tone[:, None], 3, 1)
    mouth = MOUTH_COLOR * (0.35 + 0.65 * near)[:, None]
    color = color * (1 - keep[:, None]) + (mouth * inner[:, None] + HOLE_COLOR * (1 - inner)[:, None]) * keep[:, None]

    for name, v in (('normale', bumped), ('grain', color), ('masque', np.column_stack([spot, skin, keep]))):
        full = np.zeros((SIZE, SIZE, 3), '<f4')
        full[seen] = v
        full.tofile(WORK / f'{name}.f32')
    seen.astype(np.uint8).tofile(WORK / 'couvert.u8')
    print('texels', seen.sum(), 'occlusion', ao.mean(0).round(3), 'peau', (skin > 0.5).mean().round(4), 'gardé', (keep > 0.5).mean().round(4))


main()
