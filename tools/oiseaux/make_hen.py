# Exporte la poule ou le coq animés de CDmir (Čestmír Dammer, CC0, OpenGameArt) en GLB brut pour le jeu
# (tools/oiseaux/LISEZMOI.md) : pièces inutiles retirées, une seule matière (couleur + normales), mise à l'échelle en
# mètres, clips gardés et renommés, contraintes (IK des pattes et de la tête) cuites image par image par l'export.
# Usage : blender -b --factory-startup --disable-autoexec <source.blend> --python make_hen.py -- \
#           <sortie.glb> <hen|rooster> <couleur.png> <normales.png>
# Repère Blender de la source : avant = -Y, haut = +Z ; le GLB exporté regarde vers +Z (three.js).
import bpy, sys

argv = sys.argv[sys.argv.index('--') + 1:]
out, kind, color_png, normal_png = argv[:4]

# Hauteur du modèle debout (crête comprise), en mètres : une poule pondeuse, un coq.
HEIGHT = {'hen': 0.46, 'rooster': 0.6}[kind]
# Clips gardés : nom dans le .blend -> nom dans le jeu. (Les longs « Idle » de 50 s, la mort : non.)
CLIPS = {
    'hen': {
        'Idle1': 'idle', 'Idle2': 'look', 'Walk': 'walk', 'BeginPecking': 'peck_begin', 'Pecking1': 'peck1',
        'Pecking2': 'peck2', 'Pecking3': 'peck3', 'EndPecking': 'peck_end', 'Eating': 'eat',
    },
    'rooster': {
        'Idle1': 'idle', 'Idle2': 'look', 'Walking': 'walk', 'Pecking.Begin': 'peck_begin', 'Pecking.001': 'peck1',
        'Pecking.002': 'peck2', 'Pecking.003': 'peck3', 'Pecking.End': 'peck_end', 'Screaming': 'crow',
    },
}[kind]

arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
# (le cylindre multirésolution du coq de départ, la caméra, les lampes : rien à exporter)
for o in list(bpy.data.objects):
    keep = o == arm or (o.type == 'MESH' and o.parent == arm and any(m.type == 'ARMATURE' for m in o.modifiers))
    if not keep:
        bpy.data.objects.remove(o, do_unlink=True)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']

# ---- une seule matière : la texture peinte d'après photos, ses normales -----------------------------------------
mat = bpy.data.materials.new('hen_feathers' if kind == 'hen' else 'rooster_feathers')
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
    me = o.data
    # (la carte UV finale s'appelle « UVMap » ; les autres sont des projections de travail)
    uv = me.uv_layers.get('UVMap')
    for l in list(me.uv_layers):
        if l != uv:
            me.uv_layers.remove(l)
    me.uv_layers.active = me.uv_layers[0]
    me.materials.clear()
    me.materials.append(mat)
    for p in me.polygons:
        p.material_index = 0

# ---- clips gardés et renommés ------------------------------------------------------------------------------------
for a in list(bpy.data.actions):
    if a.name in CLIPS:
        a.name = CLIPS[a.name]
        a.use_fake_user = True
    else:
        bpy.data.actions.remove(a)
# (une piste NLA par clip : l'export en fait un clip glTF chacune, contraintes cuites)
arm.animation_data_clear()
ad = arm.animation_data_create()
for a in bpy.data.actions:
    tr = ad.nla_tracks.new()
    tr.name = a.name
    st = tr.strips.new(a.name, int(a.frame_range[0]), a)
    if getattr(a, 'slots', None) and len(a.slots):
        st.action_slot = a.slots[0]
    tr.mute = False
bpy.context.scene.frame_set(0)

# ---- échelle : la hauteur debout (pose de repos), en mètres --------------------------------------------------------
dg = bpy.context.evaluated_depsgraph_get()
zs = []
for o in meshes:
    ev = o.evaluated_get(dg)
    zs += [(o.matrix_world @ v.co).z for v in ev.data.vertices]
h = max(zs) - min(zs)
arm.scale = (HEIGHT / h,) * 3
print('ECHELLE', kind, round(h, 3), '->', HEIGHT, 'facteur', round(HEIGHT / h, 5))

for o in bpy.data.objects:
    o.select_set(False)
for o in [arm, *meshes]:
    o.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(
    filepath=out, export_format='GLB', use_selection=True,
    export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_frame_step=2,
    export_optimize_animation_size=True, export_anim_single_armature=True, export_reset_pose_bones=True,
    export_skins=True, export_def_bones=False, export_morph=False, export_cameras=False, export_lights=False,
    export_image_format='AUTO', export_tangents=False,
)
print('ECRIT', out)
