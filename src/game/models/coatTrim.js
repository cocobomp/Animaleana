// Programme de robe propre à chaque bête. Le shader d'une espèce sait peindre toutes ses robes (rayures, rosettes, taches,
// peau nue, balzanes…), mais une bête n'en a qu'une. Compilé entier, ce code inutile occupait les registres de la carte
// graphique et ralentissait chaque point de poil, même sans jamais s'exécuter (mesuré à 8 m, qualité téléphone : un chat
// deux à trois fois plus cher, un cheval d'un tiers). Les réglages nuls sont donc écrits 0.0 dans le source, et le motif,
// son numéro : le compilateur retire le reste. Réservé aux réglages posés une fois pour toutes à la création de la bête.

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
 * toutes sont nulles) ; motif : réglage entier écrit en toutes lettres, null s'il n'y en a pas. Renvoie keyOf(u), la clé des
 * détails portés (deux bêtes de même clé partagent leur programme), et trim(source, u), le source sans les détails absents.
 */
export function coatTrimmer(features, motif = null) {
  const details = features.map(([name, ...codes]) => ({ name, codes, patterns: codes.map(patternOf) }));
  const isWorn = (u, { codes }) => codes.some((code) => !!readUniform(u, code));
  const motifPattern = motif && patternOf(motif);
  const motifOf = (u) => Number(readUniform(u, motif) ?? 0);
  return {
    keyOf(u) {
      const worn = details.filter((d) => isWorn(u, d)).map(({ name }) => name);
      return (motif ? [`motif${motifOf(u)}`, ...worn] : worn).join('+');
    },
    trim(source, u) {
      let s = source;
      for (const d of details) if (!isWorn(u, d)) for (const pattern of d.patterns) s = s.replace(pattern, '0.0');
      return motif ? s.replace(motifPattern, motifOf(u).toFixed(1)) : s;
    },
  };
}
