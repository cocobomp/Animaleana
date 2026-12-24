// Définition de l'image du jeu (pixels par point de l'écran) et anticrénelage, selon la qualité.
//
// Qualité basse (réglage par défaut des téléphones) : sur un écran fin (2 ou 3 pixels par point), l'image était
// rendue à 1,25 pixel par point sans anticrénelage, puis agrandie : contours du cheval, membres et crins en
// escalier, qui scintillent d'une image à l'autre. On garde 1,25 pixel par point, avec l'anticrénelage MSAA (peu
// coûteux sur les processeurs graphiques de téléphone, qui dessinent par tuiles : la netteté vient surtout de lui).
// 1,5 pixel par point avec MSAA, essayé d'abord, coûtait 2 fois l'ancien temps d'image sur SwiftShader (rendu sur
// le processeur, 10 chevaux), 1,25 avec MSAA 1,6 fois : trop pour un téléphone milieu de gamme qu'on n'a pas pu
// mesurer (le reste des changements du cheval : dans le bruit). Si les premières secondes de jeu sont trop lentes,
// on redescend à FALLBACK_RATIO pour la partie en cours (l'anticrénelage, lui, ne peut plus changer : il est
// choisi à la création du contexte WebGL ; à 1 pixel par point avec MSAA, le coût revient à celui de l'ancien
// réglage). Deux parties lentes de suite, et l'appareil est noté lent (SLOW_KEY, slowGames.js) : aux parties suivantes, on
// reprend l'ancien réglage, 1,25 sans anticrénelage, jusqu'à ce qu'il tienne tout le décor. Un téléphone à l'aise, lui,
// monte jusqu'à 2 pixels par point (phoneSharpness.js).
// 📱 Dans l'appli des stores, la qualité haute est surveillée aussi (tablettes Android à bas prix, vieux iPad) : trop
// lente, elle passe à HIGH_FALLBACK_RATIO pixel par point et sans ombres du soleil pour la partie en cours
// (Game.lightenHigh). Ce n'est retenu (HIGH_SLOW_KEY) qu'après HIGH_SLOW_GAMES parties lentes de suite : les temps
// d'image ne distinguent pas une petite carte graphique d'un appareil bridé à 30 images par seconde (iOS en mode
// économie d'énergie, appareil trop chaud), où moins de pixels n'aide pas ; une seule partie ne marque donc pas
// l'appareil pour toujours, et une partie fluide remet le compte à zéro. Choisir une qualité dans ⚙️ Réglages
// (Game.setQuality) efface ce compte : le choix du joueur gagne. Le site ne change pas.
// Logique pure (testée dans tests/horseGround.test.js et tests/app-webgl.test.js).

/** Définition visée en qualité basse sur un écran fin (avec MSAA), celle d'un appareil lent (sans MSAA, parties
 * suivantes) et celle du repli dans la partie en cours (le contexte garde son MSAA). */
export const SHARP_RATIO = 1.25;
export const SAFE_RATIO = 1.25;
export const FALLBACK_RATIO = 1;
/** Clé du stockage local : combien de parties de suite ce téléphone a été trop lent (slowGames.js). L'ancienne clé,
 * « pixelSlow », notait un appareil pour toujours dès sa première partie, même s'il économisait seulement sa batterie. */
export const SLOW_KEY = 'animaleana.slowGames';
/** 📱 Qualité haute trop lente dans l'appli : définition de repli (pixels par point) et clé du stockage local (le
 * nombre de parties de suite trouvées trop lentes). À partir de HIGH_SLOW_GAMES, elle démarre allégée. */
export const HIGH_FALLBACK_RATIO = 1.25;
export const HIGH_SLOW_KEY = 'animaleana.highSlow';
export const HIGH_SLOW_GAMES = 2;

/** 📱 Nombre de parties lentes de suite lu dans HIGH_SLOW_KEY (0 si absent ou illisible). */
export function slowHighGames(value) {
  const n = Number.parseInt(value, 10);
  return n > 0 ? n : 0;
}

/**
 * Réglage de départ : { ratio (pixels par point), msaa (anticrénelage), budget (surveiller les premières
 * secondes et redescendre si besoin) }. dpr : pixels par point de l'écran (window.devicePixelRatio) ; slow :
 * appareil déjà trouvé trop lent (SLOW_KEY). app (📱 l'appli seulement, sinon null) : { highSlow } — qualité haute
 * trouvée trop lente HIGH_SLOW_GAMES parties de suite (HIGH_SLOW_KEY) ; en qualité haute, le réglage dit alors aussi
 * high (surveillance de la qualité haute), fallback (sa définition de repli) et shadows (ombres du soleil).
 */
export function renderSetup(quality, dpr = 1, slow = false, app = null) {
  const d = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  if (quality === 'high' && app) {
    if (app.highSlow) return { ratio: Math.min(d, HIGH_FALLBACK_RATIO), msaa: true, budget: false, high: true, fallback: HIGH_FALLBACK_RATIO, shadows: false };
    return { ratio: Math.min(d, 2), msaa: true, budget: true, high: true, fallback: HIGH_FALLBACK_RATIO, shadows: true };
  }
  if (quality === 'high') return { ratio: Math.min(d, 2), msaa: true, budget: false };
  if (d >= 2 && !slow) return { ratio: SHARP_RATIO, msaa: true, budget: true };
  return { ratio: Math.min(d, SAFE_RATIO), msaa: false, budget: false };
}

/**
 * Surveille le temps d'image des premières secondes de jeu : après warmup s (compilation des shaders, arrivée
 * des modèles), sur span s, la moyenne sans les 10 % d'images les plus lentes (à-coups ponctuels). Au-delà de
 * limitMs, frame() renvoie la définition de repli (une seule fois) ; ensuite, plus rien (done).
 */
export class PixelBudget {
  constructor({ warmup = 2, span = 4, limitMs = 22, fallback = FALLBACK_RATIO, high = false } = {}) {
    this.warmup = warmup;
    this.span = span;
    this.limitMs = limitMs;
    this.fallback = fallback;
    this.high = high; // (📱 qualité haute dans l'appli : Game.lightenHigh si c'est trop lent)
    this.elapsed = 0;
    this.samples = [];
    this.done = false;
    this.meanMs = null;
  }

  /** Une image du jeu (dt en s, ratio : définition actuelle). Renvoie la nouvelle définition, ou null. */
  frame(dt, ratio) {
    if (this.done || !(dt > 0)) return null;
    this.elapsed += dt;
    if (this.elapsed <= this.warmup) return null;
    this.samples.push(dt * 1000);
    if (this.elapsed < this.warmup + this.span) return null;
    this.done = true;
    const s = this.samples.slice().sort((a, b) => a - b);
    const keep = s.slice(0, Math.max(1, Math.ceil(s.length * 0.9)));
    this.meanMs = keep.reduce((a, b) => a + b, 0) / keep.length;
    return this.meanMs > this.limitMs && ratio > this.fallback ? this.fallback : null;
  }

  /** Mesure finie, et trop lente (même si la définition était déjà au plus bas). */
  get slow() {
    return this.done && this.meanMs > this.limitMs;
  }
}
