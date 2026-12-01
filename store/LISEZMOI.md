# 🖼️ Les images des fiches App Store et Google Play

Des vraies images du jeu (la version appli, `npm run build:native`), en français (`fr/`) et en anglais (`en/`).
Le mode d'emploi des stores est dans [`docs/APPLI.md`](../docs/APPLI.md).

## Captures (`captures/fr`, `captures/en`)

6 scènes, avec une phrase en haut de chaque image :

| N° | Scène | Français | Anglais |
|---|---|---|---|
| 01 | la ferme, le cheval Luna | Adopte ton premier cheval | Adopt your very first horse |
| 02 | le pansage (la brosse) | Brosse-le comme en vrai | Groom your horse for real |
| 03 | le filet | Mets-lui son filet | Put on the bridle yourself |
| 04 | un saut de tronc au galop | Saute des troncs en balade | Jump logs on the trail |
| 05 | l'examen du vétérinaire | Examine-le comme un vrai véto | Examine your horse like a vet |
| 06 | le voyage au Japon | Pars au Japon avec eux | Off to Japan together! |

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
Play Console → Fiche principale → Image de présentation.

## Icône

L'icône choisie est la **A - Prairie** : le cheval bai du jeu (le vrai modèle 3D), tête levée, sous un ciel bleu
avec le soleil et un cœur. Elle est déjà dans l'appli (iPhone, iPad, Android), les écrans de lancement et le site.

- App Store : rien à envoyer, l'icône vient de l'appli (Xcode la prend dans `ios/`) ;
- Google Play : `icone-512.png` (512 × 512, carré plein : Google Play arrondit lui-même), à garder quelle que
  soit la série de captures choisie ;
- `icones/comparaison.jpg` : l'ancienne icône et les 3 propositions d'où vient ce choix.

Pour changer d'icône un jour : remplacer les 3 images sources de `assets/` puis lancer
`python3 tools/icone/generer.py` (le mode d'emploi est en haut du script) : il refait aussi `icone-512.png`. Seule
l'icône collée dans `presentation-1024x500.png` (l'image faite sur le Mac) est à refaire à la main.

## L'autre série, faite sur le Mac

`iphone-6.9/`, `ipad-13/`, `android-phone/` et `presentation-1024x500.png` ont été faits séparément sur le Mac :
5 scènes (cheval monté, fiche du cheval, pansage, mes animaux, voyage), en français seulement, sans phrase en
haut, et sans tablette Android. Ne garder qu'une série par store. L'icône de `presentation-1024x500.png` a été
remplacée ensuite par la nouvelle.

## Comment elles sont faites

Le jeu tourne dans Chromium (Playwright) à la taille de chaque appareil, avec la qualité « haute », en été, sans
messages ni bulles d'aide ; la phrase du haut est ajoutée ensuite. Les emoji sont ceux de Linux (Noto), pas ceux
d'Apple. Dans l'image de présentation, un dégradé bleu a été ajouté en haut du ciel. Les textes sont écrits avec les
polices Inter (captures) et Fredoka (`presentation/`), toutes deux sous licence SIL Open Font License : les
polices ne sont pas dans le dépôt ni dans le jeu, seules les images faites avec elles y sont. (L'image faite sur
le Mac utilise une police du Mac.)

## À refaire avant l'envoi aux stores

Une relecture image par image a trouvé ces défauts (rien qui ferait refuser la fiche, mais ça se voit) :

- **06 Japon, toutes** : l'étiquette « Kiko » est sur la fille au lieu du chien, la poutre du torii passe sous les
  boutons, un pilier sort du dos du cheval, et le fond est la ferme de Normandie ;
- **01 Android** : le bouton de la quête cache les jambes de Luna ;
- **02 anglais iPad et Android** : la brosse est cachée derrière le cheval ;
- **02 et 03 iPad et tablette** : la fenêtre du jeu est petite sur une ferme sombre ;
- **04 Android** : le panneau des allures cache le bouton « Plus » (sans doute un vrai défaut sur les petits téléphones) ;
- **05 Android** : le carnet d'examen est coupé (vrai défaut sur les téléphones peu hauts) ;
- toutes les scènes avec le haut de l'écran : les pièces affichent « ∞ » (mode Bac à sable) ;
- anglais : « Great, with the hair! » (le message de la brosse) est mal traduit.
