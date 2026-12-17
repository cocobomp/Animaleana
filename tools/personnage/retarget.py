# Recalage du corps « Superhero_Female » (Quaternius, Universal Base Characters, CC0) sur le squelette du jeu.
# Le jeu anime ses personnages avec un squelette de groupes (avatarModel.js) : hanche à 0,82 m, cuisse 0,40, tibia
# 0,36, épaule à 1,30 m, bras 0,27, avant-bras 0,225 jusqu'au poignet. Le corps d'origine (adulte de 1,78 m, bras en T)
# est replié et remis aux proportions du jeu : chaque os reçoit une transformation (déplacement, rotation de son axe,
# longueur et épaisseur), les sommets suivent par mélange de leurs poids (skinning linéaire), puis le squelette prend
# sa nouvelle position de repos (bras le long du corps, paumes vers les cuisses).
# Repère Blender : z vers le haut, le personnage regarde -y ; x > 0 est sa gauche (indice 0 du jeu).

import numpy as np
from mathutils import Matrix, Vector

# Décalage du tronc : la hanche passe de 0,944 m à 0,82 m, le bassin avance un peu.
TRUNK_SHIFT = Vector((0.0, -0.03, -0.124))
HIP = (0.095, 0.0, 0.82)
KNEE_Z = 0.42
ANKLE_Z = 0.06
SHOULDER = (0.19, 0.0, 1.30)  # comme le groupe de l'épaule du jeu
UPPER = 0.27
FORE = 0.225  # coude → poignet (le jeu met le milieu de la paume à 0,265 du coude)
HAND_SCALE = 0.78
FOOT_SCALE = 0.85
# Cou allongé (m) : au-dessus de NECK_SPAN[1], tout monte de NECK_LIFT (tête d'origine comprise, retirée ensuite) ;
# entre les deux hauteurs, le cou s'étire en douceur. Le cou d'origine, recalé, ne faisait que 6 cm : le menton de la
# tête du jeu reposait sur le col. NECK_LIFT est fixé par make_body.py, par corps.
NECK_LIFT = 0.06
NECK_SPAN = (1.365, 1.41)

# Main au repos (cuite dans la pose de repos) : doigts un peu repliés, de plus en plus vers l'auriculaire (rad, par
# phalange), rapprochés vers le majeur (rad, à la base) et un peu épaissis en travers (les doigts d'origine, fins et
# parallèles, laissaient des jours entre eux : une main en palette).
FINGER_CURL = {
    'index': (0.3, 0.45, 0.3),
    'middle': (0.38, 0.52, 0.34),
    'ring': (0.44, 0.58, 0.36),
    'pinky': (0.5, 0.64, 0.4),
}
FINGER_ADDUCT = {'index': 0.1, 'middle': 0.0, 'ring': 0.08, 'pinky': 0.18}
FINGER_GIRTH = 1.2
# Pouce : rapproché de l'index (vers la paume), puis ses phalanges un peu repliées.
THUMB_ADDUCT = 0.85
THUMB_CURL = (0.0, 0.35, 0.4)

# Épaisseurs (perpendiculaires à l'os) : hanches plus étroites (enfant), buste un peu plus large (le lissage des
# habits l'amincit), membres un peu plus fins.
GIRTH = {
    'pelvis': 0.9, 'spine_01': 1.0, 'spine_02': 1.02, 'spine_03': 1.02,
    'upperarm': 0.96, 'lowerarm': 0.96, 'thigh': 0.95, 'calf': 0.95, 'neck_01': 0.95,
}

DOWN = Vector((0.0, 0.0, -1.0))


def _scale_in_frame(rot3, girth, length):
    """Échelle (girth, length, girth) dans le repère de l'os (y le long de l'os)."""
    r = rot3.to_4x4()
    return r @ Matrix.Diagonal((girth, length, girth, 1.0)) @ r.inverted()


def bone_frames(arm):
    """Repos de chaque os : matrice monde, tête, queue."""
    mw = arm.matrix_world
    out = {}
    for b in arm.data.bones:
        out[b.name] = {
            'm': mw @ b.matrix_local,
            'head': mw @ b.head_local,
            'tail': mw @ b.tail_local,
            'parent': b.parent.name if b.parent else None,
        }
    return out


def _driver(fr, name, head, direction=None, length=1.0, girth=1.0, uniform=None):
    a = fr[name]
    adir = (a['tail'] - a['head']).normalized()
    rot = adir.rotation_difference(direction).to_matrix().to_4x4() if direction else Matrix.Identity(4)
    if uniform is not None:
        s = Matrix.Scale(uniform, 4)
    else:
        s = _scale_in_frame(a['m'].to_3x3().normalized(), girth, length)
    return Matrix.Translation(Vector(head)) @ rot @ s @ Matrix.Translation(-a['head'])


def target_transforms(fr):
    """Transformation (repos d'origine → repos du jeu) de chaque os ; les os non listés suivent leur parent."""
    M = {}
    seg = lambda n: (fr[n]['tail'] - fr[n]['head']).length
    for n in ('pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'):
        g = GIRTH.get(n, 1.0)
        M[n] = _driver(fr, n, fr[n]['head'] + TRUNK_SHIFT, girth=g)
    for side, s in (('l', 1), ('r', -1)):
        sh = Vector((s * SHOULDER[0], SHOULDER[1], SHOULDER[2]))
        cl = f'clavicle_{side}'
        cl_head = fr[cl]['head'] + TRUNK_SHIFT
        M[cl] = _driver(fr, cl, cl_head, (sh - cl_head).normalized(), (sh - cl_head).length / seg(cl))
        M[f'upperarm_{side}'] = _driver(fr, f'upperarm_{side}', sh, DOWN, UPPER / seg(f'upperarm_{side}'), GIRTH['upperarm'])
        elbow = sh + DOWN * UPPER
        M[f'lowerarm_{side}'] = _driver(fr, f'lowerarm_{side}', elbow, DOWN, FORE / seg(f'lowerarm_{side}'), GIRTH['lowerarm'])
        wrist = elbow + DOWN * FORE
        # La main tourne comme l'avant-bras (bras en T → le long du corps), à l'échelle d'une main d'enfant.
        la = fr[f'lowerarm_{side}']
        rot = (la['tail'] - la['head']).normalized().rotation_difference(DOWN).to_matrix().to_4x4()
        M[f'hand_{side}'] = Matrix.Translation(wrist) @ rot @ Matrix.Scale(HAND_SCALE, 4) @ Matrix.Translation(-fr[f'hand_{side}']['head'])
        M.update(_relaxed_fingers(fr, side, M[f'hand_{side}']))
        hip = Vector((s * HIP[0], HIP[1], HIP[2]))
        M[f'thigh_{side}'] = _driver(fr, f'thigh_{side}', hip, DOWN, (HIP[2] - KNEE_Z) / seg(f'thigh_{side}'), GIRTH['thigh'])
        knee = Vector((hip.x, 0.0, KNEE_Z))
        M[f'calf_{side}'] = _driver(fr, f'calf_{side}', knee, DOWN, (KNEE_Z - ANKLE_Z) / seg(f'calf_{side}'), GIRTH['calf'])
        M[f'foot_{side}'] = _driver(fr, f'foot_{side}', (hip.x, 0.0, ANKLE_Z), uniform=FOOT_SCALE)
    # Os non pilotés : ils suivent leur parent (doigts avec la main, orteils avec le pied, racine immobile).
    order = []
    seen = set()

    def visit(n):
        if n in seen:
            return
        p = fr[n]['parent']
        if p:
            visit(p)
        seen.add(n)
        order.append(n)

    for n in fr:
        visit(n)
    for n in order:
        if n not in M:
            p = fr[n]['parent']
            M[n] = M[p] if p else Matrix.Identity(4)
    return M


def _about(point, rot3):
    """Rotation rot3 autour d'un point."""
    return Matrix.Translation(point) @ rot3.to_4x4() @ Matrix.Translation(-point)


def _relaxed_fingers(fr, side, hand):
    """Main au repos : transformation (repos d'origine → repos du jeu) des phalanges, à partir de celle de la main.
    Dans le repos d'origine (bras en T), la paume regarde vers le bas (-z) : un doigt se replie vers -z."""
    palm = Vector((0.0, 0.0, -1.0))
    middle = fr[f'middle_01_{side}']['head']
    out = {}
    for finger, curls in FINGER_CURL.items():
        chain = Matrix.Identity(4)
        base = fr[f'{finger}_01_{side}']['head']
        for i, curl in enumerate(curls):
            b = fr[f'{finger}_0{i + 1}_{side}']
            d = (b['tail'] - b['head']).normalized()
            rot = Matrix.Rotation(curl, 3, d.cross(palm).normalized())
            if i == 0:
                toward = middle - base
                toward -= d * toward.dot(d)
                if toward.length > 1e-4 and FINGER_ADDUCT[finger]:
                    rot = rot @ Matrix.Rotation(FINGER_ADDUCT[finger], 3, d.cross(toward).normalized())
            chain = chain @ _about(b['head'], rot)
            girth = _scale_in_frame(b['m'].to_3x3().normalized(), FINGER_GIRTH, 1.0)
            out[f'{finger}_0{i + 1}_{side}'] = hand @ chain @ Matrix.Translation(b['head']) @ girth @ Matrix.Translation(-b['head'])
        out[f'{finger}_04_leaf_{side}'] = hand @ chain
    chain = Matrix.Identity(4)
    index = fr[f'index_01_{side}']['head']
    for i, curl in enumerate(THUMB_CURL):
        b = fr[f'thumb_0{i + 1}_{side}']
        d = (b['tail'] - b['head']).normalized()
        if i == 0:
            toward = index - b['head']
            toward -= d * toward.dot(d)
            rot = Matrix.Rotation(THUMB_ADDUCT, 3, d.cross(toward).normalized())
        else:
            rot = Matrix.Rotation(curl, 3, d.cross(palm).normalized())
        chain = chain @ _about(b['head'], rot)
        out[f'thumb_0{i + 1}_{side}'] = hand @ chain
    out[f'thumb_04_leaf_{side}'] = hand @ chain
    return out


def bake_vertices(obj, M):
    """Skinning linéaire des sommets (repère monde) avec les transformations M ; renvoie les nouvelles positions."""
    me = obj.data
    mw = obj.matrix_world
    names = {vg.index: vg.name for vg in obj.vertex_groups}
    out = np.zeros((len(me.vertices), 3))
    for v in me.vertices:
        p = mw @ v.co
        acc = Vector((0.0, 0.0, 0.0))
        tot = 0.0
        for g in v.groups:
            n = names.get(g.group)
            if n not in M or g.weight <= 0:
                continue
            acc += (M[n] @ p) * g.weight
            tot += g.weight
        out[v.index] = (acc / tot) if tot > 0 else p
    return out


def _smooth01(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def neck_lift(z):
    """Montée (m) d'un point du tronc à la hauteur z (repos du jeu) : le cou s'allonge."""
    return NECK_LIFT * _smooth01((z - NECK_SPAN[0]) / (NECK_SPAN[1] - NECK_SPAN[0]))


def stretch_neck(pos):
    """Allonge le cou des sommets recalés (tableau n × 3, repère monde), en place."""
    for p in pos:
        p[2] += neck_lift(p[2])


def apply_rest(arm, fr, M):
    """Nouvelle position de repos des os (tête, queue, roulis) d'après M."""
    import bpy
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    inv = arm.matrix_world.inverted()
    for eb in arm.data.edit_bones:
        eb.use_connect = False
    for eb in arm.data.edit_bones:
        a = fr[eb.name]
        m = M[eb.name]
        head = m @ a['head']
        tail = m @ a['tail']
        if eb.name in ('neck_01', 'Head'):
            head.z += neck_lift(head.z)
            tail.z += neck_lift(tail.z)
        z = (m.to_3x3() @ (a['m'].to_3x3() @ Vector((0, 0, 1)))).normalized()
        eb.head = inv @ head
        eb.tail = inv @ tail
        eb.align_roll(inv.to_3x3() @ z)
    bpy.ops.object.mode_set(mode='OBJECT')
