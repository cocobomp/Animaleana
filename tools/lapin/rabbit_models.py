# Réglages du lapin du jeu (fichier d'origine dans le dossier $SRC, voir LISEZMOI.md) : préparation
# (nettoyage, orientation), rôles des os (colonne, cou, tête, oreilles, queue, membres) et réglages des poses.
#   dakota      : « Rabbit » de Dakota.Hinkle (Sketchfab, CC-BY 4.0) -> public/models/rabbit.glb (toutes les races).
import os, bpy, math
from mathutils import Matrix, Vector
import rabbitkit as K

SRC = os.environ.get('SRC', '.')


def face_to_minus_y(arm, meshes, front, back):
    """Tourne autour de Z pour que l'avant (point front) soit vers -Y depuis l'arrière (point back)."""
    d = front - back
    ang = math.atan2(d.x, -d.y)
    K.transform_all(arm, meshes, Matrix.Rotation(ang, 4, 'Z'))


def bone_head(arm, name):
    return arm.matrix_world @ arm.data.bones[K.bone(arm, name)].head_local


def merge_groups(mesh, src, dst):
    """Ajoute les poids du groupe src au groupe dst puis supprime src."""
    if src not in mesh.vertex_groups:
        return
    gs = mesh.vertex_groups[src]
    gd = mesh.vertex_groups.get(dst) or mesh.vertex_groups.new(name=dst)
    for v in mesh.data.vertices:
        for g in v.groups:
            if g.group == gs.index and g.weight > 0:
                gd.add([v.index], g.weight, 'ADD')
    mesh.vertex_groups.remove(gs)


def rescale_actions(k):
    """Étire les clés de toutes les actions (k = fps cible / fps source)."""
    for act in bpy.data.actions:
        for fc in act.fcurves:
            for kp in fc.keyframe_points:
                kp.co[0] *= k
                kp.handle_left[0] *= k
                kp.handle_right[0] *= k


def rename_bones(arm, mapping):
    """Renomme les os en deux temps (Blender renomme aussi groupes de sommets et courbes)."""
    for old in list(mapping):
        arm.data.bones[old].name = '__tmp__' + mapping[old]
    for b in arm.data.bones:
        if b.name.startswith('__tmp__'):
            b.name = b.name[7:]


# ---------------------------------------------------------------------------------------------------------------
def mat_nodes(mat, img, normal=None, alpha=False, name=None):
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    o = nt.nodes.new('ShaderNodeOutputMaterial')
    p = nt.nodes.new('ShaderNodeBsdfPrincipled')
    p.inputs['Roughness'].default_value = 0.9
    nt.links.new(p.outputs[0], o.inputs[0])
    if img:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
        nt.links.new(t.outputs['Color'], p.inputs['Base Color'])
        if alpha:
            nt.links.new(t.outputs['Alpha'], p.inputs['Alpha'])
            mat.blend_method = 'CLIP'
    if normal:
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = normal; normal.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
    if name:
        mat.name = name


def prep_gltf_rigged():
    arm, meshes = K.clean()
    K.apply_all([arm] + meshes)
    return arm, meshes


def prep_dakota():
    arm, meshes = prep_gltf_rigged()
    face_to_minus_y(arm, meshes, bone_head(arm, 'head_4'), bone_head(arm, 'spine 1_18'))
    return arm, meshes


MODELS = {}
# Spécification des membres : J0..J3 = têtes d'os (ou ('tail', os), ('lerp', a, b, u), ('sole', [os], u) = point de la
# sole entre talon (0) et bout (1)) ; J4 (bout des doigts) est mesuré sur le maillage (os 'paw' et descendants).
# drive : [(os, segment)] ; chaque os suit rigidement son segment J_k -> J_k+1.

MODELS['dakota'] = dict(
    src=os.path.join(SRC, 'dakota_rabbit.glb'), prep=prep_dakota,
    rename={'GLTF_created_0_rootJoint': 'root', 'spine 1_18': 'pelvis', 'spine 2_17': 'spine1', 'spine 3_16': 'spine2',
            'spine 4_15': 'spine3', 'spine 5_14': 'chest', 'neck_5': 'neck1', 'head_4': 'head', 'ear.L_0': 'ear1L',
            'ear.R_1': 'ear1R', 'jaw_2': 'jaw', 'nose_3': 'nose', 'tail_19': 'tail1',
            'Upper arm.L_9': 'humerusL', 'lower arm.L_8': 'radiusL', 'Hand.L_7': 'metacarpusL', 'Paw.L_6': 'toesL',
            'Upper arm.R_13': 'humerusR', 'lower arm.R_12': 'radiusR', 'Hand.R_11': 'metacarpusR', 'Paw.R_10': 'toesR',
            'upper leg.L_23': 'femurL', 'Lower leg.L_22': 'tibiaL', 'foot.L_21': 'metatarsusL', 'Toes.L_20': 'htoesL',
            'upper leg.R_27': 'femurR', 'Lower leg.R_26': 'tibiaR', 'foot.R_25': 'metatarsusR', 'Toes.R_24': 'htoesR'},
    clips={},
    legs={s: {'F': {'points': ['humerus' + s, 'radius' + s, 'metacarpus' + s, 'toes' + s],
                    'drive': [('humerus' + s, 0), ('radius' + s, 1), ('metacarpus' + s, 2), ('toes' + s, 3)], 'paw': 'toes' + s},
               'H': {'points': ['femur' + s, 'tibia' + s, 'metatarsus' + s, 'htoes' + s],
                     'drive': [('femur' + s, 0), ('tibia' + s, 1), ('metatarsus' + s, 2), ('htoes' + s, 3)], 'paw': 'htoes' + s}}
          for s in 'LR'},
    spine=[('spine1', 0.3), ('spine2', 0.35), ('spine3', 0.35)], neck=[('neck1', 1.0)], head=['head'],
    earL=[('ear1L', 1.0)], earR=[('ear1R', 1.0)], tail=[('tail1', 1.0)], jaw=[], nose=[], scap={},
    ear_rest='up', notes='CC-BY 4.0',
    pose=dict(hind_d=0.36, front_d=0.56, front_a3=0.15, flex=0.12, sit_hind_d=0.34, sit_front_d=0.80, sit_front_a3=0.35),
    materials={'Material': 'rabbit_coat', 'Material.001': 'rabbit_eye'},
)


