# Matières, version allégée (LOD) et export GLB du corps habillé.
import bpy
import numpy as np

LOW_RATIO = 0.3  # part des triangles gardés pour la version légère (visiteurs, qualité basse)


def skin_material(old, light_png):
    """Matière de la peau refaite : la couleur devient un « détail » neutre (ongles, jointures, plis) tiré de la
    texture claire d'origine, que le jeu multiplie par la couleur de peau choisie (moyenne ramenée à 0,8 : marge pour
    les reflets roses des ongles) ; carte de normales gardée ; rugosité fixe."""
    import os
    old.name = 'skin_old'
    src = bpy.data.images.load(light_png)
    w, h = src.size
    px = np.array(src.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = px[..., :3]
    sat = rgb.max(-1) - rgb.min(-1)
    skin = sat > 0.12  # sous-vêtements gris exclus
    mean = rgb[skin].mean(0)
    det = np.clip(rgb / mean * 0.8, 0, 1)
    det[~skin] = 0.8
    out = bpy.data.images.new('skin_detail', w, h)
    out.pixels[:] = np.dstack([det, np.ones((h, w, 1), np.float32)]).ravel()
    out.filepath_raw = os.path.join(os.path.dirname(light_png), 'skin_detail.png')
    out.file_format = 'PNG'
    out.save()
    normal = next(n.image for n in old.node_tree.nodes if n.type == 'TEX_IMAGE' and 'Normal' in n.image.name)
    m = bpy.data.materials.new('skin')
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexImage')
    tc.image = bpy.data.images.load(out.filepath_raw)
    nt.links.new(tc.outputs['Color'], bsdf.inputs['Base Color'])
    tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = normal
    tn.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.6
    return m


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


def export(path, arm, body, light_png):
    body.name = 'Body'
    body.data.materials[0] = skin_material(body.data.materials[0], light_png)
    low = make_low(body)
    body.data.name = 'Body'
    low.data.name = 'BodyLow'
    for o in list(bpy.data.objects):
        if o not in (arm, body, low):
            bpy.data.objects.remove(o, do_unlink=True)
    tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('TRIS', tris(body), tris(low))
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_skins=True, export_animations=False,
                              export_yup=True, export_apply=False, export_morph=False)
