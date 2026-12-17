#!/bin/sh
# Refait les trois corps des personnages (public/models/avatar_body.glb pour l'enfant, avatar_body_woman.glb et
# avatar_body_man.glb) à partir des Universal Base Characters de Quaternius (voir LISEZMOI.md).
# Variables : BLENDER (exécutable Blender 4.2 à 5.x), SRC (dossier « Base Characters/Godot - UE » de l'archive, avec
# Superhero_Female_FullBody.gltf et Superhero_Male_FullBody.gltf), WORK (dossier de travail), GT (dossier où
# @gltf-transform et meshoptimizer sont installés : node_modules/).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
: "${BLENDER:?chemin de Blender (4.2 à 5.x)}"
: "${SRC:?dossier avec Superhero_Female_FullBody.gltf et Superhero_Male_FullBody.gltf}"
: "${WORK:=$HERE/work}"
: "${GT:?dossier avec node_modules de @gltf-transform}"
mkdir -p "$WORK"
OUT="$HERE/../../public/models"
cp "$HERE/pack.mjs" "$GT/"
for KIND in child woman man; do
  BODY=Female
  [ "$KIND" = man ] && BODY=Male
  DEST=avatar_body_$KIND.glb
  [ "$KIND" = child ] && DEST=avatar_body.glb
  # 1. Blender : recalage sur le squelette du jeu, silhouette, habits, version allégée, export (rendus dans WORK).
  "$BLENDER" -b --factory-startup --disable-autoexec --python "$HERE/make_body.py" -- "$SRC/Superhero_${BODY}_FullBody.gltf" "$WORK/body_$KIND.glb" "$KIND" "$WORK" > "$WORK/$KIND.log" 2>&1
  grep -E "Traceback|Error" -A 8 "$WORK/$KIND.log" | head -20 || true
  grep TRIS "$WORK/$KIND.log"
  # 2. Compression (meshopt).
  node "$GT/pack.mjs" "$WORK/body_$KIND.glb" "$OUT/$DEST"
done
ls -l "$OUT"/avatar_body*.glb
