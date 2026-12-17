# Corps des personnages du jeu : voir LISEZMOI.md.
# blender -b --factory-startup --python make_body.py -- <corps.gltf> <sortie.glb> <child|woman|man> [dossier de rendus]
import bpy
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import retarget  # noqa: E402
import clothes  # noqa: E402
import export  # noqa: E402
from mathutils import Vector  # noqa: E402

# Mains à l'échelle du corps (celle de l'enfant est petite).
HAND_SCALE = {'child': 0.7, 'woman': 0.8, 'man': 0.86}
# Cou allongé (m), par corps : celui de l'enfant reste court, mais se voit entre le col et le menton.
NECK_LIFT = {'child': 0.068, 'woman': 0.095, 'man': 0.095}

args = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, KIND = args[0], args[1], args[2]
RENDERS = args[3] if len(args) > 3 else None
retarget.HAND_SCALE = HAND_SCALE[KIND]
retarget.NECK_LIFT = NECK_LIFT[KIND]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
for o in [o for o in bpy.data.objects if o.type == 'MESH' and not o.name.lower().startswith('superhero')]:
    bpy.data.objects.remove(o, do_unlink=True)  # sourcils, yeux, repère
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH')

fr = retarget.bone_frames(arm)
M = retarget.target_transforms(fr)
pos = retarget.bake_vertices(body, M)
retarget.stretch_neck(pos)
inv = body.matrix_world.inverted()

for v in body.data.vertices:
    v.co = inv @ Vector(pos[v.index])
body.data.update()
retarget.apply_rest(arm, fr, M)


def axes():
    """Axe vertical de chaque partie (tronc, bras, jambes) : du haut de l'os au bas, au repos du jeu."""
    h = {b.name: arm.matrix_world @ b.head_local for b in arm.data.bones}
    out = {'torso': ((0.0, h['neck_01'].y), (0.0, h['pelvis'].y), h['neck_01'].z, h['pelvis'].z)}
    for s in 'lr':
        for part, b0, b1 in (('arm', 'upperarm', 'hand'), ('leg', 'thigh', 'foot')):
            t, b = h[f'{b0}_{s}'], h[f'{b1}_{s}']
            out[f'{part}_{s}'] = ((t.x, t.y), (b.x, b.y), t.z, b.z)
    return out


clothes.make_materials(body)
clothes.dress(body, KIND, axes())

if RENDERS:
    import render  # noqa: E402
    render.render_views(os.path.join(RENDERS, KIND))
bpy.ops.wm.save_as_mainfile(filepath=OUT.replace('.glb', '.blend'))
export.export(OUT, arm, body)
