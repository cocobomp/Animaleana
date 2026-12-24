// En voyage, le décor dehors d'un soin montre le lieu du voyage (la famille du lieu : awayLook, AWAY_LOOKS dans
// setting.js) : le sable et la mer au loin à la plage, les sommets enneigés, les sapins et un chalet à la montagne, le
// volcan qui fume en Islande, les Rocheuses et la grange rouge en Alberta, l'éolienne et l'estancia dans la Pampa, les
// cerisiers et le portail rouge à Kyoto, les oliviers et l'hacienda en Andalousie, la terre rouge et les eucalyptus du
// bush, les murets de pierre des Cotswolds, les clôtures blanches du Kentucky, le bocage normand (pommiers, haies,
// longère à colombages, vaches au loin).
//
// dressAway(stage, decor, look, amb) habille un décor dehors déjà construit (stallSet, barnSet, homeSet, hutchSet
// avec leur version dehors, le pré de la balle, le rond de longe) : cache ses arbres et ses collines au loin
// (userData.far), change la couleur du sol, ajoute le fond du lieu (loin derrière l'animal : il ne le cache jamais ; au
// rond de longe, tout autour, la caméra en fait le tour). La saison et la neige le suivent (un seul drapeau « blanc »),
// la nuit l'assombrit. Tout est fait en code, en peu de pièces (les arbres en instances), sans ombres (le soleil n'ombre
// que les abords de l'animal), allégé en qualité basse, et tout est libéré par dispose() (le sol retrouve sa couleur).

import * as THREE from 'three';
import { PIECES_LAYER } from './fuseStill.js';
import { canvasTex, rng, softDot } from './textures.js';
import { bag, barnWood, lumpy } from './barnProps.js';
import { PHOTO_BOOST } from './careGrass.js';
import { stoneTexture } from './outdoor.js';
import { sandTexture } from './penSand.js';
import { animalBox } from './extras.js';
import { AWAY_LOOKS, WHITE_WINTER } from './setting.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** La couleur du sol (multipliée par la texture de l'herbe) ou le sable, selon la famille du lieu. */
const GROUND = {
  sable: { sand: 0xf4e6c8, grass: false },
  rouge: { sand: 0xd8875a, grass: false },
  sec: { tint: 0xe2d29a, tuft: 0xe8d8a0, flowers: false },
  prairie: { tint: 0xeee2a4, tuft: 0xf0e2a8 },
  mousse: { tint: 0xb4c49a, tuft: 0xc8c8a0, flowers: false },
  alpage: {},
  herbe: {},
};

/** Couleurs des arbres selon la saison. */
const CHERRY = { spring: 0xf2b8cc, summer: 0x5d8a3c, autumn: 0xd0602c, winter: null };
const BIRCH = { spring: 0x9ac25a, summer: 0x7aa848, autumn: 0xe0b23a, winter: null };
const LEAVES = { spring: 0x6a9a3e, summer: 0x4f7a34, autumn: 0xc8782c, winter: null };
const APPLE = { spring: 0xf4e2e8, summer: 0x5a8a3a, autumn: 0x8a9a3a, winter: null };

/**
 * Tout près, juste derrière la clôture du fond : deux ou trois choses du pays ([sorte, côté, profondeur] en mètres pour
 * un chien moyen ; un peu plus loin d'un cheval, un peu plus près d'un lapin). Le côté négatif est vers sa queue.
 */
const NEAR = {
  plage: [['brisevent', -2.6, 0.6], ['chateau', -1.1, 0.35], ['oyats', 2.0, 0.7]],
  montagne: [['rocher', -2.4, 0.6], ['panneau', -1.0, 0.45], ['sapineau', 2.1, 0.8]],
  volcan: [['lave', -2.3, 0.6], ['cairn', -0.9, 0.4], ['lave', 2.1, 0.7]],
  rocheuses: [['tronc', -2.2, 0.6], ['barriere', 2.0, 0.8]],
  pampa: [['herbes', -2.4, 0.6], ['herbes', 2.0, 0.8]],
  japon: [['bambous', -2.6, 0.7], ['pas', -1.0, 0.35]],
  mediterranee: [['jarre', -2.2, 0.6], ['lavande', -0.8, 0.4], ['lavande', 2.0, 0.7]],
  bush: [['termitiere', -2.4, 0.7], ['spinifex', -0.9, 0.4], ['spinifex', 2.0, 0.7]],
  cottage: [['portillon', -2.2, 0.6], ['digitales', 2.0, 0.7]],
  haras: [['obstacle', -2.4, 0.9], ['barriere', 2.0, 0.7]],
  normandie: [['cagette', -2.0, 0.5], ['bidon', -0.9, 0.4]],
};

/**
 * Dans les gros plans, tout près de lui, sur le sol que la caméra voit : deux petites choses du pays (dans l'ordre où
 * on les essaie, la plus visible d'abord ; les digitales n'ont pas d'hiver).
 */
const CLOSE = {
  plage: ['chateau', 'oyats'],
  montagne: ['rocher', 'sapineau'],
  volcan: ['lave', 'cairn'],
  rocheuses: ['tronc', 'barriere'],
  pampa: ['herbes', 'herbes'],
  japon: ['bambous', 'pas'],
  mediterranee: ['jarre', 'lavande'],
  bush: ['spinifex', 'termitiere'],
  cottage: ['digitales', 'portillon'],
  haras: ['barriere', 'obstacle'],
  normandie: ['cagette', 'bidon'],
};

/**
 * Au pré de la balle de la chèvre (decor.awayMid : la demi-largeur de sa clôture du fond), de quoi voir le lieu au
 * téléphone en paysage : la caméra du jeu, basse et près du terrain, n'y voit le sol que jusqu'à 3 ou 4 m derrière la
 * clôture — ni les arbres du lieu, ni sa construction, et de ce qui est posé à 1 ou 2 m, seulement le bas. Cinq choses
 * moyennes du pays, massives près du sol, de part et d'autre du pré, à 1 m à 1,7 m derrière la clôture ([sorte, côté
 * depuis le milieu du pré, profondeur derrière la clôture, taille] en mètres, pour une clôture de 2,6 m de
 * demi-largeur) : de jeunes arbres de son espèce (MID_TREE : des sapins dans les Alpes, des oliviers en Andalousie, un
 * pommier en Normandie…), des dunes, des blocs de lave, des termitières, l'herbe de la pampa, les buissons taillés d'un
 * jardin de Kyoto, les murets des Cotswolds, les clôtures blanches du Kentucky, les haies du bocage. Celles qui tombent
 * derrière sa tête glissent comme les constructions (clearHead), en restant dans l'image s'il y a la place.
 */
const MID = {
  plage: [['dune', -1.8, 1.6, 1.3], ['brisevent', -3.1, 1.0, 1.4], ['dune', -4.4, 1.7, 1.3], ['oyats', 2.9, 1.1, 1.8], ['dune', 4.4, 1.7, 1.3]],
  montagne: [['arbre', -1.7, 1.6], ['rocher', -3.0, 1.0, 2.2], ['arbre', -4.3, 1.5], ['arbre', 2.9, 1.2], ['arbre', 4.4, 1.7]],
  volcan: [['lave', -1.7, 1.5, 2.2], ['arbre', -3.0, 1.1], ['lave', -4.3, 1.5, 2.2], ['cairn', 2.9, 1.1, 1.9], ['lave', 4.4, 1.6, 2.2]],
  rocheuses: [['arbre', -1.7, 1.6], ['tronc', -3.0, 1.0, 1.6], ['arbre', -4.3, 1.5], ['arbre', 2.9, 1.2], ['tronc', 4.4, 1.6, 1.6]],
  pampa: [['herbes', -1.7, 1.5, 2.0], ['abreuvoir', -3.0, 1.1, 1.3], ['herbes', -4.3, 1.5, 2.0], ['herbes', 2.9, 1.1, 2.0], ['herbes', 4.4, 1.6, 2.0]],
  japon: [['buisson', -1.7, 1.5, 1.7], ['lanterne', -3.0, 1.0, 1.5], ['buisson', -4.3, 1.5, 1.7], ['bambous', 2.9, 1.1, 1.3], ['buisson', 4.4, 1.6, 1.7]],
  mediterranee: [['arbre', -1.7, 1.6], ['lavande', -3.0, 1.0, 2.2], ['arbre', -4.3, 1.5], ['jarre', 2.9, 1.1, 1.7], ['lavande', 4.4, 1.6, 2.2]],
  bush: [['termitiere', -1.7, 1.6, 1.5], ['spinifex', -3.0, 1.0, 2.6], ['termitiere', -4.3, 1.5, 1.4], ['spinifex', 2.9, 1.1, 2.6], ['termitiere', 4.4, 1.6, 1.4]],
  cottage: [['muret', -1.9, 1.6, 1.2], ['buisson', -3.1, 1.0, 1.7], ['muret', -4.4, 1.5, 1.2], ['digitales', 2.9, 1.1, 1.7], ['buisson', 4.4, 1.6, 1.7]],
  haras: [['lisses', -1.9, 1.5, 1.2], ['buisson', -3.1, 1.0, 1.8], ['lisses', -4.4, 1.5, 1.2], ['buisson', 2.9, 1.1, 1.8], ['lisses', 4.4, 1.6, 1.2]],
  normandie: [['haie', -1.9, 1.6, 1.2], ['cagette', -3.1, 1.0, 1.8], ['arbre', -4.4, 1.5], ['bidon', 2.9, 1.1, 1.8], ['haie', 4.4, 1.6, 1.2]],
};
/** Le jeune arbre de chaque lieu (MID) : son espèce et sa taille (sa couronne près du sol). */
const MID_TREE = { montagne: ['sapin', 0.75], rocheuses: ['sapin', 0.75], volcan: ['bouleau', 0.5], mediterranee: ['olivier', 0.65], normandie: ['pommier', 0.55] };

/** Ce que la lumière n'éclaire pas (l'écume, la fumée) : sa force selon le moment (la nuit, presque éteint). */
const UNLIT = { matin: 0.92, jour: 1, soir: 0.72, nuit: 0.2 };

/** Des pièces posées en instances (une seule par sorte : géométrie + matière). */
function instancer(keep, into) {
  const map = new Map();
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  return {
    add(geo, mat, p, s = [1, 1, 1], ry = 0, rx = 0, rz = 0) {
      const k = `${geo.uuid}|${mat.uuid}`;
      if (!map.has(k)) map.set(k, { geo, mat, list: [] });
      q.setFromEuler(e.set(rx, ry, rz, 'YXZ'));
      map.get(k).list.push(m4.compose(V(...p), q, V(...(Array.isArray(s) ? s : [s, s, s]))).clone());
    },
    done() {
      for (const { geo, mat, list } of map.values()) {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((m, i) => im.setMatrixAt(i, m));
        // (loin de l'animal : le soleil n'y ombre rien, la carte des ombres n'y est pas lue)
        im.castShadow = false;
        im.receiveShadow = false;
        im.userData.away = true;
        into.add(im);
      }
    },
  };
}

/** Rayures d'une cabane de plage (blanc et bleu, ou blanc et rouge). */
function stripeTexture(col) {
  return canvasTex(64, 64, (c) => {
    c.fillStyle = '#f6f2ea';
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = col;
    for (let x = 0; x < 64; x += 16) c.fillRect(x, 0, 8, 64);
  }, { key: `stripes|${col}` });
}

/** L'écume au bord de l'eau : une bande blanche déchiquetée, transparente (elle glisse doucement). */
function foamTexture() {
  return canvasTex(256, 32, (c) => {
    const r = rng(19);
    c.clearRect(0, 0, 256, 32);
    for (let i = 0; i < 90; i++) {
      c.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.5})`;
      c.beginPath();
      c.ellipse(r() * 256, 10 + r() * 14, 6 + r() * 16, 1.5 + r() * 3, 0, 0, Math.PI * 2);
      c.fill();
    }
  }, { key: 'foam' });
}

/** Les colombages d'une longère : l'enduit clair, les poutres brunes (montants, sablières, quelques croix). */
function timberTexture() {
  return canvasTex(256, 64, (c) => {
    c.fillStyle = '#efe6d2';
    c.fillRect(0, 0, 256, 64);
    c.fillStyle = '#4a3424';
    c.fillRect(0, 0, 256, 5);
    c.fillRect(0, 59, 256, 5);
    c.fillRect(0, 30, 256, 3);
    for (let x = 0; x < 256; x += 21) c.fillRect(x, 0, 4, 64);
    c.lineWidth = 3;
    c.strokeStyle = '#4a3424';
    for (let x = 21; x < 256; x += 63) {
      c.beginPath();
      c.moveTo(x, 33);
      c.lineTo(x + 21, 59);
      c.moveTo(x + 21, 33);
      c.lineTo(x, 59);
      c.stroke();
    }
  }, { key: 'colombages' });
}

/** Une éolienne de ferme (pylône en treillis, roue à pales qui tourne) ; h : sa hauteur. */
function windPump(keep, h = 6) {
  const g = new THREE.Group();
  const metal = keep(new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.5 }));
  const leg = keep(new THREE.CylinderGeometry(0.05, 0.07, h, 5));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const m = new THREE.Mesh(leg, metal);
    m.position.set(x * 0.4, h / 2, z * 0.4);
    m.rotation.set(-z * 0.06, 0, x * 0.06);
    g.add(m);
  }
  const wheel = new THREE.Group();
  wheel.position.set(0, h + 0.2, 0.3);
  g.add(wheel);
  const blade = keep(new THREE.BoxGeometry(0.22, 1.1, 0.02));
  blade.translate(0, 0.65, 0);
  for (let i = 0; i < 12; i++) {
    const b = new THREE.Mesh(blade, metal);
    b.rotation.z = (i / 12) * Math.PI * 2;
    b.rotation.y = 0.3;
    wheel.add(b);
  }
  const tail = new THREE.Mesh(keep(new THREE.BoxGeometry(0.04, 0.6, 1.2)), metal);
  tail.position.set(0, h + 0.2, -0.6);
  g.add(tail);
  g.userData.step = (dt) => {
    wheel.rotation.z += dt * 0.9;
  };
  return g;
}

/** Une maison simple : murs (matière walls, gable pour les pignons), toit à deux pans (matière roof). w, d, h : ses tailles. */
function house(keep, { w = 5, d = 4, h = 2.6, walls, gable: gableMat = null, roof, pitch = 0.5, over = 0.4, thick = 0.16 }) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), walls);
  body.position.y = h / 2;
  g.add(body);
  // le pignon : un prisme sur le mur
  const rise = (d / 2) * Math.tan(pitch);
  const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
  const gable = keep(new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }));
  gable.rotateY(Math.PI / 2);
  gable.translate(-w / 2, h, 0);
  g.add(new THREE.Mesh(gable, gableMat ?? walls));
  const half = d / 2 / Math.cos(pitch) + over;
  const panel = keep(new THREE.BoxGeometry(w + over * 2, thick, half));
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(panel, roof);
    p.rotation.x = s * pitch;
    p.position.set(0, h + rise / 2 + 0.05, (s * (d / 2 + over * 0.3)) / 2);
    g.add(p);
  }
  g.userData.rise = rise;
  return g;
}

/** Une fenêtre ou une porte : un rectangle posé sur un mur (face +z). */
function opening(keep, into, mat, x, y, z, w, h) {
  const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), mat);
  m.position.set(x, y, z + 0.01);
  into.add(m);
  return m;
}

/**
 * Habille le décor dehors (decor : sa version dehors) pour la famille de lieu look (AWAY_LOOKS), sous l'ambiance amb
 * (careAmbience : l'heure, la saison, la neige, la pluie, le brouillard). Renvoie { group, look, shore, back,
 * landmarks, close, update(dt, stage), dispose() } (shore : le bord de la mer, z ; back : le bord du fond, z — tout ce
 * qui est posé au fond est derrière ; landmarks : les constructions qu'on garde hors de sa tête dans l'image ; close :
 * les petites choses du pays posées tout près de lui dans les gros plans, { o, kind, at, hidden } — hidden : pourquoi
 * elle est cachée en ce moment, ou null ; closeWhy : les places refusées, par raison).
 */
export function dressAway(stage, decor, look, amb = null) {
  const L = AWAY_LOOKS[look];
  if (!L || !decor?.group) return null;
  const keep = bag();
  const g = new THREE.Group();
  g.name = `voyage ${look}`;
  decor.group.add(g);
  const season = amb?.season ?? 'summer';
  const winter = season === 'winter';
  // (blanc : quand il neige ; l'hiver aussi en montagne, en Islande, dans les Rocheuses — ailleurs, un hiver sans neige
  // garde ses collines et ses toits de tous les jours)
  const white = !!(amb?.snowGround ?? amb?.snowy) || (winter && WHITE_WINTER.has(look));
  // (au téléphone, en qualité basse : moitié moins d'arbres, moins de fumée, rien d'animé au loin)
  const high = !!stage?.high;
  const r = rng(look.length * 7 + 3);
  const box = animalBox(stage);
  // Où va le fond. Derrière l'animal, en bande face à la caméra (les soins, la balle de la chèvre) : il commence
  // derrière la clôture ou le mur du fond du décor. Au rond de longe, tout autour, au-delà de la clôture : la caméra
  // en fait le tour avec le cheval.
  const ring = decor.kind === 'roundPen' ? Math.max(3, decor.dims?.F ?? 5) + 4 : 0;
  const cx = ring ? 0 : (box.min.x + box.max.x) / 2;
  const zb = Math.min(decor.dims?.back ?? decor.room?.back ?? box.min.z - 0.6, box.min.z - 0.6);
  // (le pré de la balle : la caméra le regarde d'en haut et ne voit le sol que jusqu'à une douzaine de mètres derrière
  // la clôture — ses propres arbres sont à 6 m. Entre 6 et 14 m, le fond s'y resserre (decor.awayFold : 0,5, deux fois
  // moins profond), et tout ce qui est plus loin avance d'autant : les arbres et la construction du lieu viennent dans
  // l'image, devant ses collines. Pas au bord de la mer : la plage, ses cabanes et ses dunes sont mesurées jusqu'à l'eau)
  const fold = ring || L.far.includes('mer') ? 1 : THREE.MathUtils.clamp(decor.awayFold ?? 1, 0.3, 1);
  const deep = (depth) => depth - THREE.MathUtils.clamp(depth - 6, 0, 8) * (1 - fold);
  /** Une place du fond : side (m, sur le côté), depth (m, au-delà du bord) → { x, z, ry } (ry : tourné vers nous). */
  const at = (side, depth) => {
    if (!ring) return { x: cx + side, z: zb - deep(depth), ry: 0 };
    const R = ring + depth;
    const a = side / R;
    return { x: Math.sin(a) * R, z: -Math.cos(a) * R, ry: -a };
  };
  /** Le côté du i-ième de n : sur une largeur w derrière lui, ou sur tout le tour du rond. */
  const spread = (i, n, w, depth) => (ring ? ((i + 0.5) / n - 0.5) * Math.PI * 2 * (ring + depth) : (i - (n - 1) / 2) * (w / n));
  /** Combien en poser : plus tout autour du rond, moitié moins en qualité basse. */
  const many = (n) => Math.max(1, Math.round(n * (ring ? 3 : 1) * (high ? 1 : 0.5)));
  const steps = [];
  const inst = instancer(keep, g);
  // (une matière par couleur : les arbres de même couleur vont dans la même instance)
  const matMemo = new Map();
  const mat = (color, o = {}) => {
    const k = `${color}|${JSON.stringify(o)}`;
    if (!matMemo.has(k)) matMemo.set(k, keep(new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...o })));
    return matMemo.get(k);
  };
  const skyLow = new THREE.Color(amb?.skyLow ?? 0xe6eef2);
  const thick = !!(amb?.foggy);
  // (au loin, la brume du ciel : les sommets se voient toujours un peu, sauf dans le brouillard)
  const hazed = (c, k) => {
    const col = new THREE.Color(c).lerp(skyLow, amb?.snowy || amb?.wet ? Math.min(0.75, k + 0.3) : k);
    return keep(new THREE.MeshStandardMaterial({ color: col, roughness: 1, flatShading: true, fog: thick }));
  };
  // (l'écume, la fumée : la lumière ne les éclaire pas, on les assombrit à la main — sinon, la nuit, elles brillent)
  const night = amb?.time === 'nuit';
  const unlitK = (UNLIT[amb?.time] ?? 1) * (amb?.wet ? 0.8 : 1);
  const unlit = (c) => new THREE.Color(c).multiplyScalar(unlitK).lerp(skyLow, night ? 0.25 : 0.1);

  // ---------------------------------------------------------------- ce qu'on cache : les arbres et collines de la ferme
  const hidden = [];
  decor.group.traverse((o) => {
    if (o.userData?.far && o.visible) {
      o.visible = false;
      hidden.push(o);
    }
  });
  if (ring) {
    // (au rond de longe, rien n'est marqué : ce qui est loin de la clôture — l'écurie, les arbres, les collines — est
    // caché ; le sol, la clôture, la paille et le seau restent)
    const lim = ring - 2;
    const p = V();
    const m4 = new THREE.Matrix4();
    const farOff = (o) => {
      if (!o.isInstancedMesh) return Math.hypot(o.position.x, o.position.z) > lim;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m4);
        p.setFromMatrixPosition(m4);
        if (Math.hypot(p.x, p.z) <= lim) return false;
      }
      return o.count > 0;
    };
    for (const o of decor.group.children) {
      if (o === g || o.isLight || !o.visible || o.userData?.sky || o.userData?.grass || !(o.isMesh || o.isGroup)) continue;
      if (farOff(o)) {
        o.visible = false;
        hidden.push(o);
      }
    }
  }

  // ---------------------------------------------------------------- le sol
  const G = GROUND[L.ground] ?? {};
  const mats = (decor.ground ?? []).filter(Boolean);
  const main = mats.find((m) => m.userData?.main) ?? mats[0] ?? null;
  const tuft = mats.find((m) => m.userData?.tuft) ?? null;
  const saved = [main, tuft].filter(Boolean).map((m) => ({ m, color: m.color.clone(), map: m.map, normalMap: m.normalMap }));
  if (main && G.sand) {
    const st = keep(sandTexture(look === 'bush' ? 9 : 4));
    st.repeat.set(14, 14);
    main.map = st;
    main.normalMap = null; // (pas le relief des brins d'herbe photographiés dans le sable : careGrass.js)
    main.color.set(G.sand);
    main.needsUpdate = true;
  } else if (main && G.tint) {
    main.color.set(G.tint);
    if (main.normalMap) main.color.multiply(PHOTO_BOOST); // (l'herbe photographiée : même éclat qu'à la maison)
  }
  if (tuft && G.tuft) tuft.color.set(G.tuft);
  // (les brins de la ferme n'ont pas la couleur d'ici)
  for (const m of mats) if (m.userData?.blades) m.visible = false;
  if (G.grass === false || G.flowers === false) {
    decor.group.traverse((o) => {
      if (!o.userData?.grass || !o.visible) return;
      // (le sable, la terre rouge : ni herbe ni fleurs ; la terre sèche, la mousse : l'herbe sans fleurs)
      const isTuft = o.material === tuft;
      if (G.grass === false || !isTuft) {
        o.visible = false;
        hidden.push(o);
      }
    });
  }

  // ---------------------------------------------------------------- le bord de la mer (avant les arbres : rien dans l'eau)
  const far = new Set(L.far);
  // (la plage : sable, dunes, pins et cabanes entre la clôture et l'eau ; plus près d'un petit animal, dont la caméra
  // est au ras du sol : la mer y fait une vraie bande, pas un trait)
  const kSea = ring ? 1 : THREE.MathUtils.clamp((box.max.y - box.min.y) / 1.2, 0.45, 1);
  const shore = far.has('mer') ? at(0, 7 * kSea).z : null;
  const sx = ring ? 0 : cx;
  /** Ce point est-il sur la terre (pas dans la mer) ? */
  const onLand = (z, margin = 0.5) => shore === null || z > shore + margin;

  // ---------------------------------------------------------------- les arbres (en instances)
  const trunk = mat(0x5b4330);
  const crownGeo = keep(lumpy(new THREE.IcosahedronGeometry(1, 1), 0.14, 4, 2.4));
  const coneGeo = keep(new THREE.ConeGeometry(1, 2.4, 8));
  const trunkGeo = keep(new THREE.CylinderGeometry(0.1, 0.16, 1, 6));
  trunkGeo.translate(0, 0.5, 0);
  const appleGeo = keep(new THREE.IcosahedronGeometry(1, 0));
  const snowCap = white ? mat(0xf2f6fa) : null;
  function tree(kind, x, z, s = 1, put = inst.add, cap = snowCap) {
    switch (kind) {
      case 'sapin': {
        put(trunkGeo, trunk, [x, 0, z], [s, s * 0.8, s]);
        const m = mat(0x2f5a3a);
        put(coneGeo, m, [x, 1.6 * s, z], [0.9 * s, s, 0.9 * s]);
        put(coneGeo, m, [x, 2.6 * s, z], [0.65 * s, 0.8 * s, 0.65 * s]);
        if (cap) put(coneGeo, cap, [x, 3.2 * s, z], [0.3 * s, 0.32 * s, 0.3 * s]);
        return;
      }
      case 'pin': {
        // (le pin parasol, le pin des plages : un grand tronc, une couronne plate ; sous la neige, un chapeau blanc)
        put(trunkGeo, trunk, [x, 0, z], [0.8 * s, 3.2 * s, 0.8 * s], 0, 0, (r() - 0.5) * 0.2);
        const m = mat(0x3f6a34);
        put(crownGeo, m, [x, 3.3 * s, z], [1.6 * s, 0.55 * s, 1.4 * s]);
        put(crownGeo, m, [x + 0.7 * s, 3.05 * s, z + 0.2], [0.9 * s, 0.4 * s, 0.8 * s]);
        if (cap) put(crownGeo, cap, [x, 3.6 * s, z], [1.35 * s, 0.22 * s, 1.15 * s]);
        return;
      }
      case 'bouleau': {
        put(trunkGeo, mat(0xe8e4dc), [x, 0, z], [0.55 * s, 2.6 * s, 0.55 * s]);
        if (BIRCH[season]) put(crownGeo, mat(BIRCH[season]), [x, 2.6 * s, z], [0.7 * s, 1.1 * s, 0.7 * s]);
        return;
      }
      case 'cerisier': {
        put(trunkGeo, mat(0x4a3428), [x, 0, z], [0.8 * s, 1.5 * s, 0.8 * s], 0, 0, (r() - 0.5) * 0.3);
        const c = CHERRY[season];
        if (c) for (let j = 0; j < 3; j++) put(crownGeo, mat(c), [x + (j - 1) * 0.7 * s, (1.9 + r() * 0.4) * s, z + (r() - 0.5) * 0.6], 0.85 * s);
        return;
      }
      case 'pommier': {
        // (le pommier du bocage : un tronc court et penché, une couronne large ; fleuri au printemps, des pommes rouges
        // l'été et l'automne, nu l'hiver)
        put(trunkGeo, mat(0x5a4632), [x, 0, z], [0.9 * s, 1.3 * s, 0.9 * s], 0, 0, (r() - 0.5) * 0.35);
        const c = APPLE[season];
        if (!c) return;
        const m = mat(c);
        put(crownGeo, m, [x - 0.45 * s, 1.75 * s, z], [1.0 * s, 0.75 * s, 0.95 * s]);
        put(crownGeo, m, [x + 0.5 * s, 1.85 * s, z + 0.2 * s], [0.9 * s, 0.7 * s, 0.85 * s]);
        if (season === 'summer' || season === 'autumn') {
          for (let j = 0; j < 4; j++) {
            const a = r() * Math.PI * 2;
            put(appleGeo, mat(0xc8322a), [x + Math.cos(a) * 0.95 * s, (1.55 + r() * 0.5) * s, z + Math.sin(a) * 0.9 * s], 0.1 * s);
          }
        }
        return;
      }
      case 'olivier': {
        put(trunkGeo, mat(0x6a5a48), [x, 0, z], [1.1 * s, 1.1 * s, 1.1 * s], 0, 0, (r() - 0.5) * 0.4);
        const m = mat(0x8a9a6a);
        put(crownGeo, m, [x - 0.4 * s, 1.5 * s, z], [0.9 * s, 0.6 * s, 0.9 * s]);
        put(crownGeo, m, [x + 0.4 * s, 1.6 * s, z + 0.2], [0.8 * s, 0.55 * s, 0.8 * s]);
        return;
      }
      case 'cypres': {
        put(coneGeo, mat(0x2a4a2a), [x, 2.2 * s, z], [0.45 * s, 1.9 * s, 0.45 * s]);
        return;
      }
      case 'eucalyptus': {
        put(trunkGeo, mat(0xd8d0c0), [x, 0, z], [0.7 * s, 3.4 * s, 0.7 * s], 0, 0, (r() - 0.5) * 0.25);
        const m = mat(0x7a9a80);
        for (let j = 0; j < 3; j++) put(crownGeo, m, [x + (r() - 0.5) * 1.4 * s, (3 + r() * 0.9) * s, z + (r() - 0.5) * 0.8], [0.8 * s, 0.5 * s, 0.8 * s]);
        return;
      }
      case 'ombu': {
        put(trunkGeo, trunk, [x, 0, z], [2.4 * s, 1.8 * s, 2.4 * s]);
        const m = mat(LEAVES[season] ?? 0x4f7a34);
        for (let j = 0; j < 5; j++) put(crownGeo, m, [x + (j - 2) * 1.2 * s, (2.4 + r() * 0.6) * s, z + (r() - 0.5) * 1.2], [1.4 * s, 1 * s, 1.3 * s]);
        return;
      }
      default: {
        put(trunkGeo, trunk, [x, 0, z], [s, 1.8 * s, s]);
        const c = LEAVES[season];
        if (c) for (let j = 0; j < 3; j++) put(crownGeo, mat(c), [x + (r() - 0.5) * 1.1 * s, (2.2 + r() * 0.8) * s, z + (r() - 0.5) * 0.8], (0.9 + r() * 0.4) * s);
      }
    }
  }
  const treeKind = { pin: 'pin', sapin: 'sapin', bouleau: 'bouleau', cerisier: 'cerisier', olivier: 'olivier', eucalyptus: 'eucalyptus', pommier: 'pommier', ombu: 'feuillu', feuillu: 'feuillu' }[L.trees] ?? 'feuillu';
  const nTrees = many({ plage: 6, montagne: 14, volcan: 5, rocheuses: 9, pampa: 3, japon: 9, mediterranee: 10, bush: 7, cottage: 9, haras: 8, normandie: 9 }[look] ?? 8);
  const beach = look === 'plage';
  // (les pins de la plage : plantés après les cabanes et le parasol, à côté d'eux — voir plus bas)
  const beachTrees = [];
  for (let i = 0; i < nTrees; i++) {
    // (la plage : les pins sur le sable, sur les côtés, entre la clôture et la mer — jamais dans l'eau)
    const depth = beach ? (1.5 + r() * 3.5) * kSea : 11 + r() * 8;
    const side = spread(i, nTrees, beach && !ring ? 52 : 44, depth) + (r() - 0.5) * 2;
    const s = 0.8 + r() * 0.5;
    if (beach && !ring && Math.abs(side) < 9) continue;
    const p = at(side, depth);
    if (!onLand(p.z, 1)) continue;
    if (beach) beachTrees.push({ side, depth, p, s });
    else tree(look === 'mediterranee' && i % 3 === 1 ? 'cypres' : treeKind, p.x, p.z, s);
  }
  if (L.trees === 'ombu') {
    const p = at(-9, 14);
    tree('ombu', p.x, p.z, 1.3);
  }

  // ---------------------------------------------------------------- au loin : la mer, les sommets, le volcan, les collines
  if (far.has('mer')) {
    const seaCol = new THREE.Color(winter || amb?.wet ? 0x4a6a80 : 0x3f86b8).lerp(skyLow, 0.2);
    const sea = new THREE.Mesh(keep(new THREE.PlaneGeometry(140, 80)), keep(new THREE.MeshStandardMaterial({ color: seaCol, roughness: 0.25, metalness: 0.1 })));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(sx, 0.03, shore - 40);
    sea.userData.sea = true;
    g.add(sea);
    // (le sable mouillé au bord, plus foncé, et l'écume qui va et vient)
    const wet = new THREE.Mesh(keep(new THREE.PlaneGeometry(140, 1.6)), keep(new THREE.MeshStandardMaterial({ color: 0xc8b48c, roughness: 0.5, transparent: true, opacity: 0.8, depthWrite: false })));
    wet.rotation.x = -Math.PI / 2;
    wet.position.set(sx, 0.02, shore + 0.5);
    g.add(wet);
    const ft = keep(foamTexture());
    ft.repeat.set(10, 1);
    const foam = new THREE.Mesh(keep(new THREE.PlaneGeometry(140, 0.9)), keep(new THREE.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false, color: unlit(0xffffff) })));
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(sx, 0.04, shore);
    foam.renderOrder = 2;
    foam.userData.foam = true;
    g.add(foam);
    let t = 0;
    steps.push((dt) => {
      t += dt;
      ft.offset.x = (ft.offset.x + dt * 0.01) % 1;
      foam.position.z = shore + Math.sin(t * 0.6) * 0.35;
    });
    // un voilier au large, qui se balance (immobile en qualité basse)
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(keep(new THREE.BoxGeometry(1.6, 0.35, 0.5)), mat(0xf4f0e8));
    hull.position.y = 0.15;
    boat.add(hull);
    const sail = new THREE.Mesh(keep(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.1, 0), new THREE.Vector2(0, 2.2)]))), keep(new THREE.MeshStandardMaterial({ color: 0xfaf6ee, side: THREE.DoubleSide, roughness: 0.8 })));
    sail.position.set(-0.4, 0.35, 0);
    boat.add(sail);
    const mast = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 5)), trunk);
    mast.position.set(-0.42, 1.5, 0);
    boat.add(mast);
    boat.position.set(sx + 6, 0, shore - 22);
    g.add(boat);
    if (high) {
      steps.push(() => {
        boat.rotation.z = Math.sin(t * 0.9) * 0.05;
        boat.position.y = Math.sin(t * 1.1) * 0.05;
        boat.position.x = sx + 6 + Math.sin(t * 0.05) * 3;
      });
    }
  }
  if (far.has('sommets')) {
    // (les sommets : un cône de roche, son chapeau de neige ; plus de neige quand c'est blanc ; en instances)
    const rock = hazed(look === 'rocheuses' ? 0x6a7888 : 0x7a8290, 0.35);
    const snow = hazed(0xf6f8fc, 0.2);
    const peak = keep(lumpy(new THREE.ConeGeometry(1, 1, 7, 3), 0.04, 3, 3));
    const n = ring ? 14 : look === 'rocheuses' ? 7 : 6;
    const capK = white ? 0.55 : 0.32;
    for (let i = 0; i < n; i++) {
      // (pas plus loin que la caméra ne voit : 38 m derrière, 40 m du milieu du rond)
      const depth = Math.min(26 + r() * 8, ring ? 40 - ring : zb + 38);
      const p = at(spread(i, n, 66, depth) + (r() - 0.5) * 5, depth);
      const h = (look === 'rocheuses' ? 8 : 11) + r() * 6;
      const w = h * (0.6 + r() * 0.2);
      const ry = r() * 3;
      inst.add(peak, rock, [p.x, h / 2 - 0.3, p.z], [w, h, w * 0.8], ry);
      inst.add(peak, snow, [p.x, h - (h * capK) / 2 - 0.29, p.z], [w * capK * 1.04, h * capK, w * capK * 0.84], ry);
    }
  }
  if (far.has('volcan')) {
    const vm = hazed(0x4e4844, 0.3);
    const vg = keep(lumpy(new THREE.CylinderGeometry(1.6, 11, 9, 12, 3, true), 0.2, 5, 1.2));
    const v = new THREE.Mesh(vg, vm);
    const p = at(8, Math.min(28, ring ? 37 - ring : zb + 37));
    v.position.set(p.x, 4.2, p.z);
    g.add(v);
    // (la fumée : des bouffées grises qui montent, s'élargissent, dérivent avec le vent et s'effacent ; la nuit, à peine
    // plus claires que le ciel)
    const puffTex = keep(softDot('255,255,255', 64));
    const puffs = [];
    const nP = high ? 10 : 5;
    const smoke = unlit(0x9a9a9e);
    for (let i = 0; i < nP; i++) {
      const sm = keep(new THREE.SpriteMaterial({ map: puffTex, color: smoke, transparent: true, depthWrite: false, fog: thick }));
      const s = new THREE.Sprite(sm);
      s.userData.smoke = true;
      g.add(s);
      puffs.push({ s, k: i / nP, j: (r() - 0.5) * 0.8 });
    }
    steps.push((dt) => {
      for (const q of puffs) {
        q.k = (q.k + dt * 0.025) % 1;
        q.s.position.set(v.position.x + q.k * 5 + q.j, v.position.y + 4.4 + q.k * 6, v.position.z);
        q.s.scale.setScalar(1.6 + q.k * 4);
        q.s.material.opacity = 0.5 * Math.min(1, q.k * 6) * (1 - q.k);
      }
    });
    steps.at(-1)(0);
  }
  if (far.has('rocher')) {
    // (un grand rocher rouge au loin, posé sur la plaine)
    const rm = hazed(0xb8582e, 0.25);
    const rg = keep(lumpy(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0.05, 7, 3));
    const rk = new THREE.Mesh(rg, rm);
    rk.scale.set(12, 4.5, 5);
    const p = at(-10, Math.min(27, ring ? 36 - ring : zb + 36));
    rk.position.set(p.x, -0.2, p.z);
    rk.rotation.y = p.ry;
    g.add(rk);
  }
  if (far.has('collines') || far.has('plaine') || far.has('sommets')) {
    const hc = { volcan: 0x6a7a5a, mediterranee: 0xb0a070, bush: 0xb0704a, rocheuses: 0x8a9a64, pampa: 0x9aa868, japon: 0x5a8a4c, normandie: 0x6a9a4c }[look] ?? 0x7c9f5c;
    const hm = hazed(white ? 0xd8dee4 : hc, 0.15);
    const hg = keep(new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2));
    const flat = far.has('plaine');
    const n = ring ? 12 : 5;
    for (let i = 0; i < n; i++) {
      const depth = 19 + r() * 4;
      const p = at(spread(i, n, 55, depth) + (r() - 0.5) * 4, depth);
      inst.add(hg, hm, [p.x, -0.2, p.z], [10 + r() * 6, flat ? 0.6 + r() * 0.4 : 1.6 + r() * 2.2, 6], p.ry);
    }
  }
  if (far.has('vaches')) {
    // (des vaches normandes qui paissent au loin : blanches tachées de brun ; des boîtes, en instances)
    const cube = keep(new THREE.BoxGeometry(1, 1, 1));
    const coat = mat(0xf2eee6);
    const spot = mat(0x6a4630);
    const nose = mat(0xd8a89a);
    const n = high ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const p = at([-12, 8, 14][i] + (r() - 0.5) * 3, 7 + r() * 4);
      const hd = p.ry + (r() - 0.5) * 2.4;
      const c = Math.cos(hd);
      const sn = Math.sin(hd);
      // (une pièce de la vache : o, sa place dans le repère de la vache ; s, sa taille)
      const part = (m, o, s) => inst.add(cube, m, [p.x + o[0] * c + o[2] * sn, o[1], p.z - o[0] * sn + o[2] * c], s, hd);
      part(coat, [0, 0.95, 0], [1.5, 0.7, 0.6]);
      part(spot, [-0.2, 1.0, 0], [0.5, 0.5, 0.62]);
      part(spot, [0.4, 1.08, 0], [0.3, 0.36, 0.62]);
      part(coat, [0.88, 0.62, 0], [0.42, 0.36, 0.3]);
      part(nose, [1.08, 0.52, 0], [0.12, 0.2, 0.26]);
      for (const [lx, lz] of [[0.55, 0.2], [0.55, -0.2], [-0.55, 0.2], [-0.55, -0.2]]) part(coat, [lx, 0.3, lz], [0.13, 0.6, 0.13]);
    }
  }

  // ---------------------------------------------------------------- la construction du pays (à gauche, au loin)
  // (les constructions qu'on garde hors de sa tête dans l'image : voir clearHead)
  const landmarks = [];
  // (la place de chaque chose posée, en mètres de côté et de profondeur : les dunes et les pins de la plage s'en
  // écartent)
  const spans = [];
  /** Sa boîte dans son propre repère, tourné de rot (côté : x ; vers nous : +z). */
  const ownBox = (o, rot) => {
    o.position.set(0, o.position.y, 0);
    o.rotation.y = rot;
    o.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(o);
  };
  /**
   * Pose o au fond (side, depth), tourné de rot (et vers nous), et la garde hors de sa tête (glisse de step m). Son
   * devant reste toujours derrière le bord du fond (de front m au moins) : jamais à cheval sur la clôture.
   */
  const place = (o, side, depth, rot = 0, guard = true, step = 1.5, front = 0.05) => {
    const b = ownBox(o, rot);
    const d = Math.max(depth, b.max.z + front);
    const p = at(side, d);
    o.position.set(p.x, o.position.y, p.z);
    o.rotation.y = rot + p.ry;
    g.add(o);
    spans.push({ x0: side + b.min.x, x1: side + b.max.x, d0: d - b.max.z, d1: d - b.min.z, depth: d });
    if (guard) landmarks.push({ o, step });
    return o;
  };
  /** Le côté side, mesuré à la profondeur from, ramené à la profondeur to (autour du rond, l'arc grandit avec elle). */
  const sideAt = (side, from, to) => (ring ? (side * (ring + to)) / (ring + from) : side);
  const dark = mat(0x2a2420);
  const glass = mat(0x8ab0c8, { roughness: 0.3 });
  let mark = null;
  switch (L.landmark) {
    case 'cabane': {
      // (deux cabanes rayées sur le sable, entre la clôture et l'eau : leur devant à 40 cm au moins derrière la clôture,
      // leur fond à 60 cm au moins du bord de l'eau ; plus petites s'il n'y a pas la place — la mer est toute proche
      // d'un chat. Les dunes et les pins s'en écartent : rien ne les enterre)
      const land = new THREE.Group();
      land.userData.huts = true;
      const walls = keep(new THREE.MeshStandardMaterial({ map: keep(stripeTexture('#3a78c0')), roughness: 0.8 }));
      for (const [k, dx] of [[0, -1.2], [1, 1.2]]) {
        const hm = k ? keep(new THREE.MeshStandardMaterial({ map: keep(stripeTexture('#d84a3a')), roughness: 0.8 })) : walls;
        const h = house(keep, { w: 1.8, d: 1.6, h: 1.9, walls: hm, roof: snowCap ?? mat(0xf2ece0), pitch: 0.6, over: 0.15, thick: 0.08 });
        h.position.set(dx, 0, k * 0.3);
        opening(keep, h, dark, 0, 0.75, 0.8, 0.7, 1.4);
        land.add(h);
      }
      const b = ownBox(land, 0.25);
      const sea = 7 * kSea;
      const k = Math.min(1, (sea - 1) / (b.max.z - b.min.z));
      land.scale.setScalar(k);
      place(land, -11.3, THREE.MathUtils.clamp(4.5, b.max.z * k + 0.4, sea - 0.6 + b.min.z * k), 0.25);
      // (un parasol planté dans le sable)
      const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.03, 0.03, 2, 5)), mat(0xe8e0d0));
      const um = new THREE.Mesh(keep(new THREE.ConeGeometry(1.1, 0.45, 10, 1, true)), keep(new THREE.MeshStandardMaterial({ map: keep(stripeTexture('#f0a83a')), side: THREE.DoubleSide, roughness: 0.8 })));
      pole.position.y = 1;
      um.position.y = 2;
      const parasol = new THREE.Group();
      parasol.add(pole, um);
      place(parasol, 5, Math.min(4, 7 * kSea - 1.2), 0, false);
      break;
    }
    case 'chalet': {
      const wood = keep(barnWood(41, false, 'warm'));
      wood.repeat.set(2, 2);
      const h = house(keep, { w: 5.5, d: 4.5, h: 3.2, walls: keep(new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85 })), roof: snowCap ?? mat(0x5a3a2a), pitch: 0.42, over: 0.8, thick: 0.22 });
      const stone = keep(stoneTexture('#9a9488', 8));
      stone.repeat.set(3, 0.6);
      const base = new THREE.Mesh(keep(new THREE.BoxGeometry(5.6, 0.9, 4.6)), keep(new THREE.MeshStandardMaterial({ map: stone, roughness: 0.95 })));
      base.position.y = 0.45;
      h.add(base);
      // (le balcon, les volets, les géraniums)
      const bal = new THREE.Mesh(keep(new THREE.BoxGeometry(5.8, 0.5, 0.12)), mat(0x6a4a30));
      bal.position.set(0, 2.1, 2.6);
      h.add(bal);
      for (const x of [-1.6, 0, 1.6]) {
        opening(keep, h, glass, x, 2.6, 2.25, 0.8, 0.8);
        const fl = new THREE.Mesh(keep(new THREE.BoxGeometry(0.8, 0.14, 0.18)), mat(season === 'winter' ? 0x6a4a30 : 0xd83a3a));
        fl.position.set(x, 2.42, 2.7);
        h.add(fl);
      }
      opening(keep, h, dark, 0, 1.0, 2.25, 1, 1.9);
      place(h, -6.5, 11.5, 0.3);
      break;
    }
    case 'tourbe': {
      // (la maison au toit d'herbe : pignon blanc, toit couvert de mousse ; blanc sous la neige)
      const h = house(keep, { w: 3.2, d: 3, h: 1.4, walls: mat(0xece8de), roof: mat(white ? 0xe8eef2 : 0x6a8a4a), pitch: 0.65, over: 0.2, thick: 0.4 });
      opening(keep, h, mat(0xb03a2a), 0, 0.6, 1.5, 0.6, 1.2);
      place(h, -6.5, 9.5, 0.35);
      break;
    }
    case 'grange': {
      const h = house(keep, { w: 6, d: 4.5, h: 3.4, walls: mat(0xa8342a), roof: snowCap ?? mat(0x4a4a4e), pitch: 0.6, over: 0.3 });
      const trim = mat(0xf2ece0);
      for (const sxx of [-1, 1]) {
        const s = new THREE.Mesh(keep(new THREE.BoxGeometry(0.14, 2.3, 0.05)), trim);
        s.position.set(sxx * 0.95, 1.15, 2.27);
        h.add(s);
      }
      for (const a of [0.9, -0.9]) {
        const d = new THREE.Mesh(keep(new THREE.BoxGeometry(2.6, 0.12, 0.05)), trim);
        d.position.set(0, 1.15, 2.28);
        d.rotation.z = a;
        h.add(d);
      }
      place(h, -6.5, 10.5, 0.35);
      break;
    }
    case 'estancia': {
      const h = house(keep, { w: 7, d: 4, h: 2.4, walls: mat(0xf2ede2), roof: snowCap ?? mat(0xb4603a), pitch: 0.3, over: 0.5 });
      for (const x of [-2.2, 0, 2.2]) opening(keep, h, dark, x, 1.0, 2, 0.9, 1.6);
      place(h, -8.5, 12.5, 0.2);
      mark = place(windPump(keep, 5), 7, 11);
      break;
    }
    case 'torii': {
      const red = mat(0xc8402a);
      const t = new THREE.Group();
      const post = keep(new THREE.CylinderGeometry(0.16, 0.18, 3.4, 10));
      for (const sxx of [-1, 1]) {
        const p = new THREE.Mesh(post, red);
        p.position.set(sxx * 1.3, 1.7, 0);
        t.add(p);
      }
      const top = new THREE.Mesh(keep(new THREE.BoxGeometry(3.9, 0.22, 0.34)), dark);
      top.position.y = 3.45;
      t.add(top);
      const top2 = new THREE.Mesh(keep(new THREE.BoxGeometry(3.6, 0.2, 0.3)), red);
      top2.position.y = 3.25;
      t.add(top2);
      const tie = new THREE.Mesh(keep(new THREE.BoxGeometry(3, 0.16, 0.2)), red);
      tie.position.y = 2.65;
      t.add(tie);
      place(t, -5.5, 8.5, 0.25);
      // (une petite pagode au loin)
      const pg = new THREE.Group();
      const pw = mat(0x8a3a2a);
      const pr = snowCap ?? mat(0x3a3a40);
      for (let i = 0; i < 3; i++) {
        const w = 2.4 - i * 0.5;
        const b = new THREE.Mesh(keep(new THREE.BoxGeometry(w * 0.7, 1, w * 0.7)), pw);
        b.position.y = 0.5 + i * 1.3;
        const rf = new THREE.Mesh(keep(new THREE.ConeGeometry(w * 0.85, 0.5, 4)), pr);
        rf.position.y = 1.2 + i * 1.3;
        rf.rotation.y = Math.PI / 4;
        pg.add(b, rf);
      }
      place(pg, 8, 16);
      break;
    }
    case 'hacienda': {
      const h = house(keep, { w: 8, d: 4.5, h: 2.8, walls: mat(0xf6f2ea), roof: snowCap ?? mat(0xc0643a), pitch: 0.28, over: 0.4 });
      for (const x of [-2.8, -1, 1, 2.8]) {
        const arch = new THREE.Mesh(keep(new THREE.CircleGeometry(0.55, 12, 0, Math.PI)), dark);
        arch.position.set(x, 1.6, 2.26);
        h.add(arch);
        opening(keep, h, dark, x, 0.8, 2.25, 1.1, 1.6);
      }
      place(h, -7.5, 11.5, 0.2);
      break;
    }
    case 'eolienne': {
      // (l'éolienne et sa citerne)
      const land = new THREE.Group();
      mark = windPump(keep, 6);
      land.add(mark);
      const tank = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.1, 1.1, 1.4, 14)), mat(0xb8bec4, { metalness: 0.4, roughness: 0.5 }));
      tank.position.set(2.2, 0.7, 0.5);
      land.add(tank);
      place(land, -6.5, 9.5);
      // un kangourou qui saute au loin, va et vient (pas en qualité basse)
      if (high) {
        const kg = new THREE.Group();
        const fur = mat(0xa86a3a);
        const body = new THREE.Mesh(keep(new THREE.SphereGeometry(0.35, 10, 8)), fur);
        body.scale.set(1, 1.4, 0.8);
        body.position.y = 0.7;
        body.rotation.z = -0.4;
        const head = new THREE.Mesh(keep(new THREE.SphereGeometry(0.15, 8, 6)), fur);
        head.position.set(0.25, 1.2, 0);
        head.scale.set(1.4, 1, 0.9);
        const tl = new THREE.Mesh(keep(new THREE.ConeGeometry(0.1, 0.9, 6)), fur);
        tl.position.set(-0.45, 0.35, 0);
        tl.rotation.z = 1.1;
        for (const s of [-1, 1]) {
          const ear = new THREE.Mesh(keep(new THREE.ConeGeometry(0.05, 0.18, 4)), fur);
          ear.position.set(0.2, 1.35, s * 0.06);
          kg.add(ear);
        }
        kg.add(body, head, tl);
        const kgo = new THREE.Group();
        kgo.add(kg);
        place(kgo, 4, 13, 0, false);
        let t = 0;
        steps.push((dt) => {
          t += dt;
          const k = t % 14;
          const dir = k < 7 ? 1 : -1;
          const ph = k < 7 ? k / 7 : (14 - k) / 7;
          kg.position.x = (ph - 0.5) * 8;
          kg.rotation.y = dir > 0 ? 0 : Math.PI;
          kg.position.y = Math.abs(Math.sin(t * 4.5)) * 0.45;
        });
      }
      break;
    }
    case 'cottage': {
      const stone = keep(stoneTexture('#d0b078', 11));
      stone.repeat.set(3, 1.2);
      const sm = keep(new THREE.MeshStandardMaterial({ map: stone, roughness: 0.95 }));
      const h = house(keep, { w: 5, d: 3.6, h: 2.4, walls: sm, roof: snowCap ?? mat(0x6a6a70), pitch: 0.75, over: 0.25 });
      for (const x of [-1.4, 1.4]) opening(keep, h, glass, x, 1.4, 1.8, 0.6, 0.7);
      opening(keep, h, mat(0x3a5a3a), 0, 0.9, 1.8, 0.8, 1.6);
      const ch = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 1.4, 0.5)), sm);
      ch.position.set(1.8, 3.4, 0);
      h.add(ch);
      place(h, -6.5, 10.5, 0.3);
      // (le muret de pierres sèches qui traverse le pré — tout autour du rond de longe —, et des haies)
      const wallTex = keep(stoneTexture('#b8a070', 12));
      wallTex.repeat.set(3.2, 0.5);
      const wallM = keep(new THREE.MeshStandardMaterial({ map: wallTex, roughness: 1 }));
      const wallG = keep(new THREE.BoxGeometry(8, 0.8, 0.5));
      const nW = ring ? Math.round((Math.PI * 2 * (ring + 5.5)) / 8) : 5;
      for (let i = 0; i < nW; i++) {
        const p = at(spread(i, nW, 40, 5.5), 5.5);
        inst.add(wallG, wallM, [p.x, 0.4, p.z], [ring ? (Math.PI * 2 * (ring + 5.5)) / nW / 8 + 0.02 : 1.01, 1, 1], p.ry);
      }
      const hedge = mat(white ? 0xdde4e8 : winter ? 0x5a6a4a : 0x3f6a34);
      const hg = keep(lumpy(new THREE.BoxGeometry(1, 1, 1, 4, 2, 2), 0.08, 9, 3));
      const nH = ring ? 12 : 5;
      for (let i = 0; i < nH; i++) {
        const p = at(spread(i, nH, 35, 13) + 4, 13);
        inst.add(hg, hedge, [p.x, 0.7, p.z], [6, 1.4, 1.2], p.ry);
      }
      break;
    }
    case 'haras': {
      // (la grande écurie au clocheton, les clôtures blanches)
      const h = house(keep, { w: 9, d: 5, h: 3, walls: mat(0x2f4a3a), roof: snowCap ?? mat(0x3a3a3e), pitch: 0.45, over: 0.3 });
      const paint = mat(0xf6f4ee);
      for (const x of [-3, -1, 1, 3]) opening(keep, h, paint, x, 1.2, 2.5, 1.1, 2);
      const cup = new THREE.Mesh(keep(new THREE.BoxGeometry(0.9, 0.9, 0.9)), paint);
      cup.position.y = 3 + h.userData.rise + 0.5;
      const cupRoof = new THREE.Mesh(keep(new THREE.ConeGeometry(0.8, 0.7, 4)), snowCap ?? mat(0x3a7a5a));
      cupRoof.position.y = cup.position.y + 0.75;
      cupRoof.rotation.y = Math.PI / 4;
      h.add(cup, cupRoof);
      place(h, -7.5, 12.5, 0.25);
      const board = keep(new THREE.BoxGeometry(1, 0.14, 0.05));
      const postG = keep(new THREE.BoxGeometry(0.12, 1.3, 0.12));
      // (deux rangées de clôture ; une seule en qualité basse)
      for (const depth of high ? [5, 12] : [5]) {
        const n = ring ? Math.round((Math.PI * 2 * (ring + depth)) / 2.6) : 18;
        const step = ring ? (Math.PI * 2 * (ring + depth)) / n : 2.6;
        for (let i = 0; i < n; i++) {
          const side = ring ? spread(i, n, 0, depth) : -22 + i * 2.6;
          const p = at(side, depth);
          inst.add(postG, paint, [p.x, 0.6, p.z], 1, p.ry);
          const q = at(side + step / 2, depth);
          for (const y of [0.45, 0.8, 1.15]) inst.add(board, paint, [q.x, y, q.z], [step, 1, 1], q.ry);
        }
      }
      break;
    }
    case 'longere': {
      // (la longère normande : longue et basse, enduit clair à colombages, toit de chaume épais, une cheminée de
      // briques ; blanche sous la neige)
      const tt = keep(timberTexture());
      const wm = keep(new THREE.MeshStandardMaterial({ map: tt, roughness: 0.95 }));
      // (les pignons : l'enduit seul, la texture y serait serrée)
      const h = house(keep, { w: 9, d: 4.2, h: 2.3, walls: wm, gable: mat(0xefe6d2), roof: snowCap ?? mat(0x9a7a48), pitch: 0.8, over: 0.45, thick: 0.38 });
      const ridge = new THREE.Mesh(keep(new THREE.BoxGeometry(9.9, 0.3, 0.55)), snowCap ?? mat(0x6a5a3a));
      ridge.position.y = 2.3 + h.userData.rise + 0.2;
      h.add(ridge);
      const ch = new THREE.Mesh(keep(new THREE.BoxGeometry(0.55, 1.3, 0.55)), mat(0x9a5a44));
      ch.position.set(3.6, 2.3 + h.userData.rise * 0.6 + 0.5, 0);
      h.add(ch);
      for (const x of [-3, -1.2, 2.2]) opening(keep, h, glass, x, 1.3, 2.1, 0.7, 0.8);
      opening(keep, h, mat(0x5a3a2a), 0.5, 0.95, 2.1, 0.9, 1.75);
      place(h, -6.5, 10.5, 0.25);
      // (les haies du bocage : une rangée devant, sur les côtés, et une derrière les pommiers)
      const hedge = mat(white ? 0xdde4e8 : winter ? 0x4f6040 : 0x3a6a30);
      const hg = keep(lumpy(new THREE.BoxGeometry(1, 1, 1, 4, 2, 2), 0.1, 7, 3));
      const nH = ring ? 14 : 7;
      for (let i = 0; i < nH; i++) {
        const side = spread(i, nH, 56, 5.5);
        if (!ring && Math.abs(side) < 9) continue;
        const p = at(side, 5.5);
        inst.add(hg, hedge, [p.x, 0.65, p.z], [6.5, 1.3, 1.3], p.ry);
      }
      for (let i = 0; i < (ring ? 12 : 5); i++) {
        const p = at(spread(i, ring ? 12 : 5, 50, 21) + 3, 21);
        inst.add(hg, hedge, [p.x, 0.8, p.z], [8, 1.7, 1.5], p.ry);
      }
      break;
    }
    default:
      break;
  }
  if (mark?.userData.step) steps.push(mark.userData.step);

  // ---------------------------------------------------------------- tout près, juste derrière la clôture
  // Deux ou trois choses du pays juste derrière la clôture du fond, à sa taille (plus près d'un lapin que d'un cheval) :
  // jamais devant lui, et pas derrière sa tête (clearHead). Pas au rond de longe : ses abords sont la piste. (Les gros
  // plans d'un petit animal ne les voient pas : voir placeClose.)
  if (!ring) {
    const hgt = box.max.y - box.min.y;
    const kS = THREE.MathUtils.clamp(hgt / 0.5, 0.8, 1.3);
    const kD = THREE.MathUtils.clamp(hgt / 0.5, 0.5, 1.3);
    // (au-delà de la clôture du fond du décor, s'il en a une plus loin que son bord : le pré de la balle)
    const from = Math.max(0, zb - Math.min(zb, decor.dims?.z0 ?? zb)) + 0.2;
    for (const [kind, side, depth] of NEAR[look] ?? []) {
      // (au pré de la balle de la ferme, la chèvrerie occupe le fond à gauche : rien dedans — en voyage, elle n'y est
      // pas, dims.houseX1 est nul)
      if (decor.dims?.houseX1 != null && cx + side * kS < decor.dims.houseX1) continue;
      const o = nearProp(kind);
      if (o) place(o, side * kS, from + depth * kD, (r() - 0.5) * 0.5, true, 0.5);
    }
    // (au pré de la balle, de quoi voir le lieu au téléphone en paysage : MID, sur les côtés, un peu plus loin — leur
    // devant à 45 cm au moins derrière la clôture : ni dans ses lisses, ni dans le réverbère de la nuit)
    const half = decor.awayMid ?? 0;
    if (half > 0 && decor.dims) {
      const k = THREE.MathUtils.clamp(half / 2.6, 0.75, 1.25);
      const xF = (decor.dims.x0 + decor.dims.x1) / 2 - cx;
      const dz = Math.max(0, zb - decor.dims.z0);
      for (const [kind, side, depth, size = 1] of MID[look] ?? []) {
        const o = kind === 'arbre' ? youngTree() : nearProp(kind);
        if (!o) continue;
        o.scale.multiplyScalar(size * k);
        o.userData.mid = kind;
        place(o, xF + side * k, dz + depth * k, (r() - 0.5) * 0.6, true, 0.5, dz + 0.45);
      }
    }
  }
  /**
   * Un jeune arbre du lieu (MID_TREE : sa couronne près du sol), en quelques pièces à lui (on le garde hors de sa tête
   * comme les constructions) ; posé près de lui, au sol : blanc seulement s'il neige.
   */
  function youngTree() {
    const [kind, s] = MID_TREE[look] ?? [treeKind, 0.45];
    const o = new THREE.Group();
    const put = (geo, m, p, sc = [1, 1, 1], ry = 0, rx = 0, rz = 0) => {
      const x = new THREE.Mesh(geo, m);
      x.position.set(...p);
      x.scale.set(...(Array.isArray(sc) ? sc : [sc, sc, sc]));
      x.rotation.set(rx, ry, rz, 'YXZ');
      o.add(x);
    };
    tree(kind, 0, 0, s, put, amb?.snowy ? snowCap : null);
    return o;
  }
  /** Une petite chose du pays, posée tout près (quelques pièces ; les brins, les cailloux en instances). */
  function nearProp(kind) {
    // (tout près de lui, au sol : blanc seulement s'il neige. L'hiver dans les Alpes, en Islande, dans les Rocheuses, la
    // neige reste sur les hauteurs — white —, pas sur le rocher ni le petit sapin posés sur l'herbe à côté de lui)
    const snowy = !!amb?.snowy;
    const cap = snowy ? snowCap : null;
    const o = new THREE.Group();
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const add = (geo, m, p, sc = [1, 1, 1], rot = [0, 0, 0]) => {
      const x = new THREE.Mesh(geo, m);
      x.position.set(...p);
      x.scale.set(...sc);
      x.rotation.set(...rot);
      o.add(x);
      return x;
    };
    // (plusieurs fois la même pièce : list de [x, y, z, sx, sy, sz, ry, rz])
    const lots = (geo, m, list) => {
      const im = new THREE.InstancedMesh(geo, m, list.length);
      list.forEach(([x, y, z, sx, sy, sz, ry = 0, rz = 0], i) => im.setMatrixAt(i, m4.compose(V(x, y, z), q.setFromEuler(e.set(0, ry, rz, 'YXZ')), V(sx, sy, sz))));
      o.add(im);
      return im;
    };
    const cyl = () => keep(new THREE.CylinderGeometry(1, 1, 1, 8));
    const rockGeo = () => keep(lumpy(new THREE.IcosahedronGeometry(1, 1), 0.12, 5, 2.2));
    const tufts = (color, n, h, w = 0.06) => {
      const list = [];
      for (let i = 0; i < n; i++) list.push([(r() - 0.5) * 0.7, h * 0.5, (r() - 0.5) * 0.4, w, h * (0.7 + r() * 0.5), w, 0, (r() - 0.5) * 0.5]);
      lots(keep(new THREE.ConeGeometry(1, 1, 5)), mat(color), list);
    };
    switch (kind) {
      case 'brisevent': {
        // (le paravent rayé de la plage : trois piquets, la toile tendue)
        lots(cyl(), mat(0xd8c8a8), [[-0.75, 0.5, 0, 0.02, 1, 0.02], [0, 0.5, -0.1, 0.02, 1, 0.02], [0.75, 0.5, 0, 0.02, 1, 0.02]]);
        add(keep(new THREE.PlaneGeometry(1.5, 0.62)), keep(new THREE.MeshStandardMaterial({ map: keep(stripeTexture('#3a78c0')), side: THREE.DoubleSide, roughness: 0.9 })), [0, 0.6, -0.04]);
        return o;
      }
      case 'chateau': {
        // (un château de sable : la butte, trois tours, un petit drapeau)
        const sand = mat(snowy ? 0xe8edf2 : 0xe2c896);
        add(keep(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 10)), sand, [0, 0.07, 0]);
        lots(keep(new THREE.CylinderGeometry(1, 1.1, 1, 8)), sand, [[-0.18, 0.24, 0, 0.08, 0.22, 0.08], [0.18, 0.24, 0.02, 0.08, 0.22, 0.08], [0, 0.3, -0.12, 0.1, 0.34, 0.1]]);
        add(keep(new THREE.PlaneGeometry(0.1, 0.06)), mat(0xd84a3a, { side: THREE.DoubleSide }), [0.05, 0.56, -0.12]);
        add(keep(new THREE.CylinderGeometry(0.005, 0.005, 0.12, 4)), dark, [0, 0.53, -0.12]);
        return o;
      }
      case 'oyats':
        // (les oyats des dunes : des touffes d'herbe raide)
        tufts(snowy ? 0xc8ccc0 : 0xb4b878, 9, 0.5);
        return o;
      case 'dune': {
        // (une petite dune de sable, des oyats plantés dessus)
        add(keep(new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2)), mat(snowy ? 0xe8edf2 : 0xe8d6b0), [0, -0.04, 0], [1.1, 0.5, 0.7]);
        const list = [];
        for (let i = 0; i < 8; i++) {
          const x = (r() - 0.5) * 1.2;
          const z = (r() - 0.5) * 0.6;
          const top = 0.5 * Math.sqrt(Math.max(0, 1 - (x / 1.1) ** 2 - (z / 0.7) ** 2)) - 0.04;
          const h = 0.35 + r() * 0.2;
          list.push([x, top + h * 0.4, z, 0.05, h, 0.05, 0, (r() - 0.5) * 0.5]);
        }
        lots(keep(new THREE.ConeGeometry(1, 1, 5)), mat(snowy ? 0xc8ccc0 : 0xb4b878), list);
        return o;
      }
      case 'rocher':
        add(rockGeo(), mat(snowy ? 0xdfe4e8 : 0x8a8a86), [0, 0.22, 0], [0.55, 0.4, 0.42]);
        return o;
      case 'panneau': {
        // (le panneau jaune des chemins de randonnée, sur son poteau)
        add(keep(new THREE.BoxGeometry(0.07, 1.1, 0.07)), mat(0x6a4a30), [0, 0.55, 0]);
        add(keep(new THREE.BoxGeometry(0.42, 0.14, 0.03)), mat(0xf0c030), [0.12, 0.95, 0.04], [1, 1, 1], [0, 0, -0.06]);
        return o;
      }
      case 'sapineau': {
        // (un jeune sapin)
        lots(coneGeo, mat(0x2f5a3a), [[0, 0.45, 0, 0.32, 0.3, 0.32], [0, 0.75, 0, 0.22, 0.22, 0.22]]);
        if (cap) add(coneGeo, cap, [0, 0.95, 0], [0.1, 0.08, 0.1]);
        return o;
      }
      case 'lave':
        // (des blocs de lave noire)
        lots(rockGeo(), mat(0x2e2a28), [[-0.3, 0.12, 0, 0.26, 0.2, 0.22, 0.4], [0.15, 0.1, 0.12, 0.2, 0.16, 0.18, 1.2], [0.3, 0.16, -0.12, 0.3, 0.24, 0.26, 2]]);
        return o;
      case 'cairn': {
        // (un cairn : des pierres plates empilées)
        const list = [];
        for (let i = 0; i < 5; i++) list.push([(r() - 0.5) * 0.04, 0.06 + i * 0.1, 0, 0.2 - i * 0.025, 0.06, 0.16 - i * 0.02, r() * 3]);
        lots(rockGeo(), mat(0x6a6a66), list);
        return o;
      }
      case 'tronc': {
        // (un tronc couché, ses deux bouts clairs)
        add(keep(new THREE.CylinderGeometry(0.16, 0.18, 1.6, 10)), trunk, [0, 0.16, 0], [1, 1, 1], [0, 0, Math.PI / 2]);
        lots(keep(new THREE.CircleGeometry(1, 10)), mat(0xc8a878), [[-0.81, 0.16, 0, 0.16, 0.16, 1, -Math.PI / 2], [0.81, 0.16, 0, 0.17, 0.17, 1, Math.PI / 2]]);
        return o;
      }
      case 'barriere': {
        // (un bout de clôture à perches ; blanche au Kentucky)
        const wood = look === 'haras' ? mat(0xf6f4ee) : mat(0x8a6a48);
        lots(keep(new THREE.BoxGeometry(1, 1, 1)), wood, [[-0.8, 0.45, 0, 0.09, 0.9, 0.09], [0.8, 0.45, 0, 0.09, 0.9, 0.09], [0, 0.4, 0.05, 1.8, 0.08, 0.05], [0, 0.75, 0.05, 1.8, 0.08, 0.05]]);
        return o;
      }
      case 'herbes': {
        // (l'herbe de la pampa : de grands plumets clairs sur une touffe verte)
        tufts(snowy ? 0xb8c0b0 : 0x8a9a5a, 10, 0.45, 0.085);
        lots(keep(new THREE.ConeGeometry(1, 1, 6)), mat(0xeee2c4), [[-0.15, 0.85, 0, 0.06, 0.4, 0.06, 0, 0.15], [0.05, 0.95, 0.05, 0.06, 0.45, 0.06, 0, -0.05], [0.2, 0.8, -0.05, 0.05, 0.38, 0.05, 0, -0.2]]);
        return o;
      }
      case 'bambous': {
        // (une touffe de bambous)
        const list = [];
        for (let i = 0; i < 6; i++) list.push([(i - 2.5) * 0.12 + (r() - 0.5) * 0.05, 0.9, (r() - 0.5) * 0.2, 0.025, 1.8 + r() * 0.4, 0.025, 0, (r() - 0.5) * 0.08]);
        lots(cyl(), mat(snowy ? 0x8aa070 : 0x6a9a3e), list);
        return o;
      }
      case 'pas': {
        // (les pierres plates d'un petit chemin de jardin)
        const list = [];
        for (let i = 0; i < 4; i++) list.push([(i - 1.5) * 0.3, 0.015, Math.sin(i * 1.3) * 0.12, 0.13, 0.03, 0.11, r() * 3]);
        lots(cyl(), mat(snowy ? 0xe0e4e8 : 0x8a8a84), list);
        return o;
      }
      case 'buisson':
      case 'haie': {
        // (un buisson taillé en boules serrées : l'azalée d'un jardin de Kyoto, rose au printemps, le buis d'un cottage ;
        // la haie, plus longue : celle du bocage normand)
        const n = kind === 'haie' ? 5 : 3;
        const c = snowy ? 0xdfe4e8 : look === 'japon' && season === 'spring' ? 0xd87aa8 : winter ? 0x4f6040 : 0x3f6a34;
        const list = [];
        for (let i = 0; i < n; i++) list.push([(i - (n - 1) / 2) * 0.42, 0.22 + r() * 0.06, (r() - 0.5) * 0.12, 0.32 + r() * 0.06, 0.3 + r() * 0.06, 0.3, r() * 3]);
        lots(crownGeo, mat(c), list);
        return o;
      }
      case 'muret':
        // (un bout de muret de pierres sèches, blondes comme le cottage)
        add(keep(lumpy(new THREE.BoxGeometry(2, 0.7, 0.45, 8, 3, 2), 0.035, 13, 3)), mat(0xc0a878), [0, 0.35, 0]);
        return o;
      case 'lisses':
        // (un bout des clôtures blanches du Kentucky : deux poteaux, quatre planches)
        lots(keep(new THREE.BoxGeometry(1, 1, 1)), mat(0xf6f4ee), [[-1, 0.55, 0, 0.11, 1.1, 0.11], [1, 0.55, 0, 0.11, 1.1, 0.11], [0, 0.2, 0.07, 2.1, 0.16, 0.04], [0, 0.48, 0.07, 2.1, 0.16, 0.04], [0, 0.76, 0.07, 2.1, 0.16, 0.04], [0, 1.02, 0.07, 2.1, 0.16, 0.04]]);
        return o;
      case 'abreuvoir':
        // (l'abreuvoir rond en tôle de l'estancia, l'eau dedans)
        add(keep(new THREE.CylinderGeometry(0.55, 0.55, 0.5, 16, 1, true)), mat(0xb8bec4, { metalness: 0.4, roughness: 0.5, side: THREE.DoubleSide }), [0, 0.25, 0]);
        add(keep(new THREE.CircleGeometry(0.54, 16)), mat(snowy ? 0xe8edf2 : 0x5a7a8a, { roughness: 0.2 }), [0, 0.42, 0], [1, 1, 1], [-Math.PI / 2, 0, 0]);
        return o;
      case 'lanterne': {
        // (une lanterne de pierre : son pied, sa lampe, son toit)
        const stone = mat(0x9a9a92);
        add(keep(new THREE.CylinderGeometry(0.09, 0.12, 0.5, 8)), stone, [0, 0.25, 0]);
        add(keep(new THREE.BoxGeometry(0.3, 0.22, 0.3)), stone, [0, 0.61, 0]);
        add(keep(new THREE.ConeGeometry(0.3, 0.2, 4)), stone, [0, 0.82, 0], [1, 1, 1], [0, Math.PI / 4, 0]);
        return o;
      }
      case 'jarre': {
        // (une grande jarre en terre cuite)
        const pts = [[0, 0], [0.12, 0], [0.2, 0.12], [0.22, 0.3], [0.16, 0.5], [0.1, 0.56], [0.12, 0.6], [0.09, 0.6]].map(([x, y]) => new THREE.Vector2(x, y));
        add(keep(new THREE.LatheGeometry(pts, 12)), mat(0xb8643a), [0, 0, 0]);
        return o;
      }
      case 'lavande': {
        // (des touffes de lavande : violettes l'été, grises le reste de l'année)
        const c = snowy ? 0xdfe4e8 : season === 'summer' ? 0x8a6ab8 : 0x8a9a88;
        lots(keep(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), mat(c), [[-0.25, 0, 0, 0.22, 0.3, 0.2], [0.15, 0, 0.08, 0.2, 0.26, 0.18], [0.35, 0, -0.1, 0.16, 0.22, 0.15]]);
        return o;
      }
      case 'termitiere': {
        // (une termitière de terre rouge)
        add(keep(lumpy(new THREE.ConeGeometry(0.3, 1.2, 8, 4), 0.04, 3, 4)), mat(0xa8582e), [0, 0.6, 0]);
        add(keep(lumpy(new THREE.ConeGeometry(0.16, 0.6, 7, 2), 0.03, 5, 4)), mat(0xa8582e), [0.22, 0.3, 0.05]);
        return o;
      }
      case 'spinifex':
        // (le spinifex : des touffes piquantes, jaunes)
        tufts(0xb8b05a, 10, 0.3, 0.05);
        return o;
      case 'portillon': {
        // (une petite barrière de bois entre deux poteaux)
        lots(keep(new THREE.BoxGeometry(1, 1, 1)), mat(0x9a7a58), [[-0.55, 0.5, 0, 0.1, 1, 0.1], [0.55, 0.5, 0, 0.1, 1, 0.1], [0, 0.3, 0.04, 1, 0.07, 0.04], [0, 0.6, 0.04, 1, 0.07, 0.04], [0, 0.85, 0.04, 1, 0.07, 0.04], [0, 0.58, 0.06, 1.15, 0.07, 0.04, 0, 0.5]]);
        return o;
      }
      case 'digitales': {
        // (des digitales roses le long du muret ; l'hiver, rien)
        if (winter || snowy) return null;
        tufts(0x4f7a34, 5, 0.25);
        const list = [];
        for (let i = 0; i < 4; i++) list.push([(i - 1.5) * 0.18, 0.55, (r() - 0.5) * 0.15, 0.06, 0.5 + r() * 0.2, 0.06]);
        lots(keep(new THREE.ConeGeometry(1, 1, 6)), mat(0xd86aa8), list);
        return o;
      }
      case 'obstacle': {
        // (un obstacle de saut : deux chandeliers blancs, deux barres rouges et blanches)
        lots(keep(new THREE.BoxGeometry(1, 1, 1)), mat(0xf6f4ee), [[-1, 0.6, 0, 0.12, 1.2, 0.12], [1, 0.6, 0, 0.12, 1.2, 0.12]]);
        // (les bandes en travers de la barre : la texture des rayures, tournée d'un quart de tour)
        const bands = keep(stripeTexture('#d03a2a'));
        bands.center.set(0.5, 0.5);
        bands.rotation = Math.PI / 2;
        const pole = keep(new THREE.MeshStandardMaterial({ map: bands, roughness: 0.7 }));
        lots(keep(new THREE.CylinderGeometry(0.04, 0.04, 2, 8)), pole, [[0, 0.55, 0.08, 1, 1, 1, 0, Math.PI / 2], [0, 0.95, 0.08, 1, 1, 1, 0, Math.PI / 2]]);
        return o;
      }
      case 'cagette': {
        // (une cagette de pommes)
        add(keep(new THREE.BoxGeometry(0.5, 0.22, 0.34)), mat(0xc8a070), [0, 0.11, 0]);
        const list = [];
        for (let i = 0; i < 6; i++) list.push([((i % 3) - 1) * 0.14, 0.24, (Math.floor(i / 3) - 0.5) * 0.14, 0.06, 0.06, 0.06]);
        lots(appleGeo, mat(0xc8322a), list);
        return o;
      }
      case 'bidon': {
        // (un bidon de lait en fer)
        const pts = [[0, 0], [0.13, 0], [0.13, 0.36], [0.07, 0.44], [0.07, 0.5], [0.09, 0.52], [0, 0.52]].map(([x, y]) => new THREE.Vector2(x, y));
        add(keep(new THREE.LatheGeometry(pts, 12)), mat(0xb8bec4, { metalness: 0.6, roughness: 0.4 }), [0, 0, 0]);
        return o;
      }
      default:
        return null;
    }
  }

  // ---------------------------------------------------------------- la plage : pins et dunes, à côté de ce qui est posé
  /** Ce point (côté, profondeur) tombe-t-il sur une chose posée, à m mètres près ? */
  const onSpan = (side, depth, m) => spans.some((f) => {
    const s = sideAt(side, depth, f.depth);
    return depth > f.d0 - m && depth < f.d1 + m && s > f.x0 - m && s < f.x1 + m;
  });
  // (un pin n'a pas son tronc dans une cabane, ni sa couronne dans son toit)
  for (const t of beachTrees) if (!onSpan(t.side, t.depth, 1.5)) tree(treeKind, t.p.x, t.p.z, t.s);
  const mounds = [];
  if (far.has('dunes')) {
    // (deux dunes sur les côtés, entre la clôture et la mer : leur pied n'atteint ni l'une ni l'autre. Chacune s'écarte
    // de ce qui est posé de son côté — les cabanes, le parasol, le paravent — : le sable n'enterre rien)
    const dm = mat(white ? 0xe8edf2 : 0xe8d6b0);
    const dg = keep(new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2));
    dg.userData.dune = true;
    for (const s of [-1, 1]) {
      const depth = (3.0 + r() * 0.4) * kSea;
      const rx = 6 + r() * 3;
      const rz = 2.2 * kSea;
      const h = 1.2 + r() * 0.6;
      let side = s * (12 + r() * 4);
      for (const f of spans) {
        if (f.d1 < depth - rz || f.d0 > depth + rz) continue;
        const x0 = sideAt(f.x0, f.depth, depth);
        const x1 = sideAt(f.x1, f.depth, depth);
        if ((x0 + x1) * s <= 0) continue;
        side = s < 0 ? Math.min(side, x0 - 0.5 - rx) : Math.max(side, x1 + 0.5 + rx);
      }
      const p = at(side, depth);
      inst.add(dg, dm, [p.x, -0.1, p.z], [rx, h, rz], p.ry);
      mounds.push({ x: p.x, z: p.z, rx, rz, h });
    }
  }
  /** La hauteur du sable des dunes en (x, z) (hors du rond de longe : rien n'y glisse). */
  const sandAt = (x, z) => {
    let y = 0;
    for (const m of mounds) {
      const k = 1 - ((x - m.x) / m.rx) ** 2 - ((z - m.z) / m.rz) ** 2;
      if (k > 0) y = Math.max(y, m.h * Math.sqrt(k) - 0.1);
    }
    return y;
  };
  inst.done();
  // (tout le fond sans ombres : le soleil n'ombre que ses abords, la carte des ombres n'est pas lue si loin)
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });

  // ---------------------------------------------------------------- la construction jamais juste derrière sa tête
  // Dans l'image du soin (au téléphone en portrait comme en paysage), chaque construction est projetée depuis la
  // caméra : si elle tombe derrière sa tête, elle glisse sur le côté, d'un côté puis de l'autre, de plus en plus loin.
  // On le revoit quand la caméra bouge (le jeu recadre, la toile change de forme). Au rond de longe, la caméra tourne
  // tout autour : rien à faire.
  g.updateWorldMatrix(true, true);
  // (box : sa boîte autour de sa place ; x0 : sa place sans glissement ; shift : le glissement)
  const guards = landmarks.map(({ o, step }) => ({ o, step, x0: o.position.x, shift: 0, box: new THREE.Box3().setFromObject(o).translate(V(-o.position.x, 0, 0)) }));
  const corner = V();
  let lastKey = '';
  /** Le rectangle de la construction dans l'image (glissée de d m), ou null (derrière la caméra). */
  function rectOf(st, it, d) {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    let seen = 0;
    const b = it.box;
    for (const x of [b.min.x, b.max.x]) {
      for (const y of [b.min.y, b.max.y]) {
        for (const z of [b.min.z, b.max.z]) {
          const q = st.project(corner.set(x + it.x0 + d, y, z));
          if (q.behind) continue;
          seen++;
          x0 = Math.min(x0, q.x);
          x1 = Math.max(x1, q.x);
          y0 = Math.min(y0, q.y);
          y1 = Math.max(y1, q.y);
        }
      }
    }
    return seen ? { x0, x1, y0, y1 } : null;
  }
  /** Le rectangle q est-il dans l'image v (au moins la moitié de sa largeur) ? */
  const inView = (q, v) => !!q && q.y1 > v.y0 && q.y0 < v.y1 && Math.min(q.x1, v.x1) - Math.max(q.x0, v.x0) > 0.5 * (q.x1 - q.x0);
  /** Le rectangle q touche-t-il un des cercles de sa tête ? */
  const hits = (q, zone) => !!q && zone.some((c) => Math.hypot(Math.max(q.x0, Math.min(c.x, q.x1)) - c.x, Math.max(q.y0, Math.min(c.y, q.y1)) - c.y) < c.r);
  /** Glissée de d m, la construction reste-t-elle hors des dunes (moins de 10 cm de sable sous chaque coin) ? */
  const offDunes = (it, d) => !mounds.length || [it.box.min.x, it.box.max.x].every((x) => [it.box.min.z, it.box.max.z].every((z) => sandAt(x + it.x0 + d, z) < 0.1));
  // (où va sa tête pendant le soin : debout au repos, et la bouche à la mangeoire ou à la gamelle — mesurée par le décor)
  const restHead = [stage.marks?.head, stage.marks?.muzzle, decor.anchors?.eat].filter((p) => p?.isVector3).map((p) => p.clone());
  /**
   * Sa tête dans l'image : un cercle autour de chaque place où elle est et où elle va pendant le soin (d : sa distance
   * à la caméra).
   */
  function headZone(st) {
    const rad = 0.25 * Math.max(0.25, box.max.y - box.min.y);
    const zone = [];
    for (const p of [st.live('head'), st.live('muzzle'), ...restHead]) {
      if (!p) continue;
      const q = st.project(p);
      if (!q.behind) zone.push({ x: q.x, y: q.y, r: (st.projectRadius?.(p, rad) ?? 30) + 10, d: st.camera.position.distanceTo(p) });
    }
    return zone;
  }
  function clearHead(st) {
    if (ring || !guards.length || !st?.view || !st.project || !st.live || !st.camera) return;
    // (la caméra telle qu'elle projette : sa place, son orientation, son cadre — à 5 cm près, sa respiration n'y fait rien)
    const v = st.view;
    const mw = st.camera.matrixWorld.elements;
    const pm = st.camera.projectionMatrix.elements;
    const key = [...mw.slice(0, 3), ...mw.slice(8, 11), ...mw.slice(12, 15), pm[0], pm[5], pm[9], v.x0, v.x1, v.y0, v.y1].map((k) => Math.round(k * 20)).join('|');
    if (key === lastKey) return;
    lastKey = key;
    const zone = headZone(st);
    if (!zone.length) return;
    // (les petites choses posées tout près de lui : cachées tant que, dans l'image, elles passent devant sa tête — le
    // cœur du cercle, sa tête elle-même —, sa gamelle ou lui, de plus de 8 px : sa tête bouge un peu, elles ne
    // clignotent pas. Derrière, c'est lui qui les cache un peu quand il tourne la tête : elles restent)
    if (close.length) {
      const avoid = keepOut(st);
      for (const c of close) {
        const q = rectBox(st, _lo.set(c.at.x - c.rad, c.y, c.at.z - c.rad), _hi.set(c.at.x + c.rad, c.y + c.h, c.at.z + c.rad));
        const near = avoid.dist(_box.set(_lo, _hi), false);
        const front = zone.filter((z) => near < z.d).map((z) => ({ ...z, r: (z.r - 10) * 0.6 }));
        c.hidden = !q ? 'derrière' : hits(q, front) ? 'tête' : covers(q, avoid, -8, near) ? 'lui' : null;
        c.o.visible = !c.hidden;
      }
    }
    const hc = zone[0];
    // (là où elle glisse, avec de la marge : sa tête bouge un peu en mangeant, elle n'y retombe pas)
    const wide = zone.map((c) => ({ ...c, r: c.r * 1.4 + 10 }));
    // (où sont les autres dans l'image : ce qui glisse ne vient pas se cacher derrière une chose posée à côté)
    const rects = guards.map((it) => rectOf(st, it, it.shift));
    for (const [i, it] of guards.entries()) {
      const now = rects[i];
      if (!hits(now, zone)) continue;
      // (d'abord du côté où elle est déjà, par rapport à sa tête ; jamais dans une dune ; là où on la voit encore, s'il
      // y a une place libre dans l'image — au téléphone en paysage, la balle n'a qu'une bande de sol derrière la
      // clôture : ce qui y montre le lieu n'en sort pas —, de préférence à côté des autres plutôt que devant ou
      // derrière elles ; sinon la plus proche)
      const first = now.x0 + now.x1 < 2 * hc.x ? -1 : 1;
      const z = it.o.position.z;
      const crowded = (q) => guards.some((o, j) => j !== i && rects[j] && Math.abs(o.o.position.z - z) < 1.5 && overlap(q, rects[j], -4));
      let best = null;
      let crowd = null;
      let away = null;
      for (let k = 1; k <= 16 && best === null; k++) {
        for (const s of [first, -first]) {
          const d = it.shift + s * k * it.step;
          if (best !== null || !offDunes(it, d)) continue;
          const q = rectOf(st, it, d);
          if (hits(q, wide)) continue;
          if (!inView(q, v)) away ??= d;
          else if (crowded(q)) crowd ??= d;
          else best = d;
        }
      }
      best ??= crowd ?? away;
      if (best === null) continue;
      it.shift = best;
      it.o.position.x = it.x0 + best;
      rects[i] = rectOf(st, it, best);
    }
  }

  // ---------------------------------------------------------------- tout près de lui, dans les gros plans
  // La caméra penchée sur la gamelle d'un chien, d'un chat, d'un lapin ne voit que le sol autour de lui : ni le fond, ni
  // les choses posées derrière la clôture. Quand elle ne voit presque rien au-delà (moins d'un rayon de l'image sur
  // six), on pose deux petites choses du pays (CLOSE), à sa taille, là où elle les voit, sur la bande de sol libre au
  // bord de l'image : jamais sur sa tête ni là où elle va, jamais devant lui, sa gamelle, le sac ou la carafe qu'on tient
  // (plus loin qu'eux, ce sont eux qui la cachent un peu), ni dans sa caisse, ni à cheval sur la clôture. Choisies une
  // fois la caméra posée, comme les objets du jour, qui les évitent ensuite (decor.blocks) ; si la caméra bouge et que
  // l'une passe devant sa tête, sa gamelle ou lui, elle se cache.
  const close = [];
  const closeWhy = {};
  const ownBlocks = [];
  let closeTried = false;
  let closeFrames = 0;
  const _lo = V();
  const _hi = V();
  const _box = new THREE.Box3();
  /**
   * Le rectangle d'une boîte (min, max) dans l'image, ou null si elle passe derrière la caméra (part : seulement ses
   * coins devant la caméra — le bras qui arrive de derrière elle).
   */
  function rectBox(st, min, max, part = false) {
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const x of [min.x, max.x]) {
      for (const y of [min.y, max.y]) {
        for (const z of [min.z, max.z]) {
          const q = st.project(corner.set(x, y, z));
          if (q.behind) {
            if (part) continue;
            return null;
          }
          x0 = Math.min(x0, q.x);
          x1 = Math.max(x1, q.x);
          y0 = Math.min(y0, q.y);
          y1 = Math.max(y1, q.y);
        }
      }
    }
    return x0 <= x1 ? { x0, x1, y0, y1 } : null;
  }
  /** Les rectangles a et b se touchent-ils dans l'image (à m pixels près) ? */
  const overlap = (a, b, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m;
  /** Les boîtes (monde) des pièces qui se voient de o. */
  function visibleBoxes(o) {
    const out = [];
    o.updateWorldMatrix(true, true);
    o.traverseVisible((x) => {
      if (!x.isMesh || x.isInstancedMesh || !x.geometry) return;
      if (!x.geometry.boundingBox) x.geometry.computeBoundingBox();
      out.push(x.geometry.boundingBox.clone().applyMatrix4(x.matrixWorld));
    });
    return out;
  }
  /**
   * Ce qu'elles ne couvrent jamais dans l'image : lui (sa silhouette : les sommets de son pelage, chaque rangée de 12 px
   * remplie d'un bord à l'autre, entre ses pattes aussi), sa gamelle (ce que le décor lui tend) et ce que le jeu tient
   * dans la scène (le sac, la carafe, la main qui verse). Chacun avec sa distance à la caméra la plus grande (far) :
   * une chose posée tout entière plus loin ne le couvre pas, c'est lui qui la cache un peu. Renvoie { rows, rects, far,
   * dist } (far : celle de lui ; dist(boîte, far) : la distance à la caméra de son coin le plus loin ou le plus près).
   */
  function keepOut(st) {
    const v = st.view;
    const S = 12;
    const rows = new Map();
    const m = st.model?.coatMesh;
    if (m?.geometry?.attributes?.position) {
      m.updateWorldMatrix(true, false);
      const n = m.geometry.attributes.position.count;
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 1500))) {
        const q = st.project(m.getVertexPosition(i, corner).applyMatrix4(m.matrixWorld));
        if (q.behind) continue;
        const k = Math.floor((q.y - v.y0) / S);
        const row = rows.get(k);
        if (row) {
          row[0] = Math.min(row[0], q.x);
          row[1] = Math.max(row[1], q.x);
        } else rows.set(k, [q.x, q.x]);
      }
    }
    const cam = st.camera.position;
    /** La distance à la caméra du coin le plus loin (far) ou le plus près (near) d'une boîte. */
    const dist = (b, far) => {
      let d = far ? 0 : Infinity;
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) d = (far ? Math.max : Math.min)(d, cam.distanceTo(corner.set(x, y, z)));
      return d;
    };
    const ab = animalBox(st);
    const rects = [];
    if (!rows.size) {
      const q = rectBox(st, ab.min, ab.max);
      if (q) rects.push({ ...q, far: dist(ab, true) });
    }
    const held = Object.values(decor.props ?? {}).map((pr) => pr?.group).filter((o) => o?.visible && o.parent);
    // (ce que le jeu a mis dans la scène, hors du décor et de lui : le sac et la main, la carafe… pièce par pièce)
    for (const o of st.scene?.children ?? []) if (o !== decor.group && o !== st.holder && !o.isLight && !o.isCamera && !o.isSprite && o.visible) held.push(o);
    for (const o of held) {
      for (const b of visibleBoxes(o)) {
        const q = rectBox(st, b.min, b.max, true);
        if (q) rects.push({ x0: q.x0 - 12, x1: q.x1 + 12, y0: q.y0 - 12, y1: q.y1 + 12, far: dist(b, true) });
      }
    }
    return { S, rows, rects, y0: v.y0, far: dist(ab, true), dist };
  }
  /**
   * Le rectangle q (à m pixels près) touche-t-il lui ou ce qu'on lui tend (keepOut) ? near : la distance à la caméra
   * de son coin le plus proche — tout entier plus loin qu'eux, il ne les couvre pas (Infinity : jamais dessus).
   */
  function covers(q, K, m = 0, near = 0) {
    if (K.rects.some((k) => near < k.far + 0.02 && overlap(q, k, m))) return true;
    if (near > K.far + 0.02) return false;
    const k0 = Math.floor((q.y0 - m - K.y0) / K.S) - 1;
    const k1 = Math.floor((q.y1 + m - K.y0) / K.S) + 1;
    for (let k = k0; k <= k1; k++) {
      const row = K.rows.get(k);
      if (row && q.x0 - m < row[1] + K.S && q.x1 + m > row[0] - K.S) return true;
    }
    return false;
  }
  /** Ce point au sol (à rad près) tombe-t-il dans ce qui occupe le sol (decor.blocks : sa caisse) ? */
  const blockedAt = (p, rad) => (decor.blocks ?? []).some((b) => p.x > b.min.x - rad && p.x < b.max.x + rad && p.z > b.min.z - rad && p.z < b.max.z + rad);
  let walls = null;
  /** Ce point se voit-il depuis la caméra (rien du décor devant : sa caisse, un mur) ? */
  function seenAt(st, q) {
    if (!walls) {
      walls = [];
      for (const c of decor.group.children) {
        if (c === g || c === decor.extras?.group) continue;
        c.traverse((o) => {
          if (o.isMesh && !o.isInstancedMesh && !o.userData?.grass && !o.userData?.sky && !o.userData?.fused && !o.material?.transparent) walls.push(o);
        });
      }
    }
    const cam = st.camera.position;
    const dir = q.clone().sub(cam);
    const d = dir.length();
    const rc = new THREE.Raycaster(cam.clone(), dir.normalize(), 0.05, d - 0.05);
    rc.layers.enable(PIECES_LAYER);
    for (const o of walls) {
      let shown = true;
      for (let p = o; p && shown; p = p.parent) shown = p.visible;
      if (shown && rc.intersectObject(o, false).length) return false;
    }
    return true;
  }
  function placeClose(st) {
    closeTried = true;
    const A = decor.area;
    const v = st.view;
    if (ring || !A || !CLOSE[look] || !v || !st.rayAt || !st.project || !st.live || !st.camera) return;
    /** Une place refusée, et pourquoi (essais). */
    const no = (why) => {
      closeWhy[why] = (closeWhy[why] ?? 0) + 1;
      return null;
    };
    st.camera.updateMatrixWorld?.();
    decor.group.updateMatrixWorld(true);
    const W = v.x1 - v.x0;
    const H = v.y1 - v.y0;
    // (la caméra voit-elle déjà le lieu : le ciel, ou le sol bien au-delà de la clôture ? alors rien de plus)
    let n = 0;
    let open = 0;
    for (let gy = 0.06; gy < 1; gy += 0.125) {
      for (let gx = 0.06; gx < 1; gx += 0.125) {
        const ray = st.rayAt(v.x0 + gx * W, v.y0 + gy * H);
        n++;
        if (ray.direction.y > -0.02 || ray.origin.z + (ray.direction.z * (A.y - ray.origin.y)) / ray.direction.y < zb - 1.5) open++;
      }
    }
    if (open > n / 6) return void no('ouvert');
    const ab = animalBox(st);
    const hgt = ab.max.y - ab.min.y;
    const len = Math.max(ab.max.x - ab.min.x, ab.max.z - ab.min.z);
    // (la clôture du fond : devant elle ou juste derrière, dans le lieu, sans jamais être à cheval dessus)
    const fence = decor.room?.back ?? decor.dims?.back ?? A.z0 - 0.25;
    // (sa tête là où elle est et là où elle va : rien dessus ni derrière dans l'image ; lui, ce qu'on lui tend : rien
    // devant)
    const zone = headZone(st);
    const avoid = keepOut(st);
    const extras = (decor.extras?.items ?? []).filter((it) => it.at && !it.path).map((it) => it.at);
    /**
     * Posée en p, à l'échelle k (r0, h0 : son rayon et sa hauteur à l'échelle 1) : { q, rad, h, k }, ou null. behind :
     * elle peut être derrière lui ou sa gamelle dans l'image (sinon, à côté d'eux, tout entière) ; lift : vue encore
     * s'il se relève d'autant (part de sa hauteur).
     */
    const fit = (p, k, r0, h0, { behind, lift }) => {
      const rad = r0 * k;
      const h = h0 * k;
      // (autour de lui, dans le décor : ni à cheval sur la clôture, ni trop près de nous — comme les objets du jour —,
      // ni contre lui, ni dans sa caisse, ni sur une autre)
      if (p.x < A.x0 + rad || p.x > A.x1 - rad || Math.abs(p.z - fence) < rad + 0.02 || p.z < fence - 2.5 || p.z > ab.max.z + 0.45 * hgt + 0.2) return no('dehors');
      // (devant lui, la place du pas qu'il fait jusqu'à sa gamelle)
      if (p.x + rad > ab.min.x - 0.03 && p.x - rad < ab.max.x + 0.03 + 0.35 * len && p.z + rad > ab.min.z - 0.03 && p.z - rad < ab.max.z + 0.03) return no('contre lui');
      if (blockedAt(p, rad) || close.some((c) => c.at.distanceTo(p) < c.rad + rad + 0.1) || extras.some((e) => e.distanceTo(p) < rad + 0.25)) return no('pris');
      // (tout entière dans l'image, sous la barre du haut, assez grande pour qu'on la reconnaisse ; pas sur sa tête, pas
      // devant lui ni sa gamelle ; vue, pas cachée derrière sa caisse)
      const q = rectBox(st, _lo.set(p.x - rad, A.y, p.z - rad), _hi.set(p.x + rad, A.y + h, p.z + rad));
      if (!q || q.x0 < v.x0 + 6 || q.x1 > v.x1 - 6 || q.y0 < v.y0 + 40 || q.y1 > v.y1 - 6) return no('image');
      if (q.y1 - q.y0 < 28) return no('trop petite');
      if (hits(q, zone)) return no('tête');
      const near = behind ? avoid.dist(_box.set(_lo, _hi), false) : 0;
      if (covers(q, avoid, 6, near) || close.some((c) => overlap(q, c.rect, 4))) return no('sur lui ou sa gamelle');
      // (et on la voit : le haut de son milieu n'est caché ni par lui, ni par ce qu'on lui tend, ni par sa caisse)
      const mx = (q.x0 + q.x1) / 2;
      const my = q.y0 + (q.y1 - q.y0) * 0.3;
      const up = lift && st.project(_lo.copy(p).setY(A.y)).y - st.project(_hi.copy(p).setY(A.y + lift * hgt)).y;
      if (covers({ x0: mx - 2, x1: mx + 2, y0: my - 2, y1: my + 2 + up }, avoid) || !seenAt(st, V(p.x, A.y + h * 0.6, p.z))) return no('cachée');
      return { q, rad, h, k };
    };
    // (les places : sous des points de l'image, au sol, essayées dans un ordre fixe pour ce lieu ; une grille fine —
    // dans un gros plan, la place libre est une bande étroite au bord de l'image)
    const cands = [];
    for (let gy = 0.08; gy <= 0.98; gy += 0.04) {
      for (let gx = 0.02; gx <= 0.98; gx += 0.04) {
        const ray = st.rayAt(v.x0 + gx * W, v.y0 + gy * H);
        if (ray.direction.y > -1e-3) continue;
        cands.push({ p: ray.origin.clone().addScaledVector(ray.direction, (A.y - ray.origin.y) / ray.direction.y), v: r() });
      }
    }
    cands.sort((a, b) => a.v - b.v);
    for (const kind of CLOSE[look]) {
      const o = nearProp(kind);
      if (!o) continue;
      const b = ownBox(o, 0);
      const r0 = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z);
      const h0 = b.max.y;
      // (à sa taille : pas plus haute que la moitié de lui, pas plus large que le tiers de sa longueur — un tout petit
      // château de sable près d'un chihuahua)
      const k0 = Math.min(1, (0.55 * hgt) / h0, (0.3 * len) / r0);
      let got = null;
      // (d'abord à côté de lui, tout entière ; sinon derrière lui ou sa gamelle, qui la cachent un peu — moins sûr : il
      // se lève, tourne la tête : d'abord là où elle se verra encore quand il aura relevé la tête)
      for (const way of [{ behind: false, lift: 0 }, { behind: true, lift: 0.45 }, { behind: true, lift: 0.3 }, { behind: true, lift: 0 }]) {
        for (const { p } of cands) {
          // (la caméra est tout près : dans l'image, pas plus du cinquième de sa hauteur ni du quart de sa largeur ;
          // plus petite encore s'il le faut pour tenir dans la place libre)
          const q0 = rectBox(st, _lo.set(p.x - r0 * k0, A.y, p.z - r0 * k0), _hi.set(p.x + r0 * k0, A.y + h0 * k0, p.z + r0 * k0));
          if (!q0) continue;
          const kMax = k0 * Math.min(1, (0.2 * H) / (q0.y1 - q0.y0), (0.25 * W) / (q0.x1 - q0.x0));
          for (const s of [1, 0.6]) {
            got = fit(p, kMax * s, r0, h0, way);
            if (got) break;
          }
          if (got) {
            got.p = p;
            break;
          }
        }
        if (got) break;
      }
      if (!got) continue;
      const { p, q, rad, h, k } = got;
      o.position.set(p.x, 0, p.z);
      o.rotation.y = (r() - 0.5) * 0.8;
      o.scale.setScalar(0.001);
      o.traverse((x) => {
        if (x.isMesh) {
          x.castShadow = false;
          x.receiveShadow = false;
        }
      });
      g.add(o);
      close.push({ o, kind, k, rad, h, y: A.y, at: p, rect: q, grow: 0 });
      // (sa place au sol : les objets du jour n'y vont pas)
      const bb = new THREE.Box3(V(p.x - rad, 0, p.z - rad), V(p.x + rad, h, p.z + rad));
      ownBlocks.push(bb);
      if (!decor.blocks) decor.blocks = [];
      decor.blocks.push(bb);
    }
  }
  /** Les petites choses tout près : posées une fois la caméra posée (quelques images, ou ~3 s au plus), puis qui poussent. */
  function closeUp(dt, st) {
    if (!closeTried && st?.ready && ++closeFrames > 3 && ((st.settled?.(0.02) ?? true) || closeFrames > 90)) placeClose(st);
    for (const c of close) {
      if (c.grow >= 1) continue;
      c.grow = Math.min(1, c.grow + dt / 0.45);
      c.o.scale.setScalar(c.k * Math.max(0.001, 1 - (1 - c.grow) * (1 - c.grow)));
    }
  }

  return {
    group: g,
    look,
    shore,
    back: ring ? null : zb,
    landmarks: guards,
    close,
    closeWhy,
    update(dt, st) {
      for (const s of steps) s(Math.min(dt, 0.1));
      clearHead(st);
      closeUp(Math.min(dt, 0.1), st);
    },
    dispose() {
      for (const b of ownBlocks) {
        const i = decor.blocks?.indexOf(b) ?? -1;
        if (i >= 0) decor.blocks.splice(i, 1);
      }
      for (const s of saved) {
        s.m.color.copy(s.color);
        if (s.m.map !== s.map || s.m.normalMap !== s.normalMap) {
          s.m.map = s.map;
          s.m.normalMap = s.normalMap;
          s.m.needsUpdate = true;
        }
      }
      for (const o of hidden) o.visible = true;
      g.parent?.remove(g);
      g.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
      });
      keep.dispose();
    },
  };
}
