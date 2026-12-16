# Corps des personnages du jeu (avatar et visiteurs) : voir LISEZMOI.md.
# blender -b --factory-startup --python make_body.py -- <Superhero_Female_FullBody.gltf> <sortie.glb> [dossier de rendus]
import bpy
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import retarget  # noqa: E402
import clothes  # noqa: E402
import export  # noqa: E402
from mathutils import Vector  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = args[0], args[1]
RENDERS = args[2] if len(args) > 2 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
for name in ('Eyebrows', 'Eyes', 'Icosphere'):
    o = bpy.data.objects.get(name)
    if o:
        bpy.data.objects.remove(o, do_unlink=True)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH')

fr = retarget.bone_frames(arm)
M = retarget.target_transforms(fr)
pos = retarget.bake_vertices(body, M)
inv = body.matrix_world.inverted()

for v in body.data.vertices:
    v.co = inv @ Vector(pos[v.index])
body.data.update()
retarget.apply_rest(arm, fr, M)
clothes.make_materials(body)
clothes.dress(body)

if RENDERS:
    import render  # noqa: E402
    render.render_views(os.path.join(RENDERS, 'corps'))
bpy.ops.wm.save_as_mainfile(filepath=OUT.replace('.glb', '.blend'))
export.export(OUT, arm, body, os.path.join(os.path.dirname(SRC), 'T_Superhero_Female_Light_BaseColor.png'))
