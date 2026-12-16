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
- **Robes très claires** : albédo comprimé au-delà de 0,62 (laine et poil blanc saturaient à midi) et teinte crème.

## Poil et laine

- **Vache et taureau** : poil court en couches (`cowFurPlan`, `makeCowShells` dans `ruminantFur.js`), comme la chèvre ;
  pas sur le mufle, les cornes, les onglons ni la mamelle ; le masque de la robe (taches) est gardé dans les couches
  (`keepAoMap`). Qualité haute et gros plans des soins seulement.
- **Mouton** : laine en grappes serrées (cellules de Worley, deux tailles en qualité haute, une sur téléphone), creux
  plus sombres et plus chauds, fibres fines ; le grain froissé de la photo et sa carte de normales s'effacent sous les
  grappes. Réglages par race dans `sheepLook.js` (`clump`, `clumpFreq`).
- **Chèvre** : sens du poil (stries fines), dos plus foncé, bas des flancs plus clair, couches un peu plus longues.

Tests : `tests/ruminantLook.test.js`.
