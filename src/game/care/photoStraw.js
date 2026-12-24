// La paille et le foin des soins, faits d'une vraie image de brins (textures/bld-hay.webp, celle des bottes de la cour, où ils sont
// tous couchés du même côté) : des poignées en sont reprises, tournées au hasard et posées les unes sur les autres. Seuls
// les brins clairs se posent ; entre eux, on voit ceux du dessous. Sans l'image, textures.js peint des traits.

/** Poignées de brins : leur nombre, leur largeur (part de la toile), et la clarté où un brin commence à cacher. */
const HANDFULS = 30;
const HANDFUL = 0.5;
const STRAND = { from: 0.5, to: 0.6 };
// Leur couleur (0 à 255) pour un brin de clarté moyenne ; ce qui reste de celle de l'image, son contraste.
export const STRAW = [198, 172, 126];
export const HAY = [160, 156, 104];
const MEAN = 0.56;
const KEEP = 0.35;
const CONTRAST = 1.5;
// (le dessous de la litière, plus sombre que les brins du dessus ; l'ombre que chaque poignée y pose, en points)
const UNDER = 0.55;
const SHADOW = { x: 1.5, y: 2.5, color: 'rgba(58,36,12,0.6)' };

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const canvasOf = (size) => {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
};

/** L'image à la couleur tone ; isLoose : seulement les brins clairs (le fond devient transparent). */
function strandsOf(photo, { size, tone, isLoose }) {
  const canvas = canvasOf(size);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(photo, 0, 0, size, size);
  const image = ctx.getImageData(0, 0, size, size);
  const px = image.data;
  for (let i = 0; i < px.length; i += 4) {
    const luma = (0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) / 255;
    const k = (luma / MEAN) ** CONTRAST * (isLoose ? 1 : UNDER);
    for (let c = 0; c < 3; c++) px[i + c] = tone[c] * k * (1 - KEEP) + px[i + c] * KEEP * (isLoose ? 1 : UNDER);
    if (isLoose) px[i + 3] = 255 * smooth(STRAND.from, STRAND.to, luma);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Une poignée ronde, éclaircie vers le bord, prise au hasard dans loose et tournée ; dans la toile hand (réutilisée). */
function takeHandful(hand, loose, r) {
  const ctx = hand.getContext('2d');
  const d = hand.width;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, d, d);
  ctx.save();
  ctx.translate(d / 2, d / 2);
  ctx.rotate(r() * Math.PI * 2);
  const room = loose.width - d;
  ctx.drawImage(loose, r() * room, r() * room, d, d, -d / 2, -d / 2, d, d);
  ctx.restore();
  const fade = ctx.createRadialGradient(d / 2, d / 2, d * 0.36, d / 2, d / 2, d * 0.5);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, d, d);
}

/** L'ombre de la poignée hand, dans la toile shade (réutilisée) : sa silhouette, brune. */
function shadeOf(shade, hand) {
  const ctx = shade.getContext('2d');
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(hand, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = SHADOW.color;
  ctx.fillRect(0, 0, shade.width, shade.height);
}

/**
 * Peint size × size points de litière dans ctx (raccord d'un bord à l'autre) : photo (l'image des brins), r (hasard),
 * tone (STRAW ou HAY).
 */
export function paintPhotoStraw(ctx, photo, { size, r, tone = STRAW }) {
  ctx.drawImage(strandsOf(photo, { size, tone, isLoose: false }), 0, 0);
  const loose = strandsOf(photo, { size, tone, isLoose: true });
  const [hand, shade] = [0, 1].map(() => canvasOf(Math.round(size * HANDFUL)));
  for (let i = 0; i < HANDFULS; i++) {
    takeHandful(hand, loose, r);
    shadeOf(shade, hand);
    const x = r() * size;
    const y = r() * size;
    for (const dx of [0, -size]) {
      for (const dy of [0, -size]) {
        ctx.drawImage(shade, x + dx + SHADOW.x, y + dy + SHADOW.y);
        ctx.drawImage(hand, x + dx, y + dy);
      }
    }
  }
}
