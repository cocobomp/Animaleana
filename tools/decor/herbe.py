"""La photo d'herbe du sol, calculée : un vrai gazon de prairie (touffes, trèfle, brins secs, terre au fond) vu de haut sous
un ciel couvert, en une tuile sans couture. Aucune source extérieure.

    blender -b -P tools/decor/herbe.py -- <dossier de sortie> [pixels] [échantillons]

Écrit couleur.rgba (sRGB, alpha = hauteur), pente-r.gray et pente-g.gray (relief, convention OpenGL), bruts, que herbe.sh met
en WebP ; affiche la couleur moyenne (linéaire) à recopier dans GROUND_TEX (src/game/textureAssets.js).
"""
import math
import os
import sys

import bpy
import numpy as np

ARGS = sys.argv[sys.argv.index("--") + 1:]
OUT = ARGS[0]
SIZE = int(ARGS[1]) if len(ARGS) > 1 else 1024
SAMPLES = int(ARGS[2]) if len(ARGS) > 2 else 96
SPAN = 2.4  # côté de la tuile (m)
TOP = 0.16  # hauteur (m) qui vaut 1 dans l'alpha
SOIL_ALPHA = 0.14  # (jamais 0 : certains décodeurs perdent la couleur des pixels transparents)
CLUMPS = 520
FILL = 62000
STRAW = 5200
CLOVER_PATCHES = 16

rng = np.random.default_rng(11)


def periodic(freq, seed):
    """Bruit lissé qui boucle sur la tuile ; x, y en mètres."""
    grid = np.random.default_rng(seed).random((freq, freq))

    def sample(x, y):
        fx, fy = x / SPAN * freq, y / SPAN * freq
        i, j = np.floor(fx).astype(int), np.floor(fy).astype(int)
        u, v = fx - i, fy - j
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        a, b = grid[i % freq, j % freq], grid[(i + 1) % freq, j % freq]
        c, d = grid[i % freq, (j + 1) % freq], grid[(i + 1) % freq, (j + 1) % freq]
        return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v

    return sample


def blades(x, y, length, width, azimuth, lean, curl, color):
    """Des brins : quatre rangs de sommets, du pied à la pointe ; lean, curl : angle au pied et angle gagné (radians)."""
    count = len(x)
    steps = 4
    pos = np.zeros((count, steps, 2, 3))
    col = np.zeros((count, steps, 2, 3))
    px, pz = np.zeros(count), np.zeros(count)
    taper = [1.0, 0.95, 0.72, 0.08]
    shade = [0.62, 0.86, 1.0, 1.1]
    side = np.stack([-np.sin(azimuth), np.cos(azimuth)], 1)
    for k in range(steps):
        if k:
            angle = lean + curl * (k - 0.5) / (steps - 1)
            px += np.sin(angle) * length / (steps - 1)
            pz += np.cos(angle) * length / (steps - 1)
        for s, sign in enumerate((-1, 1)):
            pos[:, k, s, 0] = x + np.cos(azimuth) * px + side[:, 0] * sign * width * taper[k] / 2
            pos[:, k, s, 1] = y + np.sin(azimuth) * px + side[:, 1] * sign * width * taper[k] / 2
            pos[:, k, s, 2] = np.maximum(pz, 0.002) + (0.0012 if s else 0)
            col[:, k, s] = color * shade[k]
    base = np.arange(count)[:, None] * steps * 2
    quads = np.concatenate([base + np.array([[2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2]]) for k in range(steps - 1)])
    return pos.reshape(-1, 3), col.reshape(-1, 3), quads


def mix(a, b, k):
    return a + (b - a) * np.asarray(k)[..., None]


GREENS = np.array([[0.105, 0.16, 0.028], [0.165, 0.2, 0.036], [0.075, 0.128, 0.032], [0.135, 0.155, 0.045]])
DRY = np.array([[0.36, 0.28, 0.12], [0.26, 0.19, 0.085], [0.17, 0.115, 0.055]])


def clumps():
    """Des touffes : leurs brins partent du même pied et s'ouvrent ; chacune a son vert, sa taille et sa direction."""
    parts = []
    tall = periodic(5, 3)
    for _ in range(CLUMPS):
        cx, cy = rng.random(2) * SPAN
        size = 0.45 + 0.9 * float(tall(np.array([cx]), np.array([cy]))[0]) * rng.uniform(0.7, 1.3)
        n = int(rng.uniform(25, 80) * size)
        around = rng.random(n) * 2 * math.pi
        off = np.sqrt(rng.random(n)) * 0.08 * size
        green = mix(GREENS[rng.integers(4)], GREENS[rng.integers(4)], rng.random())
        color = green[None] * rng.uniform(0.75, 1.3, n)[:, None]
        is_dry = rng.random(n) < 0.07
        color[is_dry] = DRY[rng.integers(0, 3, is_dry.sum())] * 0.8
        wind = rng.random() * 2 * math.pi
        azimuth = around + 0.9 * np.sin(wind - around) + rng.normal(0, 0.8, n)
        parts.append(blades(
            cx + np.cos(around) * off, cy + np.sin(around) * off, rng.uniform(0.06, 0.15, n) * size, rng.uniform(0.0035, 0.0068, n),
            azimuth, rng.uniform(0.25, 0.85, n) + off * 3, rng.uniform(0.4, 1.3, n), color,
        ))
    return parts


def fill():
    """Entre les touffes : des brins courts, dans tous les sens, plus rares par endroits (la terre se devine)."""
    x, y = rng.random(FILL * 2) * SPAN, rng.random(FILL * 2) * SPAN
    dense = periodic(7, 5)(x, y) * 0.6 + periodic(19, 6)(x, y) * 0.4
    kept = rng.random(FILL * 2) < np.clip(dense * 1.7 - 0.05, 0.2, 1)
    x, y = x[kept][:FILL], y[kept][:FILL]
    n = len(x)
    hue = periodic(6, 8)(x, y) * 0.65 + rng.random(n) * 0.35
    color = mix(GREENS[2], GREENS[1], hue) * rng.uniform(0.7, 1.25, n)[:, None]
    return [blades(x, y, rng.uniform(0.03, 0.09, n), rng.uniform(0.003, 0.0056, n), rng.random(n) * 2 * math.pi, rng.uniform(0.3, 1.1, n), rng.uniform(0.2, 0.9, n), color)]


def straw():
    """Au fond, des brins morts couchés."""
    x, y = rng.random(STRAW) * SPAN, rng.random(STRAW) * SPAN
    color = DRY[rng.integers(0, 3, STRAW)] * rng.uniform(0.6, 1.1, STRAW)[:, None]
    return [blades(x, y, rng.uniform(0.04, 0.12, STRAW), rng.uniform(0.002, 0.004, STRAW), rng.random(STRAW) * 2 * math.pi, rng.uniform(1.25, 1.5, STRAW), rng.uniform(0, 0.1, STRAW), color)]


def clover():
    """Des taches de trèfle : trois folioles rondes à plat, marquées d'un croissant pâle."""
    pos, col, faces = [], [], []
    for _ in range(CLOVER_PATCHES):
        cx, cy = rng.random(2) * SPAN
        spread = rng.uniform(0.035, 0.1)
        for _ in range(int(1500 * spread)):
            lx, ly = cx + rng.normal(0, spread), cy + rng.normal(0, spread)
            z, turn, radius = rng.uniform(0.03, 0.062), rng.random() * 6.283, rng.uniform(0.0055, 0.0095)
            tone = np.array([0.075, 0.135, 0.03]) * rng.uniform(0.75, 1.3)
            for leaf in range(3):
                a = turn + leaf * 2.094
                tilt = rng.uniform(-0.25, 0.25)
                start = len(pos)
                for k in range(8):
                    b = k / 8 * 6.283
                    u, v = radius * (1.05 + math.cos(b)), radius * 0.86 * math.sin(b)
                    pos.append((lx + math.cos(a) * u - math.sin(a) * v, ly + math.sin(a) * u + math.cos(a) * v, z + tilt * u))
                    col.append(tone * (1.35 if 0.4 < u / radius < 1.3 else 1.0))
                faces.append([start + k for k in range(8)])
    return np.array(pos), np.array(col), faces


def add_mesh(name, pos, col, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(pos.tolist(), [], [list(map(int, f)) for f in faces])
    attr = mesh.color_attributes.new("teinte", "FLOAT_COLOR", "POINT")
    attr.data.foreach_set("color", np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel())
    mesh.materials.append(bpy.data.materials["herbe"])
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            o = bpy.data.objects.new(f"{name}{i}{j}", mesh)
            o.location = (i * SPAN, j * SPAN, 0)
            bpy.context.scene.collection.objects.link(o)


def materials():
    """Le brin (il laisse passer la lumière) et la carte des hauteurs."""
    leaf = bpy.data.materials.new("herbe")
    leaf.use_nodes = True
    n, link = leaf.node_tree.nodes, leaf.node_tree.links.new
    n.clear()
    tint = n.new("ShaderNodeVertexColor")
    tint.layer_name = "teinte"
    lit, through, both, out = n.new("ShaderNodeBsdfDiffuse"), n.new("ShaderNodeBsdfTranslucent"), n.new("ShaderNodeMixShader"), n.new("ShaderNodeOutputMaterial")
    both.inputs[0].default_value = 0.35
    link(tint.outputs[0], lit.inputs[0])
    link(tint.outputs[0], through.inputs[0])
    link(lit.outputs[0], both.inputs[1])
    link(through.outputs[0], both.inputs[2])
    link(both.outputs[0], out.inputs[0])
    high = bpy.data.materials.new("hauteur")
    high.use_nodes = True
    n, link = high.node_tree.nodes, high.node_tree.links.new
    n.clear()
    place, split, scale, glow, out = n.new("ShaderNodeNewGeometry"), n.new("ShaderNodeSeparateXYZ"), n.new("ShaderNodeMath"), n.new("ShaderNodeEmission"), n.new("ShaderNodeOutputMaterial")
    scale.operation = "MULTIPLY"
    scale.inputs[1].default_value = 1 / TOP
    link(place.outputs["Position"], split.inputs[0])
    link(split.outputs[2], scale.inputs[0])
    link(scale.outputs[0], glow.inputs["Color"])
    link(glow.outputs[0], out.inputs[0])


def soil():
    """La terre, au fond."""
    k = 97
    xs, ys = np.meshgrid(np.linspace(0, SPAN, k), np.linspace(0, SPAN, k), indexing="ij")
    tone = periodic(23, 9)(xs, ys) * 0.6 + periodic(48, 10)(xs, ys) * 0.4
    col = mix(np.array([0.03, 0.021, 0.012]), np.array([0.085, 0.06, 0.034]), tone)
    pos = np.stack([xs, ys, tone * 0.012], -1).reshape(-1, 3)
    faces = [(i * k + j, (i + 1) * k + j, (i + 1) * k + j + 1, i * k + j + 1) for i in range(k - 1) for j in range(k - 1)]
    add_mesh("terre", pos, col.reshape(-1, 3), faces)


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials()
    offset, parts = 0, {"pos": [], "col": [], "faces": []}
    for pos, col, quads in clumps() + fill() + straw():
        parts["pos"].append(pos)
        parts["col"].append(col)
        parts["faces"].append(quads + offset)
        offset += len(pos)
    add_mesh("brins", np.concatenate(parts["pos"]), np.concatenate(parts["col"]), np.concatenate(parts["faces"]))
    add_mesh("trefle", *clover())
    soil()
    s = bpy.context.scene
    camera = bpy.data.objects.new("vue", bpy.data.cameras.new("vue"))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = SPAN
    camera.location = (SPAN / 2, SPAN / 2, 2)
    s.collection.objects.link(camera)
    s.camera = camera
    s.world = bpy.data.worlds.new("ciel")
    s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    s.render.engine = "CYCLES"
    s.cycles.device = "CPU"
    s.cycles.use_denoising = False
    s.cycles.max_bounces = 3
    s.render.resolution_x = s.render.resolution_y = SIZE
    s.render.image_settings.file_format = "OPEN_EXR"
    s.render.image_settings.color_depth = "32"
    return s


def render(s, name, samples, override=None):
    """Une passe, en linéaire : tableau SIZE × SIZE × 3, première ligne en haut."""
    s.cycles.samples = samples
    s.view_layers[0].material_override = override
    s.render.filepath = os.path.join(OUT, f"{name}.exr")
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(s.render.filepath)
    data = np.empty(SIZE * SIZE * image.channels, np.float32)
    image.pixels.foreach_get(data)
    return data.reshape(SIZE, SIZE, image.channels)[::-1, :, :3]


def srgb(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)


def main():
    os.makedirs(OUT, exist_ok=True)
    s = scene()
    color = render(s, "couleur", SAMPLES)
    height = render(s, "hauteur", 24, bpy.data.materials["hauteur"])[..., 0]
    mean = color.reshape(-1, 3).mean(0)
    gain = 0.115 / float(mean @ np.array([0.2126, 0.7152, 0.0722]))
    color = color * gain
    top = np.percentile(height, 99.7)
    alpha = SOIL_ALPHA + (1 - SOIL_ALPHA) * np.clip(height / top, 0, 1)
    rgba = np.concatenate([srgb(color), alpha[..., None]], -1)
    (rgba * 255 + 0.5).astype(np.uint8).tofile(os.path.join(OUT, "couleur.rgba"))
    metres = height * TOP / (SPAN / SIZE)
    slope = np.stack([np.roll(metres, 1, 1) - np.roll(metres, -1, 1), np.roll(metres, -1, 0) - np.roll(metres, 1, 0)], -1) / 2
    normal = slope / np.sqrt(1 + (slope ** 2).sum(-1, keepdims=True))
    relief = ((normal * 0.5 + 0.5) * 255 + 0.5).clip(0, 255).astype(np.uint8)
    relief[..., 0].tofile(os.path.join(OUT, "pente-r.gray"))
    relief[..., 1].tofile(os.path.join(OUT, "pente-g.gray"))
    print("MOYENNE", [round(float(v), 4) for v in np.clip(color, 0, 1).reshape(-1, 3).mean(0)], "hauteur moyenne", round(float(alpha.mean()), 3), "haut", round(float(top), 3))


main()
