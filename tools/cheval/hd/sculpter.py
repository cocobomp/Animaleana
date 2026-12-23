"""Cheval haute définition : subdivise le modèle du jeu, le sculpte d'après formes.py, cuit le résultat dans ses UV.

blender -b -t 6 --factory-startup --python sculpter.py -- <dossier de travail> [--niveau 4] [--apercu]
Lit base.json (sortir.mjs) ; écrit sommets.json (modèle léger redessiné), normale-objet.exr, occlusion.exr, cavite.exr.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
import formes as F  # noqa: E402

ARGS = sys.argv[sys.argv.index('--') + 1:]
WORK = Path(ARGS[0])
LEVEL = int(ARGS[ARGS.index('--niveau') + 1]) if '--niveau' in ARGS else 4
SIZE = 1024
CAGE = 0.05  # distance entre les deux maillages que la cuisson accepte
MARGIN = 16
# Passes d'adoucissement (niveau 3) et part regonflée après chacune (Taubin : le volume reste).
POLISH = {'corps': (60, 0.6), 'tete': (110, 0.3), 'naseau': (160, 0)}


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mesh_of(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def coords(me):
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', a)
    return a.reshape(-1, 3).astype(np.float64)


def set_coords(me, p):
    me.vertices.foreach_set('co', p.astype(np.float32).ravel())
    me.update()


def normals(me):
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertex_normals.foreach_get('vector', a)
    return a.reshape(-1, 3).astype(np.float64)


def activate(ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


# ------------------------------------------------------------------ modèle léger redessiné

def ring(p, center, k, w):
    """Resserre (k < 1) ou élargit autour d'un axe vertical center = (x, z), avec le poids w."""
    s = 1 + (k - 1) * w
    x = np.abs(p[:, 0])
    p[:, 0] = np.sign(p[:, 0]) * (center[0] + (x - center[0]) * s)
    p[:, 2] = center[1] + (p[:, 2] - center[1]) * s


def reshape_low(p, eye_far):
    """Silhouette : paturons, couronnes, naseaux, menton, dessous de la mâchoire. Symétrique, sole et œil inchangés."""
    p = p.copy()
    y, z = p[:, 1], p[:, 2]
    leg = np.abs(p[:, 0]) > 0.05
    front = leg & (z > -0.1) & (z < 0.45) & (y < 0.6)
    hind = leg & (z < -0.4) & (y < 0.6)
    for mask, axis in ((front, (0.272, 0.165)), (hind, (0.206, -0.72))):
        waist = np.exp(-(((y - 0.165) / 0.028) ** 2))
        ring(p, axis, 0.86, waist * mask)
        ring(p, axis, 0.93, np.exp(-(((y - 0.36) / 0.09) ** 2)) * mask)
    head = z > 1.0
    out = np.sign(p[:, 0]) * smooth(0.02, 0.05, np.abs(p[:, 0])) * head * eye_far
    blob = lambda cz, cy, r: np.exp(-(((z - cz) ** 2 + (y - cy) ** 2) / r ** 2))
    p[:, 0] += out * (0.012 * blob(1.47, 1.33, 0.045) - 0.010 * blob(1.41, 1.42, 0.06) - 0.007 * blob(1.33, 1.42, 0.05))
    under = smooth(0.0, 0.03, 1.62 - 1.02 * (z - 0.95) - y) * head  # (peau du dessous, sous la ligne de la joue)
    p[:, 1] += under * (0.018 * blob(1.24, 1.36, 0.06) - 0.006 * blob(1.36, 1.24, 0.035)) * head
    return p


# ------------------------------------------------------------------ sculpture

class Skin:
    """Peau haute définition : pose les traits de formes.py et mesure les distances (sur |x|)."""

    def __init__(self, ob):
        self.p = coords(ob.data)
        self.tree = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
        self.q = self.p.copy()
        self.q[:, 0] = np.abs(self.q[:, 0])

    def drop(self, view, a, b):
        start, way = {
            'x': ((1.5, b, a), (-1, 0, 0)),
            'xi': ((0.0, b, a), (1, 0, 0)),
            'z': ((a, b, 0.95), (0, 0, -1)),
            'y': ((a, 3.0, b), (0, -1, 0)),
        }[view]
        hit = self.tree.ray_cast(Vector(start), Vector(way))[0]
        return None if hit is None else np.array(hit)

    def curve(self, view, pts, n=28):
        pts = np.array(pts, float)
        t = np.linspace(0, len(pts) - 1, n)
        k = np.minimum(t.astype(int), len(pts) - 2)
        f = (t - k)[:, None]
        at = lambda i: pts[np.clip(i, 0, len(pts) - 1)]
        a, b, c, d = at(k - 1), at(k), at(k + 1), at(k + 2)
        flat = 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)
        return [q for q in (self.drop(view, *s) for s in flat) if q is not None]

    def line(self, view, h, w, pts):
        """Trait : profil en cloche, qui naît et meurt en douceur."""
        c = self.curve(view, pts)
        out = np.zeros(len(self.q))
        if len(c) < 2:
            print('trait hors de la peau', view, pts[0])
            return out
        near = np.all((self.q > np.min(c, 0) - 3 * w) & (self.q < np.max(c, 0) + 3 * w), 1)
        q = self.q[near]
        best = np.full(len(q), 9.0)
        along = np.zeros(len(q))
        for i in range(len(c) - 1):
            e = c[i + 1] - c[i]
            t = np.clip(((q - c[i]) @ e) / max(1e-12, e @ e), 0, 1)
            d = np.linalg.norm(q - c[i] - t[:, None] * e, axis=1)
            m = d < best
            best[m] = d[m]
            along[m] = (i + t[m]) / (len(c) - 1)
        out[near] = h * np.exp(-((best / w) ** 2)) * smooth(0, 0.25, along) * smooth(0, 0.25, 1 - along)
        return out

    def bump(self, view, at, r, h):
        c = self.drop(view, *at)
        if c is None:
            print('bosse hors de la peau', view, at)
            return 0
        c[0] = abs(c[0])
        return h * np.exp(-(np.sum((self.q - c) ** 2, 1) / r ** 2))


def pillow(z, y, contour, w):
    """Coussin : 0 au bord du contour, 1 à 1,5 w dedans (profil arrondi)."""
    best = np.full(len(z), 9.0)
    odd = np.zeros(len(z), bool)
    j = len(contour) - 1
    for i, (az, ay) in enumerate(contour):
        bz, by = contour[j]
        dz, dy = bz - az, by - ay
        t = np.clip(((z - az) * dz + (y - ay) * dy) / (dz * dz + dy * dy), 0, 1)
        best = np.minimum(best, np.hypot(z - az - t * dz, y - ay - t * dy))
        if dy:
            odd ^= ((ay > y) != (by > y)) & (z < dz * (y - ay) / dy + az)
        j = i
    return np.sqrt(smooth(-0.3 * w, 1.6 * w, np.where(odd, best, -best)))


def relax(p, edges, passes, amount=0.5):
    n = len(p)
    deg = np.bincount(edges.ravel(), minlength=n)[:, None]
    for _ in range(passes):
        s = np.stack([np.bincount(edges[:, 0], p[edges[:, 1], k], n) + np.bincount(edges[:, 1], p[edges[:, 0], k], n) for k in range(3)], 1)
        p = p + (s / deg - p) * amount
    return p


def polish(p, edges, q, ear, eye):
    """Efface les ondulations de la subdivision (joues, bouche) et bouche la fente du naseau d'origine ; paupières gardées."""
    unit = 4 ** (LEVEL - 3)
    head = smooth(0.98, 1.08, q[:, 2])
    lips = np.exp(-(((q[:, 2] - 1.375) / 0.03) ** 2 + ((q[:, 1] - 1.3) / 0.06) ** 2))
    hole = np.exp(-(((q[:, 2] - F.NOSTRIL['at'][0]) ** 2 + (q[:, 1] - F.NOSTRIL['at'][1]) ** 2) / 0.04 ** 2))
    keep = smooth(1.5, 2.3, eye) * (1 - ear)
    face = head * (1 - 0.75 * lips) * (1 - smooth(1.75, 1.85, q[:, 1]))
    for (passes, back), w in ((POLISH['corps'], 0.6 + 0 * head), (POLISH['tete'], face), (POLISH['naseau'], hole)):
        w = (w * keep)[:, None]
        for _ in range(passes * unit):
            p = p + (relax(p, edges, 1) - p) * w
            if back:
                p = p - (relax(p, edges, 1) - p) * w * back
    return p


def nostril(q):
    """Naseau : fosse profonde en virgule, bord fin relevé."""
    N = F.NOSTRIL
    dz, dy = q[:, 2] - N['at'][0], q[:, 1] - N['at'][1]
    c, s = math.cos(N['tilt']), math.sin(N['tilt'])
    along, across = dy * c + dz * s, dz * c - dy * s
    across = across + 0.35 * along ** 2 / N['long']
    r = np.hypot(along / N['long'], across / N['wide'])
    side = smooth(0.02, 0.04, q[:, 0])
    return side * (-N['depth'] * (1 - smooth(0.45, 1.0, r)) + N['rim'] * np.exp(-(((r - 1.25) / 0.28) ** 2)))


def hooves(q, n):
    """Corne : bourrelet de la couronne, anneaux, stries, talons."""
    H = F.HOOF
    out = np.zeros(len(q))
    for cx, cz, z0, z1 in ((0.272, 0.17, 0.05, 0.32), (0.21, -0.665, -0.81, -0.5)):
        near = (np.abs(q[:, 0] - cx) < 0.2) & (np.abs(q[:, 2] - cz) < 0.2) & (q[:, 1] < 0.2)
        a, y = q[near], q[near][:, 1]
        toe = smooth(z0, z1, a[:, 2])
        top = H['heel'] + (H['toe'] - H['heel']) * toe
        wall = smooth(0.0, 0.006, top - y) * smooth(0.004, 0.012, y) * (1 - smooth(0.5, 0.8, np.abs(n[near][:, 1])))
        turn = np.arctan2(a[:, 0] - cx, a[:, 2] - cz)
        rings = np.sin((top - y) / H['ring'][0] * 2 * np.pi + 0.8 * np.sin(turn * 2)) * H['ring'][1]
        lines = np.sin(turn * H['groove'][0]) * H['groove'][1]
        band = H['band'] * np.exp(-(((y - top - 0.004) / 0.008) ** 2))
        out[near] = wall * (rings + lines) + band
    return out


def sculpt(ob, ear, edges):
    """Sculpte la peau (dans l'ordre : masses, adoucissement, détails). Rend la peau de base et la peau finie."""
    p = coords(ob.data)
    q = np.abs(p) * [1, 1, 0] + p * [0, 0, 1]
    set_coords(ob.data, polish(p, edges, q, ear, np.linalg.norm(q - np.array(F.EYE[0]), axis=1) / F.EYE[1]))
    s = Skin(ob)
    n = normals(ob.data)
    q = s.q
    flank = smooth(0.1, 0.5, np.abs(n[:, 0])) * np.where(n[:, 0] * s.p[:, 0] < 0, 0.25, 1) * (1 - ear)
    eye = np.linalg.norm(q - np.array(F.EYE[0]), axis=1) / F.EYE[1]
    clear = smooth(1.35, 2.0, eye)
    mass = sum(h * pillow(q[:, 2], q[:, 1], c, w) for h, w, c in F.MUSCLES) * flank
    mass = mass + sum(s.bump(v, at, r, h) for v, at, r, h in F.MASSES)
    mass = mass + sum(s.line(v, h, w, pts) for v, h, w, pts in F.FOLDS)
    p = s.p + n * (mass * clear * (1 - ear))[:, None]
    set_coords(ob.data, relax(p, edges, 6 * 4 ** (LEVEL - 3)))
    body = coords(ob.data)
    n = normals(ob.data)
    fine = sum(s.line(v, h, w, pts) for v, h, w, pts in F.DETAILS) + sum(s.bump(v, at, r, h) for v, at, r, h in F.KNOBS)
    fine = fine * smooth(1.2, 1.5, eye) + nostril(q)
    p = body + n * (fine * (1 - ear) + hooves(q, n))[:, None]
    set_coords(ob.data, relax(p, edges, 1))
    return body


# ------------------------------------------------------------------ cuisson

def material(name, kind, reach=0.1):
    """Matière qui émet l'occlusion à courte portée (AO de Cycles) ou, sans kind, matière simple."""
    m = bpy.data.materials.new(name)
    t = m.node_tree
    if kind == 'ao':
        t.nodes.clear()
        ao = t.nodes.new('ShaderNodeAmbientOcclusion')
        ao.samples = 32
        ao.inputs['Distance'].default_value = reach
        em = t.nodes.new('ShaderNodeEmission')
        out = t.nodes.new('ShaderNodeOutputMaterial')
        t.links.new(ao.outputs['AO'], em.inputs['Color'])
        t.links.new(em.outputs[0], out.inputs['Surface'])
    return m


def bake(high, low, name, kind, mat=None, samples=16):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=True, is_data=True)
    tree = low.data.materials[0].node_tree
    node = tree.nodes.new('ShaderNodeTexImage')
    node.image = img
    tree.nodes.active = node
    if mat:
        high.data.materials.clear()
        high.data.materials.append(mat)
    activate(low)
    high.select_set(True)
    bpy.context.scene.cycles.samples = samples
    bpy.ops.object.bake(
        type=kind, normal_space='OBJECT', use_selected_to_active=True, cage_extrusion=CAGE, max_ray_distance=2 * CAGE,
        margin=MARGIN, margin_type='EXTEND',
    )
    img.filepath_raw = str(WORK / f'{name}.exr')
    img.file_format = 'OPEN_EXR'
    img.save()
    a = np.array(img.pixels[:], np.float32).reshape(SIZE, SIZE, 4)[::-1, :, :3]
    a.astype('<f4').tofile(WORK / f'{name}.f32')


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    d = json.loads((WORK / 'base.json').read_text())
    raw = np.array(d['pos'])
    index = np.array(d['index']).reshape(-1, 3)
    # sommets confondus (coutures d'UV) soudés : la peau est fermée
    _, first, weld = np.unique(np.round(raw * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    weld = weld.ravel()
    q = raw[first].copy()
    q[:, 0] = np.abs(q[:, 0])
    eye = smooth(1.3, 2.2, np.linalg.norm(q - np.array(F.EYE[0]), axis=1) / F.EYE[1])
    base = reshape_low(raw[first], eye)
    faces = [f for f in weld[index].tolist() if len(set(f)) == 3]

    # Peau lisse passant par les sommets du modèle : cage corrigée tant que la subdivision s'en écarte.
    cage = mesh_of('haute', base, faces)
    activate(cage)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.mesh.tris_convert_to_quads(face_threshold=0.7, shape_threshold=0.7)
    bpy.ops.object.mode_set(mode='OBJECT')
    mod = cage.modifiers.new('sub', 'SUBSURF')
    mod.levels = 2
    n = len(base)
    ctrl = base.copy()
    for _ in range(4):
        ev = cage.evaluated_get(bpy.context.evaluated_depsgraph_get())
        off = base - coords(ev.data)[:n]
        print('écart à la cage', np.abs(off).max().round(4), np.abs(off).mean().round(5))
        ctrl += 0.7 * off
        set_coords(cage.data, ctrl)
    ear = np.zeros(n)
    np.maximum.at(ear, weld, np.array(d['ear']))
    group = cage.vertex_groups.new(name='oreille')
    for i in np.nonzero(ear)[0]:
        group.add([int(i)], float(ear[i]), 'REPLACE')
    mod.levels = LEVEL
    activate(cage)
    bpy.ops.object.modifier_apply(modifier='sub')
    me = cage.data
    me.shade_smooth()
    ear_hd = np.zeros(len(me.vertices))
    for v in me.vertices:
        for g in v.groups:
            ear_hd[v.index] = g.weight
    edges = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get('vertices', edges)
    print('haute définition :', len(me.vertices), 'sommets', len(me.polygons), 'faces')
    body = sculpt(cage, ear_hd, edges.reshape(-1, 2))
    fin = coords(me)

    # Modèle léger : ses sommets reprennent leur place sur la peau sculptée (les premiers de la subdivision).
    # (naseau : le jeu l'ouvre lui-même, à partir des sommets d'origine ; la fosse n'est que dans la carte de relief)
    hole = np.hypot(q[:, 2] - F.NOSTRIL['at'][0], q[:, 1] - F.NOSTRIL['at'][1])
    keep = (eye * np.where(q[:, 0] > 0.02, smooth(0.04, 0.065, hole), 1))[:, None]
    low_pos = raw[first] * (1 - keep) + fin[:n] * keep
    low = mesh_of('legere', low_pos[weld], index.tolist())
    set_coords(me, body)
    low_nor = np.array(d['nor'])[first] * (1 - keep) + normals(me)[:n] * keep
    low_nor /= np.linalg.norm(low_nor, axis=1)[:, None]
    set_coords(me, fin)
    uv = low.data.uv_layers.new(name='uv')
    uvs = np.array(d['uv'])[index.ravel()]
    uvs[:, 1] = 1 - uvs[:, 1]
    uv.data.foreach_set('uv', uvs.astype(np.float32).ravel())
    low.data.shade_smooth()
    low.data.normals_split_custom_set_from_vertices([tuple(v) for v in low_nor[weld]])
    low.data.materials.append(material('legere', None))
    (WORK / 'sommets.json').write_text(json.dumps({
        'pos': low_pos[weld].round(6).tolist(), 'nor': low_nor[weld].round(5).tolist(), 'keep': eye[weld].round(4).tolist(),
    }))
    if '--fichier' in ARGS:
        bpy.ops.wm.save_as_mainfile(filepath=str(WORK / 'cheval-hd.blend'), compress=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    if '--apercu' not in ARGS:
        plain = material('plein', None)
        bake(cage, low, 'normale-objet', 'NORMAL', plain, 4)
        bake(cage, low, 'occlusion', 'EMIT', material('large', 'ao', 0.16), 12)
        bake(cage, low, 'cavite', 'EMIT', material('fine', 'ao', 0.022), 12)
    else:
        from apercu import render
        low.hide_render = True
        render(cage, d, WORK, ARGS)


main()
