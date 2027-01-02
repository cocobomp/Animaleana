// 🐑🐐🐄 Les tours du mouton, de la chèvre et de la vache au spectacle, joués avec les clips qu'ils ont déjà : courir
// (« viens ! »), sauter, se coucher (lie_down), bêler ou meugler (« parler »), le coup de tête de la chèvre et la
// révérence tête baissée (le salut des modèles réalistes). Ce fichier ne dépend pas de la 3D : tests/farmTricks.test.js.
// La mise en scène : src/game/Activities.js (animateTrick) ; les poses : realSheepPose, realGoatPose, realCowPose.

/** Durée d'un tour au spectacle (s) quand le tour ne demande pas plus (Activities.js, phase « trick »). */
export const TRICK_DURATION = 2.6;

/** Avancement du tour (0–1) où l'animal se fait entendre, ou donne son coup de tête. */
export const VOICE_AT = 0.12;

// pose : ce qu'on demande au modèle réaliste — 'come' (il court, sabots libres : la scène le déplace), 'jump' (saut par
// son clip, hop : hauteur en m à sa taille), 'down' (il se couche et reste couché tant que dure le tour), 'bow' (tête
// baissée, comme au râtelier), 'butt' (coup de tête), null (debout : rien d'imposé).
// clip : le clip qui joue le tour ; voice : il se fait entendre (AnimalEntity.speak : le son, et le clip du bêlement ou
// du meuglement) ; dur : durée du tour quand son clip est plus long que TRICK_DURATION (se coucher : 2,2 s pour le
// mouton, 2,4 s pour la chèvre, 3,5 s pour la vache — puis une seconde couché, qu'on le voie).
const COME = { pose: 'come', clip: null };
const BOW = { pose: 'bow', clip: 'eat' };

export const FARM_TRICKS = {
  sheep: {
    come: COME,
    jump: { pose: 'jump', clip: 'jump', hop: 0.45 },
    down: { pose: 'down', clip: 'lie_down', dur: 3.4 },
    talk: { pose: null, clip: 'bleat', voice: true },
  },
  goat: {
    come: COME,
    jump: { pose: 'jump', clip: 'jump', hop: 0.5 },
    bow: BOW,
    down: { pose: 'down', clip: 'lie_down', dur: 3.6 },
    talk: { pose: null, clip: 'bleat', voice: true },
    butt: { pose: 'butt', clip: 'headbutt' },
  },
  cow: {
    come: COME,
    bow: BOW,
    down: { pose: 'down', clip: 'lie_down', dur: 4.6 },
    talk: { pose: null, clip: 'moo', voice: true, dur: 3 }, // (meugler : 2,5 s)
  },
};

/**
 * Comment joue-t-on ce tour pour cette espèce : { pose, clip, voice, hop, dur } ; null si l'espèce n'est pas une
 * espèce de la ferme. Un tour inconnu (vieux programme) : le saut, ou « viens ! » pour la vache, qui ne saute pas.
 */
export function farmTrick(species, trick) {
  const table = FARM_TRICKS[species];
  if (!table) return null;
  return table[trick] ?? table.jump ?? table.come;
}

/** Durée (s) du tour au spectacle : plus longue quand son clip l'est (se coucher, meugler). */
export function trickDuration(species, trick) {
  return farmTrick(species, trick)?.dur ?? TRICK_DURATION;
}

/**
 * Le moment de parler (ou de donner le coup de tête) est-il venu entre l'image d'avant (prevK) et celle-ci (k) ? Une
 * seule fois par tour : un avancement qui redescend, c'est un nouveau tour (prevK repart de 0).
 */
export function voiceDue(prevK, k, at = VOICE_AT) {
  const from = prevK === undefined || prevK === null || prevK > k ? 0 : prevK;
  return from < at && k >= at;
}
