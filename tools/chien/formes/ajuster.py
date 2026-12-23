# Tête du chien du jeu amenée sur celle d'une référence, sommet par sommet (mêmes triangles, mêmes UV, même squelette) :
#   blender -b --factory-startup --python ajuster.py -- <forme> <chien.json (sortir.mjs)> <référence.glb|fbx> <sortie.json> [image.png]
# 1. référence calée sur le crâne du chien (taille, place, inclinaison) ; 2. déformation douce (plaque mince) qui mène
# les repères du chien sur ceux de la référence ; 3. peau rapprochée de celle de la référence là où les deux se font
# face, écart lissé ; yeux, truffe, gueule et oreilles : la déformation douce seulement.
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from reperes import CRANE, JEUX, NOMS, REFS, TYPES  # noqa: E402

GUEULE_FERMEE = -0.12  # (rad, JAW_CLOSED de dogReal.js : la mâchoire du shiba est entrouverte au repos)
PAS = 2e-5  # (m, pas des écarts enregistrés)
COU = 0.09  # (m)
LEVRE = 0.006  # rayon (m) où les lèvres se déplacent ensemble
PRISE = 0.75  # (part du chemin vers la peau de la référence)
PORTEE = 0.012  # (m, écart au-delà duquel la peau de la référence n'est plus suivie)


def lisse(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lire_reference(chemin):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if chemin.endswith('.fbx'):
        bpy.ops.import_scene.fbx(filepath=chemin)
    else:
        bpy.ops.import_scene.gltf(filepath=chemin)
    dg = bpy.context.evaluated_depsgraph_get()
    pts, faces = [], []
    for o in bpy.context.scene.objects:
        if o.type != 'MESH':
            continue
        me = o.evaluated_get(dg).to_mesh()
        k = len(pts)
        pts += [tuple(o.matrix_world @ v.co) for v in me.vertices]
        me.calc_loop_triangles()
        faces += [tuple(k + i for i in t.vertices) for t in me.loop_triangles]
    return np.array(pts), np.array(faces)


def poser(types, pts, inside, arbre, taille):
    """Repères posés sur la peau : (nom, côté) -> point."""
    out = {}
    for nom, ty, (a, b) in zip(NOMS, types, pts):
        if ty == 'M':
            out[nom, 0] = np.array([0, a, b])
            continue
        if ty == 'F':
            o, d = Vector((a, -50 * taille, b)), Vector((0, 1, 0))
        elif nom in inside:
            o, d = Vector((0.001 * taille, a, b)), Vector((1, 0, 0))
        else:
            o, d = Vector((50 * taille, a, b)), Vector((-1, 0, 0))
        hit = arbre.ray_cast(o, d)[0]
        if hit is None:
            raise SystemExit(f'repère hors de la peau : {nom}')
        out[nom, 1] = np.array(hit)
        out[nom, -1] = np.array(hit) * [-1, 1, 1]
    return out


def caler(A, B):
    """Similitude (échelle, tangage, translation) de B vers A, sur les repères du crâne."""
    keys = [k for k in A if k[0] in CRANE]
    a = np.array([A[k] for k in keys])
    b = np.array([B[k] for k in keys])
    ca, cb = a.mean(0), b.mean(0)
    a0, b0 = a - ca, b - cb
    t = math.atan2((b0[:, 1] * a0[:, 2] - b0[:, 2] * a0[:, 1]).sum(), (b0[:, 1] * a0[:, 1] + b0[:, 2] * a0[:, 2]).sum())
    R = np.array([[1, 0, 0], [0, math.cos(t), -math.sin(t)], [0, math.sin(t), math.cos(t)]])
    br = b0 @ R.T
    s = (br * a0).sum() / (br * br).sum()
    return lambda p: (p - cb) @ R.T * s + ca, s, math.degrees(t)


def plaque(src, dst, raideur=1e-4):
    n = len(src)
    K = np.linalg.norm(src[:, None] - src[None], axis=2)
    Q = np.hstack([np.ones((n, 1)), src])
    M = np.block([[K - raideur * n * np.eye(n), Q], [Q.T, np.zeros((4, 4))]])
    X = np.linalg.solve(M, np.vstack([dst - src, np.zeros((4, 3))]))

    def f(p):
        p = np.atleast_2d(p)
        k = np.linalg.norm(p[:, None] - src[None], axis=2)
        return k @ X[:n] + np.hstack([np.ones((len(p), 1)), p]) @ X[n:]
    return f


def normales(P, T):
    f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    n = np.zeros_like(P)
    for k in range(3):
        np.add.at(n, T[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def lisser(D, aretes, fixe, tours):
    deg = np.zeros(len(D))
    np.add.at(deg, aretes[:, 0], 1)
    for _ in range(tours):
        s = np.zeros_like(D)
        np.add.at(s, aretes[:, 0], D[aretes[:, 1]])
        m = s / np.maximum(deg, 1)[:, None]
        D = D + (m - D) * 0.6 * (1 - fixe)[:, None]
    return D


def raccorder(D, G, aretes, tete, oreille):
    """Écart de la tête (oreilles exclues) prolongé en douceur dans les oreilles, qui suivent leur attache sans se
    déformer, et dans l'encolure, où il s'éteint en COU mètres : pas de marche derrière les joues."""
    ancre = tete > 0.85
    loin = np.where(oreille, 0, np.array([np.sqrt(((G[ancre] - g) ** 2).sum(1).min()) for g in G]))
    entre = ~ancre & (loin < COU)
    deg = np.zeros(len(D))
    np.add.at(deg, aretes[:, 0], 1)
    D = np.where(ancre[:, None], D, 0)
    for _ in range(600):
        s = np.zeros_like(D)
        np.add.at(s, aretes[:, 0], D[aretes[:, 1]])
        D[entre] = (s / np.maximum(deg, 1)[:, None])[entre]
    return D


def joindre_levres(D, G, tete, machoire, egaliser):
    """Près de la bouche, les deux lèvres et le bord de la gueule se déplacent ensemble (moyenne dans l'espace) : la peau
    était projetée sur la référence, pas l'intérieur, et le bord des lèvres sortait en dents de scie.
    egaliser : la hauteur de chaque lèvre est aussi lissée le long de la bouche (celles du jack sont crénelées d'origine)."""
    m = np.nonzero(tete > 0.5)[0]
    g, bas = G[m], machoire[m] > 0.5
    d2 = ((g[:, None] - g[None]) ** 2).sum(2)
    bord = (d2 < 0.005 ** 2) & (bas[:, None] != bas[None])
    levre = bord.any(1)
    if not levre.any():
        return D
    w = np.exp(-d2 / (2 * LEVRE ** 2))
    moyen = w @ D[m] / w.sum(1)[:, None]
    k = 1 - lisse(LEVRE, 3 * LEVRE, np.sqrt(d2[:, levre].min(1)))
    D = D.copy()
    D[m] += (moyen - D[m]) * k[:, None]
    if egaliser:
        for cote in (bas, ~bas):
            i = np.nonzero(levre & cote)[0]
            z = (G[m] + D[m])[i, 2]
            wi = np.exp(-d2[np.ix_(i, i)] / (2 * LEVRE ** 2))
            ecart = wi @ z / wi.sum(1) - z
            # (la peau autour suit le bord, de moins en moins)
            v = np.nonzero(cote & (k > 0))[0]
            wv = np.exp(-d2[np.ix_(v, i)] / (2 * (LEVRE / 3) ** 2)) + 1e-30
            D[m[v], 2] += (wv @ ecart / wv.sum(1)) * k[v]
    return D


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    forme, chien, ref, sortie = args[:4]
    cfg = REFS[forme]
    d = json.load(open(chien))
    p = np.array(d['pos']).reshape(-1, 3)
    P0 = np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)
    joints = np.array([[x, -z, y] for x, y, z in d['joints']])
    J = joints[d['names'].index('jaw')]
    wj = np.minimum(1, np.array(d['jaw']) + np.array(d['tongue']))
    ang = -GUEULE_FERMEE if d['kind'] == 'shiba' else 0
    Rj = np.array([[1, 0, 0], [0, math.cos(ang), -math.sin(ang)], [0, math.sin(ang), math.cos(ang)]])
    # (repère du jeu -> Blender : le tangage change de sens)
    Rj = Rj.T
    P = P0 + wj[:, None] * ((P0 - J) @ Rj.T + J - P0)

    # sommets soudés
    of = np.array(d['weld'])
    _, un, inv = np.unique(of, return_index=True, return_inverse=True)
    G = P[un]
    T = inv[np.array(d['index']).reshape(-1, 3)]
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    ar = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]], T[:, [1, 0]], T[:, [2, 1]], T[:, [0, 2]]])
    val = lambda k: np.array(d[k])[un]  # noqa: E731
    ear = np.array(d['ear']).reshape(-1, 2)[un]
    tete, langue, yeux = val('head'), val('tongue'), val('eyes')
    arbreJeu = BVHTree.FromPolygons([tuple(x) for x in G], [tuple(t) for t in T])
    # (globes du jack, maillage à part : ils portent les repères de l'œil)
    if d['eyePos']:
        e = np.array(d['eyePos']).reshape(-1, 3)
        e = np.stack([e[:, 0], -e[:, 2], e[:, 1]], 1)
        et = np.array(d['eyeIndex']).reshape(-1, 3) + len(G)
        vise = BVHTree.FromPolygons([tuple(x) for x in np.vstack([G, e])], [tuple(t) for t in np.vstack([T, et])])
    else:
        vise = arbreJeu
    A = poser(TYPES, JEUX[d['kind']], (), vise, 1)

    RP, RT = lire_reference(ref)
    if cfg['oreille']:
        y0, x0 = cfg['oreille']
        c = RP[RT].mean(1)
        RTo = RT[~((c[:, 1] > y0) & (np.abs(c[:, 0]) > x0))]
    else:
        RTo = RT
    etendue = np.ptp(np.array(cfg['pts'])[:13], axis=0).max()
    B = poser(TYPES, cfg['pts'], cfg['inside'], BVHTree.FromPolygons([tuple(x) for x in RP], [tuple(t) for t in RT]), etendue)
    vers, s, tangage = caler(A, B)
    print(f'{forme} : échelle {s:.4f}, tangage {tangage:.1f}°')
    keys = list(A)
    src = np.array([A[k] for k in keys])
    dst = vers(np.array([B[k] for k in keys]))
    f = plaque(src, dst)
    RQ = vers(RP)
    arbreRef = BVHTree.FromPolygons([tuple(x) for x in RQ], [tuple(t) for t in RTo])

    D = f(G)
    # intérieur (gueule, narines, dessous des paupières) : la peau y voit une autre peau toute proche
    nG = normales(G, T)
    dedans = np.zeros(len(G))
    for i in np.nonzero(tete > 0.2)[0]:
        h = arbreJeu.ray_cast(Vector(G[i] + nG[i] * 6e-4), Vector(nG[i]), 0.03)
        if h[0] is not None:
            dedans[i] = 1
    oeil = np.array([A['eyeIn', 1], A['eyeOut', 1]]).mean(0)
    rOeil = np.linalg.norm(A['eyeIn', 1] - A['eyeOut', 1]) / 2
    dOeil = np.linalg.norm(np.stack([np.abs(G[:, 0]), G[:, 1], G[:, 2]], 1) - oeil, axis=1)
    truffe = np.linalg.norm(G - A['noseTip', 0], axis=1)
    libre = lisse(0.4, 0.95, tete) * (1 - np.minimum(1, ear.sum(1) * 3)) * (1 - dedans) * (1 - langue) * (1 - yeux)
    libre *= lisse(1.25 * rOeil, 1.9 * rOeil, dOeil) * lisse(0.02, 0.032, truffe)
    for part in (0.6, 1.0):
        Q = G + D
        nQ = normales(Q, T)
        E = np.zeros_like(G)
        for i in np.nonzero(libre > 0.01)[0]:
            loc, no, _, dist = arbreRef.find_nearest(Vector(Q[i]), PORTEE * 2)
            if loc is None:
                continue
            accord = abs(float(np.dot(nQ[i], no)))
            E[i] = (np.array(loc) - Q[i]) * lisse(0.45, 0.8, accord) * (1 - lisse(PORTEE, PORTEE * 2, dist)) * libre[i]
        D = D + lisser(E, ar, np.zeros(len(G)), 5) * PRISE * part
    D = joindre_levres(D, G, tete, wj[un], d['kind'] == 'jack')
    # yeux peints dans la peau (shiba) : chaque globe d'un bloc
    centre = {c: np.mean([A[k, c] for k in ('eyeIn', 'eyeOut')], axis=0) for c in (1, -1)}
    large = np.linalg.norm(dst[keys.index(('eyeIn', 1))] - dst[keys.index(('eyeOut', 1))]) / (2 * rOeil)
    dOe = {c: f(centre[c])[0] for c in (1, -1)}
    for c in (1, -1):
        m = (yeux > 0.5) & (np.sign(G[:, 0]) == c)
        D[m] = (G[m] - centre[c]) * (large - 1) + dOe[c]
    D = raccorder(D, G, ar, tete * (ear.sum(1) < 0.05), ear.sum(1) >= 0.05)

    # mâchoire rouverte comme au repos du fichier
    DJ = f(J)[0]
    Q = P + D[inv]
    ouvert = (Q - (J + DJ)) @ Rj + J + DJ
    Q = Q + wj[:, None] * (ouvert - Q)
    dl = Q - P0
    os_ = {}
    for i, nom in enumerate(d['names']):
        if nom.startswith(('jaw', 'ear', 'tongue')):
            os_[nom] = f(joints[i])[0]
        elif nom.startswith(('eye', 'lid')):
            os_[nom] = dOe[1 if nom.endswith('L') else -1]
    jeu = lambda v: [round(float(x), 6) for x in (v[0], v[2], -v[1])]  # noqa: E731
    q = np.round(np.stack([dl[:, 0], dl[:, 2], -dl[:, 1]], 1) / PAS).astype(int)
    json.dump({
        'forme': forme, 'pas': PAS, 'ecarts': q.ravel().tolist(), 'os': {k: jeu(v) for k, v in os_.items()},
        'truffe': jeu(f(A['noseTip', 0])[0]), 'oeil': round(float(large), 4),
    }, open(sortie, 'w'))
    print(f'  écart max {np.abs(dl).max() * 1000:.1f} mm, œil x{large:.2f}, truffe {jeu(f(A["noseTip", 0])[0])}')
    if len(args) > 4:
        apercu(args[4], G, G + D, T, RQ, RT)


def apercu(png, G, Q, T, RQ, RT):
    """Avant, après et référence côte à côte, de trois quarts, de face et de profil."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.world = bpy.data.worlds.new('w')
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light, sh.show_cavity, sh.color_type, sh.single_color = 'STUDIO', True, 'SINGLE', (0.8, 0.74, 0.68)
    c = G[G[:, 1] < np.quantile(G[:, 1], 0.12)].mean(0)
    cible = Vector((0, float(c[1]) + 0.03, float(c[2])))
    for col, (pts, tri) in enumerate(((G, T), (Q, T), (RQ, RT))):
        for lig, az in enumerate((0, 40, 90)):
            me = bpy.data.meshes.new('m')
            me.from_pydata([tuple(x) for x in pts], [], [tuple(int(i) for i in t) for t in tri])
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
            o = bpy.data.objects.new('m', me)
            sc.collection.objects.link(o)
            o.location = (0, 0, 0)
            o.matrix_world = Matrix.Translation(Vector((col * 0.34, 0, -lig * 0.32))) @ Matrix.Rotation(math.radians(-az), 4, 'Z') @ Matrix.Translation(-cible)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.type, cam.data.ortho_scale, cam.data.clip_end = 'ORTHO', 1.02, 50
    cam.location = (0.34, -5, -0.32)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.render.resolution_x = sc.render.resolution_y = 1300
    sc.render.filepath = png
    bpy.ops.render.render(write_still=True)


main()
