#!/bin/sh
# Refait public/models/hen.glb, rooster.glb et sparrow.glb à partir des sources (voir LISEZMOI.md).
# Variables : BLENDER (exécutable Blender, 4.2 ou plus récent), SRC (dossier des sources : cdmir_chicken/ et
# cdmir_rooster/, les archives chicken_0.zip et rooster.zip d'OpenGameArt décompressées ; Bird_Sparrow_01.fbx et
# sparrow_color.tga de Microsoft-Rocketbox, Assets/Animals/Bird_Sparrow_01), WORK (dossier de travail), GT (dossier où
# @gltf-transform/core, extensions, functions, meshoptimizer et sharp sont installés : node_modules/).
# STEP=blender|pack pour ne refaire qu'une étape.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
: "${BLENDER:?chemin de Blender}"
: "${SRC:?dossier des sources}"
: "${WORK:=$HERE/work}"
: "${GT:?dossier avec node_modules de @gltf-transform}"
mkdir -p "$WORK"
OUT="$HERE/../../public/models"
B="$BLENDER -b --factory-startup --disable-autoexec"
# 1. Blender : poule et coq (clips gardés et renommés, contraintes cuites), moineau (os renommés, sans clips).
if [ -z "$STEP" ] || [ "$STEP" = blender ]; then
  $B "$SRC/cdmir_chicken/chickenV2.blend" --python "$HERE/make_hen.py" -- "$WORK/hen_raw.glb" hen \
    "$SRC/cdmir_chicken/textures/UV-Texture.png" "$SRC/cdmir_chicken/textures/ChickenNorm.png"
  $B "$SRC/cdmir_rooster/rooster.blend" --python "$HERE/make_hen.py" -- "$WORK/rooster_raw.glb" rooster \
    "$SRC/cdmir_rooster/textures/Rooster-UV.png" "$SRC/cdmir_rooster/textures/Rooster-UV_norskin.png"
  # (la texture TGA du moineau, en PNG pour l'export)
  $B --python-expr "import bpy; i = bpy.data.images.load('$SRC/sparrow_color.tga'); i.file_format = 'PNG'; i.save(filepath='$WORK/sparrow_color.png')"
  $B --python "$HERE/make_sparrow.py" -- "$SRC/Bird_Sparrow_01.fbx" "$WORK/sparrow_color.png" "$WORK/sparrow_raw.glb"
fi
# 2. Compression (canaux inutiles, WebP, meshopt).
if [ -z "$STEP" ] || [ "$STEP" = pack ]; then
  cp "$HERE/pack.mjs" "$GT/"
  for n in hen rooster sparrow; do
    node "$GT/pack.mjs" "$WORK/${n}_raw.glb" "$OUT/$n.glb"
  done
  ls -l "$OUT/hen.glb" "$OUT/rooster.glb" "$OUT/sparrow.glb"
fi
