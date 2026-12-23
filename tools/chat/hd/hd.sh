#!/bin/zsh
# Tête réaliste des chats : ajuste cat_adult.glb sur la sculpture « Imagine cat » (nonlly, CC BY 4.0), cuit son relief et
# ajoute la boule sur le flanc du chaton. Voir ../LISEZMOI.md.
# Variables : BLENDER, GT (dossier avec node_modules de glTF-Transform, meshoptimizer, sharp), WORK (dossier de travail),
# CHAT (cat_adult.glb sorti de ../build.sh), REFERENCE (imagine_cat.glb), CHATON (ancien cat_kitten.glb), OUT (résultat).
set -e
: "${BLENDER:?}" "${GT:?}" "${WORK:?}" "${CHAT:?}" "${REFERENCE:?}" "${CHATON:?}" "${OUT:?}"
export GT
HD=${0:A:h}
mkdir -p "$WORK"
cd "$WORK"
node "$HD/lire.mjs" "$CHAT" chat.json
"$BLENDER" -b -P "$HD/reference.py" -- "$REFERENCE" reference.npz
"$BLENDER" -b -P "$HD/ajuster.py"
"$BLENDER" -b -P "$HD/cuire.py"
node "$HD/cartes.mjs" "$CHAT" relief.f32
node "$HD/appliquer.mjs" "$CHAT" ajuste.json tete.glb normales.webp occlusion.webp
node "$HD/boule.mjs" tete.glb "$CHATON" "$OUT"
