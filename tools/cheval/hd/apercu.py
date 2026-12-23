"""Aperçu en argile (ajuster.py --apercu) : référence ajustée et maillage du jeu : tête, corps, membres, rendus par Cycles."""
import bpy
from mathutils import Matrix, Vector

# Vue : nom, cible, direction de la caméra, hauteur du cadre.
VIEWS = [
    ('tete', (0.05, 1.6, 1.25), (1, 0.05, 0.05), 0.9), ('tete-34', (0.03, 1.58, 1.28), (0.75, 0.1, 0.75), 0.95),
    ('face', (0.0, 1.6, 1.3), (0.0, 0.3, 1), 0.9), ('corps', (0.0, 1.0, 0.1), (1, 0.12, 0.2), 3.0),
    ('poitrail', (0.0, 1.1, 0.4), (0.5, 0.1, 1), 1.5), ('oreille', (0.14, 1.91, 1.24), (0.3, 0.15, 1), 0.3), ('oreille-cote', (0.14, 1.91, 1.24), (1, 0.15, 0.2), 0.3), ('pieds', (0.25, 0.3, 0.17), (1, 0.2, 0.6), 0.85),
]


def render(high, base, work, prefix):
    sc = bpy.context.scene
    clay = bpy.data.materials.new('argile')
    b = clay.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.42, 0.36, 0.3, 1)
    b.inputs['Roughness'].default_value = 0.55
    high.data.materials.clear()
    high.data.materials.append(clay)
    me = bpy.data.meshes.new('yeux')
    idx = base['eyeIndex']
    me.from_pydata(base['eyePos'], [], [idx[i:i + 3] for i in range(0, len(idx), 3)])
    bpy.context.collection.objects.link(bpy.data.objects.new('yeux', me))
    w = bpy.data.worlds.new('ciel')
    sc.world = w
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.56, 0.65, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.35
    sun = bpy.data.objects.new('soleil', bpy.data.lights.new('soleil', 'SUN'))
    sun.data.energy = 3.5
    sun.data.angle = 0.1
    sun.matrix_world = Vector((0.25, 1.0, 0.75)).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    bpy.context.collection.objects.link(sun)
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    cam.data.type = 'ORTHO'
    bpy.context.collection.objects.link(cam)
    sc.camera = cam
    sc.cycles.samples = 24
    sc.cycles.use_denoising = True
    sc.render.resolution_x = sc.render.resolution_y = 760
    for name, at, way, size in VIEWS:
        z = Vector(way).normalized()
        x = Vector((0, 1, 0)).cross(z).normalized()
        m = Matrix((x, z.cross(x), z)).transposed().to_4x4()
        m.translation = Vector(at) + z * 5
        cam.matrix_world = m
        cam.data.ortho_scale = size
        sc.render.filepath = str(work / f'{prefix}-{name}.png')
        bpy.ops.render.render(write_still=True)
