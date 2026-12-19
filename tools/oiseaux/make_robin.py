# Exporte « High-Per Realistic Europen Robin » de SDPM Esare (CC BY 4.0) en GLB brut pour le jeu : socle retiré,
# maillage allégé, squelette posé ici (mêmes noms d'os que le moineau, voir make_sparrow.py : smallBirdReal.js anime les
# deux avec le même code). Ailes et queue sont des pièces séparées dans la source : portées d'un bloc par leur os.
# Usage : blender -b --factory-startup --disable-autoexec --python make_robin.py -- <source.glb> <sortie.glb>
import bpy, sys
from mathutils import Vector

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
HEIGHT = 0.105       # m, pattes comprises
TRIANGLES = 5200     # au total
MID_X = -0.157       # plan de symétrie de la source

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
scene = bpy.context.scene
bird = next(o for o in scene.objects if o.type == 'MESH' and max(o.dimensions) < 20)  # (l'autre : le sol, 47 unités)
world = bird.matrix_world.copy()
bird.parent = None
bird.matrix_world = world
for o in list(scene.objects):
    if o != bird:
        bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.objects.active = bird
bird.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.remove_doubles(threshold=0.0005)
bpy.ops.mesh.separate(type='LOOSE')
bpy.ops.object.mode_set(mode='OBJECT')
parts = [o for o in scene.objects if o.type == 'MESH']
total = sum(len(p.data.polygons) for p in parts)
for p in parts:
    if len(p.data.vertices) > 200:
        m = p.modifiers.new('d', 'DECIMATE')
        m.ratio = TRIANGLES / total
        bpy.context.view_layer.objects.active = p
        bpy.ops.object.modifier_apply(modifier='d')

# ---- os (repère de la source : regard vers -y, z en haut) ------------------------------------------------------------
BONES = {  # nom : (parent, y, z, écart au milieu)
    'pelvis': (None, 0.5, 1.15, 0), 'spine': ('pelvis', 0.45, 1.2, 0), 'chest': ('spine', 0.1, 1.7, 0),
    'neck': ('chest', -0.2, 2.2, 0), 'head': ('neck', -0.4, 2.5, 0), 'beak': ('head', -1.2, 2.8, 0), 'tail': ('spine', 1.5, 1.45, 0),
}
SIDES = {
    'clav': ('neck', -0.2, 2.1, 0.5), 'arm': ('clav', -0.15, 2.15, 0.85), 'forearm': ('arm', 0.6, 1.9, 1.0),
    'thigh': ('spine', 0.5, 1.15, 0.45), 'calf': ('thigh', 0.4, 0.75, 0.45), 'foot': ('calf', 0.0, 0.12, 0.5),
}
heads = {n: (p, Vector((MID_X + x, y, z))) for n, (p, y, z, x) in BONES.items()}
for n, (p, y, z, x) in SIDES.items():
    for s, m in (('L', 1), ('R', -1)):
        heads[n + s] = (p + s if p in SIDES else p, Vector((MID_X + m * x, y, z)))
data = bpy.data.armatures.new('robin_rig')
arm = bpy.data.objects.new('robin_rig', data)
scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
for n, (p, h) in heads.items():
    b = data.edit_bones.new(n)
    b.head, b.tail = h, h + Vector((0, 0, 0.2))
    if p:
        b.parent = data.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')


# ---- poids ---------------------------------------------------------------------------------------------------------
def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


NECK = heads['neck'][1]
AXIS = Vector((0, -0.45, 0.89)).normalized()  # du cou vers le haut de la tête


def body_weights(p):
    """Corps d'une pièce : tête et cou en fondu large (un rouge-gorge n'a presque pas de cou), pattes, croupe."""
    up = (p - NECK).dot(AXIS)
    head = smooth(-0.15, 0.55, up)
    neck = smooth(-0.8, -0.05, up) * (1 - head)
    leg = 1 - smooth(0.72, 1.0, p.z)
    side = 'L' if p.x > MID_X else 'R'
    shin = leg * (1 - smooth(0.4, 0.75, p.z))
    tail = smooth(1.35, 2.1, p.y) * (1 - leg)
    w = {'head': head, 'neck': neck, 'thigh' + side: leg - shin, 'calf' + side: shin, 'tail': tail}
    w['spine'] = max(0, 1 - sum(w.values()))
    return w


for part in parts:
    pts = [v.co for v in part.data.vertices]
    c = sum(pts, Vector()) / len(pts)
    off = abs(c.x - MID_X)
    if len(pts) > 1500:
        rule = body_weights
    elif c.z < 0.2:                                     # (griffes, posées sur les doigts)
        name = 'calf' + ('L' if c.x > MID_X else 'R')
        rule = lambda p, name=name: {name: 1}
    elif off > 0.6:                                     # (trois pièces par aile repliée)
        name = 'arm' + ('L' if c.x > MID_X else 'R')
        rule = lambda p, name=name: {name: 1}
    else:
        rule = lambda p: {'tail': smooth(0.6, 1.6, p.y), 'spine': 1 - smooth(0.6, 1.6, p.y)}
    for i, p in enumerate(pts):
        for n, w in rule(p).items():
            if w > 0.01:
                g = part.vertex_groups.get(n) or part.vertex_groups.new(name=n)
                g.add([i], w, 'REPLACE')
bpy.ops.object.select_all(action='DESELECT')
for p in parts:
    p.select_set(True)
bpy.context.view_layer.objects.active = max(parts, key=lambda p: len(p.data.vertices))
bpy.ops.object.join()
bird = bpy.context.view_layer.objects.active
bird.name = 'robin'
bpy.ops.object.shade_smooth()
for m in bird.data.materials:
    m.name = 'robin_feathers'

# ---- taille, centre, export ------------------------------------------------------------------------------------------
lo = min(v.co.z for v in bird.data.vertices)
hi = max(v.co.z for v in bird.data.vertices)
k = HEIGHT / (hi - lo)
shift = Vector((-MID_X, -0.1, -lo))                     # (origine au sol entre les pattes)
for o in (bird, arm):
    o.location = shift * k
    o.scale = (k, k, k)
bpy.ops.object.select_all(action='DESELECT')
for o in (bird, arm):
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bird.parent = arm
bird.modifiers.new('rig', 'ARMATURE').object = arm
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_animations=False,
                          export_skins=True, export_def_bones=False, export_morph=False, export_image_format='AUTO')
print('ECRIT', out, 'triangles', len(bird.data.polygons), 'taille', tuple(round(x, 3) for x in bird.dimensions))
