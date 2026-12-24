#!/bin/sh
# L'herbe du sol : cuit la tuile de prairie (herbe.py, Blender) et la range en WebP.
#   herbe.sh <dossier de travail> <relief du chemin : ground-normal-a.webp de sols.mjs> <public/textures>
# Écrit ground-meadow.webp (couleur, hauteur dans l'alpha) et ground-normal-m.webp (relief de l'herbe en rouge et vert, du
# chemin en bleu et alpha). Il faut Blender, ImageMagick (magick) et cwebp.
set -e
here=$(cd "$(dirname "$0")" && pwd)
work=$1
path_relief=$2
out=$3
size=1024

blender -b --python-exit-code 1 -P "$here/herbe.py" -- "$work" $size 48

magick -size ${size}x${size} -depth 8 rgba:"$work/couleur.rgba" "$work/couleur.png"
# (la hauteur à peine adoucie : brute, elle pesait plus que la couleur)
magick "$work/couleur.png" \( +clone -alpha extract -blur 0x0.7 \) -compose CopyOpacity -composite PNG32:"$work/prairie.png"
cwebp -quiet -q 55 -alpha_q 25 -exact -m 6 "$work/prairie.png" -o "$out/ground-meadow.webp"

magick -size ${size}x${size} -depth 8 gray:"$work/pente-r.gray" -blur 0x1.2 -resize 512x512 "$work/r.png"
magick -size ${size}x${size} -depth 8 gray:"$work/pente-g.gray" -blur 0x1.2 -resize 512x512 "$work/g.png"
magick "$path_relief" -channel B -separate +channel "$work/b.png"
magick "$path_relief" -alpha extract "$work/a.png"
magick "$work/r.png" "$work/g.png" "$work/b.png" "$work/a.png" -set colorspace sRGB -combine -set colorspace sRGB PNG32:"$work/relief.png"
cwebp -quiet -q 66 -alpha_q 70 -exact -m 6 "$work/relief.png" -o "$out/ground-normal-m.webp"
