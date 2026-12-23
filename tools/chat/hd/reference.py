"""Sculpture de référence en tableaux numpy (repère du chat : y en haut, z devant), sommets soudés, pièces numérotées.
Usage : blender -b -P reference.py -- imagine_cat.glb reference.npz"""

import sys

import bpy
import numpy as np

source, out = sys.argv[sys.argv.index("--") + 1 :][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
verts, tris, offset = [], [], 0
for o in [o for o in bpy.context.scene.objects if o.type == "MESH"][:3]:
    o.data.calc_loop_triangles()
    v = np.array([o.matrix_world @ x.co for x in o.data.vertices])
    verts.append(np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1))
    tris.append(np.array([x.vertices[:] for x in o.data.loop_triangles]) + offset)
    offset += len(v)
points, back = np.unique(np.concatenate(verts).round(5), axis=0, return_inverse=True)
tris = back.ravel()[np.concatenate(tris)]
# pièces : union des sommets de chaque triangle
root = np.arange(len(points))


def find(a):
    while root[a] != a:
        root[a] = root[root[a]]
        a = root[a]
    return a


for a, b, c in tris:
    root[find(b)] = find(a)
    root[find(c)] = find(a)
np.savez(out, v=points, t=tris, comp=np.array([find(i) for i in range(len(points))]))
