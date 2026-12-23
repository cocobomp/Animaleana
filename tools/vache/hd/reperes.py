"""Points correspondants entre la vache de GSCreations (CC BY 4.0) et le squelette de celle du jeu.

Repère des deux : mètres, x en travers (gauche : +), y vers le haut, z vers la tête. La référence est d'abord ramenée à
1 unité = 1/110 m, sabots à y = 0. Les os du jeu ne bougent pas : l'anatomie de la référence se pose autour d'eux.
Chaque point hors du plan médian est repris en miroir.
"""
import numpy as np

REF_SCALE = 1 / 110
REF_FLOOR = -1.59

# tête : déplacée d'un bloc (échelle, puis rotation vers le bas autour du chignon)
POLL_FROM, POLL_TO = np.array([0.0, 1.505, 1.15]), np.array([0.0, 1.425, 0.79])
HEAD_SCALE, HEAD_TILT = 0.87, np.radians(4.5)
HEAD_POINTS = [
    (0, 1.505, 1.15), (0, 1.42, 1.3), (0, 1.3, 1.4), (0, 1.19, 1.5), (0, 1.06, 1.624), (0, 0.97, 1.58), (0, 0.95, 1.48),
    (0, 0.95, 1.4), (0, 0.9, 1.25), (0.15, 1.17, 1.3), (0.11, 1.309, 1.297), (0.14, 1.309, 1.31), (0.107, 1.1, 1.4),
    (0.112, 0.99, 1.5), (0.06, 1.05, 1.6), (0.15, 1.47, 1.17), (0.28, 1.62, 1.275), (0.17, 1.37, 1.12), (0.345, 1.39, 1.11),
    (0.27, 1.35, 1.12), (0.155, 1.2, 1.2),
]

# membres : par hauteur, centre (x, z) de la référence → hauteur et centre voulus sur les os du jeu
LEG_WIDTH = 1.04
FRONT = [
    (0.0, 0.183, 0.644, 0.0, 0.25, 0.345), (0.05, 0.183, 0.62, 0.05, 0.25, 0.335), (0.09, 0.185, 0.58, 0.09, 0.25, 0.312),
    (0.15, 0.181, 0.571, 0.15, 0.246, 0.3), (0.25, 0.183, 0.55, 0.245, 0.238, 0.284), (0.35, 0.181, 0.542, 0.342, 0.23, 0.266),
    (0.43, 0.185, 0.545, 0.425, 0.221, 0.25), (0.5, 0.187, 0.553, 0.505, 0.211, 0.245),
]
HIND = [
    (0.0, 0.183, -0.925, 0.0, 0.155, -0.895), (0.05, 0.183, -0.948, 0.05, 0.155, -0.905), (0.09, 0.185, -0.972, 0.09, 0.155, -0.925),
    (0.15, 0.183, -0.977, 0.15, 0.156, -0.938), (0.25, 0.183, -0.975, 0.24, 0.157, -0.95), (0.35, 0.185, -0.968, 0.325, 0.158, -0.96),
    (0.45, 0.188, -0.96, 0.41, 0.162, -0.965),
]
LEG_REACH = (0.05, 0.05)  # demi-largeurs où sont pris les quatre points de chaque hauteur (x, z)

PAIRS = [
    # grasset, pointe du jarret, coude, genou haut
    ((0.19, 0.6, -1.0), (0.168, 0.545, -1.055)), ((0.19, 0.5, -0.82), (0.17, 0.47, -0.86)), ((0.26, 0.72, -0.62), (0.255, 0.69, -0.63)),
    ((0.22, 0.8, -0.97), (0.215, 0.76, -1.02)), ((0.25, 0.62, 0.45), (0.27, 0.62, 0.13)), ((0.25, 0.68, 0.68), (0.28, 0.68, 0.37)),
    ((0.13, 0.62, 0.55), (0.14, 0.61, 0.25)),
    # dessus : garrot, dos, croupe, attache de queue ; arrière
    ((0, 1.433, 0.46), (0, 1.4, 0.23)), ((0, 1.405, 0.1), (0, 1.362, -0.08)), ((0, 1.425, -0.3), (0, 1.37, -0.38)),
    ((0, 1.497, -0.78), (0, 1.405, -0.76)), ((0, 1.465, -0.93), (0, 1.362, -0.95)), ((0.1, 1.2, -1.01), (0.1, 1.12, -1.075)),
    # dessous : ventre, poitrail, fanon, gorge
    ((0, 0.608, -0.4), (0, 0.6, -0.5)), ((0, 0.527, -0.1), (0, 0.54, -0.25)), ((0, 0.556, 0.2), (0, 0.56, 0.02)),
    ((0, 0.532, 0.5), (0, 0.56, 0.24)), ((0, 0.606, 0.8), (0, 0.62, 0.465)), ((0, 0.732, 0.9), (0, 0.735, 0.54)),
    ((0, 0.842, 1.0), (0, 0.825, 0.61)), ((0, 0.92, 1.12), (0, 0.9, 0.735)),
    # largeurs : flanc, épaule, encolure, hanche, cuisse
    ((0.379, 1.0, 0.0), (0.362, 0.93, -0.18)), ((0.342, 1.0, 0.5), (0.325, 0.98, 0.24)), ((0.33, 1.15, -0.45), (0.325, 1.12, -0.5)),
    ((0.363, 1.07, -0.62), (0.34, 1.04, -0.68)), ((0.309, 1.09, -0.9), (0.295, 1.03, -0.93)), ((0.255, 1.02, 0.8), (0.235, 1.0, 0.47)),
    ((0.175, 1.066, 1.0), (0.165, 1.06, 0.625)),
    # crinière de l'encolure
    ((0, 1.413, 0.7), (0, 1.378, 0.42)), ((0, 1.401, 0.9), (0, 1.362, 0.56)), ((0, 1.43, 1.03), (0, 1.372, 0.675)),
    # mamelle, trayons
    ((0, 0.531, -0.6), (0, 0.535, -0.68)), ((0.078, 0.465, -0.625), (0.074, 0.48, -0.69)), ((0.078, 0.51, -0.74), (0.074, 0.51, -0.81)),
    # queue
    ((0, 1.38, -1.09), (0, 1.3, -1.085)), ((0, 1.2, -1.12), (0, 1.12, -1.125)), ((0, 0.93, -1.14), (0, 0.8, -1.12)), ((0, 0.66, -1.13), (0, 0.39, -1.09)),
]


def head_move(p):
    d = np.asarray(p, float) - POLL_FROM
    c, s = np.cos(HEAD_TILT), np.sin(HEAD_TILT)
    return POLL_TO + HEAD_SCALE * np.stack([d[..., 0], d[..., 1] * c - d[..., 2] * s, d[..., 2] * c + d[..., 1] * s], -1)


def all_pairs():
    """Tous les points, miroirs compris : (référence, jeu)."""
    pairs = [(np.array(a, float), np.array(b, float)) for a, b in PAIRS]
    pairs += [(np.array(p, float), head_move(p)) for p in HEAD_POINTS]
    for rows in (FRONT, HIND):
        for y, x, z, ty, tx, tz in rows:
            for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                off = np.array([dx * LEG_REACH[0], 0, dz * LEG_REACH[1]])
                pairs.append((np.array([x, y, z]) + off, np.array([tx, ty, tz]) + off * LEG_WIDTH))
    flip = np.array([-1, 1, 1])
    both = pairs + [(a * flip, b * flip) for a, b in pairs if a[0]]
    return np.array([a for a, _ in both]), np.array([b for _, b in both])


def warp(p, soft=1e-4):
    """Plaque mince (noyau r) passant par les points."""
    a, b = all_pairs()
    n = len(a)
    k = np.linalg.norm(a[:, None] - a[None], axis=2) + soft * np.eye(n)
    one = np.hstack([np.ones((n, 1)), a])
    c = np.linalg.solve(np.block([[k, one], [one.T, np.zeros((4, 4))]]), np.vstack([b, np.zeros((4, 3))]))
    out = np.empty_like(p)
    for i in range(0, len(p), 20000):
        q = p[i:i + 20000]
        out[i:i + 20000] = np.linalg.norm(q[:, None] - a[None], axis=2) @ c[:n] + np.hstack([np.ones((len(q), 1)), q]) @ c[n:]
    return out
