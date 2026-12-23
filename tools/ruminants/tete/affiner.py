"""Tête du mouton ou de la chèvre arrondie et resculptée (Blender : numpy et outils de maillage).

blender -b --factory-startup --python affiner.py -- <sheep|goat> <dossier de sortir.mjs>

Le modèle d'origine a une tête en facettes et des yeux peints. Ici, sans toucher aux os ni aux UV :
1. les arêtes anguleuses ou longues de la tête sont coupées en deux, le milieu posé sur la surface arrondie
   (tessellation de Phong) ; une deuxième fois autour des naseaux ;
2. orbites creusées (l'œil est un vrai globe, src/game/models/ruminantEyes.js), arcade, naseaux, sillon de la lèvre ;
3. les paupières ne suivent plus l'os de l'œil.
Sortie affine.json : parents des sommets ajoutés (appliquer.mjs en déduit tous leurs attributs), positions, normales, index.
"""
import json
import os
import sys

import numpy as np

KIND, WORK = sys.argv[-2:]
PHONG = 0.75
HEAD = {'sheep': ('head', 'jaw', 'eyes'), 'goat': ('head', 'jaw', 'eyeL', 'eyeR')}[KIND]
# œil gauche : peau à l'endroit de l'œil peint, direction du regard, rayon du globe (m) ; naseau gauche ; seuils de coupe
SPEC = {
    'sheep': {'eye': (0.0588, 0.7575, 0.3885), 'look': (0.87, 0.02, 0.44), 'r': 0.0148, 'nostril': (0.0125, 0.6735, 0.5045), 'angle': 11, 'long': 0.03},
    'goat': {'eye': (0.0636, 0.6908, 0.5646), 'look': (0.85, 0.02, 0.5), 'r': 0.0152, 'nostril': (0.0175, 0.5765, 0.654), 'angle': 11, 'long': 0.034},
}[KIND]
TRUNK_EDGE = 0.085  # (chèvre : arêtes du tronc plus longues coupées en deux, m)
SOCKET, BROW, DENT, WING = 0.3, 0.0035, 0.0055, 0.0022

base = json.load(open(f'{WORK}/base.json'))
pos = [np.array(p) for p in base['pos']]
nor = [np.array(n) / np.linalg.norm(n) for n in base['nor']]
joints, weights = np.array(base['joints']), np.array(base['weights'], float)
faces = [tuple(f) for f in np.array(base['index']).reshape(-1, 3)]
names = base['names']
inHead = np.isin(joints, [names.index(b) for b in HEAD])
isHead = list((weights * inHead).sum(1) > 0.6)
parents = []


def weld():
    keys = {}
    return [keys.setdefault(tuple(np.round(p, 5)), len(keys)) for p in pos]


def smoothNormals(ids):
    """Normales moyennées aux coutures (angle de chaque face)."""
    acc = np.zeros((max(ids) + 1, 3))
    for f in faces:
        p = [pos[i] for i in f]
        n = np.cross(p[1] - p[0], p[2] - p[0])
        n = n / (np.linalg.norm(n) or 1)
        for k in range(3):
            a, b = p[(k + 1) % 3] - p[k], p[(k + 2) % 3] - p[k]
            c = a @ b / ((np.linalg.norm(a) * np.linalg.norm(b)) or 1)
            acc[ids[f[k]]] += n * np.arccos(np.clip(c, -1, 1))
    return acc / np.maximum(1e-9, np.linalg.norm(acc, axis=1))[:, None]


def split(wanted, zone=None):
    """Coupe en deux les arêtes voulues ; les faces voisines sont redécoupées sans trou."""
    global faces
    zone = isHead if zone is None else zone
    ids = weld()
    N = smoothNormals(ids)
    marked = set()
    for f in faces:
        for k in range(3):
            i, j = f[k], f[(k + 1) % 3]
            if zone[i] and zone[j] and wanted(pos[i], pos[j], N[ids[i]], N[ids[j]]):
                marked.add(frozenset((ids[i], ids[j])))
    mids = {}

    def mid(i, j):
        if frozenset((ids[i], ids[j])) not in marked:
            return None
        key = (min(i, j), max(i, j))
        if key not in mids:
            m = (pos[i] + pos[j]) / 2
            pull = sum(-(m - pos[q]) @ N[ids[q]] * N[ids[q]] for q in key) / 2
            mids[key] = len(pos)
            parents.append([int(q) for q in key])
            pos.append(m + pull * PHONG)
            n = nor[i] + nor[j]
            nor.append(n / (np.linalg.norm(n) or 1))
            isHead.append(isHead[i] and isHead[j])
            if zone is not isHead:
                zone.append(zone[i] and zone[j])
        return mids[key]

    out = []
    for a, b, c in faces:
        m = [mid(a, b), mid(b, c), mid(c, a)]
        n = sum(x is not None for x in m)
        if n == 0:
            out.append((a, b, c))
        elif n == 3:
            out += [(a, m[0], m[2]), (m[0], b, m[1]), (m[2], m[1], c), (m[0], m[1], m[2])]
        elif n == 1:
            k = next(q for q in range(3) if m[q] is not None)
            t = (a, b, c)
            out += [(t[k], m[k], t[(k + 2) % 3]), (m[k], t[(k + 1) % 3], t[(k + 2) % 3])]
        else:
            k = next(q for q in range(3) if m[q] is None)  # (arête entière : t0-t1)
            t = [(a, b, c)[(k + q) % 3] for q in range(3)]
            p, q = m[(k + 1) % 3], m[(k + 2) % 3]
            out += [(t[0], t[1], p), (t[0], p, q), (q, p, t[2])]
    faces = out


def bump(p, at, r):
    return np.exp(-np.sum((p - np.array(at)) ** 2) / r ** 2)


def sculpt():
    r, eye, look = SPEC['r'], np.array(SPEC['eye']), np.array(SPEC['look'])
    look = look / np.linalg.norm(look)
    for i, p in enumerate(pos):
        if not isHead[i]:
            continue
        side = 1 if p[0] >= 0 else -1
        q = p * [side, 1, 1]
        n = np.array(SPEC['look']) * 0
        if np.linalg.norm(q - eye) < 4 * r:
            n = n - look * SOCKET * r * bump(q, eye, 1.25 * r)
            n = n + look * BROW * bump(q, eye + [0, 1.75 * r, 0], 1.1 * r)
        nose = np.array(SPEC['nostril'])
        if np.linalg.norm(q - nose) < 0.04:
            d = np.array([0.55, 0, 0.83])
            n = n - d * DENT * bump(q, nose, 0.0065) + d * WING * bump(q, nose + [0.008, 0.006, -0.006], 0.008)
            # (sillon entre les naseaux)
            n = n - np.array([0, 0, 1]) * 0.002 * np.exp(-(q[0] / 0.004) ** 2) * (q[1] < nose[1] + 0.004)
        pos[i] = p + n * [side, 1, 1]


def report(step):
    print(f'{step} : {len(pos)} sommets, {len(faces)} triangles')


report('origine')
old = [n.copy() for n in nor]
cosA = np.cos(np.radians(SPEC['angle']))
split(lambda a, b, na, nb: np.linalg.norm(a - b) > 0.009 and (na @ nb < cosA or np.linalg.norm(a - b) > SPEC['long']))
report('tête arrondie')
nose = np.array(SPEC['nostril'])
near = lambda a: min(np.linalg.norm(a - nose), np.linalg.norm(a - nose * [-1, 1, 1])) < 0.016
split(lambda a, b, na, nb: np.linalg.norm(a - b) > 0.007 and (near(a) or near(b)))
report('naseaux')
sculpt()
moved = []
if KIND == 'goat':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from corps import sculptBody
    share = lambda i, bones: float((skin[i] * np.isin(np.arange(len(names)), [names.index(b) for b in bones])).sum())
    skin = [np.bincount(joints[i], weights[i] / weights[i].sum(), len(names)) for i in range(len(joints))]
    skin += [None] * len(parents)
    grow = lambda: [skin.__setitem__(len(joints) + k, (skin[i] + skin[j]) / 2) for k, (i, j) in enumerate(parents)]
    grow()
    LIMBS = [n for n in names if n[:-1] in ('tibia', 'metatarsus', 'htoes', 'radius', 'metacarpus', 'toes')]
    zone = [not isHead[i] and share(i, [*LIMBS, 'udder', 'tail1', 'beard']) < 0.4 for i in range(len(pos))]
    split(lambda a, b, na, nb: np.linalg.norm(a - b) > TRUNK_EDGE, zone)
    report('tronc')
    skin += [None] * (len(pos) - len(skin))
    grow()
    moved = sculptBody(pos, share)
ids = weld()
N = smoothNormals(ids)
border = {i for f in faces if not all(isHead[k] for k in f) for i in f}
borderIds = {ids[i] for i in border}
for i in range(len(pos)):
    if isHead[i] and ids[i] not in borderIds:
        nor[i] = N[ids[i]]
for i in moved:
    nor[i] = N[ids[i]]
look = np.array(SPEC['look']) / np.linalg.norm(SPEC['look'])
json.dump({
    'parents': parents, 'pos': [p.tolist() for p in pos], 'nor': [n.tolist() for n in nor], 'index': [int(i) for f in faces for i in f],
    'eyeBall': [*(np.array(SPEC['eye']) - look * SPEC['r'] * 0.62).round(5).tolist(), *look.round(4).tolist(), SPEC['r']],
    'nostril': list(SPEC['nostril']), 'toHead': [names.index(b) for b in HEAD if b.startswith('eye')], 'head': names.index('head'),
}, open(f'{WORK}/affine.json', 'w'))
