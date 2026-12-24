// Personnages réalistes (public/models/human_*.glb, faits par tools/personnage-reel depuis la Microsoft Rocketbox
// Avatar Library, MIT) : corps, visage, yeux, cheveux et habits avec de vraies textures, sur le squelette du jeu.
// look.character choisit l'un d'eux ; 'drawn' garde le personnage dessiné d'avant (couleurs et coiffures au choix).
// Sans choix (anciennes parties, visiteurs, aides), un personnage est pris d'après l'apparence : toujours le même pour
// une même apparence.

/** Personnage dessiné (corps lisse, tête sculptée, coiffures et couleurs au choix). */
export const DRAWN = 'drawn';

/**
 * Identifiant → { body: 'child' | 'woman' | 'man', girl, emoji } ; le modèle est human_<id>.glb. hem : pantalon rallongé
 * (m), quand celui du modèle laissait voir la chaussette et la cheville ; isSpiked : talons aiguilles, à élargir.
 */
export const CHARACTERS = {
  // Ados (couleurs et tenues au choix : avatarTeen.js), à la taille du squelette de l'enfant : hanches et épaules aux
  // mêmes hauteurs, donc mêmes gestes et même assiette à cheval.
  ado_fille1: { body: 'child', girl: true, teen: true, hem: 0.05, emoji: '👧🏻' },
  ado_fille2: { body: 'child', girl: true, teen: true, isSpiked: true, emoji: '👧🏽' },
  ado_fille3: { body: 'child', girl: true, teen: true, emoji: '👧🏼' },
  ado_garcon1: { body: 'child', girl: false, teen: true, emoji: '👦🏼' },
  ado_garcon2: { body: 'child', girl: false, teen: true, emoji: '👦🏿' },
  ado_garcon3: { body: 'child', girl: false, teen: true, emoji: '👦🏻' },
  fille1: { body: 'child', girl: true, emoji: '👧🏼' },
  fille2: { body: 'child', girl: true, emoji: '🧕🏽' },
  garcon1: { body: 'child', girl: false, emoji: '👦🏻' },
  garcon2: { body: 'child', girl: false, emoji: '👦🏿' },
  femme1: { body: 'woman', girl: true, emoji: '👩🏼' },
  femme2: { body: 'woman', girl: true, emoji: '👩🏻' },
  femme3: { body: 'woman', girl: true, emoji: '👩🏼' },
  homme1: { body: 'man', girl: false, emoji: '👨🏻' },
  homme2: { body: 'man', girl: false, emoji: '👨🏻' },
  homme3: { body: 'man', girl: false, emoji: '👨🏻‍🦳' },
};

/** Les ados que le joueur peut choisir (écran de l'avatar), dans l'ordre ; les enfants viennent ensuite. */
export const TEEN_CHARACTERS = ['ado_fille1', 'ado_garcon1', 'ado_fille2', 'ado_garcon2', 'ado_fille3', 'ado_garcon3'];
/** Les enfants (choix des premières versions, toujours valables ; aussi les élèves des cours). */
export const PLAYER_CHARACTERS = ['fille1', 'fille2', 'garcon1', 'garcon2'];

/** Vrai pour un ado personnalisable (couleurs, tenues). */
export const isTeen = (id) => !!CHARACTERS[id]?.teen;

/** Clé du modèle (assets.js) d'un personnage réaliste. */
export const characterKey = (id) => `human_${id}`;

/** Coiffures « de fille » du personnage dessiné : une ancienne partie avec l'une d'elles devient une fille. */
const GIRL_STYLES = new Set(['long', 'ponytail', 'braid', 'bun', 'curly']);
/** Peau foncée (luminance 0 à 255) : l'enfant foncé de la bibliothèque. */
const DARK_SKIN = 110;

const luma = (hex) => 0.299 * ((hex >> 16) & 255) + 0.587 * ((hex >> 8) & 255) + 0.114 * (hex & 255);

/** Petit mélange stable des couleurs de l'apparence (même apparence → même personnage). */
function lookHash(look) {
  let h = 2166136261;
  for (const v of [look.skin, look.hair, look.top, look.bottom, look.shoes]) {
    h ^= (v ?? 0) >>> 0;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * Personnage réaliste d'une apparence (son identifiant), ou null pour le personnage dessiné. kind : 'child', 'woman'
 * ou 'man' (avatarBody.bodyKind).
 */
export function characterOf(look, kind = 'child') {
  if (!look || look.character === DRAWN) return null;
  if (CHARACTERS[look.character]) return look.character;
  const pool = Object.keys(CHARACTERS).filter((id) => CHARACTERS[id].body === kind);
  if (kind !== 'child') return pool[lookHash(look) % pool.length];
  const girl = GIRL_STYLES.has(look.hairStyle);
  if (!girl && luma(look.skin ?? 0xffffff) < DARK_SKIN) return 'garcon2';
  return girl ? 'fille1' : 'garcon1';
}

/**
 * Avatar du joueur resté au personnage dessiné (retiré du choix) : l'ado qui lui ressemble, avec ses couleurs
 * d'habits et de cheveux. Les autres apparences sont rendues telles quelles.
 */
export function modernAvatar(look) {
  if (look?.character !== DRAWN) return look;
  const isGirl = GIRL_STYLES.has(look.hairStyle);
  const isDark = luma(look.skin ?? 0xffffff) < DARK_SKIN;
  const character = isGirl ? 'ado_fille1' : isDark ? 'ado_garcon2' : 'ado_garcon1';
  const teen = {};
  for (const key of ['top', 'bottom', 'shoes', 'hair']) if (Number.isInteger(look[key])) teen[key] = look[key];
  if (look.hairStyle === 'bald') delete teen.hair;
  return { ...look, character, teen: { ...teen, ...look.teen } };
}
