// Scripts exécutés dans la page AVANT le jeu : partie injectée, date, hasard fixe, et compteur d'appels WebGL.
// Rien de tout ça n'est dans le jeu : il reste tel quel.

/** Pose la partie dans localStorage (une fois par onglet) et décale la date pour choisir la saison. */
export function installerPartie({ partie, mois, langue, qualite }) {
  const VraieDate = Date;
  const maintenant = new VraieDate();
  const decalage = new VraieDate(maintenant.getFullYear(), mois, 15, 12).getTime() - maintenant.getTime();
  globalThis.Date = class extends VraieDate {
    constructor(...args) {
      if (args.length) super(...args);
      else super(VraieDate.now() + decalage);
    }

    static now() { return VraieDate.now() + decalage; }
  };
  // Hasard reproductible : deux passes se comparent mieux.
  let a = 20261219;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), a | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  localStorage.setItem('animaleana.lang', langue);
  if (qualite) localStorage.setItem('animaleana.quality', qualite);
  if (!partie) return;
  const p = { ...partie, updatedAt: Date.now() };
  localStorage.setItem(`animaleana.profile.${p.id}`, JSON.stringify(p));
  localStorage.setItem('animaleana.profiles', JSON.stringify([{ id: p.id, name: p.name, mode: p.mode, animals: p.animals.length, savedAt: p.updatedAt }]));
}

/** Compte, image par image, les triangles et les appels de dessin de tous les contextes WebGL de la page. */
export function installerCompteur() {
  const MODES = { 4: (n) => n / 3, 5: (n) => Math.max(0, n - 2), 6: (n) => Math.max(0, n - 2) };
  const GARDEES = 60;
  let image = { appels: 0, triangles: 0 };
  const images = [];
  const note = (mode, n, fois) => {
    image.appels += 1;
    image.triangles += (MODES[mode]?.(n) ?? 0) * fois;
  };
  const proto = WebGL2RenderingContext.prototype;
  const entoure = (nom, lire) => {
    const origine = proto[nom];
    proto[nom] = function dessine(...args) {
      note(...lire(args));
      return origine.apply(this, args);
    };
  };
  entoure('drawElements', (v) => [v[0], v[1], 1]);
  entoure('drawArrays', (v) => [v[0], v[2], 1]);
  entoure('drawRangeElements', (v) => [v[0], v[3], 1]);
  entoure('drawElementsInstanced', (v) => [v[0], v[1], v[4]]);
  entoure('drawArraysInstanced', (v) => [v[0], v[2], v[3]]);
  const tour = (t) => {
    images.push({ ...image, t });
    if (images.length > GARDEES) images.shift();
    image = { appels: 0, triangles: 0 };
    globalThis.compteurCaptures.total += 1;
    requestAnimationFrame(tour);
  };
  globalThis.compteurCaptures = {
    total: 0,
    lire() {
      const vues = images.filter((i) => i.appels > 0);
      if (!vues.length) return { appels: 0, triangles: 0, imagesParSeconde: 0 };
      const tri = (cle) => vues.map((i) => i[cle]).sort((x, y) => x - y)[Math.floor(vues.length / 2)];
      const duree = images.at(-1).t - images[0].t;
      return { appels: tri('appels'), triangles: Math.round(tri('triangles')), imagesParSeconde: Math.round(((images.length - 1) * 1000) / duree) };
    },
  };
  requestAnimationFrame(tour);
}
