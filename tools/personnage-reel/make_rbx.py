# Personnage réaliste du jeu à partir d'un humain de la Microsoft Rocketbox Avatar Library (MIT) : voir LISEZMOI.md.
# blender -b --factory-startup --disable-autoexec --python make_rbx.py -- <perso.fbx> <dossier Textures> <sortie.glb> \
#     [dossier de rendus] [--ado ado_fille1]
# Repère Blender : z vers le haut, le personnage regarde -y ; x > 0 est sa gauche (indice 0 du jeu, suffixe _l).
import bpy
import json
import math
import os
import sys

import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'personnage'))
import retarget  # noqa: E402
sys.path.insert(0, HERE)
import ado  # noqa: E402

# Articulations du jeu (avatarModel.js, repère de l'enfant ; les adultes y sont agrandis par le jeu).
HIP = (0.095, 0.82)  # écart, hauteur de la hanche
KNEE_Z = 0.42
ANKLE_Z = 0.06
SHOULDER_Z = 1.30
UPPER = 0.27
FORE = 0.225
DOWN = Vector((0.0, 0.0, -1.0))
# Sourire léger cuit dans le repos (m) : coins de la bouche relevés et un peu écartés, joues un peu remontées.
SMILE_CORNER = (0.0025, 0.0045)  # (écart, montée)
SMILE_CHEEK = 0.0015
# Textures du jeu (px) : couleur et relief, avant compression (pack.mjs les passe en WebP).
TEX = 1024
# Tête des ados : le visage n'occupe qu'un quart de la texture ; en 1024 il était flou dans l'écran du personnage.
TEEN_HEAD_TEX = 2048
LOW_RATIO = 0.45

args = sys.argv[sys.argv.index('--') + 1:]
TEEN = None
if '--ado' in args:
    at = args.index('--ado')
    TEEN = ado.TEENS[args[at + 1]]
    del args[at:at + 2]
MEANS = {}
FBX, TEXDIR, OUT = args[:3]
PREFIX = next(f for f in sorted(os.listdir(TEXDIR)) if f.endswith('_body_color.tga'))[:-len('_body_color.tga')]
RENDERS = args[3] if len(args) > 3 else None

FINGERS = {'0': 'thumb', '1': 'index', '2': 'middle', '3': 'ring', '4': 'pinky'}
NAMES = {
    'Pelvis': 'pelvis', 'Spine': 'spine_01', 'Spine1': 'spine_02', 'Spine2': 'spine_03', 'Neck': 'neck_01',
    'Head': 'Head', 'LEye': 'eye_l', 'REye': 'eye_r', 'LEyeBlinkTop': 'lid_l', 'REyeBlinkTop': 'lid_r',
    'LEyeBlinkBottom': 'lidlow_l', 'REyeBlinkBottom': 'lidlow_r',
}
LIMBS = {'Clavicle': 'clavicle', 'UpperArm': 'upperarm', 'Forearm': 'lowerarm', 'Hand': 'hand', 'Thigh': 'thigh',
         'Calf': 'calf', 'Foot': 'foot', 'Toe0': 'ball'}


def game_name(n):
    """« Bip01 L Finger21 » → « middle_02_l » ; « Bip02 Pelvis » → « pelvis » (noms du corps du jeu)."""
    parts = n.split(' ')[1:]
    if len(parts) == 2 and parts[0] in 'LR':
        side = parts[0].lower()
        p = parts[1]
        if p in LIMBS:
            return f'{LIMBS[p]}_{side}'
        if p.startswith('Finger'):
            d = p[6:]
            return f'{FINGERS[d[0]]}_0{int(d[1:] or 0) + 1}_{side}'
    key = ' '.join(parts)
    return NAMES.get(key, key.replace(' ', '_'))


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=FBX)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH')
for o in [o for o in bpy.data.objects if o not in (arm, body)]:
    bpy.data.objects.remove(o, do_unlink=True)
for b in arm.data.bones:
    b.name = game_name(b.name)
missing = [g.name for g in body.vertex_groups if g.name not in arm.data.bones]
print('GROUPS_NOT_BONES', missing)


def chain_tails():
    """Os d'un Biped importé : leur queue ne vise pas l'articulation suivante. Chaque os des chaînes (dos, bras,
    jambes, doigts) est pointé vers la tête de son enfant ; les bouts prolongent leur parent."""
    nxt = {'pelvis': 'spine_01', 'spine_01': 'spine_02', 'spine_02': 'spine_03', 'spine_03': 'neck_01', 'neck_01': 'Head'}
    for s in 'lr':
        nxt.update({f'clavicle_{s}': f'upperarm_{s}', f'upperarm_{s}': f'lowerarm_{s}', f'lowerarm_{s}': f'hand_{s}',
                    f'hand_{s}': f'middle_01_{s}', f'thigh_{s}': f'calf_{s}', f'calf_{s}': f'foot_{s}',
                    f'foot_{s}': f'ball_{s}'})
        for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
            nxt.update({f'{f}_01_{s}': f'{f}_02_{s}', f'{f}_02_{s}': f'{f}_03_{s}'})
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones
    for b in eb:
        b.use_connect = False
    for a, c in nxt.items():
        if a in eb and c in eb and (eb[c].head - eb[a].head).length > 1e-4:
            eb[a].tail = eb[c].head.copy()
    for b in eb:
        if b.name not in nxt and b.parent and b.parent.name in nxt:
            d = (b.parent.tail - b.parent.head).normalized()
            b.tail = b.head + d * max(0.02, 0.6 * b.parent.length)
    eb['Head'].tail = eb['Head'].head + Vector((0.0, 0.0, 0.15))
    bpy.ops.object.mode_set(mode='OBJECT')


chain_tails()

fr = retarget.bone_frames(arm)
hipZ = fr['thigh_l']['head'].z
shZ = fr['upperarm_l']['head'].z
S = 0.5 * (HIP[1] / hipZ + SHOULDER_Z / shZ)
DZ_HIP = HIP[1] - hipZ * S
DZ_SH = SHOULDER_Z - shZ * S
print('SCALE', S, 'dz', DZ_HIP, DZ_SH, 'height', body.dimensions.z * S)


def trunk_lift(z):
    """Montée (m) d'un point du tronc de hauteur z (déjà à l'échelle) : le bassin sur la hanche du jeu, les épaules
    à leur hauteur, le dos étiré (ou tassé) entre les deux."""
    t = min(1.0, max(0.0, (z - hipZ * S) / ((shZ - hipZ) * S)))
    return DZ_HIP + (DZ_SH - DZ_HIP) * t


def scaled_at(p):
    q = p * S
    q.z += trunk_lift(q.z)
    return q


M = {}
seg = lambda n: (fr[n]['tail'] - fr[n]['head']).length
for n in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'):
    h = fr[n]['head']
    M[n] = Matrix.Translation(scaled_at(h)) @ Matrix.Scale(S, 4) @ Matrix.Translation(-h)
if TEEN:
    h = fr['Head']['head']
    M['Head'] = Matrix.Translation(scaled_at(h)) @ Matrix.Scale(S * TEEN.get('head', ado.HEAD_SCALE), 4) @ Matrix.Translation(-h)
shoulders = {}
for side, s in (('l', 1), ('r', -1)):
    cl = f'clavicle_{side}'
    nat = fr[f'upperarm_{side}']['head'] * S
    sh = Vector((nat.x * (TEEN['shoulder'] if TEEN else 1), nat.y, SHOULDER_Z))
    shoulders[side] = sh
    cl_head = scaled_at(fr[cl]['head'].copy())
    M[cl] = retarget._driver(fr, cl, cl_head, (sh - cl_head).normalized(), (sh - cl_head).length / seg(cl), S)
    M[f'upperarm_{side}'] = retarget._driver(fr, f'upperarm_{side}', sh, DOWN, UPPER / seg(f'upperarm_{side}'), S)
    elbow = sh + DOWN * UPPER
    M[f'lowerarm_{side}'] = retarget._driver(fr, f'lowerarm_{side}', elbow, DOWN, FORE / seg(f'lowerarm_{side}'), S)
    wrist = elbow + DOWN * FORE
    la = fr[f'lowerarm_{side}']
    rot = (la['tail'] - la['head']).normalized().rotation_difference(DOWN).to_matrix().to_4x4()
    M[f'hand_{side}'] = Matrix.Translation(wrist) @ rot @ Matrix.Scale(S, 4) @ Matrix.Translation(-fr[f'hand_{side}']['head'])
    hip = Vector((s * HIP[0], fr[f'thigh_{side}']['head'].y * S, HIP[1]))
    M[f'thigh_{side}'] = retarget._driver(fr, f'thigh_{side}', hip, DOWN, (HIP[1] - KNEE_Z) / seg(f'thigh_{side}'), S)
    knee = Vector((hip.x, hip.y, KNEE_Z))
    M[f'calf_{side}'] = retarget._driver(fr, f'calf_{side}', knee, DOWN, (KNEE_Z - ANKLE_Z) / seg(f'calf_{side}'), S)
    ank = fr[f'foot_{side}']['head']
    M[f'foot_{side}'] = Matrix.Translation(Vector((hip.x, ank.y * S, ANKLE_Z))) @ Matrix.Scale(S, 4) @ Matrix.Translation(-ank)
def visit_order():
    order, seen = [], set()

    def visit(n):
        if n in seen:
            return
        p = fr[n]['parent']
        if p:
            visit(p)
        seen.add(n)
        order.append(n)

    for n in fr:
        visit(n)
    return order


for n in visit_order():
    if n not in M:
        p = fr[n]['parent']
        M[n] = M[p] if p else Matrix.Scale(S, 4)

pos = retarget.bake_vertices(body, M)
if TEEN:
    names = {vg.index: vg.name for vg in body.vertex_groups}
    part = lambda *p: np.array([sum(g.weight for g in v.groups if names.get(g.group, '').startswith(p)) for v in body.data.vertices])
    eyes = [tuple(M[f'eye_{s}'] @ fr[f'eye_{s}']['head']) for s in 'lr']
    pos = ado.teen_shape(np.array([tuple(p) for p in pos]), eyes, TEEN, part('spine'), part('calf', 'thigh'),
                         np.array([tuple(e.vertices) for e in body.data.edges]))
inv = body.matrix_world.inverted()
for v in body.data.vertices:
    v.co = inv @ Vector(pos[v.index])
body.data.update()
retarget.NECK_LIFT = 0.0
retarget.apply_rest(arm, fr, M)


def smile():
    """Coins de la bouche un peu relevés (les sommets suivent leurs os, au prorata de leur poids)."""
    names = {vg.index: vg.name for vg in body.vertex_groups}
    moves = {}
    for side, s in (('L', 1), ('R', -1)):
        moves[f'{side}MouthCorner'] = Vector((s * SMILE_CORNER[0], 0.0, SMILE_CORNER[1]))
        moves[f'{side}Cheek'] = Vector((0.0, 0.0, SMILE_CHEEK))
    mw = body.matrix_world
    for v in body.data.vertices:
        d = Vector()
        for g in v.groups:
            mv = moves.get(names.get(g.group))
            if mv is not None:
                d += mv * g.weight
        if d.length:
            v.co = inv @ (mw @ v.co + d)
    body.data.update()


smile()


def tex_size(part, normal=False):
    return TEEN_HEAD_TEX if TEEN and part == 'head' and not normal else TEX


def head_gloss(n):
    """Brillance de la peau, des lèvres et des yeux (carte spéculaire de Rocketbox), n × n, ligne du haut d'abord."""
    img = bpy.data.images.load(os.path.join(TEXDIR, f'{PREFIX}_head_specular.tga'))
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    k = w // n
    spec = px.reshape(h, w, 4)[::-1, :, :3].max(-1).reshape(n, k, n, k).mean((1, 3))
    # (racine : les valeurs sont basses, on garde leurs nuances)
    return np.sqrt(np.clip(spec, 0, 1))


def teen_split(px, w, part):
    """Texture de couleur d'un ado : détail à teindre, masque des régions (PNG à côté du GLB, ajouté par pack.mjs)."""
    top_down = px.reshape(w, w, 4)[::-1]
    step = max(1, w // tex_size(part))
    small = top_down[:w - w % step, :w - w % step].reshape(w // step, step, w // step, step, 4).mean((1, 3))
    lin = ado.to_linear(small[..., :3].astype(np.float64))
    if part == 'body':
        lin = ado.retouch(lin, {k: v for k, v in TEEN.items() if k == 'patch'})
        names = {vg.index: vg.name for vg in body.vertex_groups}
        weights = [[(names[g.group], g.weight) for g in v.groups if g.weight > 0.05] for v in body.data.vertices]
        slot = next(i for i, n in enumerate(SLOTS) if n == 'body')
        W = ado.body_regions(lin, body.data, slot, weights, TEEN)
    elif part == 'head':
        lin = ado.retouch(lin, {k: v for k, v in TEEN.items() if k in ('mirror', 'shave', 'fringe')})
        W = ado.head_regions(lin, TEEN)
        lin = ado.soften_skin(lin, W, TEEN)
    else:
        n = lin.shape[0]
        Y, X = np.mgrid[0:n, 0:n] / n
        lash = ((X < .42) & (Y > .66) & (lin.max(-1) < .2)).astype(float) if LASHES else np.zeros((n, n))
        W = {'hair': 1 - lash, 'neutral': lash, 'skin': np.zeros((n, n))}
        # Moyenne des cheveux : seulement les mèches visibles.
        seen = small[..., 3] > 0.5
        lin = np.where(seen[..., None], lin, lin[seen].mean(0))
    out, means = ado.split_texture(lin, W)
    MEANS[part] = means
    mask = ado.mask_image(W)
    size = ado.HEAD_MASK if part == 'head' else ado.MASK
    k = mask.shape[0] // size
    mask = mask.reshape(size, k, size, k, 3).mean((1, 3))
    if part == 'head':
        mask[..., 1] = head_gloss(size)
    save_png(np.concatenate([mask, np.ones(mask.shape[:2] + (1,))], -1), OUT[:-4] + f'-mask-{part}.png', 'Non-Color')
    rgba = np.concatenate([ado.to_srgb(out), small[..., 3:]], -1)
    return rgba[::-1].astype(np.float32)


def save_png(top_down, path, space):
    h, w = top_down.shape[:2]
    img = bpy.data.images.new(os.path.basename(path), w, h, alpha=True)
    img.colorspace_settings.name = space
    img.pixels.foreach_set(top_down[::-1].astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()


def drop_faces(part, is_gone):
    """Retire les faces d'une matière (« head », « body ») dont le centre (u, v vers le bas) répond à is_gone."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(body.data)
    uv = bm.loops.layers.uv.active
    slot = next(i for i, m in enumerate(body.data.materials) if m.name.endswith(f'_{part}'))
    gone = []
    for f in bm.faces:
        if f.material_index != slot:
            continue
        us = [lo[uv].uv for lo in f.loops]
        if is_gone(sum(u.x for u in us) / len(us), 1 - sum(u.y for u in us) / len(us)):
            gone.append(f)
    print('DROP', part, len(gone))
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bm.to_mesh(body.data)
    bm.free()


if TEEN and 'drop' in TEEN:
    dropX, dropY, dropR = TEEN['drop']
    drop_faces('head', lambda x, y: math.hypot(x - dropX, y - dropY) < dropR)
if TEEN and 'drop_body' in TEEN:
    drop_faces('body', lambda x, y: any(x0 < x < x1 and y0 < y < y1 for x0, y0, x1, y1 in TEEN['drop_body']))
SLOTS = [m.name.rsplit('_', 1)[-1] for m in body.data.materials]
LASHES = TEEN is not None and TEEN['bust'] < 1


def load_tex(name, dest, normal=False, alpha=False):
    img = bpy.data.images.load(os.path.join(TEXDIR, name))
    img.colorspace_settings.name = 'Non-Color' if normal else 'sRGB'
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    if normal:
        px[1::4] = 1.0 - px[1::4]  # normales de 3ds Max (« DirectX ») → glTF (« OpenGL »)
    if TEEN and not normal:
        px = teen_split(px, w, dest.rsplit('_', 2)[-2])
        w = h = px.shape[0]
        px = px.ravel()
    new = bpy.data.images.new(dest, w, h, alpha=alpha)
    new.colorspace_settings.name = img.colorspace_settings.name
    new.pixels.foreach_set(px)
    size = tex_size(dest.rsplit('_', 2)[-2], normal)
    new.scale(size, size)
    new.filepath_raw = os.path.join(os.path.dirname(OUT), dest + '.png')
    new.file_format = 'PNG'
    new.save()
    return new


def make_material(part, roughness):
    m = bpy.data.materials.new('hair' if part == 'opacity' else part)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = roughness
    col = nt.nodes.new('ShaderNodeTexImage')
    col.image = load_tex(f'{PREFIX}_{part}_color.tga', f'{PREFIX}_{part}_color', alpha=part == 'opacity')
    nt.links.new(col.outputs['Color'], bsdf.inputs['Base Color'])
    if part == 'opacity':
        # Mèches et cils sur des cartes transparentes : pas de relief, transparence par seuil (pack.mjs).
        nt.links.new(col.outputs['Alpha'], bsdf.inputs['Alpha'])
        return m
    nor = nt.nodes.new('ShaderNodeTexImage')
    nor.image = load_tex(f'{PREFIX}_{part}_normal.tga', f'{PREFIX}_{part}_normal', normal=True)
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(nor.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    return m


for i, mat in enumerate(body.data.materials):
    part = mat.name.rsplit('_', 1)[-1]
    body.data.materials[i] = make_material(part, {'body': 0.85, 'head': 0.6, 'opacity': 0.7}[part])
# Normales lisses recalculées sur le corps recalé (les normales importées du FBX, figées, donnaient des facettes).
bpy.context.view_layer.objects.active = body
body.select_set(True)
if body.data.has_custom_normals:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
body.data.shade_smooth()
# Couleurs de sommets du FBX (des teintes par sommet sans rapport avec la texture) : retirées, sinon le jeu les
# multipliait à la texture et le visage paraissait taillé à facettes.
for ca in list(body.data.color_attributes):
    body.data.color_attributes.remove(ca)
body.name = 'Body'
body.data.name = 'Body'

if RENDERS:
    import render  # noqa: E402
    sc = bpy.context.scene
    render.render_views(os.path.join(RENDERS, PREFIX), center=(0, 0, 0.85), size=1.9)
    head = arm.matrix_world @ arm.data.bones['Head'].head_local
    render.render_views(os.path.join(RENDERS, PREFIX + '-tete'), center=(0, 0, head.z + 0.08), size=0.4,
                        views=(('face', 0), ('trois', 35)))

low = body.copy()
low.data = body.data.copy()
low.name = 'BodyLow'
low.data.name = 'BodyLow'
body.users_collection[0].objects.link(low)
dec = low.modifiers.new('dec', 'DECIMATE')
dec.ratio = LOW_RATIO
bpy.context.view_layer.objects.active = low
while low.modifiers[0].name != 'dec':
    bpy.ops.object.modifier_move_up(modifier='dec')
bpy.ops.object.modifier_apply(modifier='dec')
tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
print('TRIS', tris(body), tris(low))

# Repères pour le jeu (repère du jeu : +y en haut, +z devant) : épaules, centre de la tête, yeux.
gw = lambda v: [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]
bone_at = lambda n: arm.matrix_world @ arm.data.bones[n].head_local
top = max((body.matrix_world @ v.co).z for v in body.data.vertices)
extras = {
    'shoulder': gw(shoulders['l']),
    'head': gw(bone_at('Head')),
    'eyes': gw(bone_at('eye_l')),
    'top': round(top, 4),
    'scale': round(S, 4),
}
if TEEN:
    extras['tint'] = {'gain': ado.GAIN, **MEANS}
bpy.context.scene['rbx'] = json.dumps(extras)
print('EXTRAS', json.dumps(extras))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_skins=True, export_animations=False,
                          export_yup=True, export_apply=False, export_morph=False, export_extras=True,
                          export_image_format='AUTO')
