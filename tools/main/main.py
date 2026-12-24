# La main des soins (public/models/hand.glb), tirée d'un personnage de la Microsoft Rocketbox Avatar Library (MIT).
#   blender -b --python main.py -- <Female_Adult_12.fbx> <sortie.json>
# Garde la peau de la main droite, la met dans le repère du jeu (origine au milieu de la paume, doigts vers +x, paume
# vers +y, pouce vers +z ; 13,5 cm du poignet au bout du majeur), tend les doigts à plat, lisse, et prolonge le poignet
# par un avant-bras nu. pack.mjs en fait le GLB.
import bpy, json, sys
import numpy as np
from mathutils import Vector

fbx, out = sys.argv[sys.argv.index('--') + 1:][:2]
LENGTH = 0.135          # du poignet au bout du majeur (m)
WRIST_X = -0.046        # le poignet, dans le repère du jeu
SKIN_V = 0.72           # la peau de la main est en haut de la planche de textures (v)
CROP = (0.0, 352 / 2048, 1 - 496 / 2048, 1.0)   # la main dans la planche (u0, u1, v0, v1)
HAND_U = 352 / 512      # sa part de la nouvelle texture ; le reste : l'avant-bras
HAND_V = 496 / 512
ARM_AT = [0.004, 0.009, 0.016, 0.026, 0.04, 0.06, 0.09, 0.13, 0.18, 0.24]  # l'avant-bras nu : ses rangs (m depuis le bord)
ARM_BLEND = 0.034       # il rejoint sa forme en ellipse sur cette longueur
WRIST_R, ELBOW_R = (0.0188, 0.0146), (0.0262, 0.0222)   # ses rayons (largeur, épaisseur)
JOIN_PASSES, JOIN_WIDTH = 8, 0.012
THICKER = 0.09          # des doigts un peu plus ronds que ceux d'une adulte
TIP_FROM, TIP_ROUND, TIP_LONG = 0.34, 2.5, 0.97   # le bout des doigts : où il commence, sa rondeur, sa longueur
FINGERS = {'index': 1, 'middle': 2, 'ring': 3, 'pinky': 4}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH')
W = body.matrix_world
names = {g.index: g.name for g in body.vertex_groups}
joint = {b.name: np.array(arm.matrix_world @ b.head_local) for b in arm.data.bones}
axes = {b.name: np.array((arm.matrix_world.to_3x3() @ b.matrix_local.to_3x3()).normalized()) for b in arm.data.bones}
R = lambda n: joint[f'Bip01 R {n}']
unit = lambda v: v / np.linalg.norm(v)

# ---- le repère du jeu
wrist, knuckle = R('Hand'), R('Finger2')
X = unit(knuckle - wrist)
Z = R('Finger1') - R('Finger4')
Z = unit(Z - X * Z.dot(X))
Y = np.cross(Z, X)
F = np.stack([X, Y, Z])

# ---- les faces de peau de la main droite
uvs = body.data.uv_layers[0].data
kinds = ['Hand', *(f'Finger{f}{p}' for f in range(5) for p in ('', '1', '2'))]
kindOf = {f'Bip01 R {k}': i for i, k in enumerate(kinds)}
def handShare(i):
    return sum(g.weight for g in body.data.vertices[i].groups if names[g.group] in kindOf or 'R Forearm' in names[g.group])
faces = [p for p in body.data.polygons if body.data.materials[p.material_index].name == 'f012_body'
         and all(uvs[l].uv.y > SKIN_V for l in p.loop_indices) and min(handShare(v) for v in p.vertices) > 0.5]
used = sorted({v for p in faces for v in p.vertices})
index = {v: i for i, v in enumerate(used)}
P = np.array([W @ body.data.vertices[v].co for v in used])
P = (P - wrist) @ F.T
S = LENGTH / P[:, 0].max()
P = P * S + [WRIST_X, 0, 0]
J = {k: ((R(k) - wrist) @ F.T) * S + [WRIST_X, 0, 0] for k in kinds}
weights = np.zeros((len(used), len(kinds)))
for v, i in index.items():
    for g in body.data.vertices[v].groups:
        k = kindOf.get(names[g.group], 0 if 'R Forearm' in names[g.group] else None)
        if k is not None: weights[i, k] += g.weight
weights /= weights.sum(1, keepdims=True)
print('peau :', len(used), 'sommets', len(faces), 'faces, échelle', S)

# ---- le sens de flexion des doigts : le même axe d'os pour le pouce
def flexAxis(bone):
    return (axes[f'Bip01 R {bone}'].T @ F.T)  # (lignes : axes de l'os dans le repère du jeu)
best = max(range(3), key=lambda k: abs(sum(flexAxis(f'Finger{f}1')[k][2] for f in range(1, 5))))
sign = np.sign(sum(flexAxis(f'Finger{f}1')[best][2] for f in range(1, 5)))
thumbFlex = [flexAxis(b)[best] * sign for b in ('Finger0', 'Finger01', 'Finger02')]
print('axe de flexion', best, sign, 'pouce', [np.round(t, 2).tolist() for t in thumbFlex])

# ---- doigts tendus à plat : chaque phalange tourne vers la direction du doigt dans le plan de la main
def turn(a, b):
    a, b = unit(a), unit(b)
    v, c = np.cross(a, b), a.dot(b)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
bones = {'hand': dict(at=np.zeros(3), basis=np.eye(3), parent=None)}
move = {0: (np.eye(3), np.zeros(3), np.zeros(3))}  # os -> (rotation, joint d'avant, joint d'après)
for name, f in FINGERS.items():
    ks = [f'Finger{f}', f'Finger{f}1', f'Finger{f}2']
    mine = P[weights[:, kindOf[f'Bip01 R {ks[2]}']] > 0.6]
    tip = mine[np.argmax((mine - J[ks[2]]) @ unit(J[ks[2]] - J[ks[1]]))]
    pts = [*(J[k] for k in ks), tip]
    along = pts[2] - pts[0]
    h = unit(np.array([along[0], 0, along[2]]))
    at = pts[0].copy()
    parent = 'hand'
    for n, k in enumerate(ks):
        seg = pts[n + 1] - pts[n]
        move[kindOf[f'Bip01 R {k}']] = (turn(seg, h), pts[n], at.copy())
        bones[f'{name}{n + 1}'] = dict(at=at.copy(), basis=np.stack([h, [0, 1, 0], np.cross(h, [0, 1, 0])], 1), parent=parent, length=float(np.linalg.norm(seg)))
        parent = f'{name}{n + 1}'
        at = at + h * np.linalg.norm(seg)
parent = 'hand'
mine = P[weights[:, kindOf['Bip01 R Finger02']] > 0.6]
tip = mine[np.argmax((mine - J['Finger02']) @ unit(J['Finger02'] - J['Finger01']))]
pts = [J['Finger0'], J['Finger01'], J['Finger02'], tip]
for n, k in enumerate(['Finger0', 'Finger01', 'Finger02']):
    x = unit(pts[n + 1] - pts[n])
    z = thumbFlex[n] - x * thumbFlex[n].dot(x)
    z = unit(z)
    move[kindOf[f'Bip01 R {k}']] = (np.eye(3), pts[n], pts[n])
    bones[f'thumb{n + 1}'] = dict(at=pts[n], basis=np.stack([x, np.cross(z, x), z], 1), parent=parent, length=float(np.linalg.norm(pts[n + 1] - pts[n])))
    parent = f'thumb{n + 1}'
flat = np.zeros_like(P)
for k, (rot, a, b) in move.items():
    flat += weights[:, k:k + 1] * ((P - a) @ rot.T + b)
P = flat

# ---- lissage (Catmull-Clark, un niveau), dans Blender : les poids et les UV suivent
me = bpy.data.meshes.new('main')
me.from_pydata([Vector(p) for p in P], [], [[index[v] for v in p.vertices] for p in faces])
ob = bpy.data.objects.new('main', me)
bpy.context.scene.collection.objects.link(ob)
layer = me.uv_layers.new()
at = 0
for p in faces:
    for l in p.loop_indices:
        layer.data[at].uv = uvs[l].uv
        at += 1
for k in range(len(kinds)):
    g = ob.vertex_groups.new(name=str(k))
    for i in np.nonzero(weights[:, k] > 1e-4)[0]: g.add([int(i)], float(weights[i, k]), 'REPLACE')
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.00002)
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.mesh.tris_convert_to_quads(face_threshold=1.0, shape_threshold=1.0, uvs=True)
bpy.ops.object.mode_set(mode='OBJECT')
sub = ob.modifiers.new('lisse', 'SUBSURF')
sub.levels = 1
sub.uv_smooth = 'PRESERVE_BOUNDARIES'
bpy.ops.object.modifier_apply(modifier='lisse')
tri = ob.modifiers.new('tri', 'TRIANGULATE')
bpy.ops.object.modifier_apply(modifier='tri')
me = ob.data
print('lissée :', len(me.vertices), 'sommets', len(me.polygons), 'triangles')

# ---- les doigts : un peu plus ronds, et le bout arrondi (lissé, il finissait en griffe)
V = np.array([v.co for v in me.vertices])
WEIGHTS = np.zeros((len(V), len(kinds)))
for v in me.vertices:
    for g in v.groups: WEIGHTS[v.index, g.group] = g.weight
WEIGHTS /= np.maximum(1e-9, WEIGHTS.sum(1, keepdims=True))
BONES = ['hand', 'forearm', *(f'{n}{k}' for n in ('thumb', *FINGERS) for k in (1, 2, 3))]
slot = {0: 0}
for f, n in enumerate(('thumb', *FINGERS)):
    for k in range(3): slot[1 + f * 3 + k] = BONES.index(f'{n}{k + 1}')
push = np.zeros_like(V)
for k, s in slot.items():
    if k == 0: continue
    b = bones[BONES[s]]
    rel = V - b['at']
    x = b['basis'][:, 0]
    push += WEIGHTS[:, k:k + 1] * (rel - np.outer(rel @ x, x)) * THICKER
V = V + push
for f, n in enumerate(('thumb', *FINGERS)):
    k = 3 + f * 3
    b = bones[f'{n}3']
    local = (V - b['at']) @ b['basis']
    mine = WEIGHTS[:, k] > 0.6
    t0 = b['length'] * TIP_FROM
    ring = local[mine & (abs(local[:, 0] - t0) < b['length'] * 0.12)]
    mid = (ring[:, 1:].max(0) + ring[:, 1:].min(0)) / 2
    half = (ring[:, 1:].max(0) - ring[:, 1:].min(0)) / 2
    end = local[mine, 0].max()
    tip = mine & (local[:, 0] > t0)
    q = local[tip]
    along = (q[:, 0] - t0) / (end - t0)
    side = (q[:, 1:] - mid) / half
    r = np.linalg.norm(side, axis=1)
    phi = np.arctan2(along, r)
    e = 2 / TIP_ROUND
    out_r, out_a = np.cos(phi) ** e, np.sin(phi) ** e
    q[:, 0] = t0 + out_a * (b['length'] * TIP_LONG - t0)
    q[:, 1:] = mid + half * side / np.maximum(r, 1e-6)[:, None] * out_r[:, None]
    local[tip] = q
    V[tip] = local[tip] @ b['basis'].T + b['at']
    print(n, 'bout : rayons', np.round(half, 4), 'longueur', round(float(end), 4), '->', round(b['length'] * TIP_LONG, 4))

# ---- le bord du poignet, puis l'avant-bras, soudé à la main
corner = me.uv_layers[0].data
faces3 = [list(p.vertices) for p in me.polygons]
u0, u1, v0, v1 = CROP
uvOf = lambda c: ((c.x - u0) / (u1 - u0) * HAND_U, (1 - (c.y - v0) / (v1 - v0)) * HAND_V)
coords3 = [[uvOf(corner[l].uv) for l in p.loop_indices] for p in me.polygons]
count = {}
for vs in faces3:
    for a, b in zip(vs, vs[1:] + vs[:1]): count.setdefault((min(a, b), max(a, b)), []).append((a, b))
border = {e[0][0]: e[0][1] for e in count.values() if len(e) == 1}
a = next(iter(border))
loop = []
while a not in loop:
    loop.append(a)
    a = border[a]
assert len(loop) == len(border), 'un seul bord : le poignet'
rim = V[loop]
mid = rim.mean(0)
angle = np.arctan2(rim[:, 1] - mid[1], rim[:, 2] - mid[2])
order = np.argsort(angle)
ring, angle = [loop[i] for i in order], angle[order]
m = len(ring)
smooth = lambda k: k * k * (3 - 2 * k)
rows = [ring]
extra = []
for r, away in enumerate(ARM_AT):
    x = mid[0] - away
    k = min(1, away / ARM_AT[-1])
    size = np.array(WRIST_R) + (np.array(ELBOW_R) - WRIST_R) * smooth(k)
    s = smooth(min(1, away / ARM_BLEND))
    row = []
    for j in range(m):
        base = V[ring[j]]
        c, sn = np.cos(angle[j]), np.sin(angle[j])
        target = np.array([x, np.sign(sn) * abs(sn) ** 0.89 * size[1] - 0.0006, np.sign(c) * abs(c) ** 0.89 * size[0] + 0.0015])
        p = base * (1 - s) + target * s
        p[0] = base[0] + (x - base[0]) * min(1, (r + 1) / 3)
        row.append(len(V) + len(extra))
        extra.append(p)
    rows.append(row)
V = np.concatenate([V, np.array(extra)])
strip = [HAND_U + 0.03, 1 - 0.03]
def armUv(r, j):
    t = (angle[j % m] + np.pi) / (2 * np.pi) + (1 if j == m else 0)
    return (strip[0] + (1 - abs((t * 2) % 2 - 1)) * (strip[1] - strip[0]), 0.03 + 0.9 * r / len(ARM_AT))
arms = []
for r in range(len(ARM_AT)):
    for j in range(m):
        a, b, c, d = rows[r][j], rows[r][(j + 1) % m], rows[r + 1][j], rows[r + 1][(j + 1) % m]
        ta, tb, tc, td = armUv(r, j), armUv(r, j + 1), armUv(r + 1, j), armUv(r + 1, j + 1)
        arms += [([a, b, c], [ta, tb, tc]), ([b, d, c], [tb, td, tc])]
normal = lambda t: np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]])
flip = sum(normal(t) @ (V[t].mean(0) - [V[t].mean(0)[0], mid[1], mid[2]]) for t, _ in arms) < 0
for t, c in arms:
    faces3.append(t[::-1] if flip else t)
    coords3.append(c[::-1] if flip else c)

# (le raccord : quelques passes de lissage autour du bord)
near = {}
for t in faces3:
    for a, b in zip(t, t[1:] + t[:1]):
        near.setdefault(a, set()).add(b)
        near.setdefault(b, set()).add(a)
last = set(rows[-1])
for _ in range(JOIN_PASSES):
    moved = V.copy()
    for i, others in near.items():
        w = np.exp(-(((V[i][0] - mid[0]) / JOIN_WIDTH) ** 2))
        if w > 0.02 and i not in last: moved[i] = V[i] + 0.5 * w * (V[list(others)].mean(0) - V[i])
    V = moved
N = np.zeros_like(V)
for t in faces3:
    n = normal(t)
    for i in t: N[i] += n
N /= np.maximum(1e-12, np.linalg.norm(N, axis=1, keepdims=True))

# ---- les poids : l'avant-bras tourne autour du poignet
bend = lambda x: float(smooth(np.clip((WRIST_X + 0.016 - x) / 0.034, 0, 1)))
def rowOf(i):
    row = np.zeros(len(BONES))
    if i < len(WEIGHTS):
        for k, s in slot.items(): row[s] += WEIGHTS[i, k]
    else: row[0] = 1
    b = bend(V[i][0])
    row *= 1 - b
    row[1] += b
    return row
positions, normals, coords, skin, triangles = [], [], [], [], []
seen = {}
for t, c in zip(faces3, coords3):
    out3 = []
    for i, w in zip(t, c):
        key = (i, round(w[0], 5), round(w[1], 5))
        if key not in seen:
            seen[key] = len(positions)
            positions.append(V[i])
            normals.append(N[i])
            coords.append(w)
            skin.append(rowOf(i))
        out3.append(seen[key])
    triangles.append(out3)
bones['forearm'] = dict(at=np.array([WRIST_X, 0, 0.0015]), basis=np.eye(3), parent='hand')
print('total :', len(positions), 'sommets', len(triangles), 'triangles ; bord', m, 'sommets')
data = dict(
    positions=np.round(np.array(positions), 6).tolist(), normals=np.round(np.array(normals), 4).tolist(), uvs=np.round(np.array(coords), 5).tolist(),
    weights=np.round(np.array(skin), 4).tolist(), triangles=triangles, names=BONES,
    bones={k: dict(at=np.round(b['at'], 6).tolist(), basis=np.round(b['basis'], 6).tolist(), parent=b['parent']) for k, b in bones.items()},
)
json.dump(data, open(out, 'w'))
