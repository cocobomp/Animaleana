#!/bin/sh
# Refait public/models/avatar_body.glb à partir des Universal Base Characters de Quaternius (voir LISEZMOI.md).
# Variables : BLENDER (exécutable Blender 4.2 à 5.x), SRC (dossier « Base Characters/Godot - UE » de l'archive, avec
# Superhero_Female_FullBody.gltf et T_Superhero_Female_Light_BaseColor.png copiée depuis « Textures »), WORK (dossier
# de travail), GT (dossier où @gltf-transform, meshoptimizer et sharp sont installés : node_modules/).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
: "${BLENDER:?chemin de Blender (4.2 à 5.x)}"
: "${SRC:?dossier avec Superhero_Female_FullBody.gltf}"
: "${WORK:=$HERE/work}"
: "${GT:?dossier avec node_modules de @gltf-transform}"
mkdir -p "$WORK"
OUT="$HERE/../../public/models"
cp "$HERE/pack.mjs" "$GT/"
# 1. Blender : recalage sur le squelette du jeu, habits, version allégée, export (et rendus de contrôle dans WORK).
"$BLENDER" -b --factory-startup --disable-autoexec --python "$HERE/make_body.py" -- "$SRC/Superhero_Female_FullBody.gltf" "$WORK/avatar_body_raw.glb" > "$WORK/make_body.log" 2>&1
grep -E "Traceback|Error" -A 8 "$WORK/make_body.log" | head -20 || true
grep TRIS "$WORK/make_body.log"
# 2. Compression (WebP 1024, meshopt).
node "$GT/pack.mjs" "$WORK/avatar_body_raw.glb" "$OUT/avatar_body.glb" --tex 1024 --quality 86
ls -l "$OUT/avatar_body.glb"
