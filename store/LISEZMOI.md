# 🖼️ Les images des fiches App Store et Google Play

Des vraies images du jeu (la version appli, `npm run build:native`), en français (`fr/`) et en anglais (`en/`).
Le mode d'emploi des stores est dans [`docs/APPLI.md`](../docs/APPLI.md).

## Captures (`captures/fr`, `captures/en`)

6 scènes de la nouvelle interface (décembre 2026), avec une phrase en haut de chaque image :

| N° | Scène | Français | Anglais |
|---|---|---|---|
| 01 | devant la maison, Maya (haflinger) menée en main | Ta ferme, tes chevaux | Your farm, your horses |
| 02 | le pansage de Maya (l'étrille) | Brosse-le comme en vrai | Groom your horse for real |
| 03 | seller Onyx (frison) dans son box | Selle-le toi-même | Tack up your horse yourself |
| 04 | le saut d'obstacles, en plein saut de l'oxer bleu | Saute de vrais obstacles | Clear real show jumps |
| 05 | l'examen du vétérinaire (Dakota, paint) | Examine-le comme un vrai véto | Examine your horse like a vet |
| 06 | au galop dans la prairie, le moulin derrière | Pars en balade au galop | Gallop across the countryside |

| Fichiers | Taille (pixels) | Où les envoyer |
|---|---|---|
| `iphone-*.jpg` | 1320 × 2868 | App Store Connect → iPhone 6,9 pouces |
| `ipad-*.jpg` | 2064 × 2752 | App Store Connect → iPad 13 pouces |
| `android-*.jpg` | 1080 × 1920 | Play Console → Fiche → Captures d'écran du téléphone |
| `tablet-*.jpg` | 1600 × 2560 | Play Console → Captures pour tablette 7 et 10 pouces |

Les deux stores acceptent le JPEG (sans transparence). Les envoyer dans l'ordre 01 → 06 : la première est celle
qu'on voit dans les résultats de recherche.

## Image de présentation Google Play (`presentation/`)

`google-play-fr.png` et `google-play-en.png` : 1024 × 500, une vraie image du pré de la ferme avec le titre.
Play Console → Fiche principale → Image de présentation. `presentation-1024x500.png` (à la racine de `store/`) en est
une autre version, faite sur le Mac, en français : n'en envoyer qu'une.

## Icône

L'icône choisie est la **A - Prairie** : le cheval bai du jeu (le vrai modèle 3D), tête levée, sous un ciel bleu
avec le soleil et un cœur. Elle est déjà dans l'appli (iPhone, iPad, Android), les écrans de lancement et le site.

- App Store : rien à envoyer, l'icône vient de l'appli (Xcode la prend dans `ios/`) ;
- Google Play : `icone-512.png` (512 × 512, carré plein : Google Play arrondit lui-même) ;
- `icones/comparaison.jpg` : l'ancienne icône et les 3 propositions d'où vient ce choix.

Pour changer d'icône un jour : remplacer les 3 images sources de `assets/` puis lancer
`python3 tools/icone/generer.py` (le mode d'emploi est en haut du script) : il refait aussi `icone-512.png`. Seule
l'icône collée dans `presentation-1024x500.png` (l'image faite sur le Mac) est à refaire à la main.

## Comment elles sont faites

Par `tools/captures/stores.mjs` (mode d'emploi dans [`tools/captures/LISEZMOI.md`](../tools/captures/LISEZMOI.md)) :
la version appli du jeu tourne dans Chromium à la taille de chaque appareil, en qualité « haute », en été, avec la
partie de test des captures. Pour les scènes qui bougent (01, 04, 06), le jeu est figé au bon moment et la caméra
est placée pour la photo ; les petits messages du haut et les noms au-dessus des animaux sont cachés (les bulles
d'envie restent : elles font partie du jeu). Tout le reste est l'écran du jeu tel quel. La phrase est ajoutée ensuite, dans un bandeau vert. Les emoji sont ceux de
Linux (Noto), pas ceux d'Apple. Les phrases sont écrites avec la police Inter (SIL Open Font License), qui n'est ni
dans le dépôt ni dans le jeu. Sur le Mac, sans Inter, c'est la police du système.

Pour les refaire après un changement de l'interface :

```bash
npm run build:native
```

```bash
node tools/captures/stores.mjs
```

L'image de présentation (`presentation/`) et l'icône ne changent pas avec l'interface : elles ne sont pas refaites.

## Vérifié le 1ᵉʳ janvier 2027

Les 48 images ont été regardées une par une : bonnes tailles, rien ne couvre la scène, un saut sans faute. Deux
défauts du jeu, vus en les faisant, ont été corrigés avant de les prendre :

- le bouton « Travail à pied » passait devant le pansage et le seller quand on menait un cheval en main ;
- sur un téléphone peu haut, l'examen du vétérinaire coupait le bouton « Faire le diagnostic ».
