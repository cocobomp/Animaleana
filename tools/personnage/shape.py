# Silhouettes des trois corps (enfant, femme, homme) : le corps recalé (retarget.py) est d'abord lissé (plus de
# muscles), puis chaque partie (tronc, bras, jambes) est ramenée vers une section dessinée à la main, hauteur par
# hauteur. Le tronc et les jambes décrivent déjà l'extérieur des habits (tee-shirt ample, pantalon droit) : ils
# deviennent lisses, sans plis, et la silhouette ne dépend plus de celle du modèle d'origine (adulte musclé).
# Près des jointures (aisselles, entrejambe, cou), les sommets mêlent plusieurs os : ils gardent une part de leur
# forme lissée, puis un dernier lissage fond les raccords.
# Repère Blender : z vers le haut, le personnage regarde -y (devant : y < 0).

import math

import numpy as np

# Tronc : (hauteur, demi-largeur, demi-profondeur devant, demi-profondeur derrière). Arrondi des sections : EXP.
TORSO = {
    'child': [
        (0.74, 0.146, 0.092, 0.098), (0.80, 0.152, 0.100, 0.104), (0.86, 0.156, 0.106, 0.102),
        (0.95, 0.158, 0.112, 0.098), (1.05, 0.158, 0.114, 0.096), (1.15, 0.160, 0.110, 0.094),
        (1.24, 0.168, 0.100, 0.092), (1.30, 0.176, 0.090, 0.088), (1.34, 0.158, 0.078, 0.078),
        (1.365, 0.118, 0.066, 0.066), (1.385, 0.074, 0.056, 0.058), (1.41, 0.056, 0.050, 0.054),
        (1.46, 0.054, 0.048, 0.052),
    ],
    'woman': [
        (0.74, 0.164, 0.092, 0.108), (0.83, 0.178, 0.098, 0.118), (0.91, 0.160, 0.090, 0.098),
        (0.99, 0.130, 0.080, 0.082), (1.06, 0.132, 0.086, 0.080), (1.14, 0.146, 0.114, 0.086),
        (1.21, 0.154, 0.120, 0.088), (1.28, 0.172, 0.096, 0.088), (1.335, 0.188, 0.082, 0.082),
        (1.37, 0.150, 0.066, 0.070), (1.392, 0.072, 0.052, 0.054), (1.42, 0.050, 0.046, 0.048),
        (1.48, 0.048, 0.044, 0.047),
    ],
    'man': [
        (0.74, 0.150, 0.090, 0.098), (0.82, 0.158, 0.098, 0.102), (0.90, 0.160, 0.102, 0.098),
        (0.98, 0.162, 0.104, 0.096), (1.08, 0.170, 0.108, 0.098), (1.18, 0.186, 0.112, 0.102),
        (1.26, 0.208, 0.108, 0.102), (1.32, 0.230, 0.098, 0.098), (1.365, 0.192, 0.080, 0.082),
        (1.392, 0.090, 0.062, 0.064), (1.42, 0.060, 0.054, 0.056), (1.48, 0.057, 0.052, 0.055),
    ],
}
# Jambes (pantalon) : (hauteur, rayon côté, rayon devant/derrière).
LEG = {
    'child': [(0.80, 0.096, 0.098), (0.70, 0.090, 0.092), (0.56, 0.080, 0.082), (0.44, 0.073, 0.075), (0.30, 0.071, 0.073), (0.16, 0.070, 0.072), (0.10, 0.070, 0.072)],
    'woman': [(0.80, 0.090, 0.092), (0.70, 0.080, 0.084), (0.56, 0.068, 0.070), (0.44, 0.058, 0.060), (0.30, 0.056, 0.058), (0.16, 0.054, 0.056), (0.10, 0.054, 0.056)],
    'man': [(0.80, 0.090, 0.092), (0.70, 0.086, 0.088), (0.56, 0.074, 0.076), (0.44, 0.064, 0.066), (0.30, 0.062, 0.064), (0.16, 0.060, 0.062), (0.10, 0.060, 0.062)],
}
# Bras nus : (hauteur, rayon côté, rayon devant/derrière).
ARM = {
    'child': [(1.32, 0.060, 0.062), (1.22, 0.056, 0.058), (1.12, 0.051, 0.053), (1.03, 0.047, 0.049), (0.95, 0.046, 0.047), (0.86, 0.040, 0.039), (0.82, 0.035, 0.032)],
    'woman': [(1.32, 0.048, 0.050), (1.22, 0.043, 0.045), (1.12, 0.039, 0.041), (1.03, 0.035, 0.037), (0.95, 0.035, 0.036), (0.86, 0.030, 0.028), (0.82, 0.027, 0.024)],
    'man': [(1.32, 0.056, 0.058), (1.22, 0.050, 0.052), (1.12, 0.045, 0.047), (1.03, 0.040, 0.042), (0.95, 0.042, 0.042), (0.86, 0.035, 0.032), (0.82, 0.031, 0.027)],
}
# Arrondi des sections du tronc : > 2, un peu carrées (habit) ; 2, ellipse. L'enfant, plus rond : son tee-shirt
# ne fait pas une boîte.
EXP = {'child': 2.15, 'woman': 2.4, 'man': 2.4}
PURE = (0.5, 0.85)  # part du poids de la partie : en dessous, forme lissée gardée ; au-dessus, section dessinée
LIMB_TOP = {'arm': 1.24, 'leg': 0.78}  # au-dessus : fondu vers la forme lissée (épaule, entrejambe)

TORSO_BONES = ('pelvis', 'spine', 'neck', 'Head', 'clavicle')


def _part_of(name):
    if name.startswith(TORSO_BONES):
        return 'torso'
    for side in ('l', 'r'):
        if name in (f'upperarm_{side}', f'lowerarm_{side}'):
            return f'arm_{side}'
        if name in (f'thigh_{side}', f'calf_{side}'):
            return f'leg_{side}'
    return 'other'


def _interp(table, z):
    zs = [r[0] for r in table]
    if zs[0] > zs[-1]:
        table = table[::-1]
        zs = zs[::-1]
    cols = list(zip(*table))[1:]
    return [float(np.interp(z, zs, c)) for c in cols]


def _section_radius(theta, w, df, db, n=2.0):
    """Rayon d'une super-ellipse (demi-axes w en x, df devant (y < 0), db derrière) dans la direction theta."""
    c = math.cos(theta)
    s = math.sin(theta)
    d = df if s < 0 else db
    return 1.0 / ((abs(c) / w) ** n + (abs(s) / d) ** n) ** (1.0 / n)


def _smoothstep(x, a, b):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _neighbours(bm):
    rows = []
    cols = []
    for v in bm.verts:
        for e in v.link_edges:
            rows.append(v.index)
            cols.append(e.other_vert(v).index)
    return np.array(rows), np.array(cols)


def taubin(bm, mask, iterations, lam=0.5, mu=-0.53):
    """Lissage de Taubin (ne rétrécit pas) des sommets marqués."""
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    pts = np.array([v.co[:] for v in bm.verts])
    rows, cols = _neighbours(bm)
    deg = np.maximum(np.bincount(rows, minlength=len(pts)), 1).astype(float)[:, None]
    for _ in range(iterations):
        for f in (lam, mu):
            acc = np.zeros_like(pts)
            np.add.at(acc, rows, pts[cols])
            pts[mask] += f * (acc / deg - pts)[mask]
    for v in bm.verts:
        v.co = pts[v.index]


def shape(bm, dl, names, axes, kind, smooth=24, limit=1.46):
    """Lissage puis sections dessinées. axes : {partie: ((x, y) en haut, (x, y) en bas, z haut, z bas)} ; au-dessus de
    limit (la tête d'origine, retirée ensuite), rien ne bouge."""
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    part = []
    purity = []
    for v in bm.verts:
        acc = {}
        tot = 0.0
        for g, w in v[dl].items():
            p = _part_of(names.get(g, ''))
            acc[p] = acc.get(p, 0.0) + w
            tot += w
        best = max(acc, key=acc.get) if acc else 'other'
        part.append(best)
        purity.append(acc.get(best, 0.0) / tot if tot else 0.0)
    movable = np.array([p != 'other' and v.co.z < limit for p, v in zip(part, bm.verts)])
    taubin(bm, movable, smooth)
    for v, p, pu in zip(bm.verts, part, purity):
        if p == 'other' or v.co.z > limit:
            continue
        kind_part = p.split('_')[0]
        top, bottom, z0, z1 = axes[p]
        k = 0.0 if z0 == z1 else min(1.0, max(0.0, (z0 - v.co.z) / (z0 - z1)))
        cx = top[0] + (bottom[0] - top[0]) * k
        cy = top[1] + (bottom[1] - top[1]) * k
        dx = v.co.x - cx
        dy = v.co.y - cy
        r = math.hypot(dx, dy)
        if r < 1e-6:
            continue
        th = math.atan2(dy, dx)
        if kind_part == 'torso':
            w, df, db = _interp(TORSO[kind], v.co.z)
            target = _section_radius(th, w, df, db, EXP[kind])
            t = _smoothstep(pu, *PURE)
        else:
            table = LEG[kind] if kind_part == 'leg' else ARM[kind]
            rs, rf = _interp(table, v.co.z)
            target = _section_radius(th, rs, rf, rf, 2.0)
            t = _smoothstep(pu, *PURE) * (1.0 - _smoothstep(v.co.z, LIMB_TOP[kind_part], LIMB_TOP[kind_part] + 0.08))
        nr = r + (target - r) * t
        v.co.x = cx + dx / r * nr
        v.co.y = cy + dy / r * nr
    # Raccords fondus (jointures), sans toucher aux mains ni aux pieds.
    taubin(bm, movable, 6)
