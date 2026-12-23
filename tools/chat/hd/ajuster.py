"""Ajuste la tête du chat du jeu sur la sculpture de référence : plaque mince par repères, glissement symétrique sur la
surface, raccord lissé au cou. Lit chat.json (lire.mjs) et reference.npz (reference.py) ; écrit ajuste.json et cuire.npz.
Usage : blender -b -P ajuster.py (dans le dossier de travail)"""

import json
import os
import sys

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from outils import edges_of, normals_of, relax, smooth, thin_plate, weld  # noqa: E402

# Taille de la tête de référence dans le chat du jeu (m par unité du modèle).
S = 0.0695
# reference (sans yeux ni moustaches), repere du chat
z = np.load("reference.npz")
big = np.bincount(z["comp"]).argmax()
rv = z["v"].astype(float)
rt = z["t"]
rt = rt[z["comp"][rt[:, 0]] == big]
d = json.load(open("chat.json"))
m = d["meshes"][0]
P = np.array(m["pos"]).reshape(-1, 3)
T = np.array(m["index"]).reshape(-1, 3)
J = [j["name"] for j in d["joints"]]
JH = np.array([j["head"] for j in d["joints"]])
ji = np.array(m["ji"]).reshape(-1, 4)
jw = np.array(m["jw"]).reshape(-1, 4)


def wof(names):
    s = np.isin(ji, [J.index(n) for n in names])
    return (jw * s).sum(1)


wh = wof(["head", "ear1L", "ear2L", "ear1R", "ear2R"])
we = wof(["ear1L", "ear2L", "ear1R", "ear2R"])
eyes = [np.array(e["pos"]).reshape(-1, 3) for e in d["meshes"][1:3]]
E = np.vstack(eyes)


def sphere(q):
    A = np.hstack([2 * q, np.ones((len(q), 1))])
    x = np.linalg.lstsq(A, (q * q).sum(1), rcond=None)[0]
    return x[:3], np.sqrt(x[3] + x[:3] @ x[:3])


cl, rl = sphere(E[E[:, 0] > 0])
cr, rr = sphere(E[E[:, 0] < 0])
RE = np.array([0.282, 0.112, 0.513])
RR = 0.1935
EM = np.array([0, (cl[1] + cr[1]) / 2 + 0.002, (cl[2] + cr[2]) / 2 - 0.0036])


def to_cat(r):
    r = np.atleast_2d(np.array(r, float)).copy()
    # joues : la fourrure du modele est longue, le chat du jeu a le poil ras
    ax = np.abs(r[:, 0])
    low = 1 - smooth(0.25, 0.6, r[:, 1])
    k = 0.5 + 0.5 * (1 - low) * 0.6
    ax = np.where(ax > 0.52, 0.52 + (ax - 0.52) * k, ax)
    # machoire : plus etroite vers le bas, sans la collerette
    j = smooth(-0.1, -0.75, r[:, 1]) * (1 - smooth(0.45, 0.75, r[:, 2]))
    ax = ax * (1 - 0.42 * j)
    r[:, 0] = np.sign(r[:, 0]) * ax
    r[:, 1] = np.where(r[:, 1] < -0.45, -0.45 + (r[:, 1] + 0.45) * 0.45, r[:, 1])
    # crane : bombe entre les oreilles (celui du modele est plat sous la fourrure)
    r[:, 1] += (
        0.15 * smooth(0.3, 0.7, r[:, 1]) * (1 - smooth(0, 0.72, np.abs(r[:, 0]))) * (1 - smooth(0.8, 1.05, r[:, 1]))
    )
    r[:, 1:] -= RE[1:]
    return r * S + EM


RV = to_cat(rv)
PAIRS = [
    ((0, 0.288, 0.234), (0, 0.70, 0.116)),
    ((0, 0.238, 0.2858), (0, 0.16, 0.788)),
    ((0, 0.265, 0.276), (0, 0.5, 0.704)),
    ((0, 0.2098, 0.2938), (0, -0.083, 1.05)),
    ((0, 0.199, 0.2905), (0, -0.25, 0.97)),
    ((0, 0.1885, 0.277), (0, -0.45, 0.80)),
    ((0, 0.1935, 0.255), (0, -0.6, 0.5)),
    ((0, 0.285, 0.213), (0, 0.70, -0.25)),
    ((0.0464, 0.3026, 0.2628), (0.72, 1.09, -0.14)),
    ((0.0432, 0.270, 0.257), (0.76, 0.38, 0.02)),
    ((0.038, 0.280, 0.2276), (0.60, 0.5, -0.40)),
    ((0.020, 0.290, 0.243), (0.364, 0.72, 0.02)),
    ((0.018, 0.205, 0.284), (0.25, -0.18, 0.93)),
    ((0.0265, 0.200, 0.270), (0.40, -0.30, 0.62)),
    ((0.049, 0.232, 0.243), (0.80, -0.05, 0.12)),
    ((0.040, 0.205, 0.247), (0.70, -0.42, 0.12)),
    ((0.025, 0.196, 0.25), (0.45, -0.62, 0.3)),
]


def near(v, xy, front=0):
    k = np.where(v[:, 2] > front)[0]
    return v[k[np.argmin(((v[k][:, :2] - xy) ** 2).sum(1))]]


# bord des yeux : coins, haut, bas
for g, r in (
    ((0.0138, 0.2402), (0.165, 0.12)),
    ((0.0326, 0.2386), (0.455, 0.19)),
    ((0.0235, 0.2462), (0.30, 0.275)),
    ((0.0225, 0.2305), (0.31, 0.055)),
):
    PAIRS.append((tuple(near(P[wh > 0.9], np.array(g), 0.25)), tuple(near(rv[np.unique(rt)], np.array(r), 0.4))))
a = []
b = []
for g, r in PAIRS:
    for s in (1, -1) if g[0] > 0.004 else (1,):
        a.append((g[0] * s, g[1], g[2]))
        b.append(to_cat((r[0] * s, r[1], r[2]))[0])
for g in ((0, 0.262, 0.18), (0, 0.175, 0.205), (0.05, 0.215, 0.19), (0.045, 0.25, 0.185), (0.045, 0.18, 0.2)):
    for s in (1, -1) if g[0] else (1,):
        a.append((g[0] * s, g[1], g[2]))
        b.append((g[0] * s, g[1], g[2]))
a = np.array(a)
b = np.array(b)
W = thin_plate(a, b)
f, back = weld(P)
q0 = P[f]
t = back[T]
t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
e = edges_of(t)
w = wh[f]
free = smooth(0.0, 0.9, w)
p = q0 + (W(q0) - q0) * free[:, None]
# surface de reference adoucie
re = edges_of(rt)
RS = relax(RV, re, 10)
top = smooth(0.258, 0.275, RS[:, 1])[:, None]  # (crane : meches du modele effacees)
RS = RS + (relax(RS, re, 120) - RS) * top
bvh = BVHTree.FromPolygons([tuple(v) for v in RS], [tuple(map(int, x)) for x in rt])
ear = relax(we[f][:, None], e, 2)[:, 0]
hold = (
    smooth(0.6, 0.98, w)
    * (1 - smooth(0.0, 0.35, ear))
    * smooth(0.222, 0.252, p[:, 2])
    * smooth(-0.75, -0.35, normals_of(p, t)[:, 1] + 2.2 * smooth(0.262, 0.285, p[:, 2]))
)


def near_s(p, n, maxd=0.02):
    out = p.copy()
    ok = np.zeros(len(p))
    for i in np.where(hold > 0)[0]:
        best = None
        for co, no, _, dd in bvh.find_nearest_range(Vector(p[i]), maxd):
            s = no.dot(Vector(n[i]))
            if s < 0.2:
                continue
            sc = dd * (1.6 - 0.6 * s)
            if best is None or sc < best[0]:
                best = (sc, co)
        if best:
            out[i] = best[1]
            ok[i] = 1
    return out, ok


mir = np.array([1, -1, -1.0])
for ps in (30, 20, 12, 8, 5, 3, 2, 2, 1):
    n = normals_of(p, t)
    q1, o1 = near_s(p, n)
    fl = np.array([-1, 1, 1.0])
    q2, o2 = near_s(p * fl, n * fl)
    q2 = q2 * fl
    o = np.minimum(o1, o2)
    dd = ((q1 + q2) / 2 - p) * o[:, None]
    r = relax(np.hstack([dd, o[:, None]]), e, ps)
    p = p + r[:, :3] / np.maximum(0.25, r[:, 3:]) * hold[:, None]
# raccord : le deplacement de la face et des oreilles s'eteint doucement sur la gorge et la nuque
nw = wof(["neck1", "neck2"])[f]
move = smooth(0.02, 0.5, np.minimum(1, w + nw)) * (1 - np.clip(hold + smooth(0.05, 0.4, ear), 0, 1))
dp = p - q0
for _ in range(260):
    dp = dp + (relax(dp, e, 1, 0.9) - dp) * move[:, None]
p = q0 + dp
F = p[back]
ec = to_cat([RE, RE * [-1, 1, 1]])
er = RR * S
# sortie pour le jeu : positions, normales, yeux
n1 = normals_of(p, t)[back]
pn = []
for i, e0 in enumerate(eyes):
    q = e0.copy()
    for s, c0, r0 in ((1, cl, rl), (-1, cr, rr)):
        k = (q[:, 0] > 0) == (s > 0)
        c1 = np.array([s * ec[0][0], ec[0][1], ec[0][2]])
        q[k] = (q[k] - c0) * (er / (r0)) + c1
    pn.append(q.round(6).ravel().tolist())
bones = {}
for nm in ("ear1L", "ear2L", "ear1R", "ear2R"):
    bones[nm] = W(JH[[J.index(nm)]])[0].round(5).tolist()
for i, nm in enumerate(("eyeL", "eyeR")):
    bones[nm] = ec[i].round(5).tolist()
json.dump(
    dict(
        bones=bones,
        pos=F.round(6).ravel().tolist(),
        nor=n1.round(4).ravel().tolist(),
        free=np.maximum(free, np.minimum(1, np.abs(p - q0).max(1) / 2e-4))[back].round(3).tolist(),
        eyes=pn,
    ),
    open("ajuste.json", "w"),
)
np.savez(
    "cuire.npz", F=F, T=T, uv=np.array(m["uv"]).reshape(-1, 2), n=n1, hold=hold[back], ear=ear[back], RV=RV, rt=rt, w=wh
)
