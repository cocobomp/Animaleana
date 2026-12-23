#!/bin/sh
# Refait public/models/hen.glb, hen_white.glb, rooster.glb et sparrow.glb à partir des sources (voir LISEZMOI.md).
# Variables : BLENDER (exécutable Blender, 4.2 ou plus récent), SRC (dossier Assets/Animals d'un clone de
# https://github.com/microsoft/Microsoft-Rocketbox, avec Bird_Chicken_Brown_01, Bird_Chicken_White_01,
# Bird_Rooster_Brown_01 et Bird_Sparrow_01), WORK (dossier de travail), GT (dossier où @gltf-transform/core,
# extensions, functions, meshoptimizer et sharp sont installés : node_modules/). ImageMagick (magick) : textures TGA en
# PNG, robe de la poule blanche éclaircie. STEP=blender|pack pour ne refaire qu'une étape.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
: "${BLENDER:?chemin de Blender}"
: "${SRC:?dossier des sources}"
: "${WORK:=$HERE/work}"
: "${GT:?dossier avec node_modules de @gltf-transform}"
mkdir -p "$WORK"
OUT="$HERE/../../public/models"
B="$BLENDER -b --factory-startup --disable-autoexec"
# 1. Blender : poules et coq (os renommés, clips calculés par make_hen.py), moineau (os renommés, sans clips).
if [ -z "$STEP" ] || [ "$STEP" = blender ]; then
  # (textures TGA en PNG pour l'export)
  tga() { magick "$1" "$2"; }
  for p in Bird_Chicken_Brown_01:chicken_brown Bird_Chicken_White_01:chicken_white Bird_Rooster_Brown_01:rooster_brown; do
    d=${p%%:*}; t=${p#*:}
    tga "$SRC/$d/Textures/${t}_color.tga" "$WORK/${t}_color.png"
    tga "$SRC/$d/Textures/${t}_bump.tga" "$WORK/${t}_bump.png"
  done
  # (la poule « blanche » de Rocketbox est chamois et sombre sous la lumière du jeu : plumes désaturées et éclaircies,
  # la peau rouge — crête, barbillons, visage — gardée telle quelle)
  magick "$WORK/chicken_white_color.png" -alpha off \( +clone -fx "r > g*1.3 + 0.04 ? 1 : 0" -blur 0x2 \) -write mpr:m +delete \
    \( "$WORK/chicken_white_color.png" -alpha off -modulate 165,35 \) "$WORK/chicken_white_color.png" -alpha off mpr:m \
    -composite "$WORK/chicken_white_color.png"
  $B --python "$HERE/make_hen.py" -- "$SRC/Bird_Chicken_Brown_01/Export/Bird_Chicken_Brown_01.fbx" \
    "$WORK/chicken_brown_color.png" "$WORK/chicken_brown_bump.png" "$WORK/hen_raw.glb" hen
  $B --python "$HERE/make_hen.py" -- "$SRC/Bird_Chicken_White_01/Export/Bird_Chicken_White_01.fbx" \
    "$WORK/chicken_white_color.png" "$WORK/chicken_white_bump.png" "$WORK/hen_white_raw.glb" hen
  $B --python "$HERE/make_hen.py" -- "$SRC/Bird_Rooster_Brown_01/Export/Bird_Rooster_Brown_01.fbx" \
    "$WORK/rooster_brown_color.png" "$WORK/rooster_brown_bump.png" "$WORK/rooster_raw.glb" rooster
  # (la texture TGA du moineau, en PNG pour l'export)
  tga "$SRC/Bird_Sparrow_01/Textures/sparrow_color.tga" "$WORK/sparrow_color.png"
  $B --python "$HERE/make_sparrow.py" -- "$SRC/Bird_Sparrow_01/Export/Bird_Sparrow_01.fbx" "$WORK/sparrow_color.png" "$WORK/sparrow_raw.glb"
  # (rouge-gorge : autre source, SRC_ROBIN = le GLB de SDPM Esare ; sauté s'il n'est pas donné)
  if [ -n "$SRC_ROBIN" ]; then $B --python "$HERE/make_robin.py" -- "$SRC_ROBIN" "$WORK/robin_raw.glb"; fi
fi
# 2. Compression (canaux inutiles, WebP, meshopt).
if [ -z "$STEP" ] || [ "$STEP" = pack ]; then
  cp "$HERE/pack.mjs" "$GT/"
  cp "$HERE/robes.mjs" "$HERE/formes.mjs" "$HERE/plumage.mjs" "$GT/"
  for n in hen hen_white rooster; do
    node "$GT/pack.mjs" "$WORK/${n}_raw.glb" "$WORK/$n.glb"
  done
  node "$GT/pack.mjs" "$WORK/sparrow_raw.glb" "$OUT/sparrow.glb"
  # (couleurs retouchées : poule blanche, coq, crêtes)
  node "$GT/robes.mjs" rousse "$WORK/hen.glb" "$WORK/hen_robe.glb"
  node "$GT/robes.mjs" blanche "$WORK/hen_white.glb" "$WORK/hen_white_robe.glb"
  node "$GT/robes.mjs" coq "$WORK/rooster.glb" "$WORK/rooster_robe.glb"
  # (queue, crête, œil, dessin des plumes, pattes jaunes)
  node "$GT/formes.mjs" poule "$WORK/hen_robe.glb" "$OUT/hen.glb" "$WORK/hen_robe.glb" "$WORK/hen_white_robe.glb"
  node "$GT/formes.mjs" poule "$WORK/hen_white_robe.glb" "$OUT/hen_white.glb" "$WORK/hen_robe.glb" "$WORK/hen_white_robe.glb"
  node "$GT/formes.mjs" coq "$WORK/rooster_robe.glb" "$OUT/rooster.glb"
  if [ -f "$WORK/robin_raw.glb" ]; then node "$GT/pack.mjs" "$WORK/robin_raw.glb" "$OUT/robin.glb" --tex 1024 --quality 80; fi
  ls -l "$OUT/hen.glb" "$OUT/hen_white.glb" "$OUT/rooster.glb" "$OUT/sparrow.glb"
fi
