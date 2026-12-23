// Ados personnalisables : tenues, couleurs et réglages (données pures, sans three.js).
// look.teen = { outfit, top, bottom, shoes, hair, skin } ; une couleur absente (null) garde celle d'origine du personnage.
// Les régions à teindre sont dans le GLB (tools/personnage-reel/ado.py) ; la teinture est dans avatarTint.js, les
// bottes, la doudoune, le bonnet et l'écharpe dans avatarOutfit.js.

/** Tenues, dans l'ordre de l'écran. */
export const OUTFITS = ['stable', 'riding', 'western', 'winter'];

/** Couleurs proposées (sobres d'abord, quelques couleurs franches ensuite). */
export const TEEN_COLORS = {
  top: [0x2f6b4f, 0x24344f, 0x7a2633, 0x5f6b70, 0xe4ded2, 0x22262a, 0x3f6f9f, 0xb8793e, 0x8a7bb0, 0xc77f8f],
  bottom: [0x2c3f5a, 0x5c7fa3, 0x24272b, 0x8c7b5e, 0xd9cdb4, 0x4d5a45, 0x6b4a35, 0x59616b],
  shoes: [0x2a2522, 0x6b4226, 0x9a6a3c, 0xe6e2da, 0x4a5258, 0x2f4a3c],
  hair: [0x17120f, 0x3a2519, 0x6a4426, 0x9a6a36, 0xcfa462, 0xe2cc98, 0x8c3b1f, 0x7d7f84, 0x35507a, 0x8a4668],
  skin: [0xefc0a0, 0xe0b08e, 0xc68e66, 0xa06c47, 0x75482d, 0x4c2e1f],
};

/** Équitation : culotte claire ou foncée, bottes et gants ; hiver : doudoune, bonnet, écharpe et gants. */
export const RIDING = { bottom: 0xd9cdb4, boots: 0x1c1917, gloves: 0x23211f };
/** Western : chemise à carreaux (couleur, raies claires et sombres), le jean, bottes brunes. */
export const WESTERN = { top: 0xa8322c, light: 0xf2e8d5, dark: 0x2a2230, boots: 0x63391c };
export const WINTER = { wool: 0xd8d0c0, gloves: 0x2c2f33 };

/** Peau et haut d'origine de chaque ado (moyennes de ses textures), pour la main qu'on voit pendant les soins. */
const ORIGINAL = {
  ado_fille1: { skin: 0xb28367, top: 0x21241f },
  ado_fille2: { skin: 0xb88665, top: 0x7c7b74 },
  ado_fille3: { skin: 0xc79372, top: 0x679a78 },
  ado_garcon1: { skin: 0xb98567, top: 0x9e2d2b },
  ado_garcon2: { skin: 0x593827, top: 0x3b424a },
  ado_garcon3: { skin: 0xcc997a, top: 0x415771 },
};

/** Encolure remontée (m, au repos) : l'échancrure d'origine devient un col rond. */
const NECKLINE = { ado_fille3: 1.3 };

const color = (v) => (Number.isInteger(v) && v >= 0 && v <= 0xffffff ? v : null);

/**
 * Réglages complets d'un ado (une sauvegarde abîmée ou partielle retombe sur l'origine). helmet : la bombe est sur la
 * tête (pas de bonnet dessous) ; bareHead : tête nue, pour choisir la couleur des cheveux.
 */
export function teenStyle(look) {
  const s = look?.teen ?? {};
  return {
    outfit: OUTFITS.includes(s.outfit) ? s.outfit : 'stable',
    top: color(s.top),
    bottom: color(s.bottom),
    shoes: color(s.shoes),
    hair: color(s.hair),
    skin: color(s.skin),
    helmet: !!look?.helmet,
    neckline: NECKLINE[look?.character] ?? 0,
    bareHead: !!look?.bareHead,
  };
}

/** Apparence dont skin et top sont ceux qu'on voit (la main des soins) ; inchangée pour les autres personnages. */
export function visibleLook(look) {
  const origin = ORIGINAL[look?.character];
  if (!origin) return look ?? {};
  const s = teenStyle(look);
  return { ...look, skin: s.skin ?? origin.skin, top: s.top ?? (s.outfit === 'western' ? WESTERN.top : origin.top) };
}
