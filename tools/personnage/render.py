# Rendu de contrôle : vues de face, de profil et de 3/4 (Workbench), pour regarder le corps produit.
import bpy, math, sys
from mathutils import Vector

def render_views(out_prefix, center=(0, 0, 0.85), size=1.9, views=(('face', 0), ('profil', 90), ('trois', 35), ('dos', 180)), res=700):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'MATERIAL'
    sc.display.shading.show_cavity = True
    sc.render.resolution_x = res
    sc.render.resolution_y = res
    sc.render.film_transparent = False
    cam = bpy.data.objects.get('CamCheck')
    if not cam:
        cd = bpy.data.cameras.new('CamCheck')
        cam = bpy.data.objects.new('CamCheck', cd)
        sc.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = size
    sc.camera = cam
    c = Vector(center)
    for name, deg in views:
        a = math.radians(deg)
        d = Vector((math.sin(a), -math.cos(a), 0.0))
        cam.location = c + d * 5
        cam.rotation_euler = (math.radians(90), 0, a)
        sc.render.filepath = f'{out_prefix}-{name}.png'
        bpy.ops.render.render(write_still=True)
