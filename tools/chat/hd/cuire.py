"""Relief et occlusion de la sculpture, cuits dans les cartes du chat (tête seulement). Usage : blender -b -P cuire.py (dans le dossier de travail, après ajuster.py)"""

import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from outils import mesh_of  # noqa: E402

SIZE = 1024
CAGE = 0.0035
FADE = 14
# yeux et truffe de la tête ajustée (m) : plis du poil des joues et du menton adoucis, relief gardé autour des yeux et de la bouche
EYE_X, EYE_Y, NOSE_Y = 0.0196, 0.2403, 0.2252
CHEEK, CHIN = 0.35, 0.3
bpy.ops.wm.read_factory_settings(use_empty=True)
z = np.load("cuire.npz")
F, T, uv, n, hold, RV, rt = [z[k] for k in ("F", "T", "uv", "n", "hold", "RV", "rt")]
# joue droite en miroir : la sculpture a un pli de mâchoire à gauche seulement
half = rt[RV[rt][:, :, 0].min(1) < 0]
side = np.minimum(RV, [0, np.inf, np.inf])
rt = np.concatenate([half, half[:, ::-1] + len(RV)])
RV = np.concatenate([side, side * [-1, 1, 1]])
B = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
keep = hold[T].max(1) > 0
Th = T[keep]
low = mesh_of("low", B(F), Th)
high = mesh_of("high", B(RV), rt)
for o in (low, high):
    for p in o.data.polygons:
        p.use_smooth = True
ul = low.data.uv_layers.new(name="uv")
li = np.array([l.vertex_index for l in low.data.loops])
c = uv[li].copy()
c[:, 1] = 1 - c[:, 1]
ul.data.foreach_set("uv", c.ravel())
mat = bpy.data.materials.new("m")
mat.use_nodes = True
low.data.materials.append(mat)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.render.threads_mode = "FIXED"
sc.render.threads = 4
sc.world = bpy.data.worlds.new("w")
sc.world.light_settings.distance = 0.018


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bake(kind, s):
    img = bpy.data.images.new(kind, SIZE, SIZE, alpha=False, float_buffer=True, is_data=True)
    nd = mat.node_tree.nodes.new("ShaderNodeTexImage")
    nd.image = img
    mat.node_tree.nodes.active = nd
    for o in (low, high):
        o.select_set(True)
    bpy.context.view_layer.objects.active = low
    sc.cycles.samples = s
    bpy.ops.object.bake(
        type=kind,
        normal_space="OBJECT",
        use_selected_to_active=True,
        cage_extrusion=CAGE,
        max_ray_distance=2 * CAGE,
        margin=0,
    )
    return np.array(img.pixels[:], np.float32).reshape(SIZE, SIZE, 4)[::-1, :, :3]


O = bake("NORMAL", 4) * 2 - 1
A = bake("AO", 48)[:, :, 0]
# rayons perdus (sculpture trop loin : sommet du crâne, tempes) : ni relief ni ombre, en fondu depuis le bord
hit = np.abs(np.linalg.norm(O, axis=2) - 1) < 0.2
O = np.stack([O[:, :, 0], O[:, :, 2], -O[:, :, 1]], 2)
# reperes tangents (dP/du, dP/dv), comme les derivees de three.js
e1 = F[Th[:, 1]] - F[Th[:, 0]]
e2 = F[Th[:, 2]] - F[Th[:, 0]]
d1 = uv[Th[:, 1]] - uv[Th[:, 0]]
d2 = uv[Th[:, 2]] - uv[Th[:, 0]]
det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
print("UV miroir", (det < 0).mean().round(3))
det = np.where(np.abs(det) < 1e-12, 1e-12, det)[:, None]
tu = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det
tv = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det
S = np.zeros((SIZE, SIZE, 2))
K = np.zeros((SIZE, SIZE))
cnt = np.zeros((SIZE, SIZE), int)
for i, t in enumerate(Th):
    q = uv[t] * SIZE - 0.5
    lo = np.maximum(0, np.floor(q.min(0)).astype(int))
    hi = np.minimum(SIZE - 1, np.ceil(q.max(0)).astype(int))
    ar = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
    if abs(ar) < 1e-9 or np.any(hi < lo):
        continue
    X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
    w0 = ((q[1, 0] - X) * (q[2, 1] - Y) - (q[2, 0] - X) * (q[1, 1] - Y)) / ar
    w1 = ((q[2, 0] - X) * (q[0, 1] - Y) - (q[0, 0] - X) * (q[2, 1] - Y)) / ar
    w = np.stack([w0, w1, 1 - w0 - w1], 2)
    ok = w.min(2) >= -0.02
    if not ok.any():
        continue
    y, x, w = Y[ok], X[ok], w[ok]
    nn = w @ n[t]
    nn /= np.linalg.norm(nn, axis=1)[:, None]
    o = O[y, x]
    g = hit[y, x]
    a = tu[i] - nn * (nn @ tu[i])[:, None]
    b = tv[i] - nn * (nn @ tv[i])[:, None]
    a /= np.linalg.norm(a, axis=1)[:, None]
    b /= np.linalg.norm(b, axis=1)[:, None]
    zc = np.maximum(0.25, (o * nn).sum(1))
    s = np.stack([(o * a).sum(1) / zc, (o * b).sum(1) / zc], 1)
    l = np.linalg.norm(s, axis=1)
    s *= np.minimum(1, 1.3 / np.maximum(l, 1e-6))[:, None]
    at = w @ F[t]
    side, up = np.abs(at[:, 0]) / EYE_X, (at[:, 1] - NOSE_Y) / EYE_X
    cheek = step(1.0, 1.6, side) * (1 - step(0.6, 1.2, up))
    s *= ((1 - (1 - CHEEK) * cheek) * (1 - (1 - CHIN) * step(-0.62, -0.85, up)))[:, None]
    y, x = y[g], x[g]
    S[y, x] = s[g]
    K[y, x] = (w @ hold[t])[g]
    cnt[y, x] += 1
ring = hit.astype(float)
for _ in range(FADE):
    p = np.pad(ring, 1, mode="edge")
    ring = np.minimum(ring, (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4)
K *= ring**2
A[~hit] = 1
print("texels", (cnt > 0).sum(), "superposes", (cnt > 3).sum(), "pente", np.abs(S[cnt > 0]).mean().round(3))
np.concatenate([S, K[:, :, None], A[:, :, None]], 2).astype("<f4").tofile("relief.f32")
