#!/bin/sh
# Refait les personnages réalistes (public/models/human_*.glb) à partir de la Microsoft Rocketbox Avatar Library (MIT),
# voir LISEZMOI.md. Variables : BLENDER (exécutable Blender 4.2 à 5.x), SRC (dossier « Assets/Avatars » du dépôt
# Rocketbox), WORK (dossier de travail), GT (dossier où @gltf-transform, meshoptimizer et sharp sont installés :
# node_modules/). ONLY : un seul personnage (identifiant du jeu, ex. fille1).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
: "${BLENDER:?chemin de Blender (4.2 à 5.x)}"
: "${SRC:?dossier Assets/Avatars du dépôt Microsoft-Rocketbox}"
: "${WORK:=$HERE/work}"
: "${GT:?dossier avec node_modules de @gltf-transform}"
mkdir -p "$WORK/renders"
OUT="$HERE/../../public/models"
cp "$HERE/pack.mjs" "$GT/pack-human.mjs"
# identifiant du jeu, dossier Rocketbox
while read -r ID DIR; do
  [ -n "$ONLY" ] && [ "$ONLY" != "$ID" ] && continue
  NAME=$(basename "$DIR")
  case "$ID" in ado_*) TEEN="--ado $ID" ;; *) TEEN="" ;; esac
  # shellcheck disable=SC2086
  [ -n "$PACK_ONLY" ] || "$BLENDER" -b --factory-startup --disable-autoexec --python "$HERE/make_rbx.py" -- \
    "$SRC/$DIR/Export/$NAME.fbx" "$SRC/$DIR/Textures" "$WORK/$ID.glb" "$WORK/renders" $TEEN > "$WORK/$ID.log" 2>&1
  grep -E "Traceback|Error" -A 8 "$WORK/$ID.log" | head -20 || true
  grep -E "SCALE|TRIS" "$WORK/$ID.log"
  # Adultes (visiteurs, aides : vus de plus loin) en 512 : deux fois moins lourds, quatre fois moins de mémoire.
  case "$ID:$DIR" in ado_*) SIZE="--normal 1024 --hair 1024 --head 2048 --quality 80" ;; *:Adults/*) SIZE="--tex 512 --normal 512" ;; *) SIZE="" ;; esac
  # shellcheck disable=SC2086
  node "$GT/pack-human.mjs" "$WORK/$ID.glb" "$OUT/human_$ID.glb" $SIZE | tail -1
  # Mèches des ados aux cheveux longs ou attachés (les deux autres n'en ont pas).
  case "$ID" in ado_fille*|ado_garcon1) GT="$GT" node "$HERE/meches.mjs" "$OUT/human_$ID.glb" "$OUT/human_$ID.glb" ;; esac
  case "$ID" in ado_fille2|ado_garcon1) GT="$GT" node "$HERE/franges.mjs" "$OUT/human_$ID.glb" "$OUT/human_$ID.glb" ;; esac
done <<LIST
fille1 Children/Female_Child_01
fille2 Children/Female_Child_02
garcon1 Children/Male_Child_01
garcon2 Children/Male_Child_02
femme1 Adults/Female_Adult_01
femme2 Adults/Female_Adult_02
femme3 Adults/Female_Adult_04
homme1 Adults/Male_Adult_01
homme2 Adults/Male_Adult_02
homme3 Adults/Male_Adult_05
ado_fille1 Adults/Female_Adult_12
ado_fille2 Adults/Female_Adult_08
ado_fille3 Adults/Female_Adult_17
ado_garcon1 Adults/Male_Adult_06
ado_garcon2 Adults/Male_Adult_12
ado_garcon3 Adults/Male_Adult_16
LIST
ls -l "$OUT"/human_*.glb
