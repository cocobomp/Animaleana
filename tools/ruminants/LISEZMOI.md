# Modelé des ruminants (vache, taureau, mouton, chèvre)

Les robes des ruminants réalistes sont peintes par le shader de leur matière (`cowCoat.js`, `sheepCoat.js`,
`goatCoat.js`). Le modelé commun (`src/game/models/ruminantLook.js`) leur ajoute ce qui les faisait paraître « en
plastique » : occlusion ambiante, lumière enveloppante, liseré de bord, rugosité par région.

## Occlusion cuite dans les GLB

```sh
node tools/ruminants/bake-ao.mjs public/models/cow.glb      # puis bull, sheep, goat
```

À lancer sur un GLB sorti de `tools/*/pack.mjs` et `lod.mjs` (un GLB qui a déjà son attribut `_AO` est refusé). Le
maillage de repos est chargé comme dans les tests (three.js, sans textures). Pour chaque sommet de la robe, 96 rayons
(hémisphère de la normale, pondéré par le cosinus) cherchent les triangles des maillages pleins (robe, yeux, cornes) :

- portée courte (7 % de la hauteur du modèle) : creux — base des oreilles, orbites, aine, aisselle ;
- portée longue (32 %) : dessous du ventre, entre les membres, sous la mâchoire.

Valeurs lissées par voisinage (sommets soudés par position : les coutures des UV gardent la même valeur), plancher
0,18, puis rangées en attribut `_AO` (VEC4 d'octets normalisés : R courte, G longue) dans un bloc ajouté au tampon
binaire. Le reste du fichier ne change pas à l'octet près. Coût : environ 4 Ko par GLB ; 1 à 2 minutes de calcul.

Dans le jeu, `vertexOcclusion` (`ruminantLook.js`) le range dans l'attribut `ruOcc` de la géométrie de chaque gabarit
(part occultée : une géométrie sans cet attribut lit 0, aucune occlusion).

## Modelé (`ruminantLook.js`)

- **Occlusion** : rapportée à une surface dégagée (dos, flanc), elle assombrit la lumière du ciel (diffuse et
  reflets) dans les creux et sous le corps, un peu celle du soleil dans les creux.
- **Lumière enveloppante** : cumulée lampe par lampe dans `lights_fragment_begin`, après l'ombre portée (un taureau
  sous l'abri ne s'éclaire plus) ; plus forte pour la laine (`RUMINANT_LOOK`).
- **Liseré** : bord teinté par la robe, ciel à demi désaturé, soleil en contre-jour (ombre comprise).
- **Rugosité par région** : mufle et yeux humides (`ruWet`), cornes et onglons satinés, poil foncé un peu lustré
  (`ruGloss`) ; reflets du ciel désaturés sur le poil (ils ne sont pas masqués par les ombres).
- **Robes très claires** : albédo comprimé au-delà de 0,26 (laine et poil blanc : environ 0,45) ; plus clairs, ils
  saturaient à l'écran du téléphone en plein soleil et la toison y perdait tout son relief.

## Poil et laine

- **Vache et taureau** : poil court en couches (`cowFurPlan`, `makeCowShells` dans `ruminantFur.js`), comme la chèvre ;
  pas sur le mufle, les cornes, les onglons ni la mamelle ; le masque de la robe (taches) est gardé dans les couches
  (`keepAoMap`). Qualité haute et gros plans des soins seulement.
- **Mouton** : boucles d'une tuile calculée une fois (`woolTile.js`, 512 px, partagée par tous les moutons : pente,
  hauteur, creux), une lecture sur téléphone, deux en qualité haute ; le grain froissé de la photo et sa carte de
  normales s'effacent dessous. Bien moins coûteux que les cellules de Worley d'avant, calculées à chaque pixel. Réglages par race dans `sheepLook.js` (`clump`, `clumpFreq`).
- **Chèvre** : sens du poil (stries fines), dos plus foncé, bas des flancs plus clair, couches un peu plus longues.

- **Poil long** (islandais, col noir, poitevine, Highland) : cartes couchées sur la peau, qui suivent sa pente puis
  pendent, semées aussi entre les sommets (`sowSkin`, `densifyLocks`).

## Têtes du mouton et de la chèvre (`tete/`)

Les gabarits Rocketbox ont une tête à facettes et des yeux peints. `sortir.mjs` sort le maillage du GLB, `affiner.py`
(Blender en ligne de commande) subdivise la tête, creuse les orbites et les naseaux, `appliquer.mjs` réécrit le GLB
(os, masques et cibles de forme repris, repères `eyeBall` et `nostril` en extras). Les yeux sont de vrais globes à
pupille horizontale, faits par le code (`ruminantEyes.js`). Pour la chèvre, `corps.py` (appelé par `affiner.py`)
retouche aussi le corps : garrot, hanches, croupe, flanc, ventre, gorge, genoux, jarrets, et deux trayons au lieu de quatre. Puis `lod.mjs` de l'espèce et `bake-ao.mjs`.

```sh
node tools/ruminants/tete/sortir.mjs <entrée.glb> <dossier>
Blender -b --factory-startup --python tools/ruminants/tete/affiner.py -- sheep <dossier>
node tools/ruminants/tete/appliquer.mjs <entrée.glb> <dossier> <sortie.glb>
```

Tests : `tests/ruminantLook.test.js`.
