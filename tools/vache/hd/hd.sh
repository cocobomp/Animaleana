#!/bin/sh
# Refait la peau de la vache et du taureau du jeu à partir d'une meilleure anatomie, sur son squelette (3 min, voir LISEZMOI.md).
#   GT=<dossier de glTF-Transform> sh tools/vache/hd/hd.sh
# Variables : GT (comme build.sh), BLENDER (5.2 LTS), WORK (dossier de travail), ENTREE et ENTREE_TAUREAU (GLB d'avant cette
# étape ; par défaut ceux de git : jamais la sortie de ce script), REFERENCE (sinon téléchargée), FILS (processeurs laissés à Blender),
# RAYS (rayons d'occlusion par sommet).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
GAME="$HERE/../../../public/models/cow.glb"
: "${GT:?dossier avec node_modules de @gltf-transform}"
: "${BLENDER:=/Applications/Blender.app/Contents/MacOS/Blender}"
: "${WORK:=$HERE/../work/hd}"
: "${FILS:=3}"
: "${RAYS:=96}"
BULL="$WORK/taureau"
mkdir -p "$WORK/reference" "$BULL"
if [ -z "$ENTREE" ]; then
  ENTREE="$WORK/avant.glb"
  git -C "$HERE" show 8b5d677:public/models/cow.glb > "$ENTREE"
fi
if [ -z "$ENTREE_TAUREAU" ]; then
  ENTREE_TAUREAU="$BULL/avant.glb"
  git -C "$HERE" show 8b5d677:public/models/bull.glb > "$ENTREE_TAUREAU"
fi
if [ -z "$REFERENCE" ]; then
  # « Cow Skin », GSCreations (Sketchfab), CC BY 4.0, par l'instantané Objaverse
  REFERENCE="$WORK/reference/vache.glb"
  [ -f "$REFERENCE" ] || curl -fsSL -o "$REFERENCE" \
    https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-075/f79f2bc987f94c9ead02a36844e7c48b.glb
fi
echo "a57418bc14d54dbf279271e6f75b35ab1a18819e0d9c7b7aba159110847cacaa  $REFERENCE" | shasum -a 256 -c -
for f in sortir alleger appliquer; do cp "$HERE/$f.mjs" "$GT/vache-hd-$f.mjs"; done
cp "$HERE/../lod.mjs" "$GT/vache-hd-lod.mjs"
blend() {
  "$BLENDER" -b -t "$FILS" --factory-startup --disable-autoexec --python-exit-code 1 --python "$@"
}
node "$GT/vache-hd-sortir.mjs" "$ENTREE" "$WORK"
blend "$HERE/ajuster.py" -- "$WORK" "$REFERENCE"
blend "$HERE/peindre.py" -- "$WORK" "$WORK/masque-avant.png"
node "$GT/vache-hd-alleger.mjs" "$WORK"
node "$GT/vache-hd-appliquer.mjs" "$ENTREE" "$WORK" "$WORK/peau.glb"
node "$GT/vache-hd-lod.mjs" "$WORK/peau.glb" "$WORK/lod.glb" 0.3
node "$HERE/../../ruminants/bake-ao.mjs" "$WORK/lod.glb" --rays "$RAYS" --out "$GAME"

# Taureau : la même peau et les mêmes cartes, posées sur son squelette et sa carrure (taureau.py).
node "$GT/vache-hd-sortir.mjs" "$ENTREE_TAUREAU" "$BULL"
for f in haute.json normale.f32 grain.f32 masque.f32 couvert.u8 oeil.webp; do ln -sf "$WORK/$f" "$BULL/$f"; done
node "$GT/vache-hd-alleger.mjs" "$BULL" 3104 280 0.8
blend "$HERE/taureau.py" -- "$WORK" "$BULL"
node "$GT/vache-hd-appliquer.mjs" "$ENTREE_TAUREAU" "$BULL" "$BULL/peau.glb"
node "$GT/vache-hd-lod.mjs" "$BULL/peau.glb" "$BULL/lod.glb" 0.36
node "$HERE/../../ruminants/bake-ao.mjs" "$BULL/lod.glb" --rays "$RAYS" --out "$HERE/../../../public/models/bull.glb"
