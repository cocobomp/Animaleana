// Programme de robe propre à chaque bête. Le shader d'une espèce sait peindre toutes ses robes (rayures, rosettes, taches,
// peau nue, balzanes…), mais une bête n'en a qu'une. Compilé entier, ce code inutile occupait les registres de la carte
// graphique et ralentissait chaque point de poil, même sans jamais s'exécuter (mesuré à 8 m, qualité téléphone : un chat
// deux à trois fois plus cher, un cheval d'un tiers). Les réglages nuls sont donc écrits 0.0 dans le source, et les numéros
// (motif, nombre de tours d'une boucle…) en toutes lettres : le compilateur retire le reste. Réservé aux réglages posés une
// fois pour toutes à la création de la bête.

const readUniform = (u, code) => {
  const [name, part] = code.split('.');
  const value = u[name]?.value;
  return part ? value?.[part] : value;
};

// (le nom seul : ni un nom plus long comme cTickC, ni la déclaration « uniform float cTick; »)
const patternOf = (code) => (code.includes('.')
  ? new RegExp(`\\b${code.replace('.', '\\.')}\\b`, 'g')
  : new RegExp(`(?<!uniform float )\\b${code}\\b`, 'g'));

/**
 * Le troupeau de la ferme : à l'ouverture, ses bêtes d'une même espèce se partagent un seul programme, qui garde les détails
 * de chacune (chaque programme de robe fait attendre plus d'une seconde sur un téléphone ordinaire). Un détail qu'une bête
 * n'a pas y vaut zéro : elle a la même image. Ailleurs (soins, vignettes), chaque bête garde son programme à elle.
 */
let roll = null; // (pendant gatherCoats : les réglages des robes appelées, par trieur)

/** Réunit les robes de materials en troupeau. canGrow faux : seules celles que son programme sait déjà peindre y entrent. */
export function gatherCoats(materials, { canGrow = true } = {}) {
  roll = new Map();
  try {
    for (const m of new Set(materials)) m.customProgramCacheKey();
    for (const [welcome, coats] of roll) welcome([...coats], canGrow);
  } finally {
    roll = null;
  }
}

/** Ce que doit savoir peindre le programme de tous ces portraits ; un numéro qui change de l'un à l'autre reste un réglage. */
function unite(portraits) {
  const worn = new Set(portraits.flatMap((p) => p.worn));
  const numbers = new Map();
  for (const [name, value] of portraits.flatMap((p) => [...p.numbers])) {
    numbers.set(name, numbers.has(name) && numbers.get(name) !== value ? null : value);
  }
  return { worn: [...worn], numbers };
}

const canPaint = (herd, { worn, numbers }) => worn.every((name) => herd.worn.includes(name))
  && [...numbers].every(([name, value]) => herd.numbers.has(name) && [null, value].includes(herd.numbers.get(name)));

/**
 * Trieur d'une espèce. features : détails retirés quand ils sont nuls, [nom, écritures dans le GLSL…] (retirés seulement si
 * toutes sont nulles) ; numbers : réglages entiers écrits en toutes lettres, [nom, écriture dans le GLSL]. Renvoie keyOf(u),
 * la clé des détails portés (deux bêtes de même clé partagent leur programme), et trim(source, u), le source sans les
 * détails absents. Une bête du troupeau (gatherCoats) a la clé et le source du troupeau.
 */
export function coatTrimmer(features, numbers = []) {
  const details = features.map(([name, ...codes]) => ({ name, codes, patterns: codes.map(patternOf) }));
  const written = numbers.map(([name, code]) => ({ name, code, pattern: patternOf(code) }));
  const members = new WeakSet();
  let herd = null;

  const portraitOf = (u) => ({
    worn: details.filter(({ codes }) => codes.some((code) => !!readUniform(u, code))).map(({ name }) => name),
    // (réglage d'une autre matière de la bête, absent de celle-ci : laissé tel quel)
    numbers: new Map(written.map(({ name, code }) => [name, readUniform(u, code)]).filter(([, value]) => value !== undefined)),
  });
  /** Ce que garde le programme de u : ses détails, ou ceux de son troupeau. */
  const keptBy = (u) => {
    const own = portraitOf(u);
    if (!members.has(u) || !canPaint(herd, own)) return own;
    return { worn: details.map(({ name }) => name).filter((name) => herd.worn.includes(name)), numbers: new Map([...own.numbers.keys()].map((name) => [name, herd.numbers.get(name)])) };
  };
  const welcome = (coats, canGrow) => {
    const portraits = new Map(coats.map((u) => [u, portraitOf(u)]));
    const isShort = !herd || [...portraits.values()].some((p) => !canPaint(herd, p));
    if (isShort && canGrow) herd = unite([...portraits.values()]);
    for (const [u, p] of portraits) if (herd && canPaint(herd, p)) members.add(u);
  };

  return {
    keyOf(u) {
      if (roll) roll.set(welcome, (roll.get(welcome) ?? new Set()).add(u));
      const { worn, numbers: known } = keptBy(u);
      return [...[...known].map(([name, value]) => `${name}${value ?? '*'}`), ...worn].join('+');
    },
    trim(source, u) {
      const { worn, numbers: known } = keptBy(u);
      let s = source;
      for (const d of details) if (!worn.includes(d.name)) for (const pattern of d.patterns) s = s.replace(pattern, '0.0');
      for (const { name, pattern } of written) if (typeof known.get(name) === 'number') s = s.replace(pattern, known.get(name).toFixed(1));
      return s;
    },
  };
}
