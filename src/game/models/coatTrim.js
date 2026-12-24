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
 * Trieur d'une espèce. features : détails retirés quand ils sont nuls, [nom, écritures dans le GLSL…] (retirés seulement si
 * toutes sont nulles) ; numbers : réglages entiers écrits en toutes lettres, [nom, écriture dans le GLSL]. Renvoie keyOf(u),
 * la clé des détails portés (deux bêtes de même clé partagent leur programme), et trim(source, u), le source sans les
 * détails absents.
 */
export function coatTrimmer(features, numbers = []) {
  const details = features.map(([name, ...codes]) => ({ name, codes, patterns: codes.map(patternOf) }));
  const isWorn = (u, { codes }) => codes.some((code) => !!readUniform(u, code));
  const written = numbers.map(([name, code]) => ({ name, code, pattern: patternOf(code) }));
  // (réglage d'une autre matière de la bête, absent de celle-ci : laissé tel quel)
  const known = (u) => written.map((n) => ({ ...n, value: readUniform(u, n.code) })).filter(({ value }) => value !== undefined);
  return {
    keyOf(u) {
      const worn = details.filter((d) => isWorn(u, d)).map(({ name }) => name);
      return [...known(u).map(({ name, value }) => `${name}${value}`), ...worn].join('+');
    },
    trim(source, u) {
      let s = source;
      for (const d of details) if (!isWorn(u, d)) for (const pattern of d.patterns) s = s.replace(pattern, '0.0');
      for (const { pattern, value } of known(u)) s = s.replace(pattern, value.toFixed(1));
      return s;
    },
  };
}
