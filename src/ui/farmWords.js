// Les mots qui changent selon la ferme. Une ferme qui élève des vaches sans moutons ni chèvres a une « Étable » ; avec
// des moutons ou des chèvres (et dans les anciennes parties), c'est la « Bergerie » comme avant. Le choix vient d'une
// seule fonction, penWord (src/sim/farmKinds.js) ; le jeu le donne à setTextVariant (src/i18n.js), et t() prend alors
// la clé « <clé>_cowshed » quand elle existe. Les textes écrits en dur (l'aide) passent par farmWording.

const VARIANT = 'cowshed';

export const FARM_WORDS_FR = {
  bld_pen_cowshed: 'Étable',
  fac_title_pen_cowshed: 'Étable',
  eq_penFeeder_cowshed: 'Mangeoire de l\'étable',
  eq_penTrough_cowshed: 'Abreuvoir de l\'étable',
  herdHelp_cowshed: 'Un chien de troupeau (ou le berger) emmène les vaches au pré le matin et les ramène à l\'étable le soir.',
  flockCount_cowshed: '{n} animaux : {pen} à l\'étable, {field} au pré.',
  flockCount_cowshed_one: '1 animal : {pen} à l\'étable, {field} au pré.',
  herdedIn_cowshed: '🏠 Le troupeau est rentré à l\'étable !',
  fac_howPen_cowshed: 'Pour nettoyer l\'abri, ramasse les crottins de l\'enclos (menu de l\'étable).',
  ev_shelter_pen_cowshed: 'à l\'étable',
  ev_step_shelter_pen_cowshed: 'Va à l\'étable et rentre le troupeau.',
  ev_storm_where_flock_cowshed: 'le troupeau à l\'étable',
};

export const FARM_WORDS_EN = {
  bld_pen_cowshed: 'Cowshed',
  fac_title_pen_cowshed: 'Cowshed',
  eq_penFeeder_cowshed: 'Cowshed feeder',
  eq_penTrough_cowshed: 'Cowshed water trough',
  herdHelp_cowshed: 'A herding dog (or the shepherd) takes the cows to the field in the morning and brings them back in the evening.',
  flockCount_cowshed: '{n} animals: {pen} in the cowshed, {field} in the field.',
  flockCount_cowshed_one: '1 animal: {pen} in the cowshed, {field} in the field.',
  herdedIn_cowshed: '🏠 The herd is back in the cowshed!',
  fac_howPen_cowshed: 'To clean the shelter, pick up the droppings in the pen (cowshed menu).',
  ev_shelter_pen_cowshed: 'to the cowshed',
  ev_step_shelter_pen_cowshed: 'Go to the cowshed and bring the herd in.',
  ev_storm_where_flock_cowshed: 'the herd to the cowshed',
};

// Dans une phrase écrite en dur : l'article suit le mot (« à la bergerie » → « à l'étable »).
const SWAPS = {
  fr: [[/\b([àÀ]|de) la bergerie/g, '$1 l\'étable'], [/\bla bergerie/g, 'l\'étable'], [/\bLa bergerie/g, 'L\'étable']],
  en: [[/\bsheepfold/g, 'cowshed'], [/\bSheepfold/g, 'Cowshed']],
};

/** Une phrase de l'aide dans les mots de cette ferme (variant : celui de textVariant, src/i18n.js). */
export function farmWording(text, lang, variant) {
  if (variant !== VARIANT) return text;
  return (SWAPS[lang] ?? SWAPS.fr).reduce((s, [from, to]) => s.replace(from, to), text);
}
