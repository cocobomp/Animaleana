# Adolescents du jeu (make_rbx.py --ado <identifiant>) : proportions d'ado et textures prêtes à teindre.
# - teen_shape : tête un peu plus grande, épaules et bas du visage un peu plus fins, buste adouci ;
# - split_texture : chaque région (haut, bas, chaussures, peau, cheveux) est ramenée à un détail neutre (couleur du
#   pixel divisée par la moyenne de sa région, × GAIN en linéaire) et un masque dit à quelle région il appartient.
#   Le jeu (avatarTint.js) multiplie ce détail par la couleur choisie ; la moyenne d'origine redonne l'original.
# Masque, corps : R haut, V bas, B chaussures ; tête et mèches : R cheveux, V brillance
# (racine de la carte spéculaire, tête seulement). Rien : peau. R et B ensemble : neutre (inchangé).
import numpy as np

GAIN = 0.4
MASK = 512
HEAD_MASK = 1024
HEAD_SCALE = 1.06
# Par personnage : épaules (facteur), zones sûres de peau et de cheveux sur la texture de tête, retouches.
# drop_body : rectangles de la texture du corps dont les faces sont retirées (doublure).
# drop : pastille (x, y, rayon) de la texture de tête dont les faces sont retirées (piercing) ; keep_body / top_body /
# skin_head : zones laissées telles quelles (ceinture, montre), du haut, ou de peau (collier).
# Rectangles (x0, y0, x1, y1), fractions de la texture, y vers le bas.
TEENS = {
    'ado_fille1': {'shoulder': 1.0, 'jeans': True,
                   # (doublure sombre du bermuda)
                   'drop_body': [(-.01, .755, .055, 1.01), (.945, .755, 1.01, 1.01)], 'bust': 0.84, 'skin': [(.42, .46, .6, .52), (.2, .55, .8, .6)],
                   'hair': [(.05, .1, .3, .3), (.7, .1, .95, .3)], 'drop': (.365, .845, .085),
                   'mirror': [(.5, .35, .62, .47), (.16, .37, .25, .52)],
                   # (bermuda : la toile descend sur les mollets, il devient un jean)
                   'patch': [((x, y, x + .34, y + .12), (x, .59, x + .34, .71)) for x in (0, .66) for y in (.69, .78, .87, .88)]},
    'ado_fille2': {'shoulder': 1.0, 'belt': True, 'bust': 0.8, 'skin': [(.42, .17, .6, .24), (.3, .55, .7, .62)],
                   'hair': [(.03, .2, .2, .4), (.8, .2, .95, .4)],
                   'keep_body': [(.34, .77, .68, .92), (.92, .28, 1, .5)],
                   'patch': [((.40, .46, .66, .64), (.40, .06, .66, .24))]},
    'ado_fille3': {'shoulder': 0.98, 'bust': 0.8, 'skin': [(.4, .18, .6, .23), (.25, .46, .75, .52)],
                   'hair': [(.1, .08, .3, .2), (.7, .08, .85, .2)], 'skin_head': [(0, .5, 1, .62), (.3, .5, .56, .68)],
                   'keep_body': [(.93, .3, 1, .5), (.34, .865, .62, 1)], 'top_body': [(.34, .81, .68, .865)]},
    'ado_garcon1': {'shoulder': 0.92, 'bust': 1.0, 'skin': [(.42, .17, .58, .21), (.3, .5, .7, .54)],
                    'hair': [(.05, .15, .2, .35), (.8, .15, .95, .35)], 'keep_body': [(.45, .9, .6, 1)],
                    # (l'homme de la source a une trentaine d'années : favoris rasés, peau lissée, front moins haut)
                    'young': 1.0, 'head': 1.09, 'fringe': (.355, .10, .645, .165, .144),
                    'shave': [((.278, .3, .352, .44), (.345, .3, .419, .44)), ((.66, .285, .737, .435), (.59, .285, .667, .435))]},
    'ado_garcon2': {'shoulder': 0.92, 'bust': 1.0, 'skin': [(.4, .18, .6, .25), (.25, .55, .75, .62)],
                    'hair': [(.05, .15, .2, .35), (.75, .15, .95, .35)], 'white_top': True},
    'ado_garcon3': {'shoulder': 0.92, 'bust': 1.0, 'skin': [(.4, .18, .6, .22), (.25, .55, .75, .62)],
                    'hair': [(.05, .1, .25, .3), (.75, .1, .95, .3)], 'keep_body': [(.38, .88, .72, 1)]},
}
SOFT_CHROMA = {'top': 0.0, 'bottom': 0.3, 'shoes': 0.25, 'skin': 1.0, 'hair': 0.6}


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bare_leg(co, edges):
    """Sommets des pièces de maillage qui descendent jusqu'en bas (la jambe nue, à part du bermuda)."""
    low = co[:, 2].copy()
    for _ in range(80):
        before = low.copy()
        np.minimum.at(low, edges[:, 0], low[edges[:, 1]])
        np.minimum.at(low, edges[:, 1], low[edges[:, 0]])
        if np.array_equal(before, low):
            break
    return low < 0.3


def long_jeans(co, calf, edges):
    """Bermuda → jean droit : sous l'ourlet, la jambe prend la largeur d'un pantalon ; l'ourlet rentre un peu."""
    bare = bare_leg(co, edges)
    side = np.where(co[:, 0] > 0, 1, -1) * 0.095
    for s in (1, -1):
        m = (np.sign(co[:, 0]) == s) & (calf > 0.5) & (co[:, 2] > 0.1) & (co[:, 2] < 0.4)
        cz = co[m, 1].mean() if m.any() else 0
        leg = (np.sign(co[:, 0]) == s) & (calf > 0.3) & (co[:, 2] < 0.53)
        dx, dy = co[:, 0] - side, co[:, 1] - cz
        r = np.maximum(np.hypot(dx, dy), 1e-5)
        want = np.interp(co[:, 2], [0.07, 0.2, 0.46, 0.53], [0.06, 0.062, 0.071, 0.078])
        # Sous la toile de l'ourlet, la jambe reste dessous (au même rayon, les deux surfaces se traversaient).
        under = bare * smooth(0.44, 0.465, co[:, 2])
        f = np.where(leg, (want + 0.002 - 0.009 * under) / r, 1.0)
        # (près du genou, on garde la forme de la cuisse)
        keep = smooth(0.49, 0.53, co[:, 2])
        f = 1 + (f - 1) * (1 - keep)
        co[:, 0] = np.where(leg, side + dx * f, co[:, 0])
        co[:, 1] = np.where(leg, cz + dy * f, co[:, 1])
    return co


def younger(co, eyes, k):
    """Traits d'adulte adoucis : bas du visage court et étroit, petit nez, grands yeux, arcade plate, joues pleines, cou fin."""
    ez = (eyes[0][2] + eyes[1][2]) / 2
    x, y, z = co[:, 0], co[:, 1], co[:, 2]
    head = smooth(1.35, 1.41, z)
    low = head * smooth(ez - 0.02, ez - 0.095, z)
    co[:, 0] = x * (1 - 0.055 * k * low)
    # Menton et bouche remontés.
    co[:, 2] = z + 0.15 * k * head * np.clip(ez - 0.045 - z, 0, 0.07)
    face = (np.abs(x) < 0.012) & (z > ez - 0.065) & (z < ez - 0.02)
    tip = co[np.where(face)[0][np.argmin(y[face])]]
    center = tip + np.array([0, 0.016, 0.004])
    d = co - center
    r = np.linalg.norm(d, axis=1)
    co -= d * (0.26 * k * (1 - smooth(0.012, 0.036, r)))[:, None]
    for e in eyes:
        d = co - np.array(e)
        r = np.linalg.norm(d, axis=1)
        co += d * (0.08 * k * (1 - smooth(0.014, 0.04, r)))[:, None]
        brow = np.exp(-(((x - e[0]) / 0.024) ** 2 + ((z - ez - 0.022) / 0.012) ** 2)) * (y < e[1])
        co[:, 1] += 0.0025 * k * brow
        cheek = np.exp(-(((x - 1.3 * e[0]) / 0.02) ** 2 + ((z - ez + 0.045) / 0.02) ** 2)) * (y < e[1] + 0.03)
        co[:, 0] += np.sign(e[0]) * 0.0022 * k * cheek
        co[:, 1] -= 0.0018 * k * cheek
    neck = smooth(1.31, 1.35, z) * (1 - smooth(1.38, 1.43, z)) * (np.abs(x) < 0.075)
    co[:, 0] *= 1 - 0.07 * k * neck
    return co


def teen_shape(co, eyes, conf, torso, calf, edges):
    """co : sommets recalés (m, z en haut, devant -y) ; eyes : centres des yeux ; torso : part du buste par sommet."""
    co = co.copy()
    ez = (eyes[0][2] + eyes[1][2]) / 2
    head = smooth(1.36, 1.42, co[:, 2])
    # Bas du visage un peu plus fin (mâchoire et menton).
    low = head * smooth(ez - 0.03, ez - 0.085, co[:, 2])
    co[:, 0] *= 1 - 0.07 * low
    # Yeux un peu plus grands : tout ce qui les entoure s'écarte d'eux, de moins en moins.
    for e in eyes:
        d = co - np.array(e)
        r = np.linalg.norm(d, axis=1)
        co += d * (0.07 * (1 - smooth(0.014, 0.04, r)))[:, None]
    if conf.get('young'):
        co = younger(co, eyes, conf['young'])
    # Haut de l'épaule : la bosse laissée par le recalage du bras est aplanie.
    bump = np.maximum(0, co[:, 2] - 1.315) * smooth(0.09, 0.14, np.abs(co[:, 0]))
    co[:, 2] -= 0.55 * bump
    if conf.get('jeans'):
        co = long_jeans(co, calf, edges)
    # Buste : le relief de devant est adouci.
    if conf['bust'] < 1:
        band = np.exp(-((co[:, 2] - 1.16) / 0.085) ** 2) * torso
        front = np.maximum(0, -co[:, 1] - 0.045)
        co[:, 1] += front * (1 - conf['bust']) * band * 1.6
    return co


def to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)


def blur(a, r):
    """Flou (trois moyennes glissantes) sur les deux premiers axes."""
    if r < 1:
        return a
    for _ in range(3):
        for ax in (0, 1):
            p = np.concatenate([np.repeat(np.take(a, [0], ax), r + 1, ax), a, np.repeat(np.take(a, [-1], ax), r, ax)], ax)
            c = np.cumsum(p, ax, dtype=np.float64)
            n = a.shape[ax]
            a = (np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), ax) - np.take(c, np.arange(0, n), ax)) / (2 * r + 1)
    return a


def box(rect, n):
    x0, y0, x1, y1 = rect
    return slice(int(y0 * n), int(y1 * n)), slice(int(x0 * n), int(x1 * n))


def uv_islands(mesh, slot):
    """Îlots de la texture pour les faces d'une matière : liste de (faces, triangles uv y vers le bas)."""
    uv = mesh.uv_layers.active.data
    parent = {}

    def find(a):
        while parent.setdefault(a, a) != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    faces = [p for p in mesh.polygons if p.material_index == slot]
    key = {}
    for p in faces:
        ks = [(round(uv[i].uv.x, 4), round(uv[i].uv.y, 4)) for i in p.loop_indices]
        key[p.index] = ks[0]
        for k in ks[1:]:
            parent[find(ks[0])] = find(k)
    out = {}
    for p in faces:
        tri = [(uv[i].uv.x % 1.0001, 1 - uv[i].uv.y % 1.0001) for i in p.loop_indices]
        out.setdefault(find(key[p.index]), []).append((p, tri))
    return list(out.values())


def raster(tris, n, target, value):
    for t in tris:
        for k in range(1, len(t) - 1):
            q = np.array([t[0], t[k], t[k + 1]]) * n
            x0, y0 = np.maximum(0, np.floor(q.min(0)).astype(int) - 1)
            x1, y1 = np.minimum(n, np.ceil(q.max(0)).astype(int) + 2)
            if x1 <= x0 or y1 <= y0:
                continue
            X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
            a, b, c = q
            d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-9:
                continue
            u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d
            v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
            target[y0:y1, x0:x1][(u > -.06) & (v > -.06) & (u + v < 1.06)] = value


def spread(zone, steps):
    """Étend chaque région hors des îlots (0 : vide) pour que les bords ne prennent pas la région voisine."""
    for _ in range(steps):
        for ax, s in ((0, 1), (0, -1), (1, 1), (1, -1)):
            r = np.roll(zone, s, ax)
            zone = np.where(zone == 0, r, zone)
    return zone


def hue_skin(lin):
    """Vraisemblance « peau claire » d'un pixel d'après sa teinte (habits du corps, jamais de la même couleur)."""
    c = to_srgb(lin)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    mx, mn = c.max(-1), c.min(-1)
    sat = (mx - mn) / np.maximum(mx, 1e-4)
    hue = np.where(mx == r, (g - b) / np.maximum(mx - mn, 1e-4), -9) * 60
    return (mx > 0.36) & (sat > 0.2) & (sat < 0.68) & (hue > 7) & (hue < 42)


def body_regions(lin, mesh, slot, weights, conf):
    """Régions du corps : d'après les os qui portent chaque îlot, et la couleur de la peau."""
    n = lin.shape[0]
    zone = np.zeros((n, n), np.int8)  # 1 haut, 2 bas, 3 chaussures, 4 peau
    for isl in uv_islands(mesh, slot):
        score = {}
        for p, _ in isl:
            for vi in p.vertices:
                for name, w in weights[vi]:
                    g = ('foot' if name.startswith(('foot', 'ball')) else 'leg' if name.startswith(('thigh', 'calf', 'pelvis'))
                         else 'hand' if name.startswith(('hand', 'thumb', 'index', 'middle', 'ring', 'pinky')) else 'top')
                    score[g] = score.get(g, 0) + w
        best = max(score, key=score.get)
        raster([t for _, t in isl], n, zone, {'foot': 3, 'leg': 2, 'hand': 4, 'top': 1}[best])
    zone = spread(zone, 10)
    skin = blur(hue_skin(lin).astype(float), 2) > 0.5
    zone = np.where((zone == 1) & skin, 4, zone)
    if conf.get('belt'):
        brown = blur((lin[..., 0] > 1.5 * lin[..., 2]).astype(float), 2) > 0.5
        zone = np.where((zone == 2) & brown, 5, zone)
    W = {'top': zone == 1, 'bottom': zone == 2, 'shoes': zone == 3, 'skin': zone == 4}
    W = {k: v.astype(float) for k, v in W.items()}
    W['neutral'] = (zone == 5).astype(float)
    for key, region in (('keep_body', 'neutral'), ('top_body', 'top')):
        for rect in conf.get(key, []):
            ys, xs = box(rect, n)
            for k in W:
                W[k][ys, xs] = float(k == region) * (zone[ys, xs] > 0)
    if conf.get('white_top'):
        c = to_srgb(lin)
        white = blur(((c.min(-1) > 0.55) & (c.max(-1) - c.min(-1) < 0.08)).astype(float), 3) > 0.5
        W['neutral'] = W['neutral'] + W['top'] * white
        W['top'] = W['top'] * ~white
    return W


def head_regions(lin, conf):
    """Régions de la tête : cheveux ou peau d'après la couleur (deux nuages de points sûrs), yeux et bouche neutres."""
    n = lin.shape[0]
    f = np.cbrt(np.maximum(blur(lin, max(1, n // 512)), 1e-6))
    feat = np.stack([f.mean(-1), f[..., 0] - f[..., 1], f[..., 1] - f[..., 2]], -1)
    like = {}
    for k in ('skin', 'hair'):
        pts = np.concatenate([feat[box(r, n)].reshape(-1, 3) for r in conf[k]])
        mu, cov = pts.mean(0), np.cov(pts.T) + np.eye(3) * 2e-4
        d = feat - mu
        like[k] = -0.5 * np.einsum('...i,ij,...j->...', d, np.linalg.inv(cov), d) - 0.5 * np.log(np.linalg.det(cov))
    hair = 1 / (1 + np.exp(np.clip(like['skin'] - like['hair'], -30, 30)))
    Y, X = np.mgrid[0:n, 0:n] / n
    # Visage sous les sourcils (paupières, narines, lèvres) : jamais des cheveux.
    face = (np.hypot((X - .5) / .14, (Y - .37) / .15) < 1) & (Y > .268)
    neck = (np.abs(X - .5) < .2) & (Y > .44) & (Y < .62)
    hair = hair * ~face * ~neck
    for rect in conf.get('skin_head', []):
        hair[box(rect, n)] = 0
    hair = blur(hair, max(1, n // 400))
    eye = ((X < .34) & (Y > .83)) | ((X < .2) & (Y > .64))
    eye &= (Y > .64)
    hair = hair * ~eye
    return {'hair': hair, 'neutral': eye.astype(float), 'skin': np.clip(1 - hair - eye, 0, 1)}


def retouch(lin, conf):
    n = lin.shape[0]
    for rect in conf.get('mirror', []):
        ys, xs = box(rect, n)
        other = lin[:, ::-1][ys, xs]
        h, w = other.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        edge = np.minimum(np.minimum(yy / h, 1 - yy / h), np.minimum(xx / w, 1 - xx / w))
        k = smooth(0.0, 0.15, edge)[..., None]
        lin[ys, xs] = lin[ys, xs] * (1 - k) + other * k
    if 'fringe' in conf:
        # Naissance des cheveux plus basse, au bord en mèches (un adulte la perd par le haut du front).
        x0, y0, x1, y1, edge = conf['fringe']
        ys, xs = box((x0, y0, x1, y1), n)
        h, w = lin[ys, xs].shape[:2]
        yy, xx = np.mgrid[0:h, 0:w] / n
        u = xx / (w / n)
        lock = 0.005 * np.sin(u * 23 + 2 * np.sin(u * 9)) + 0.0025 * np.sin(u * 97 + 1)
        k = 1 - smooth(edge + lock - 0.016, edge + lock + 0.007, yy + y0)
        k = k * smooth(0, 0.08, np.minimum(u, 1 - u))
        hair = lin[int(.1 * n):int(.1 * n) + h, int(.08 * n):int(.08 * n) + w]
        lin[ys, xs] = lin[ys, xs] * (1 - k[..., None]) + hair * k[..., None]
    for dst, src in conf.get('patch', []) + conf.get('shave', []):
        ys, xs = box(dst, n)
        yt, xt = box(src, n)
        h, w = lin[ys, xs].shape[:2]
        p = lin[yt, xt][:h, :w]
        yy, xx = np.mgrid[0:h, 0:w]
        # (fondu sur les bords, sauf au bord de la texture)
        sides = [yy / h, xx / w if dst[0] > 0 else xx * 0 + 1, 1 - xx / w if dst[2] < 1 else xx * 0 + 1,
                 1 - yy / h if dst[3] < 1 else xx * 0 + 1]
        k = smooth(0.0, 0.12, np.minimum.reduce(sides))[..., None]
        lin[ys, xs] = lin[ys, xs] * (1 - k) + p * k
    return lin


def soften_skin(lin, W, conf):
    """Peau d'adulte (barbe rasée, cernes, rides, rougeurs) ramenée à une peau lisse et égale ; yeux, sourcils, narines et
    bouche gardés."""
    if not conf.get('young'):
        return lin
    n = lin.shape[0]
    Y, X = np.mgrid[0:n, 0:n] / n
    skin = (W['skin'] * (Y < .62) * (lin.max(-1) > 0.05))[..., None]
    mean = lambda r: blur(lin * skin, int(n * r)) / np.maximum(blur(skin, int(n * r)), 1e-3)
    fine, wide = mean(.006), mean(.05)
    kept = np.zeros((n, n))
    for cx, cy, rx, ry in ((.43, .265, .055, .04), (.57, .265, .055, .04), (.5, .35, .035, .018), (.5, .405, .055, .024)):
        kept = np.maximum(kept, 1 - smooth(.75, 1.25, np.hypot((X - cx) / rx, (Y - cy) / ry)))
    k = (skin[..., 0] * (1 - kept) * conf['young'])[..., None]
    even = fine * (wide / np.maximum(fine, 1e-3)) ** 0.55
    return lin * (1 - k) + (even + (lin - fine) * 0.55) * k


def split_texture(lin, W):
    """Détail neutre (linéaire) et moyenne de chaque région."""
    lum = lambda c: c @ np.array([.2126, .7152, .0722])
    out = np.zeros_like(lin)
    total = np.zeros(lin.shape[:2])
    means = {}
    for k, w in W.items():
        if k == 'neutral':
            out += np.minimum(lin * GAIN, 1) * w[..., None]
            total += w
            continue
        s = w.sum()
        if s < 50:
            continue
        valid = w * (lin.max(-1) > 0.004)
        mean = (lin * valid[..., None]).sum((0, 1)) / max(1, valid.sum())
        means[k] = [round(float(v), 5) for v in mean]
        grey = lum(lin)[..., None] / lum(mean)
        ratio = grey + (lin / mean - grey) * SOFT_CHROMA[k]
        # Reflets écrasés en douceur (les cheveux moins clairs : leur lisière avec la peau ne doit pas briller).
        room = 0.9 if k == 'hair' else 1.5
        ratio = np.where(ratio > 1, 1 + room * (1 - np.exp(-(ratio - 1) / room)), np.maximum(ratio, 0))
        out += ratio * GAIN * w[..., None]
        total += w
    out = out / np.maximum(total, 1e-3)[..., None]
    return np.clip(out, 0, 1), means


def mask_image(W):
    z = np.zeros_like(W['skin'])
    n = W['neutral']
    m = np.stack([W.get('top', W.get('hair', z)) + n, W.get('bottom', z), W.get('shoes', z) + n], -1)
    return np.clip(m, 0, 1)
