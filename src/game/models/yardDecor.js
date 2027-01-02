// Les décorations des niveaux 12 à 23 (catalogue : src/sim/construction.js, LEVEL_DECOR) : pots de fleurs, tonneau
// fleuri, lanterne, jardinière, bottes de paille, girouette, bain des oiseaux, brouette fleurie, petit moulin, arbre à
// balançoire, arche fleurie et pigeonnier. Les objets de la cour (yardProps.js) servent ici aussi. Repère local : la
// façade regarde vers +z, le centre au sol. Tout est généré par le code.
// Certaines vivent : le modèle porte alors userData.life(env), appelé à chaque image par Structures.update avec
// env = { t, dt, wind, night, rain, season, calm } ; les gestes eux-mêmes sont calculés dans src/sim/decorLife.js.

import * as THREE from 'three';

import {
  bathBird, BATH_BIRDS, BATH_RATE, bladeSpeed, butterfliesOut, butterfly, doveFlight, DOVE_RATE, DOVES, follow, lanternGlow,
  swingAngle, vaneHeading,
} from '../../sim/decorLife.js';
import { isHigh } from '../gfx.js';
import { bale, barrel, flowerPot, lampPost, planter, tuft, wheelbarrow } from '../yardProps.js';
import { MeshBatch } from './shapes.js';
import { beam, hay, iron, painted, PAINT, plain, rawStone, rod, roofing, wood, WOOD, zinc } from './propKit.js';
import { yardKit } from './yardKit.js';

const TAU = Math.PI * 2;
const SOIL = 0x4b3a2b;
const BLOOMS = [0xd2587a, 0xf0e6ee, 0xe98aa8, 0xc23b52];

/** Marque une matière de plante (fanée l'hiver : src/game/winterPlants.js). */
function plant(m, kind) {
  m.userData.plant = kind;
  return m;
}

/**
 * Les matières des objets de la cour, faites seulement quand on s'en sert (comme yardMaterials, sans la lanterne des
 * fenêtres ni l'eau de l'abreuvoir) ; put : les vrais objets (yardKit.js), null s'ils ne sont pas chargés.
 */
function kit(b) {
  const made = {};
  const once = (key, make) => (made[key] ??= make());
  return {
    put: yardKit(b),
    get wood() { return once('wood', () => wood(WOOD.mid, { rotate: true })); },
    get bench() { return once('bench', () => wood(WOOD.light)); },
    get iron() { return once('iron', iron); },
    get zinc() { return once('zinc', zinc); },
    get twine() { return once('twine', () => plain(0xb39b70, 0.9)); },
    get pot() { return once('pot', () => plain(0xa5674a, 0.9)); },
    get soil() {
      return once('soil', () => {
        const m = plain(SOIL, 1);
        m.userData.snow = 0.6;
        return m;
      });
    },
    get leaf() { return once('leaf', () => plant(plain(0x4c7038, 0.85), 'leaf')); },
    get straw() { return once('straw', () => hay()); },
    get stone() { return once('stone', () => rawStone()); },
    get barrow() { return once('barrow', () => painted(PAINT.fir, { side: THREE.DoubleSide })); },
  };
}

/** Un modèle : fn(b, M, g) remplit le lot b (pièces fixes) et peut ajouter au groupe g ses pièces qui bougent. */
function model(fn) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  fn(b, kit(b), g);
  b.build(g);
  return g;
}

/**
 * Des pièces à part (qui bougent) : un groupe à elles, fusionnées par matière. Sur téléphone, la carte des ombres de la
 * ferme n'est refaite que de temps en temps (farmShadows.js) : l'ombre d'une aile qui tourne y resterait figée, elles
 * n'en portent donc qu'en qualité haute.
 */
function part(fn) {
  const g = new THREE.Group();
  const b = new MeshBatch();
  fn(b, g);
  b.build(g, { shadow: isHigh() });
  return g;
}

// ---------------------------------------------------------------- petits oiseaux

/**
 * Un petit oiseau (le bec vers +z) : corps, tête, queue, bec, et deux ailes qui battent en vol. look : { body, beak,
 * size }. Renvoie le groupe ; userData.wings : les deux ailes (rotation.z).
 */
function bird({ body, beak, size = 1 }) {
  const bodyMat = plain(body, 0.8);
  const g = part((b) => {
    b.add(new THREE.SphereGeometry(0.06, 10, 7), bodyMat, [0, 0.06, 0], null, [0.8, 0.8, 1.3]);
    b.add(new THREE.SphereGeometry(0.042, 10, 7), bodyMat, [0, 0.11, 0.07]);
    b.add(beam(0.05, 0.012, 0.08), bodyMat, [0, 0.07, -0.1], [0.35, 0, 0]);
    b.add(new THREE.ConeGeometry(0.012, 0.035, 6), plain(beak, 0.6), [0, 0.105, 0.122], [Math.PI / 2, 0, 0]);
  });
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.035, 0.085, 0);
    const wing = new THREE.Mesh(beam(0.08, 0.008, 0.075), bodyMat);
    wing.position.x = s * 0.04;
    pivot.add(wing);
    g.add(pivot);
    return pivot;
  });
  g.scale.setScalar(size);
  g.userData.wings = wings;
  return g;
}

/** Ailes : repliées (posé) ou battantes (en vol). */
function flap(g, t, isFlying, speed = 24) {
  const [l, r] = g.userData.wings;
  const a = isFlying ? Math.sin(t * speed) * 0.9 : 0;
  l.rotation.z = a;
  r.rotation.z = -a;
}

/** Tourne un oiseau vers (dx, dz). */
const face = (g, dx, dz) => {
  if (dx * dx + dz * dz > 1e-8) g.rotation.y = Math.atan2(dx, dz);
};

// ---------------------------------------------------------------- les décorations

/** 🪴 Trois pots de fleurs en terre cuite et un arrosoir. */
const flowerPots = () => model((b, M) => {
  flowerPot(b, M, -0.62, -0.05, 0, 1);
  flowerPot(b, M, 0.02, 0.12, 0, 2);
  flowerPot(b, M, 0.6, -0.1, 0, 3);
  if (M.put) M.put('can', [0.35, 0, 0.35], 0.6, 1.1);
});

/** 🛢️ Un vieux tonneau de chêne rempli de terre et de fleurs. */
const flowerBarrel = () => model((b, M) => {
  barrel(b, M, 0, 0, 0);
  b.add(new THREE.CylinderGeometry(0.25, 0.25, 0.03, 16), M.soil, [0, 0.82, 0]);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU;
    tuft(b, M, [Math.cos(a) * 0.13, 0.84, Math.sin(a) * 0.13], k, 0.9);
  }
  tuft(b, M, [0, 0.86, 0], 5, 1.1);
});

/** 🏮 Une lanterne sur son poteau, et la tache de lumière qu'elle pose au sol : allumées le soir. */
function lantern() {
  let lamp = null;
  let pool = null;
  const g = model((b, M, group) => {
    lamp = plain(0xfff0c8, 0.3, { emissive: 0xffc66b, emissiveIntensity: 0 });
    lampPost(b, { iron: M.iron, lamp }, group, [0, 0, 0]);
    // (la lumière au sol : un disque qui s'efface vers le bord, ajouté à l'image)
    const disc = new THREE.CircleGeometry(1.8, 24).rotateX(-Math.PI / 2);
    const p = disc.attributes.position;
    const colors = [];
    for (let i = 0; i < p.count; i++) {
      const k = 1 - Math.min(1, Math.hypot(p.getX(i), p.getZ(i)) / 1.8);
      colors.push(1, 0.78, 0.45, k * k);
    }
    disc.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
    pool = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    pool.position.y = 0.04;
    pool.visible = false;
    group.add(pool);
  });
  g.userData.life = ({ night }) => {
    lamp.emissiveIntensity = lanternGlow(night);
    pool.visible = night > 0.03;
    pool.material.opacity = night * 0.45;
  };
  return g;
}

/** 🌼 Une jardinière garnie (ou, sans les vrais objets, un bac de planches) et un pot à côté. */
const planterBox = () => model((b, M) => {
  if (M.put) planter(b, M, -0.35, 0, 0, 0);
  else {
    b.local([-0.35, 0, 0], 0, () => {
      for (const s of [-1, 1]) {
        b.add(beam(1.1, 0.32, 0.05), M.wood, [0, 0.16, s * 0.16]);
        b.add(beam(0.05, 0.32, 0.3), M.wood, [s * 0.53, 0.16, 0]);
      }
      b.add(beam(1.0, 0.03, 0.27), M.soil, [0, 0.3, 0]);
      [-0.34, 0, 0.34].forEach((dx, i) => tuft(b, M, [dx, 0.32, 0], i * 2, 0.85));
    });
  }
  flowerPot(b, M, 0.6, 0.1, 0, 4);
});

/** 🌾 Trois bottes de paille : deux au sol, une par-dessus. */
const strawBales = () => model((b, M) => {
  bale(b, M, -0.48, 0, 0, 0.03);
  bale(b, M, 0.48, 0.02, 0, -0.04);
  bale(b, M, 0.05, 0, 0.42, 0.12);
});

/** Le profil d'un coq (pour la girouette), regardant vers +x. */
function roosterShape() {
  const s = new THREE.Shape();
  const pts = [[-0.24, 0], [0.16, 0], [0.2, 0.06], [0.2, 0.15], [0.25, 0.2], [0.29, 0.19], [0.27, 0.23], [0.24, 0.26],
    [0.2, 0.3], [0.15, 0.27], [0.13, 0.2], [0.06, 0.12], [-0.08, 0.13], [-0.16, 0.2], [-0.2, 0.33], [-0.27, 0.34],
    [-0.25, 0.22], [-0.3, 0.16], [-0.26, 0.08]];
  s.moveTo(...pts[0]);
  for (const p of pts.slice(1)) s.lineTo(...p);
  s.closePath();
  return s;
}

/** 🐓 La girouette : un coq de fer sur sa flèche, au-dessus des quatre points cardinaux ; elle suit le vent. */
function weatherVane() {
  let head = null;
  const g = model((b, M, group) => {
    b.add(new THREE.CylinderGeometry(0.2, 0.26, 0.22, 8), M.stone, [0, 0.11, 0]);
    rod(b, M.iron, [0, 0.2, 0], [0, 2.45, 0], 0.028, 8);
    // (les quatre branches fixes, une boule au bout)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      const end = [Math.sin(a) * 0.38, 2.0, Math.cos(a) * 0.38];
      rod(b, M.iron, [0, 2.0, 0], end, 0.012, 6);
      b.add(new THREE.SphereGeometry(0.035, 8, 6), M.iron, end);
    }
    head = part((hb) => {
      const copper = plain(0x3a3430, 0.5, { metalness: 0.6 });
      rod(hb, copper, [-0.5, 0, 0], [0.45, 0, 0], 0.014, 6);
      hb.add(new THREE.ConeGeometry(0.05, 0.14, 4), copper, [0.5, 0, 0], [0, 0, -Math.PI / 2]);
      const fin = new THREE.Shape();
      fin.moveTo(-0.38, 0);
      fin.lineTo(-0.56, 0.12);
      fin.lineTo(-0.56, -0.12);
      fin.closePath();
      hb.add(new THREE.ExtrudeGeometry(fin, { depth: 0.012, bevelEnabled: false }).translate(0, 0, -0.006), copper);
      hb.add(new THREE.ExtrudeGeometry(roosterShape(), { depth: 0.02, bevelEnabled: false }).translate(0, 0.02, -0.01), copper);
      hb.add(new THREE.SphereGeometry(0.03, 8, 6), copper, [0, 0, 0]);
    });
    head.position.y = 2.42;
    group.add(head);
  });
  g.userData.life = ({ t, wind, calm }) => {
    head.rotation.y = vaneHeading(t, wind, calm);
  };
  return g;
}

/** Le rebord du bain (m) : où les oiseaux se posent. */
const BATH = { rim: 0.35, top: 0.8 };

/** 🐦 Le bain des oiseaux : une vasque de pierre sur sa colonne ; trois oiseaux viennent y boire, à tour de rôle. */
function birdBath() {
  const birds = [];
  const g = model((b, M, group) => {
    const profile = [[0, 0], [0.26, 0], [0.26, 0.08], [0.11, 0.14], [0.08, 0.6], [0.13, 0.66], [0.4, BATH.top - 0.04], [0.41, BATH.top],
      [0.33, BATH.top], [0.3, BATH.top - 0.08], [0, BATH.top - 0.1]];
    b.add(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 18), M.stone);
    b.add(new THREE.CircleGeometry(0.33, 20).rotateX(-Math.PI / 2), plain(0x6d97a4, 0.08, { metalness: 0.1 }), [0, BATH.top - 0.03, 0]);
    const looks = [{ body: 0x8a6a4a, beak: 0x3b3027 }, { body: 0x5d7fa8, beak: 0x2f2d2a }, { body: 0xa0523a, beak: 0x3b3027 }];
    for (let k = 0; k < BATH_BIRDS; k++) {
      const a = k * 2.1 + 0.4;
      const perch = new THREE.Vector3(Math.cos(a) * BATH.rim, BATH.top, Math.sin(a) * BATH.rim);
      const out = new THREE.Vector3(Math.cos(a + 0.6), 0, Math.sin(a + 0.6));
      const away = perch.clone().addScaledVector(out, 6).setY(BATH.top + 3.5);
      const one = bird(looks[k % looks.length]);
      one.position.copy(perch);
      face(one, -perch.x, -perch.z);
      group.add(one);
      birds.push({ one, perch, away, out, was: 0 });
    }
  });
  g.userData.life = ({ t, dt, night, rain, calm }) => {
    birds.forEach((it, k) => {
      const visit = bathBird(t, k, { night, rain, calm });
      // (la nuit qui tombe, la pluie qui arrive : il s'envole, il ne disparaît pas d'un coup)
      const lift = follow(it.lift, visit.lift, dt, BATH_RATE);
      const peck = lift === 0 ? visit.peck : 0;
      it.lift = lift;
      const { one, perch, away, out } = it;
      one.visible = lift < 0.97;
      if (one.visible) {
        one.position.lerpVectors(perch, away, lift);
        one.position.y += Math.sin(lift * Math.PI) * 0.6;
        if (lift > 0) face(one, lift > it.was ? out.x : -out.x, lift > it.was ? out.z : -out.z);
        else face(one, -perch.x, -perch.z);
        one.rotation.x = peck * 0.6;
        flap(one, t, lift > 0);
      }
      it.was = lift;
    });
  };
  return g;
}

/** 🌻 Une brouette pleine de terre et de fleurs. */
const flowerBarrow = () => model((b, M) => {
  b.local([0, 0, 0.05], 0, () => wheelbarrow(b, M, M.soil));
  for (let k = 0; k < 6; k++) tuft(b, M, [(k % 2 ? 0.12 : -0.12), 0.64, 0.25 - Math.floor(k / 2) * 0.2], k + 2, 0.9);
});

/** 🌬️ Le petit moulin de jardin : une tour de bois, son toit, et ses quatre ailes qui tournent au vent. */
function windmill() {
  let rotor = null;
  const g = model((b, M, group) => {
    const tower = new THREE.CylinderGeometry(0.22, 0.36, 1.3, 4, 1).rotateY(Math.PI / 4);
    b.add(tower, M.wood, [0, 0.65, 0]);
    b.add(new THREE.ConeGeometry(0.34, 0.42, 4).rotateY(Math.PI / 4), roofing(0x8a3b2e), [0, 1.5, 0]);
    const dark = plain(0x2f2a25, 0.9);
    b.add(beam(0.14, 0.24, 0.02), dark, [0, 0.14, 0.245]);
    b.add(beam(0.1, 0.1, 0.02), dark, [0, 0.9, 0.19]);
    rod(b, M.iron, [0, 1.3, 0.1], [0, 1.3, 0.36], 0.02, 6);
    rotor = part((rb) => {
      const sail = painted(PAINT.white, { side: THREE.DoubleSide });
      const frame = wood(WOOD.dark);
      rb.add(new THREE.SphereGeometry(0.05, 8, 6), frame, [0, 0, 0]);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU;
        const c = Math.cos(a);
        const s = Math.sin(a);
        rb.add(beam(0.035, 0.62, 0.02), frame, [-s * 0.33, c * 0.33, 0], [0, 0, a]);
        rb.add(beam(0.13, 0.42, 0.01), sail, [-s * 0.38 + c * 0.07, c * 0.38 + s * 0.07, 0.01], [0, 0, a]);
      }
    });
    rotor.position.set(0, 1.3, 0.38);
    group.add(rotor);
  });
  g.userData.life = ({ dt, wind, calm }) => {
    rotor.rotation.z -= bladeSpeed(wind, calm) * dt;
  };
  return g;
}

/** 🌳 Un arbre à la grosse branche, et sa balançoire de planche qui se balance doucement. */
function swingTree() {
  let swing = null;
  const TRUNK = -0.9;
  const BRANCH = { y: 2.35, to: 1.05 };
  const SEAT = { x: 0.55, y: 0.45 };
  const g = model((b, M, group) => {
    const bark = plain(0x5b3f2b, 0.95);
    b.add(new THREE.CylinderGeometry(0.2, 0.32, 2.9, 9), bark, [TRUNK, 1.45, 0]);
    rod(b, bark, [TRUNK + 0.1, BRANCH.y - 0.15, 0], [BRANCH.to, BRANCH.y + 0.1, 0], 0.08, 7);
    const leaf = plain(0x4f8a32, 0.9);
    for (const [x, y, z, r] of [[TRUNK, 3.4, 0, 1.35], [TRUNK + 0.9, 3.05, 0.35, 0.95], [TRUNK - 0.7, 3.1, -0.3, 0.9],
      [TRUNK + 0.2, 4.1, -0.2, 0.85], [0.6, 2.95, -0.2, 0.8]]) {
      b.add(new THREE.IcosahedronGeometry(r, 1), leaf, [x, y, z]);
    }
    swing = part((sb) => {
      const rope = plain(0xb39b70, 0.9);
      const len = BRANCH.y + 0.03 - SEAT.y;
      for (const s of [-1, 1]) rod(sb, rope, [s * 0.22, 0, 0], [s * 0.22, -len, 0], 0.012, 5);
      sb.add(beam(0.56, 0.05, 0.32), wood(WOOD.light), [0, -len, 0]);
    });
    swing.position.set(SEAT.x, BRANCH.y + 0.03, 0);
    group.add(swing);
  });
  g.userData.life = ({ t, wind, calm }) => {
    swing.rotation.x = swingAngle(t, wind, calm);
  };
  return g;
}

/** 🌸 L'arche fleurie : deux poteaux, un arceau de lattes couvert de roses ; deux papillons y volent le jour. */
function flowerArch() {
  const flies = [];
  const R = 1.3;
  const POST = 1.9;
  const g = model((b, M, group) => {
    const frame = painted(PAINT.white);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) b.add(beam(0.07, POST, 0.07), frame, [sx * R, POST / 2, sz * 0.2]);
      for (let y = 0.4; y < POST; y += 0.45) b.add(beam(0.04, 0.04, 0.44), frame, [sx * R, y, 0]);
    }
    for (const sz of [-1, 1]) b.add(new THREE.TorusGeometry(R, 0.035, 6, 24, Math.PI), frame, [0, POST, sz * 0.2]);
    for (let i = 1; i < 8; i++) {
      const a = (i / 8) * Math.PI;
      b.add(beam(0.04, 0.04, 0.44), frame, [Math.cos(a) * R, POST + Math.sin(a) * R, 0]);
    }
    const leaf = plant(plain(0x3f6b33, 0.85), 'leaf');
    const blooms = BLOOMS.map((c) => plant(plain(c, 0.65), 'bloom'));
    // (le rosier grimpe des deux côtés et couvre l'arceau)
    let k = 0;
    const rose = (x, y, z, s) => {
      b.add(new THREE.IcosahedronGeometry(0.1 * s, 1), leaf, [x, y, z], [k, k * 0.7, 0], [1, 0.8, 1]);
      if (k % 2 === 0) b.add(new THREE.IcosahedronGeometry(0.05 * s, 1), blooms[k % blooms.length], [x + 0.04, y + 0.05, z + (z > 0 ? 0.07 : -0.07)]);
      k++;
    };
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI;
      for (const sz of [-1, 1]) rose(Math.cos(a) * R, POST + Math.sin(a) * R, sz * 0.2, 1);
    }
    for (const sx of [-1, 1]) {
      for (let y = 0.3; y < POST; y += 0.22) rose(sx * R + (((y * 7) % 2) - 1) * 0.05, y, (y * 13) % 2 > 1 ? 0.22 : -0.22, 0.9);
    }
    const wingColors = [0xf2c14e, 0x7fb3e0];
    for (let n = 0; n < 2; n++) {
      const wingMat = plain(wingColors[n], 0.7, { side: THREE.DoubleSide });
      const fly = new THREE.Group();
      const wings = [-1, 1].map((s) => {
        const w = new THREE.Mesh(new THREE.CircleGeometry(0.05, 8).rotateX(-Math.PI / 2).translate(s * 0.05, 0, 0), wingMat);
        fly.add(w);
        return w;
      });
      fly.userData.wings = wings;
      fly.userData.home = new THREE.Vector3(n ? 0.6 : -0.5, POST + 0.4 - n * 0.6, n ? 0.6 : -0.6);
      fly.position.copy(fly.userData.home);
      group.add(fly);
      flies.push(fly);
    }
  });
  g.userData.life = ({ t, night, rain, season, calm }) => {
    const isOut = butterfliesOut({ night, rain, season });
    flies.forEach((fly, k) => {
      fly.visible = isOut;
      if (!isOut) return;
      const p = butterfly(t, k, calm);
      fly.position.set(fly.userData.home.x + p.x, fly.userData.home.y + p.y, fly.userData.home.z + p.z);
      fly.rotation.y = t * 0.7 + k;
      const [l, r] = fly.userData.wings;
      l.rotation.z = p.flap * 1.2;
      r.rotation.z = -p.flap * 1.2;
    });
  };
  return g;
}

/** Le pigeonnier (m) : la hauteur de la planche où se posent les pigeons, son rayon, la hauteur de leur tour. */
const COTE = { ledge: 2.55, reach: 0.56, circle: 4.2 };

/** 🕊️ Le pigeonnier : une maisonnette à six pans sur son poteau ; ses pigeons blancs en font le tour, puis se reposent. */
function dovecote() {
  const doves = [];
  const g = model((b, M, group) => {
    b.add(new THREE.CylinderGeometry(0.3, 0.4, 0.25, 8), M.stone, [0, 0.12, 0]);
    b.add(new THREE.CylinderGeometry(0.09, 0.11, 2.3, 8), M.wood, [0, 1.35, 0]);
    const wall = painted(PAINT.white);
    b.add(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 6), M.wood, [0, COTE.ledge - 0.03, 0]);
    b.add(new THREE.CylinderGeometry(0.5, 0.5, 0.8, 6), wall, [0, COTE.ledge + 0.4, 0]);
    b.add(new THREE.ConeGeometry(0.72, 0.6, 6), roofing(0x9a4634), [0, COTE.ledge + 1.1, 0]);
    b.add(new THREE.SphereGeometry(0.05, 8, 6), M.iron, [0, COTE.ledge + 1.43, 0]);
    const hole = plain(0x231d18, 0.95);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      b.add(new THREE.CircleGeometry(0.09, 12), hole, [Math.sin(a) * 0.44, COTE.ledge + 0.38, Math.cos(a) * 0.44], [0, a, 0]);
    }
    for (let k = 0; k < DOVES; k++) {
      const a = (k / DOVES) * TAU; // (aux coins de la planche à six pans)
      const perch = new THREE.Vector3(Math.sin(a) * COTE.reach, COTE.ledge, Math.cos(a) * COTE.reach);
      const one = bird({ body: 0xeae7e1, beak: 0xc98c8c, size: 1.6 });
      one.position.copy(perch);
      face(one, perch.x, perch.z);
      group.add(one);
      doves.push({ one, perch });
    }
  });
  const circle = new THREE.Vector3();
  g.userData.life = ({ t, dt, night, calm }) => {
    doves.forEach((it, k) => {
      const { one, perch } = it;
      const flight = doveFlight(t, k, { night, calm });
      const { angle, radius } = flight;
      const lift = follow(it.lift, flight.lift, dt, DOVE_RATE); // (le soir, il rentre se poser en volant)
      it.lift = lift;
      circle.set(Math.sin(angle) * radius, COTE.circle + 0.4 * Math.sin(angle * 2 + k), Math.cos(angle) * radius);
      one.position.lerpVectors(perch, circle, lift);
      // (en vol : le long du cercle ; posé : vers le dehors, comme au départ)
      if (lift > 0.02) face(one, Math.cos(angle), -Math.sin(angle));
      else face(one, perch.x, perch.z);
      one.rotation.z = lift > 0.5 ? -0.3 : 0;
      flap(one, t + k, lift > 0.02, lift > 0.9 ? 12 : 22);
    });
  };
  return g;
}

/** Les modèles des décorations des niveaux 12 à 23, par type du catalogue. */
export const LEVEL_DECOR_MODELS = {
  flowerPots, flowerBarrel, lantern, planter: planterBox, strawBales, weatherVane, birdBath, flowerBarrow, windmill, swingTree,
  flowerArch, dovecote,
};
