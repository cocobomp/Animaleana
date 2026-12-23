"""Outils communs aux scripts du cheval : maillages en tableaux numpy et cuisson dans les UV du jeu."""
import bpy
import numpy as np

SIZE = 1024
CAGE = 0.05  # distance entre les deux maillages que la cuisson accepte
MARGIN = 16


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mesh_of(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def coords(me):
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', a)
    return a.reshape(-1, 3).astype(np.float64)


def set_coords(me, p):
    me.vertices.foreach_set('co', p.astype(np.float32).ravel())
    me.update()


def normals(me):
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertex_normals.foreach_get('vector', a)
    return a.reshape(-1, 3).astype(np.float64)


def activate(ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def relax(p, edges, passes, amount=0.5):
    n = len(p)
    deg = np.bincount(edges.ravel(), minlength=n)[:, None]
    for _ in range(passes):
        s = np.stack([np.bincount(edges[:, 0], c[edges[:, 1]], n) + np.bincount(edges[:, 1], c[edges[:, 0]], n) for c in p.T], 1)
        p = p + (s / np.maximum(1, deg) - p) * amount
    return p


def edges_of(me):
    e = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get('vertices', e)
    return e.reshape(-1, 2)


def material(name, reach=None):
    """Matière simple ou, avec reach, matière qui émet l'occlusion à cette portée (AO de Cycles)."""
    m = bpy.data.materials.new(name)
    if reach:
        t = m.node_tree
        t.nodes.clear()
        ao = t.nodes.new('ShaderNodeAmbientOcclusion')
        ao.samples = 32
        ao.inputs['Distance'].default_value = reach
        em = t.nodes.new('ShaderNodeEmission')
        out = t.nodes.new('ShaderNodeOutputMaterial')
        t.links.new(ao.outputs['AO'], em.inputs['Color'])
        t.links.new(em.outputs[0], out.inputs['Surface'])
    return m


def bake(work, high, low, name, kind, mat=None, samples=16):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=True, is_data=True)
    tree = low.data.materials[0].node_tree
    node = tree.nodes.new('ShaderNodeTexImage')
    node.image = img
    tree.nodes.active = node
    if mat:
        high.data.materials.clear()
        high.data.materials.append(mat)
    activate(low)
    high.select_set(True)
    bpy.context.scene.cycles.samples = samples
    bpy.ops.object.bake(
        type=kind, normal_space='OBJECT', use_selected_to_active=True, cage_extrusion=CAGE, max_ray_distance=2 * CAGE,
        margin=MARGIN, margin_type='EXTEND',
    )
    a = np.array(img.pixels[:], np.float32).reshape(SIZE, SIZE, 4)[::-1, :, :3]
    a.astype('<f4').tofile(work / f'{name}.f32')
