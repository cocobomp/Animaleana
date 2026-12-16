# Exporte le moineau « Bird_Sparrow_01 » de la Microsoft Rocketbox Avatar Library (MIT) en GLB brut pour le jeu
# (tools/oiseaux/LISEZMOI.md) : scène nettoyée, os renommés (noms courts, sans espaces), une matière texturée, taille
# réelle (≈ 15 cm du bec au bout de la queue). Aucun clip : le jeu anime les os lui-même (src/game/models/birdReal.js).
# Usage : blender -b --factory-startup --disable-autoexec --python make_sparrow.py -- <source.fbx> <couleur.png> <sortie.glb>
import bpy, sys

argv = sys.argv[sys.argv.index('--') + 1:]
src, color_png, out = argv[:3]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.fbx(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
for o in list(bpy.data.objects):
    if o != arm and not (o.type == 'MESH' and o.parent == arm):
        bpy.data.objects.remove(o, do_unlink=True)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']

# ---- os : « sparrow L UpperArm » -> « armL » --------------------------------------------------------------------
NAMES = {
    'Pelvis': 'pelvis', 'Spine': 'spine', 'Spine1': 'chest', 'Neck': 'neck', 'Head': 'head', 'Mouth': 'beak',
    'Clavicle': 'clav', 'UpperArm': 'arm', 'Forearm': 'forearm', 'Hand': 'hand', 'Finger0': 'finger',
    'Thigh': 'thigh', 'Calf': 'calf', 'HorseLink': 'shank', 'Foot': 'foot', 'Toe0': 'toeA', 'Toe01': 'toeA2',
    'Toe1': 'toeB', 'Toe11': 'toeB2', 'Toe2': 'toeC', 'Toe21': 'toeC2', 'Toe3': 'toeD', 'Toe31': 'toeD2', 'Tail': 'tail',
}
ren = {}
for b in arm.data.bones:
    parts = b.name.split(' ')[1:]
    side = ''
    if parts[0] in ('L', 'R'):
        side = parts.pop(0)
    new = NAMES[' '.join(parts)] + side
    ren[b.name] = new
for old, new in ren.items():
    arm.data.bones[old].name = new  # (les groupes de sommets suivent le renommage)
arm.name = 'sparrow_rig'

# ---- matière : la texture couleur peinte de Rocketbox ------------------------------------------------------------
mat = bpy.data.materials.new('sparrow_feathers')
mat.use_nodes = True
nt = mat.node_tree
bsdf = nt.nodes.get('Principled BSDF')
bsdf.inputs['Roughness'].default_value = 0.85
tc = nt.nodes.new('ShaderNodeTexImage')
tc.image = bpy.data.images.load(color_png)
nt.links.new(tc.outputs['Color'], bsdf.inputs['Base Color'])
for o in meshes:
    o.name = 'sparrow'
    o.data.materials.clear()
    o.data.materials.append(mat)

for o in bpy.data.objects:
    o.select_set(False)
for o in [arm, *meshes]:
    o.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(
    filepath=out, export_format='GLB', use_selection=True, export_animations=False,
    export_skins=True, export_def_bones=False, export_morph=False, export_cameras=False, export_lights=False,
    export_image_format='AUTO', export_tangents=False,
)
print('ECRIT', out, sorted(ren.values()))
