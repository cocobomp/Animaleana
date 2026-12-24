# Fabrique public/sounds/*.mp3 à partir des enregistrements CC0 de BigSoundBank (Joseph Sardin).
# Usage : uv run --with numpy python3 tools/sons/build.py <dossier cache> [noms…] (depuis la racine du dépôt ; sans nom : tous)
# Chaque son : (nom, numéro BigSoundBank, début s, durée s, fondu de fin s, et s'il y a du vent ou un moteur derrière, la
# fréquence en Hz sous laquelle on coupe). Les nappes (LOOPS) bouclent sans à-coup.
import os
import subprocess
import sys

import numpy as np

SR = 44100
OUT = 'public/sounds'
CUTS = [
    # cheval : hennissements, petits appels doux, souffle
    ('horse-neigh-1', '0863', 0, 3.1, 0.3),
    ('horse-neigh-2', '1542', 0, 1.6, 0.2),
    ('horse-neigh-3', '1541', 0, 1.1, 0.15),
    ('horse-neigh-4', '0284', 0, 1.7, 0.2),
    ('horse-nicker-1', '1215', 0, 1.8, 0.2),
    ('horse-nicker-2', '1212', 0, 1.65, 0.2),
    ('horse-nicker-3', '1214', 0, 1.5, 0.2),
    ('horse-snort', '1543', 0, 0.69, 0.1),
    # vache
    ('cow-1', '2383', 1.0, 1.9, 0.3),
    ('cow-2', '2382', 1.0, 1.6, 0.3),
    ('cow-3', '2384', 0.7, 2.0, 0.3),
    ('cow-4', '2386', 0.4, 2.0, 0.3),
    # mouton
    ('sheep-1', '2343', 0, 0.85, 0.1),
    ('sheep-2', '2345', 0, 0.88, 0.1),
    ('sheep-3', '2347', 0, 0.91, 0.1),
    ('sheep-4', '2348', 0, 0.97, 0.1),
    # chèvre, chevreau
    ('goat-1', '0279', 0.15, 1.05, 0.15),
    ('goat-2', '0280', 0.25, 0.8, 0.15),
    ('goat-sad', '0880', 10.45, 0.75, 0.15),
    ('goat-kid', '1379', 0.05, 0.75, 0.1),
    # chien
    ('dog-bark-1', '2352', 1.45, 0.35, 0.08),
    ('dog-bark-2', '2352', 2.65, 0.32, 0.08),
    ('dog-bark-3', '1060', 0.28, 0.5, 0.08),
    ('dog-growl', '0682', 0.7, 0.5, 0.08),
    ('dog-whine-1', '1544', 0.72, 0.26, 0.06),
    ('dog-whine-2', '1544', 8.03, 0.28, 0.06),
    # chat
    ('cat-meow-1', '1890', 0, 2.37, 0.2),
    ('cat-meow-2', '1891', 0, 1.79, 0.2),
    ('cat-meow-3', '1895', 0, 1.28, 0.15),
    ('cat-meow-4', '1898', 0, 1.76, 0.2),
    ('cat-sad', '0098', 2.15, 0.55, 0.1),
    ('cat-purr', '0436', 2.0, 2.4, 0.5),
    # petit chien (chiots, petites races), chaton de trois semaines
    ('dog-small-1', '0612', 0.14, 0.66, 0.08),
    ('dog-small-2', '0612', 7.33, 0.6, 0.08),
    ('dog-small-3', '0612', 9.27, 0.28, 0.06),
    ('dog-small-4', '0612', 25.76, 0.27, 0.06),
    ('kitten-1', '0390', 0.03, 0.66, 0.06, 300),
    ('kitten-2', '0390', 2.42, 0.78, 0.06, 300),
    ('kitten-3', '0390', 5.82, 0.44, 0.05, 300),
    ('kitten-4', '0390', 7.08, 0.46, 0.05, 300),
    # poules : tranquilles, l'œuf du matin (« cot cot cot codêt »), dérangées ; coq
    ('hen-calm-1', '1039', 1.02, 1.05, 0.12, 250),
    ('hen-calm-2', '1039', 3.2, 1.12, 0.12, 250),
    ('hen-calm-3', '0282', 16.32, 1.1, 0.12, 250),
    ('hen-proud-1', '0282', 13.48, 1.72, 0.15, 250),
    ('hen-proud-2', '0282', 9.24, 1.45, 0.15, 250),
    ('hen-fuss-1', '0453', 0, 0.98, 0.06),
    ('hen-fuss-2', '0453', 1.9, 1.3, 0.06),
    ('rooster-1', '0283', 0, 2.35, 0.2, 250),
    ('rooster-2', '0440', 0.18, 2.0, 0.2, 250),
    # canard, goélands du port
    ('duck-1', '0276', 5.62, 0.31, 0.06, 350),
    ('duck-2', '0276', 6.08, 0.24, 0.06, 350),
    ('duck-3', '0276', 2.84, 0.24, 0.06, 350),
    ('gull-1', '2573', 110.2, 4.5, 0.4, 500),
    ('gull-2', '2573', 15.2, 1.1, 0.25, 500),
    # sa bouche : claquements de langue, petits bisous
    ('tongue-click-1', '1038', 0.84, 0.16, 0.05),
    ('tongue-click-2', '1038', 3.52, 0.16, 0.05),
    ('tongue-click-3', '1038', 5.07, 0.16, 0.05),
    ('tongue-click-4', '1038', 0.1, 0.16, 0.05),
    ('kiss-1', '2198', 0, 0.25, 0.05),
    ('kiss-2', '2201', 0, 0.32, 0.05),
    # lapin : un coup de patte
    ('rabbit-thump', '1376', 7.0, 0.22, 0.06),
    # pas
    ('step-grass-1', '1253', 2.9, 0.6, 0.12),
    ('step-grass-2', '1253', 4.83, 0.56, 0.12),
    ('step-dirt-1', '0510', 0.25, 0.5, 0.1),
    ('step-dirt-2', '0510', 3.02, 0.35, 0.08),
    ('step-wood-1', '0165', 3.52, 0.22, 0.06),
    ('step-wood-2', '0165', 4.84, 0.2, 0.06),
    ('step-snow-1', '3363', 0.11, 0.26, 0.06),
    ('step-snow-2', '3363', 2.91, 0.3, 0.06),
    ('step-hoof-1', '1854', 11.62, 0.22, 0.08),
    ('step-hoof-2', '1854', 13.82, 0.22, 0.08),
    # corvées et ferme
    ('broom-1', '0024', 0.3, 0.85, 0.15),
    ('broom-2', '0024', 3.0, 0.75, 0.15),
    ('broom-3', '0024', 5.6, 0.72, 0.15),
    ('brush-1', '1856', 7.5, 0.62, 0.12),
    ('brush-2', '1856', 10.64, 0.5, 0.1),
    ('drop', '1384', 4.43, 0.25, 0.06),
    ('splash', '1529', 0.05, 0.75, 0.2),
    ('bucket', '0543', 3.35, 0.4, 0.1),
    ('owl', '1764', 0.1, 0.85, 0.15),
    ('thunder', '3113', 0.95, 4.0, 1.2),
    # sons de l'interface : vraies pièces, vrai clic, carillon, applaudissements ; le cheval qui croque
    ('coin-1', '0339', 0, 0.7, 0.15),
    ('coin-2', '0340', 0, 0.45, 0.1),
    ('coin-3', '0341', 0, 0.75, 0.15),
    ('click', '1742', 0, 0.12, 0.04),
    ('chime-1', '2086', 0.1, 1.3, 0.5),
    ('chime-2', '2087', 0.8, 1.2, 0.5),
    ('applause', '2363', 0.3, 3.0, 1.2),
    ('horse-eat', '1847', 3.3, 2.2, 0.3),
]
LOOPS = [
    # nom, numéro, début, durée de la boucle, fondu croisé
    ('amb-birds', '0999', 40, 30, 2),
    ('amb-crickets', '1880', 60, 24, 2),
    ('amb-rain', '1289', 20, 20, 1.5),
    # sabots sous le cavalier, un pas, un trot et un galop réguliers (fondu court : le rythme reste net)
]


def fetch(cache, num):
    for ext in ('flac', 'mp3'):
        p = os.path.join(cache, f'{num}.{ext}')
        if os.path.exists(p) and os.path.getsize(p) > 0:
            return p
    for ext in ('flac', 'mp3'):
        p = os.path.join(cache, f'{num}.{ext}')
        r = subprocess.run(['curl', '-sfL', '-m', '120', '-o', p, f'https://bigsoundbank.com/UPLOAD/{ext}/{num}.{ext}'])
        if r.returncode == 0 and os.path.getsize(p) > 0:
            return p
        if os.path.exists(p):
            os.remove(p)
    raise RuntimeError(f'son {num} introuvable sur BigSoundBank')


def read(path, start, dur, low=20):
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(dur), '-i', path, '-ac', '1', '-ar', str(SR),
         '-af', f'highpass=f={low},highpass=f={low}', '-f', 'f32le', '-'],
        capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def encode(x, name, bitrate):
    x = x / max(1e-6, np.abs(x).max()) * 0.89  # crête à -1 dB
    subprocess.run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
         '-af', 'highpass=f=50', '-c:a', 'libmp3lame', '-b:a', bitrate, os.path.join(OUT, f'{name}.mp3')],
        input=x.astype(np.float32).tobytes(), check=True)


def lead_in(x):
    """Échantillon où le son commence vraiment (10 ms avant le premier passage à -32 dB de la crête)."""
    loud = np.nonzero(np.abs(x) > np.abs(x).max() * 0.025)[0]
    return max(0, int(loud[0]) - int(0.01 * SR)) if len(loud) else 0


def one_shot(cache, name, num, start, dur, fade, low=20):
    x = read(fetch(cache, num), start, dur, low)
    x = x[lead_in(x):]
    fin = min(len(x), int(0.004 * SR))
    x[:fin] *= np.linspace(0, 1, fin)
    fo = min(len(x), int(fade * SR))
    x[-fo:] *= np.linspace(1, 0, fo) ** 2
    encode(x, name, '96k')


def loop(cache, name, num, start, dur, xfade):
    x = read(fetch(cache, num), start, dur + xfade)
    n, X = int(dur * SR), int(xfade * SR)
    r = x[X:X + n].copy()
    t = np.linspace(0, 1, X)
    r[-X:] = r[-X:] * np.sqrt(1 - t) + x[:X] * np.sqrt(t)
    encode(r, name, '64k')


def main():
    cache, wanted = sys.argv[1], set(sys.argv[2:])
    os.makedirs(cache, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    cuts = [c for c in CUTS if not wanted or c[0] in wanted]
    loops = [c for c in LOOPS if not wanted or c[0] in wanted]
    for c in cuts:
        one_shot(cache, *c)
    for c in loops:
        loop(cache, *c)
    print(f'{len(cuts) + len(loops)} sons dans {OUT}')


if __name__ == '__main__':
    main()
