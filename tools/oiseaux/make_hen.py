# Exporte une poule ou un coq de la Microsoft Rocketbox Avatar Library (MIT : Bird_Chicken_Brown_01,
# Bird_Chicken_White_01, Bird_Rooster_Brown_01) en GLB brut pour le jeu (tools/oiseaux/LISEZMOI.md) : scène nettoyée,
# os renommés, une matière (couleur + normales), taille réelle, et les clips du jeu, que la source n'a pas, calculés
# ici image par image : idle, look, walk, peck_begin, peck1, peck2, peck3, peck_end, eat (poule) ou crow (coq).
# Pattes : cinématique inverse (hanche, genou, cheville ; le tarse garde son orientation, les doigts posés ne glissent
# pas) ; bec : la becquée descend jusqu'au sol (hauteur du bout du bec cherchée par dichotomie sur la courbure du cou).
# Usage : blender -b --factory-startup --disable-autoexec --python make_hen.py -- \
#           <source.fbx> <couleur.png> <normales.png> <sortie.glb> <hen|rooster>
# Repère : la source importée regarde vers -Y, haut +Z ; le GLB exporté regarde vers +Z (three.js).
import bpy, sys, math
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, color_png, normal_png, out, kind = argv[:5]
FPS = 30
# Hauteur debout (crête comprise), en mètres : une poule pondeuse, un coq.
HEIGHT = {'hen': 0.46, 'rooster': 0.6}[kind]

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.fbx(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for o in list(bpy.data.objects):
    if o != arm and not (o.type == 'MESH' and o.parent == arm):
        bpy.data.objects.remove(o, do_unlink=True)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']

# ---- transformations appliquées : repère de l'armature = repère du monde (Z en haut, avant -Y) ---------------------
for o in bpy.data.objects:
    o.select_set(o in [arm, *meshes])
bpy.context.view_layer.objects.active = arm
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
zs = [(m.matrix_world @ v.co).z for m in meshes for v in m.data.vertices]
GROUND = min(zs)
REST_H = max(zs) - GROUND

# ---- os : « chicken L Thigh » -> « thighL » -----------------------------------------------------------------------
NAMES = {
    'Pelvis': 'pelvis', 'Spine': 'spine', 'Neck': 'neck', 'Neck1': 'neck1', 'Neck2': 'neck2', 'Head': 'head',
    'Mouth': 'beak', 'Helper': 'helper', 'Tail': 'tail', 'Clavicle': 'clav', 'UpperArm': 'arm', 'Forearm': 'forearm',
    'Hand': 'hand', 'Finger0': 'finger', 'Thigh': 'thigh', 'Calf': 'calf', 'Foot': 'foot', 'Toe0': 'toeA', 'Toe1': 'toeB',
}
for b in list(arm.data.bones):
    parts = b.name.split(' ')[1:]
    side = parts.pop(0) if parts[0] in ('L', 'R') else ''
    b.name = NAMES[' '.join(parts)] + side
arm.name = f'{kind}_rig'

# ---- matière : couleur et normales de Rocketbox -------------------------------------------------------------------
mat = bpy.data.materials.new(f'{kind}_feathers')
mat.use_nodes = True
nt = mat.node_tree
bsdf = nt.nodes.get('Principled BSDF')
bsdf.inputs['Roughness'].default_value = 0.9
bsdf.inputs['Metallic'].default_value = 0.0
tc = nt.nodes.new('ShaderNodeTexImage')
tc.image = bpy.data.images.load(color_png)
nt.links.new(tc.outputs['Color'], bsdf.inputs['Base Color'])
tn = nt.nodes.new('ShaderNodeTexImage')
tn.image = bpy.data.images.load(normal_png)
tn.image.colorspace_settings.name = 'Non-Color'
nm = nt.nodes.new('ShaderNodeNormalMap')
nm.inputs['Strength'].default_value = 0.8
nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
for o in meshes:
    o.name = kind
    o.data.materials.clear()
    o.data.materials.append(mat)

# ---- repos ----------------------------------------------------------------------------------------------------------
BONES = arm.data.bones
REST = {b.name: b.matrix_local.copy() for b in BONES}
HEAD = {b.name: b.head_local.copy() for b in BONES}
PARENT = {b.name: (b.parent.name if b.parent else None) for b in BONES}
ORDER = [b.name for b in BONES]  # (parents avant enfants)
ORDER.sort(key=lambda n: len(BONES[n].parent_recursive))

# Bout du bec : le sommet le plus en avant parmi ceux que portent la tête et le bec.
def tip_of():
    m = meshes[0]
    groups = {g.index: g.name for g in m.vertex_groups}
    best = None
    for v in m.data.vertices:
        w = sum(g.weight for g in v.groups if groups.get(g.group) in ('head', 'beak', 'helper'))
        if w > 0.5 and (best is None or v.co.y < best.y):
            best = v.co.copy()
    return best
TIP = tip_of()


def rot(axis, a):
    return Matrix.Rotation(a, 3, axis)


def frame(v, m):
    x = v.normalized()
    y = (m - x * m.dot(x)).normalized()
    z = x.cross(y)
    return Matrix((x, y, z)).transposed()


def rigid(R, head_rest, head_new):
    return Matrix.Translation(head_new) @ R.to_4x4() @ Matrix.Translation(-head_rest)


# Jambes : hanche H, genou K, cheville A, articulation des doigts T (têtes des os).
LEG = {}
for s in 'LR':
    H, K, A, T = HEAD['thigh' + s], HEAD['calf' + s], HEAD['foot' + s], HEAD['toeA' + s]
    mr = (K - H).cross(A - K).normalized()
    d = (A - H).normalized()
    flip = ((mr.cross(d)).dot(K - H) < 0)
    LEG[s] = dict(H=H, K=K, A=A, T=T, L1=(K - H).length, L2=(A - K).length, m=mr, flip=flip)
# Sens de flexion des doigts : celui qui baisse leur bout.
_probe = HEAD['toeAL'] + Vector((0, -0.05, 0))
CURL_SIGN = 1 if (rot(LEG['L']['m'], 0.5) @ (_probe - HEAD['toeAL'])).z < 0 else -1


def leg_ik(s, Pbody, Rbody, toe, curl):
    """Rotations absolues des os de la jambe s pour poser l'articulation des doigts en toe (tarse d'orientation fixe)."""
    L = LEG[s]
    Hn = Pbody @ L['H']
    An = toe + (L['A'] - L['T'])
    d = An - Hn
    dist = d.length
    reach = 0.985 * (L['L1'] + L['L2'])
    if dist > reach:  # (trop loin : la jambe est tendue au plus, le pied suit)
        An = Hn + d.normalized() * reach
        d = An - Hn
        dist = reach
    dh = d.normalized()
    m = Rbody @ L['m']
    m = (m - dh * m.dot(dh)).normalized()
    bdir = m.cross(dh) if not L['flip'] else dh.cross(m)
    a = (L['L1'] ** 2 - L['L2'] ** 2 + dist ** 2) / (2 * dist)
    hgt = math.sqrt(max(0.0, L['L1'] ** 2 - a * a))
    Kn = Hn + dh * a + bdir * hgt
    Tn = An + (L['T'] - L['A'])
    out = {}
    out['thigh' + s] = (frame(Kn - Hn, m) @ frame(L['K'] - L['H'], L['m']).transposed(), Hn)
    out['calf' + s] = (frame(An - Kn, m) @ frame(L['A'] - L['K'], L['m']).transposed(), Kn)
    Rf = frame(Tn - An, m) @ frame(L['T'] - L['A'], L['m']).transposed()
    out['foot' + s] = (Rf, An)
    Rt = Rf @ rot(L['m'], CURL_SIGN * curl)
    out['toeA' + s] = (Rt, Tn)
    out['toeB' + s] = (Rt, Tn)
    return out


DEFAULT = dict(pitch=0.0, roll=0.0, yaw=0.0, lift=0.0, sway=0.0, s=0.0, ext=0.0, nyaw=0.0, hpitch=0.0, hyaw=0.0,
               hroll=0.0, beak=0.0, tail=0.0, wag=0.0, wing=0.0, fL=(0.0, 0.0, 0.0, 0.0), fR=(0.0, 0.0, 0.0, 0.0))


def evaluate(p):
    """p : paramètres d'une pose -> matrices de déformation P (repère de l'armature) de chaque os."""
    R, P = {}, {}
    Rb = rot('Z', p['yaw']) @ rot('Y', p['roll']) @ rot('X', p['pitch'])
    for n in ORDER:
        par = PARENT[n]
        if par is None:
            R[n] = Rb
            P[n] = rigid(Rb, HEAD[n], HEAD[n] + Vector((p['sway'], 0, p['lift'])))
            continue
        base = n.rstrip('LR') if n[-1] in 'LR' and n not in ('neck1', 'neck2') else n
        side = 1 if n.endswith('L') else -1
        if base in ('thigh', 'calf', 'foot', 'toeA', 'toeB'):
            continue  # (jambes : cinématique inverse plus bas)
        if base == 'spine':
            D = Matrix.Identity(3)
        elif base == 'tail':
            D = rot('Z', p['wag']) @ rot('X', p['tail'])
        elif base == 'neck':
            D = rot('Z', p['nyaw'] * 0.2) @ rot('X', p['s'] * 0.5 + p['ext'] * 0.5)
        elif base == 'neck1':
            D = rot('Z', p['nyaw'] * 0.3) @ rot('X', p['s'] * 0.3 - p['ext'] * 0.6)
        elif base == 'neck2':
            D = rot('Z', p['nyaw'] * 0.3) @ rot('X', p['s'] * 0.12 - p['ext'] * 0.4)
        elif base == 'head':
            D = rot('Z', p['nyaw'] * 0.2 + p['hyaw']) @ rot('Y', p['hroll']) @ rot('X', p['s'] * 0.18 + p['hpitch'] + p['ext'] * 0.5)
        elif base == 'beak':
            D = rot('X', p['beak'])
        elif base == 'clav':
            # (les ailes sont portées par le premier os du cou : elles suivent le corps, pas le cou)
            R[n] = R['spine'] @ rot('Y', -side * p['wing'])
            P[n] = rigid(R[n], HEAD[n], P[par] @ HEAD[n])
            continue
        else:
            D = Matrix.Identity(3)
        R[n] = R[par] @ D
        P[n] = rigid(R[n], HEAD[n], P[par] @ HEAD[n])
    for s in 'LR':
        dy, dz, curl, dx = p['f' + s]
        toe = LEG[s]['T'] + Vector((dx, dy, dz))
        for n, (Rn, hn) in leg_ik(s, P['spine'], R['spine'], toe, curl).items():
            R[n] = Rn
            P[n] = rigid(Rn, HEAD[n], hn)
    return P


def tip_z(p):
    return (evaluate(p)['head'] @ TIP).z


def solve_beak(p, h):
    """Courbure du cou (p['s']) qui met le bout du bec à la hauteur h."""
    lo, hi = -0.6, 3.0
    for _ in range(30):
        mid = (lo + hi) / 2
        q = dict(p, s=mid)
        if tip_z(q) > h:
            lo = mid
        else:
            hi = mid
    return dict(p, s=(lo + hi) / 2)


def head_y(p):
    return (evaluate(p)['head'] @ HEAD['head']).y


def solve_head(p, dy):
    """Extension du cou (p['ext']) qui avance (dy < 0) ou recule la tête de dy le long du corps."""
    want = head_y(dict(p, ext=0.0)) + dy
    lo, hi = -0.8, 0.8
    up = head_y(dict(p, ext=hi)) > head_y(dict(p, ext=lo))
    for _ in range(25):
        mid = (lo + hi) / 2
        if (head_y(dict(p, ext=mid)) > want) == up:
            hi = mid
        else:
            lo = mid
    return dict(p, ext=(lo + hi) / 2)


def ease(t):
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    if isinstance(a, tuple):
        return tuple(mix(x, y, t) for x, y in zip(a, b))
    return a + (b - a) * t


def keyed(keys, t):
    """Pose à l'instant t entre des clés (t, paramètres partiels), fondu doux."""
    full = []
    cur = dict(DEFAULT)
    for kt, kp in keys:
        cur = dict(cur, **kp)
        full.append((kt, cur))
    if t <= full[0][0]:
        return dict(full[0][1])
    for (t0, a), (t1, b) in zip(full, full[1:]):
        if t <= t1:
            u = ease((t - t0) / max(1e-6, t1 - t0))
            return {k: mix(a[k], b[k], u) for k in a}
    return dict(full[-1][1])


# ---- clips ----------------------------------------------------------------------------------------------------------
SIZE = REST_H / 0.41  # (réglages pensés pour la poule de 0,41 m d'origine)
LOW = dict(pitch=0.5, lift=-0.012 * SIZE, tail=0.15, wing=0.03)
LOW_H = 0.05 * SIZE
CLIPS = {}


def clip(name, dur, fn):
    CLIPS[name] = (dur, fn)


def poses(keys, beak_h=None):
    """Clip à clés ; beak_h(t) : hauteur voulue du bout du bec (None : courbure du cou des clés)."""
    def fn(t):
        p = keyed(keys, t)
        h = beak_h(t) if beak_h else None
        return solve_beak(p, h) if h is not None else p
    return fn


BASE = dict(DEFAULT)
clip('idle', 3.0, poses([
    (0.0, {}), (0.9, {}), (1.02, dict(hyaw=0.22, hpitch=-0.06, nyaw=0.08)), (1.8, dict(hyaw=0.22, hpitch=-0.06, nyaw=0.08, lift=-0.001)),
    (1.92, dict(hyaw=-0.12, hpitch=0.04, nyaw=-0.04, tail=0.06)), (2.6, dict(hyaw=-0.12, hpitch=0.04, nyaw=-0.04, tail=0.06)),
    (3.0, dict(hyaw=0.0, hpitch=0.0, nyaw=0.0, tail=0.0, lift=0.0)),
]))
clip('look', 4.0, poses([
    (0.0, {}), (0.2, dict(hyaw=0.75, hroll=0.3, nyaw=0.35)), (1.3, {}), (1.45, dict(hyaw=-0.7, hroll=-0.32, nyaw=-0.35)),
    (2.5, {}), (2.65, dict(hyaw=0.15, hroll=0.1, nyaw=0.05, hpitch=-0.35, s=-0.15)), (3.6, {}),
    (4.0, dict(hyaw=0.0, hroll=0.0, nyaw=0.0, hpitch=0.0, s=0.0)),
]))


def low_height(t, t0, t1, a, b):
    if t <= t0:
        return a
    if t >= t1:
        return b
    return mix(a, b, ease((t - t0) / (t1 - t0)))


# Début et fin de la becquée : le corps bascule, le bec descend à 5 cm du sol.
def stand_tip():
    return tip_z(BASE)


clip('peck_begin', 0.5, poses([(0.0, {}), (0.5, LOW)], beak_h=lambda t: low_height(t, 0.0, 0.5, stand_tip(), LOW_H)))
clip('peck_end', 0.55, poses([(0.0, LOW), (0.55, {k: DEFAULT[k] for k in LOW})], beak_h=lambda t: low_height(t, 0.0, 0.55, LOW_H, stand_tip())))


def peck_heights(times):
    """Becquées : (début, contact) : le bec descend vite au sol, s'y arrête, remonte."""
    def h(t):
        for t0, t1 in times:
            if t0 <= t <= t1 + 0.22:
                if t <= t1:
                    return low_height(t, t0, t1, LOW_H, 0.004 * SIZE)
                if t <= t1 + 0.06:
                    return 0.004 * SIZE
                return low_height(t, t1 + 0.06, t1 + 0.22, 0.004 * SIZE, LOW_H)
        return LOW_H
    return h


clip('peck1', 0.42, poses([(0.0, LOW), (0.42, LOW)], beak_h=peck_heights([(0.04, 0.14)])))
clip('peck2', 0.46, poses([(0.0, LOW), (0.12, dict(nyaw=0.28, hroll=0.15)), (0.3, {}), (0.46, dict(nyaw=0.0, hroll=0.0))],
                          beak_h=peck_heights([(0.06, 0.16)])))
clip('peck3', 0.7, poses([(0.0, LOW), (0.1, dict(nyaw=-0.25, hroll=-0.12)), (0.55, {}), (0.7, dict(nyaw=0.0, hroll=0.0))],
                         beak_h=peck_heights([(0.04, 0.13), (0.33, 0.42)])))
if kind == 'hen':
    clip('eat', 2.4, poses([(0.0, {}), (0.4, LOW), (2.0, {}), (2.4, {k: DEFAULT[k] for k in LOW})],
                           beak_h=lambda t: low_height(t, 0, 0.4, stand_tip(), LOW_H) if t < 0.4 else (
                               low_height(t, 2.0, 2.4, LOW_H, stand_tip()) if t > 2.0 else
                               peck_heights([(0.45, 0.55), (0.85, 0.95), (1.25, 1.35), (1.62, 1.72)])(t))))
else:
    W = dict(beak=0.0)
    clip('crow', 2.8, poses([
        (0.0, {}), (0.45, dict(pitch=0.12, s=0.35, lift=-0.012 * SIZE, wing=0.05)),
        (0.85, dict(pitch=-0.18, s=-0.1, hpitch=-0.6, ext=0.2, beak=0.38, wing=0.3, tail=0.18, lift=0.006 * SIZE)),
        (1.2, dict(beak=0.3, wing=0.22)), (1.55, dict(beak=0.4, wing=0.28)), (1.9, dict(beak=0.32, wing=0.2)),
        (2.15, dict(beak=0.0, wing=0.05, hpitch=-0.25)),
        (2.8, dict(pitch=0.0, s=0.0, hpitch=0.0, ext=0.0, beak=0.0, wing=0.0, tail=0.0, lift=0.0)),
    ]))

# Marche sur place : chaque pied recule à vitesse constante pendant l'appui (DUTY du cycle), revient en l'air ; la tête
# reste immobile dans le monde pendant 3/4 de chaque pas puis se projette en avant (le hochement des poules).
CYCLE = 0.8 if kind == 'hen' else 0.9
DUTY = 0.6
STEP = 0.1 * SIZE  # (course d'un pied par rapport au corps)
LIFT = 0.035 * SIZE
SPEED = STEP / (DUTY * CYCLE)


def foot(ph):
    """(dy, dz, flexion des doigts) d'un pied à la phase ph."""
    ph %= 1.0
    if ph < DUTY:
        return (-STEP / 2 + STEP * ph / DUTY, 0.0, 0.0, 0.0)
    u = (ph - DUTY) / (1 - DUTY)
    return (STEP / 2 - STEP * ease(u), LIFT * math.sin(math.pi * u), 0.9 * math.sin(math.pi * u), 0.0)


def walk(t):
    ph = t / CYCLE
    step = (ph * 2) % 1.0
    # (appui à gauche pendant la première moitié : le corps penche et glisse un peu de ce côté)
    side = math.sin(2 * math.pi * ph)
    p = dict(DEFAULT, pitch=0.06, tail=0.05, roll=0.04 * side, sway=0.006 * SIZE * side,
             lift=-0.004 * SIZE * (0.5 + 0.5 * math.cos(4 * math.pi * ph)), wag=0.05 * side, wing=0.02,
             fL=foot(ph), fR=foot(ph + 0.5))
    hold = 0.75
    amp = SPEED * hold * (CYCLE / 2) / 2
    dy = -amp + 2 * amp * step / hold if step < hold else amp - 2 * amp * ease((step - hold) / (1 - hold))
    return solve_head(p, dy)


clip('walk', CYCLE, walk)

# ---- cuisson : une action par clip, une piste NLA chacune -----------------------------------------------------------
arm.animation_data_create()
for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'
report = {}
for name, (dur, fn) in CLIPS.items():
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data.action = act
    n = max(2, round(dur * FPS))
    prev = {}
    for f in range(n + 1):
        P = evaluate(fn(min(dur, f / FPS)))
        for bn in ORDER:
            pb = arm.pose.bones[bn]
            par = PARENT[bn]
            M = P[bn] @ REST[bn]
            if par is None:
                basis = REST[bn].inverted() @ M
            else:
                basis = REST[bn].inverted() @ REST[par] @ (P[par] @ REST[par]).inverted() @ M
            loc, q, _ = basis.decompose()
            if bn in prev:
                q.make_compatible(prev[bn])
            prev[bn] = q
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=f)
            if par is None:
                pb.location = loc
                pb.keyframe_insert('location', frame=f)
    # (le plus bas du bout du bec, et le plus bas des doigts, pour le rapport)
    report[name] = round(min(tip_z(fn(k / FPS)) for k in range(n + 1)) - GROUND, 4)
arm.animation_data.action = None
ad = arm.animation_data
for a in bpy.data.actions:
    if a.name not in CLIPS:
        continue
    tr = ad.nla_tracks.new()
    tr.name = a.name
    st = tr.strips.new(a.name, 0, a)
    if getattr(a, 'slots', None) and len(a.slots):
        st.action_slot = a.slots[0]
for pb in arm.pose.bones:
    pb.rotation_quaternion = (1, 0, 0, 0)
    pb.location = (0, 0, 0)
bpy.context.scene.frame_set(0)

scale = HEIGHT / REST_H
arm.scale = (scale,) * 3
print('ECHELLE', kind, round(REST_H, 3), '->', HEIGHT, 'facteur', round(scale, 5))
print('VITESSE_MARCHE', kind, round(SPEED * scale, 4), 'm/s')
print('BEC_LE_PLUS_BAS', {k: round(v * scale, 4) for k, v in report.items()})

for o in bpy.data.objects:
    o.select_set(o in [arm, *meshes])
bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(
    filepath=out, export_format='GLB', use_selection=True,
    export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_frame_step=1,
    export_optimize_animation_size=True, export_anim_single_armature=True, export_reset_pose_bones=True,
    export_skins=True, export_def_bones=False, export_morph=False, export_cameras=False, export_lights=False,
    export_image_format='AUTO', export_tangents=False,
)
print('ECRIT', out)
