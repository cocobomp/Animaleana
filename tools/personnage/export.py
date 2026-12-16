# Version allégée (LOD) et export GLB du corps habillé.
# La peau n'a pas de texture : une couleur unie (choisie dans le jeu), comme la tête sculptée. Les textures d'origine
# peignaient les muscles et les normales les creusaient ; sur un corps lissé, elles juraient.
import bpy

LOW_RATIO = 0.3  # part des triangles gardés pour la version légère (visiteurs, qualité basse)


def make_low(body):
    low = body.copy()
    low.data = body.data.copy()
    low.name = 'BodyLow'
    body.users_collection[0].objects.link(low)
    dec = low.modifiers.new('dec', 'DECIMATE')
    dec.ratio = LOW_RATIO
    bpy.context.view_layer.objects.active = low
    # Le décimateur doit passer avant le squelette.
    while low.modifiers[0].name != 'dec':
        bpy.ops.object.modifier_move_up(modifier='dec')
    bpy.ops.object.modifier_apply(modifier='dec')
    return low


def plain_skin(body):
    """La matière de la peau devient une couleur unie (sans texture)."""
    m = bpy.data.materials.new('skin')
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (0.85, 0.62, 0.48, 1)
    bsdf.inputs['Roughness'].default_value = 0.6
    body.data.materials[0] = m


def export(path, arm, body):
    body.name = 'Body'
    plain_skin(body)
    for p in body.data.polygons:
        p.use_smooth = True
    low = make_low(body)
    body.data.name = 'Body'
    low.data.name = 'BodyLow'
    for o in list(bpy.data.objects):
        if o not in (arm, body, low):
            bpy.data.objects.remove(o, do_unlink=True)
    tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('TRIS', tris(body), tris(low))
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_skins=True, export_animations=False,
                              export_yup=True, export_apply=False, export_morph=False, export_texcoords=False)
