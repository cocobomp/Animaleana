#!/bin/sh
# Repose le cheval du jeu sur une meilleure anatomie et cuit son relief dans Blender (2 min, voir LISEZMOI.md).
#   GT=<dossier de glTF-Transform> sh tools/cheval/hd/hd.sh [--apercu]
# Variables : GT (comme build.sh), BLENDER (5.2 LTS), WORK (dossier de travail), ENTREE (GLB d'avant cette étape ; par défaut
# celui de git : jamais la sortie de ce script), REFERENCE (sinon téléchargée), FILS (processeurs laissés à Blender).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
GAME="$HERE/../../../public/models/horse_real.glb"
: "${GT:?dossier avec node_modules de @gltf-transform}"
: "${BLENDER:=/Applications/Blender.app/Contents/MacOS/Blender}"
: "${WORK:=$HERE/../work/hd}"
: "${FILS:=6}"
mkdir -p "$WORK/reference"
if [ -z "$ENTREE" ]; then
  ENTREE="$WORK/avant.glb"
  git -C "$HERE" show d551ce6:public/models/horse_real.glb > "$ENTREE"
fi
if [ -z "$REFERENCE" ]; then
  # « FREE Horse 3D model », DinoReplicas (Sketchfab), CC BY 4.0, par l'instantané Objaverse
  REFERENCE="$WORK/reference/cheval.glb"
  [ -f "$REFERENCE" ] || curl -fsSL -o "$REFERENCE" \
    https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-057/e4ebd72418bb4256b04d0adca6324cdd.glb
fi
echo "75ffd9c7a76d875868182fb01d0307141a80b4d0502a7c10ca1f2a8b5a1c6e69  $REFERENCE" | shasum -a 256 -c -
cp "$HERE/sortir.mjs" "$GT/hd-sortir.mjs"
cp "$HERE/appliquer.mjs" "$GT/hd-appliquer.mjs"
node "$GT/hd-sortir.mjs" "$ENTREE" "$WORK"
"$BLENDER" -b -t "$FILS" --factory-startup --disable-autoexec --python-exit-code 1 --python "$HERE/ajuster.py" -- "$WORK" "$REFERENCE" "$@"
case " $* " in *" --apercu "*) echo "aperçus : $WORK" && exit 0 ;; esac
node "$GT/hd-appliquer.mjs" "$ENTREE" "$WORK" "$GAME"
