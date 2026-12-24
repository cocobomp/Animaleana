// Formes des moutons, chèvres et vaches, partagées par toutes les bêtes d'un même gabarit. Un croisé a son propre gabarit :
// une forme que plus aucune bête ne porte est rendue à la carte graphique, sauf les dernières (revoir un animal quitté il y
// a peu ne recalcule rien).

/** Formes gardées sans bête qui les porte. */
const SPARE_SHAPES = 6;

/** Une bête de plus porte la forme S. */
export function holdShape(S) {
  S.users = (S.users ?? 0) + 1;
  return S;
}

const freeShape = (S) => {
  const fringed = [...(S.fringes?.races.values() ?? [])].flatMap(({ near, far }) => [near, far]);
  for (const geo of [S.geo, S.lodGeo, S.eyeGeo, S.eyeLod, ...(S.hair?.values() ?? []), ...(S.locks?.values() ?? []), ...fringed]) geo?.dispose();
};

/** Une bête de moins porte la forme S. shapes : les formes gardées de ce modèle (clé → forme). */
export function releaseShape(shapes, S) {
  S.users = Math.max(0, S.users - 1);
  if (S.users > 0) return;
  S.idleAt = performance.now();
  const idle = [...shapes.values()].filter((x) => x.users === 0).sort((a, b) => a.idleAt - b.idleAt);
  for (const x of idle.slice(0, Math.max(0, idle.length - SPARE_SHAPES))) {
    shapes.delete(x.key);
    freeShape(x);
  }
}
