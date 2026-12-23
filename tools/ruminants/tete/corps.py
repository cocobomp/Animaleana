"""Corps de la chèvre retouché (numpy seulement, appelé par affiner.py) : le gabarit avait le dos d'un tuyau et quatre
trayons. Ici : garrot, dos un peu creux, pointes des hanches et des fesses, croupe qui descend, creux du flanc, ventre
de ruminant, gorge plus fine, genoux et jarrets marqués, canons fins, et deux trayons. Mètres, modèle au repos : z vers la
tête, y vers le haut, x vers la gauche."""
import numpy as np

# Bosses et creux : centre (x du côté gauche), rayons, poussée (x vers l'extérieur).
BUMPS = [
    ((0.0, 0.76, 0.06), (0.05, 0.06, 0.12), (0, 0.013, 0)),            # garrot
    ((0.0, 0.75, -0.17), (0.12, 0.05, 0.1), (0, -0.012, 0)),           # dos un peu creux
    ((0.115, 0.69, -0.41), (0.04, 0.04, 0.045), (0.014, 0.018, 0)),    # pointe de la hanche
    ((0.06, 0.655, -0.575), (0.035, 0.035, 0.035), (0.008, 0.008, -0.014)),  # pointe de la fesse
    ((0.13, 0.665, -0.29), (0.05, 0.05, 0.075), (-0.022, -0.006, 0)),  # creux du flanc
    ((0.09, 0.69, -0.51), (0.04, 0.04, 0.05), (-0.01, -0.012, 0)),     # entre la hanche et la fesse
    ((0.13, 0.45, -0.17), (0.09, 0.12, 0.17), (0.018, 0, 0)),          # ventre large
    ((0.0, 0.32, -0.14), (0.16, 0.07, 0.2), (0, -0.013, 0)),          # ventre bas
    ((0.0, 0.44, 0.22), (0.07, 0.08, 0.06), (0, -0.006, 0.018)),       # poitrail
    ((0.0, 0.57, 0.37), (0.09, 0.06, 0.09), (0, 0.022, 0)),            # gorge plus fine
    ((0.08, 0.62, 0.3), (0.05, 0.08, 0.1), (-0.01, 0, 0)),             # encolure plate
    ((0.095, 0.62, 0.1), (0.05, 0.07, 0.05), (0.008, 0, 0)),           # épaule
]
CROUP = {'from': -0.42, 'to': -0.64, 'drop': 0.03}
KNEE, HOCK = (0.2, 0.078), (0.283, -0.6)   # hauteur et z du genou, de la pointe du jarret
LEG_X = {'front': 0.068, 'hind': 0.11}
FRONT_TEAT = {'z': (-0.418, -0.383), 'x': (0.022, 0.052), 'top': 0.306}
TEAT_SHIFT = 0.05   # les deux trayons gardés avancent sous la mamelle, visibles devant la cuisse


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def around(q, at, radii):
    return np.exp(-np.sum(((q - np.array(at)) / np.array(radii)) ** 2))


def sculptBody(pos, share):
    """pos : sommets ; share(i, noms) : part de peau portée par ces os. Renvoie les indices déplacés."""
    moved = []
    for i, p in enumerate(pos):
        side = 1 if p[0] >= 0 else -1
        q = p * [side, 1, 1]
        body = 1 - share(i, ['head', 'jaw', 'beard', 'earL', 'earR', 'eyeL', 'eyeR', 'udder', 'tail1'])
        shank = share(i, [f'{b}{s}' for b in ('radius', 'metacarpus', 'toes', 'metatarsus', 'htoes') for s in 'LR'])
        d = np.zeros(3)
        for at, radii, push in BUMPS:
            d += np.array(push) * around(q, at, radii) * body * (1 - shank)
        d[0] *= min(1, q[0] / 0.02)  # (la ligne du dos et du ventre reste au milieu)
        d[1] -= CROUP['drop'] * smooth(CROUP['from'], CROUP['to'], q[2]) * smooth(0.56, 0.68, q[1]) * body
        d += shape_leg(q) * shank
        if share(i, ['udder']) > 0.5 and q[1] < FRONT_TEAT['top'] and FRONT_TEAT['z'][0] < q[2] < FRONT_TEAT['z'][1]:
            d[1] += (FRONT_TEAT['top'] - q[1]) * 0.96 + 0.006
        elif share(i, ['udder']) > 0.5 and q[2] < -0.5:
            d[2] += TEAT_SHIFT * smooth(0.335, 0.312, q[1])
        if np.linalg.norm(d) > 1e-5:
            pos[i] = p + d * [side, 1, 1]
            moved.append(i)
    return moved


def shape_leg(q):
    """Genou et jarret plus larges, canon plus fin entre l'articulation et le boulet."""
    front = q[2] > -0.2
    y, z = KNEE if front else HOCK
    x = LEG_X['front' if front else 'hind']
    axis = 0.078 if front else -0.572
    joint = np.exp(-((q[1] - y) / 0.03) ** 2)
    cannon = np.exp(-((q[1] - 0.145) / 0.035) ** 2)
    grow = 0.12 * joint - 0.12 * cannon
    d = np.array([(q[0] - x) * grow, 0, (q[2] - axis) * grow])
    if not front:
        d[2] -= 0.008 * np.exp(-((q[1] - y) / 0.025) ** 2) * smooth(-0.575, -0.6, q[2])
    return d
