# Fabrique toutes les icônes et les écrans de lancement à partir des 3 images sources de assets/ :
#   assets/icon-only.png        1024 × 1024, sans transparence : l'icône entière (App Store, iPhone, site,
#                               et store/icone-512.png pour la fiche Google Play)
#   assets/icon-foreground.png  1024 × 1024, transparente : le premier plan de l'icône adaptative d'Android
#                               (la tête et le cœur dans le cercle du milieu, 66/108 de la largeur)
#   assets/icon-background.png  1024 × 1024 : le fond de l'icône adaptative d'Android
# Usage (depuis la racine du dépôt, Pillow installé : pip install pillow) : python3 tools/icone/generer.py
import base64, glob, io, os
from PIL import Image, ImageDraw

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
VERT = (47, 90, 70)                      # #2f5a46, la couleur de l'appli
R = 'android/app/src/main/res'
icon = Image.open('assets/icon-only.png').convert('RGB')
fg = Image.open('assets/icon-foreground.png').convert('RGBA')
bg = Image.open('assets/icon-background.png').convert('RGB')
assert icon.size == fg.size == bg.size == (1024, 1024)

def mask(size, kind, radius=0):
    m = Image.new('L', (size * 4, size * 4), 0); d = ImageDraw.Draw(m)
    if kind == 'circle': d.ellipse([0, 0, size * 4 - 1, size * 4 - 1], fill=255)
    else: d.rounded_rectangle([0, 0, size * 4 - 1, size * 4 - 1], radius=int(radius * 4), fill=255)
    return m.resize((size, size), Image.LANCZOS)

def shaped(size, kind='rounded'):
    """L'icône à la taille voulue, coins arrondis comme sur iOS (110/512) ou ronde, le reste transparent."""
    out = icon.resize((size, size), Image.LANCZOS).convert('RGBA')
    out.putalpha(mask(size, kind, size * 110 / 512))
    return out

full = bg.convert('RGBA'); full.alpha_composite(fg)    # l'icône adaptative entière (108 dp), fond + premier plan

def adaptive_view(size, view=72):
    """Le milieu de l'icône adaptative (view dp sur 108), carré et sans transparence."""
    v = round(1024 * view / 108); o = (1024 - v) // 2
    return full.crop((o, o, o + v, o + v)).resize((size, size), Image.LANCZOS).convert('RGB')

def adaptive_round(size):
    """L'icône adaptative vue comme sur un téléphone : les 72 dp du milieu, en rond."""
    out = adaptive_view(size).convert('RGBA'); out.putalpha(mask(size, 'circle')); return out

def on_green(w, h, s):
    """Fond vert de l'appli avec l'icône arrondie de s pixels au centre (écrans de lancement)."""
    c = Image.new('RGB', (w, h), VERT); ic = shaped(s)
    c.paste(ic, ((w - s) // 2, (h - s) // 2), ic); return c

def save(im, path, **kw):
    im.save(path, optimize=True, **kw); print(path, im.size, im.mode)

# Écrans de lancement (sources, iOS)
splash = on_green(2732, 2732, 640)
save(splash, 'assets/splash.png'); save(splash, 'assets/splash-dark.png')
for f in sorted(glob.glob('ios/App/App/Assets.xcassets/Splash.imageset/*.png')): save(splash, f)
# iOS : l'icône sans transparence (l'App Store refuse une icône avec un canal alpha)
save(icon, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png')
# Android : icônes (Android 7 : carré arrondi et rond ; Android 8 et plus : adaptative)
for d, (leg, ad) in {'mdpi': (48, 108), 'hdpi': (72, 162), 'xhdpi': (96, 216), 'xxhdpi': (144, 324), 'xxxhdpi': (192, 432)}.items():
    p = f'{R}/mipmap-{d}'
    save(shaped(leg), f'{p}/ic_launcher.png')
    save(adaptive_round(leg), f'{p}/ic_launcher_round.png')   # en rond, le cœur de l'icône entière serait coupé
    save(fg.resize((ad, ad), Image.LANCZOS), f'{p}/ic_launcher_foreground.png')
    save(bg.resize((ad, ad), Image.LANCZOS), f'{p}/ic_launcher_background.png')
# Android : écrans de lancement (avant Android 12 ; ensuite, le système montre l'icône adaptative)
for f in sorted(glob.glob(f'{R}/drawable*/splash.png')):
    w, h = Image.open(f).size
    save(on_green(w, h, int(min(w, h) * 0.42)), f)
# Le site (et l'appli installée depuis le navigateur)
save(shaped(512), 'public/icon-512.png')
save(shaped(192), 'public/icon-192.png')
save(icon.resize((180, 180), Image.LANCZOS), 'public/apple-touch-icon.png')   # iOS arrondit lui-même
# icône « maskable » : pleine (les 84 dp du milieu de l'adaptative) ; la tête et le cœur restent dans 77 % du diamètre,
# à l'intérieur du cercle sûr (80 %)
save(adaptive_view(512, 84), 'public/icon-maskable-512.png')
# La fiche Google Play : 512 × 512, PNG 32 bits, carré plein (Google Play arrondit lui-même)
save(icon.resize((512, 512), Image.LANCZOS).convert('RGBA'), 'store/icone-512.png')
# (L'icône collée dans store/presentation-1024x500.png, l'image faite sur le Mac, est à refaire à la main.)
# Favicon : un SVG (référencé par index.html et les pages de confidentialité) qui contient l'icône en JPEG
b = io.BytesIO(); icon.resize((256, 256), Image.LANCZOS).save(b, 'JPEG', quality=86, optimize=True)
data = base64.b64encode(b.getvalue()).decode()
svg = ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 512 512">\n'
       '  <!-- Fabriqué par tools/icone/generer.py depuis assets/icon-only.png : ne pas modifier à la main. -->\n'
       '  <defs><clipPath id="c"><rect width="512" height="512" rx="110"/></clipPath></defs>\n'
       f'  <image width="512" height="512" clip-path="url(#c)" xlink:href="data:image/jpeg;base64,{data}"/>\n'
       '</svg>\n')
open('public/icon.svg', 'w').write(svg); print('public/icon.svg', len(svg), 'octets')
