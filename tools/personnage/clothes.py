# Habits du corps recalé (retarget.py) : le maillage du corps devient tee-shirt, pantalon et bottines.
# - le maillage est coupé par des plans horizontaux (bas du tee-shirt, manches, col, bas du pantalon) : les bords
#   des habits sont droits ;
# - chaque face reçoit une matière (peau, haut, bas) selon sa hauteur et ses poids (bras, jambes) ;
# - la tête d'origine est retirée au-dessus du cou (le jeu garde sa tête sculptée, son visage et ses coiffures) ; le
#   haut du cou, caché dans la tête du jeu, suit l'os Head (accroché à la tête dans le jeu) : le cou se plie avec elle ;
# - la silhouette vient de shape.py (enfant, femme ou homme) ;
# - les bords entre matières sont décousus : les habits sont lissés, gonflés un peu au-dessus de la peau, et leur
#   bord replié vers l'intérieur fait un ourlet ;
# - les pieds sont remplacés par des bottines arrondies (enveloppe du pied, subdivisée et lissée), semelle à part.

import bmesh
from mathutils import Vector
from mathutils.kdtree import KDTree

import shape

SKIN, TOP, BOTTOM, SHOES, SOLE = range(5)
NAMES = ('skin', 'top', 'bottom', 'shoes', 'sole')

# Haut du cou, par corps : au-dessus, retiré (la tête du jeu prend la suite). Juste sous la mâchoire d'origine,
# montée avec le cou allongé (NECK_LIFT de make_body.py) ; assez haut pour finir dans la tête du jeu, même à l'arrière.
CUTS_Z = {'child': 1.47, 'woman': 1.497, 'man': 1.497}
CUT_Z = CUTS_Z['child']
# Col du tee-shirt, par corps : (hauteur sur les côtés, pente). Le plan du col descend devant et remonte derrière
# (z = hauteur + pente * y, y > 0 derrière) : un col rond, au ras du cou, pas un col bateau qui découvrait les épaules.
NECKS = {'child': (1.382, 0.3), 'woman': (1.388, 0.35), 'man': (1.386, 0.3)}
NECK_Z, NECK_SLOPE = NECKS['child']
# Le cou se plie avec la tête : de la base du cou au haut, ses sommets passent de l'os du cou à celui de la tête.
NECK_BASE = 1.375
# Bas du tee-shirt (par-dessus la ceinture du pantalon) et bout des manches courtes, par corps : le tee-shirt de
# l'enfant descend plus bas (jambes qui paraissent plus courtes).
CUTS = {'child': (0.835, 1.15), 'woman': (0.92, 1.19), 'man': (0.9, 1.15)}
WAIST_Z, SLEEVE_Z = CUTS['child']
SHOE_Z = 0.115  # bas du pantalon
BOOT_TOP = 0.14  # haut de la bottine (rentré dans le pantalon)
SOLE_Z = 0.022
# Les sections de shape.py décrivent déjà l'extérieur des habits : ils ne sont gonflés que pour passer par-dessus la
# peau (manches) et le tee-shirt par-dessus le pantalon.
OFFSET = {TOP: 0.008, BOTTOM: 0.004}
HEM = 0.004  # profondeur de l'ourlet sous la peau
ARM_BONES = ('upperarm', 'lowerarm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky')
LEG_BONES = ('thigh', 'calf', 'foot', 'ball')


def _part_weights(bm, dl, names):
    arm = {}
    leg = {}
    for v in bm.verts:
        a = lg = tot = 0.0
        for gi, w in v[dl].items():
            n = names.get(gi, '')
            tot += w
            if n.startswith(ARM_BONES):
                a += w
            elif n.startswith(LEG_BONES):
                lg += w
        arm[v] = a / tot if tot else 0.0
        leg[v] = lg / tot if tot else 0.0
    return arm, leg


def _classify(f, arm, leg):
    c = f.calc_center_median()
    aw = sum(arm[v] for v in f.verts) / len(f.verts)
    lw = sum(leg[v] for v in f.verts) / len(f.verts)
    if c.z > CUT_Z or (c.z < SHOE_Z and lw > 0.5):
        return None  # tête (retirée) ou pied (remplacé par la bottine)
    if aw > 0.5:
        return TOP if c.z > SLEEVE_Z else SKIN
    if c.z < WAIST_Z:
        return BOTTOM
    if c.z - NECK_SLOPE * c.y < NECK_Z:
        return TOP
    return SKIN


def _cut_planes(bm):
    for z, slope in ((CUT_Z, 0.0), (NECK_Z, NECK_SLOPE), (SLEEVE_Z, 0.0), (WAIST_Z, 0.0), (SHOE_Z, 0.0)):
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=Vector((0, 0, z)), plane_no=Vector((0, -slope, 1)).normalized(), dist=1e-5)


def dress(obj, kind, axes):
    """Habille le corps (mode objet ; repère de l'objet = repère monde) ; kind : 'child', 'woman' ou 'man' ;
    axes : axe de chaque partie (voir shape.shape)."""
    global WAIST_Z, SLEEVE_Z, NECK_Z, NECK_SLOPE, CUT_Z
    WAIST_Z, SLEEVE_Z = CUTS[kind]
    NECK_Z, NECK_SLOPE = NECKS[kind]
    CUT_Z = CUTS_Z[kind]
    names = {vg.index: vg.name for vg in obj.vertex_groups}
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    dl = bm.verts.layers.deform.verify()
    # Le glTF dédouble les sommets le long des coutures des UV : on les recoud (sinon chaque couture devenait un bord,
    # avec un ourlet en plein milieu de l'épaule).
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    shape.shape(bm, dl, names, axes, kind, limit=CUT_Z + 0.01)
    feet = _foot_sources(bm, dl, names)
    _cut_planes(bm)
    arm, leg = _part_weights(bm, dl, names)
    doomed = []
    for f in bm.faces:
        k = _classify(f, arm, leg)
        if k is None:
            doomed.append(f)
        else:
            f.material_index = k
    bmesh.ops.delete(bm, geom=doomed, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    _neck_weights(bm, dl, names)
    seams = [e for e in bm.edges if len(e.link_faces) == 2 and e.link_faces[0].material_index != e.link_faces[1].material_index]
    bmesh.ops.split_edges(bm, edges=seams)
    region = {v: max(f.material_index for f in v.link_faces) for v in bm.verts}
    _shape_cloth(bm, region)
    bm.normal_update()
    _inflate_and_hem(bm, region)
    body = bm.faces.layers.int.new('body')
    for f in bm.faces:
        f[body] = 1  # faces du corps ; celles des bottines arrivent sans marque
    for side in feet:
        _boot(bm, dl, side, body)
    bm.normal_update()
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def _neck_weights(bm, dl, names):
    """Le poids du cou (os neck_01 + Head) passe de l'os du cou, en bas, à celui de la tête, en haut."""
    ids = {n: g for g, n in names.items()}
    neck, head = ids['neck_01'], ids['Head']
    for v in bm.verts:
        if v.co.z <= NECK_BASE:
            continue
        w = v[dl]
        total = w.get(neck, 0.0) + w.get(head, 0.0)
        if total <= 0:
            continue
        k = min(1.0, (v.co.z - NECK_BASE) / (CUT_Z - NECK_BASE))
        k = k * k * (3 - 2 * k)
        w[neck] = total * (1 - k)
        w[head] = total * k


def _inflate_and_hem(bm, region):
    """Habits gonflés au-dessus de la peau ; leur bord est replié vers l'intérieur (ourlet)."""
    normals = {v: v.normal.copy() for v in bm.verts}
    rest = {}
    for v in bm.verts:
        r = region[v]
        if r in OFFSET:
            rest[v] = v.co.copy()
            v.co += normals[v] * OFFSET[r]
    rim_edges = [e for e in bm.edges if e.is_boundary and all(region[v] in OFFSET for v in e.verts)]
    ext = bmesh.ops.extrude_edge_only(bm, edges=rim_edges)
    # extrude_edge_only : les nouveaux sommets sont des copies des anciens, dans l'ordre des arêtes.
    new_edges = [g for g in ext['geom'] if isinstance(g, bmesh.types.BMEdge) and g not in rim_edges]
    pairs = {}
    for f in [g for g in ext['geom'] if isinstance(g, bmesh.types.BMFace)]:
        olds = [v for v in f.verts if v in rest]
        news = [v for v in f.verts if v not in rest]
        for nv in news:
            near = min(olds, key=lambda o: (o.co - nv.co).length)
            pairs[nv] = near
    del new_edges
    for nv, o in pairs.items():
        nv.co = rest[o] - normals[o] * HEM


def _shape_cloth(bm, region):
    """Habits lissés (bords fixes) : les raccords des sections disparaissent, sans plis."""
    bm.verts.index_update()
    import numpy as np
    mask = np.array([region[v] in (TOP, BOTTOM) and not v.is_boundary for v in bm.verts])
    shape.taubin(bm, mask, 8)


def _foot_sources(bm, dl, names):
    """Points et poids des pieds d'origine (sous le haut de la bottine), par côté."""
    out = {}
    for v in bm.verts:
        if v.co.z > BOOT_TOP:
            continue
        ws = {names.get(g, ''): w for g, w in v[dl].items()}
        leg = sum(w for n, w in ws.items() if n.startswith(LEG_BONES))
        if leg < 0.5:
            continue
        side = 'l' if v.co.x > 0 else 'r'
        out.setdefault(side, []).append((v.co.copy(), dict(v[dl].items())))
    return out.values()


def _boot(bm, dl, pts, body):
    """Bottine : enveloppe convexe du pied, un peu gonflée, subdivisée et arrondie ; poids des sommets voisins."""
    kd = KDTree(len(pts))
    for i, (co, _) in enumerate(pts):
        kd.insert(co, i)
    kd.balance()
    cx = sum(p[0].x for p in pts) / len(pts)
    cy = sum(p[0].y for p in pts) / len(pts)
    verts = []
    for co, _ in pts:
        p = co.copy()
        # Un peu plus large et plus haute que le pied nu ; la semelle reste au sol.
        p.x = cx + (p.x - cx) * 1.12
        p.y = cy + (p.y - cy) * 1.06
        p.z = max(0.0, p.z * 1.05 - 0.002)
        verts.append(bm.verts.new(p))
    hull = bmesh.ops.convex_hull(bm, input=verts)
    loose = {v for v in hull.get('geom_unused', []) + hull.get('geom_interior', []) if isinstance(v, bmesh.types.BMVert)}
    bmesh.ops.delete(bm, geom=list(loose), context='VERTS')
    faces = [g for g in hull['geom'] if isinstance(g, bmesh.types.BMFace)]
    # Le dessus (caché dans le pantalon) est retiré.
    top = [f for f in faces if f.calc_center_median().z > BOOT_TOP - 0.006 and f.normal.z > 0.6]
    bmesh.ops.delete(bm, geom=top, context='FACES')
    faces = [f for f in faces if f.is_valid]
    edges = list({e for f in faces for e in f.edges})
    bmesh.ops.subdivide_edges(bm, edges=edges, cuts=3, use_grid_fill=True, smooth=0.6)
    boot_faces = [f for f in bm.faces if not f[body]]
    boot_verts = list({v for f in boot_faces for v in f.verts})
    for _ in range(14):
        bmesh.ops.smooth_vert(bm, verts=[v for v in boot_verts if not v.is_boundary and v.co.z > 0.004], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    for v in boot_verts:
        if v.co.z < 0.004:
            v.co.z = 0.0
    # Semelle à bord droit.
    bmesh.ops.bisect_plane(bm, geom=boot_faces + list({e for f in boot_faces for e in f.edges}) + boot_verts, plane_co=Vector((0, 0, SOLE_Z)), plane_no=Vector((0, 0, 1)), dist=1e-5)
    boot_faces = [f for f in bm.faces if not f[body]]
    boot_verts = list({v for f in boot_faces for v in f.verts})
    for v in boot_verts:
        _, i, _ = kd.find(v.co)
        v[dl].clear()
        for g, w in pts[i][1].items():
            v[dl][g] = w
    bmesh.ops.recalc_face_normals(bm, faces=boot_faces)
    for f in boot_faces:
        f.material_index = SOLE if f.calc_center_median().z < SOLE_Z else SHOES
        f.smooth = True
        f[body] = 1


def make_materials(obj):
    import bpy
    colors = {SKIN: (0.85, 0.62, 0.48, 1), TOP: (0.2, 0.45, 0.8, 1), BOTTOM: (0.12, 0.16, 0.3, 1), SHOES: (0.45, 0.25, 0.15, 1), SOLE: (0.9, 0.88, 0.84, 1)}
    old = obj.data.materials[0] if obj.data.materials else None
    obj.data.materials.clear()
    for k, n in enumerate(NAMES):
        if k == SKIN and old:
            m = old
            m.name = 'skin'
        else:
            m = bpy.data.materials.new(n)
            m.use_nodes = True
            m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = colors[k]
            m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.85
        m.diffuse_color = colors[k]
        obj.data.materials.append(m)
