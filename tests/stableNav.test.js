// Navigation autour du paddock et de l'écurie (src/game/nav.js + src/game/Interiors.js) : un cheval qu'on
// rentre au box doit y arriver depuis le paddock, quelle que soit sa taille ou sa place ; un cheval resté
// dehors après une réduction du paddock doit y rentrer par la porte. On fait marcher un point (rayon d'un
// cheval) vers navTarget(), avec les mêmes collisions que le jeu (World.resolveCollisions).
import { describe, it, expect, beforeAll } from 'vitest';

// Les modèles de l'écurie et de la maison dessinent leurs panneaux sur un canvas : un faux suffit ici.
const any = new Proxy(function () {}, {
  get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : any),
  apply: () => any,
  construct: () => any,
  set: () => true,
});
globalThis.document = globalThis.document ?? { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => any }) };

let nav;
let interiors;
let coreLayout;
let facilities;
let buildings;
let activities;
let arrive;
beforeAll(async () => {
  arrive = await import('../src/game/arriveWalk.js');
  activities = await import('../src/sim/activities.js');
  nav = await import('../src/game/nav.js');
  buildings = await import('../src/game/models/buildings.js');
  interiors = await import('../src/game/Interiors.js');
  coreLayout = await import('../src/game/coreLayout.js');
  facilities = await import('../src/sim/facilities.js');
});

/** Construit la ferme (enclos de base + écurie) pour ce layout et cette taille d'écurie. */
function farm(layout = null, ext = 0) {
  coreLayout.applyCoreLayout(layout);
  interiors.setStableExt(ext);
  // Le terrain de concours, à l'ouest de l'écurie (enclos de base, comme src/game/showground.js).
  const S = activities.SHOWGROUND;
  nav.addBaseEnclosure({ id: 'showground', x: S.x, z: S.z, hw: S.hw, hd: S.hd, gate: S.gate });
  nav.setBuiltEnclosures([], []);
  const world = { heightAt: () => 0, colliders: [], interactables: [], camVolumes: [] };
  interiors.buildInteriors(world, { add() {} }, true);
  for (const id of ['paddock', 'pen', 'hutch', 'showground']) world.colliders.push(...nav.fenceColliders(nav.enclosure(id)));
  // L'obstacle de saut du paddock (les chevaux en liberté s'y cognent ; à cheval, on le saute).
  const pd = nav.enclosure('paddock');
  world.colliders.push({ x: pd.x, z: pd.z - buildings.jumpOffset(pd.hd * 2), hw: 0.15, hd: 1.7, jump: true });
  // La sellerie et la maison des animaux (bâtiments fixes, comme World.build).
  const tk = facilities.tackRoomPos(ext);
  world.colliders.push({ x: tk.x, z: tk.z, ...facilities.TACKROOM_SIZE, kind: 'tackroom' });
  nav.setNavBlockers(world.colliders.filter((c) => c.kind));
  return world;
}

/** Centre d'une pièce de l'écurie (box0…) dans le monde. */
function roomCenter(world, id) {
  const b = world.interiors.stable;
  const r = b.rooms.find((x) => x.id === id);
  const lx = (r.x0 + r.x1) / 2;
  const lz = (r.z0 + r.z1) / 2;
  return { x: b.x + lx * b.c + lz * b.s, z: b.z - lx * b.s + lz * b.c };
}

/** Repousse pos (rayon R) hors des murs, comme World.resolveCollisions. */
function pushOut(world, pos, R) {
  for (const c of world.colliders) {
    const ox = c.hw + R - Math.abs(pos.x - c.x);
    const oz = c.hd + R - Math.abs(pos.z - c.z);
    if (ox > 0 && oz > 0) {
      if (ox < oz) pos.x += Math.sign(pos.x - c.x || 1) * ox;
      else pos.z += Math.sign(pos.z - c.z || 1) * oz;
    }
  }
}

/** Fait marcher un cheval (ou l'avatar : R = 0.35) de start vers goal ; renvoie où il finit et en combien de temps (s). */
function walk(world, start, goal, secs = 200, R = 0.69) {
  const pos = { x: start.x, z: start.z };
  for (let t = 0; t < secs; t += 0.1) {
    if (Math.hypot(goal.x - pos.x, goal.z - pos.z) < 0.6) return { pos, t };
    const w = nav.navTarget(pos, goal, false);
    const dx = w.x - pos.x;
    const dz = w.z - pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const step = Math.min(d, 0.4);
    pos.x += (dx / d) * step;
    pos.z += (dz / d) * step;
    pushOut(world, pos, R);
  }
  return { pos, t: Infinity };
}

describe('du paddock au box', () => {
  const cases = [
    ['paddock par défaut (22 × 26 m)', null, 0],
    ['ancien paddock (14 × 18 m)', { paddock: { x: -16, z: 16, w: 14, d: 18 } }, 0],
    ['paddock agrandi vers l\'est', { paddock: { x: -14, z: 20, w: 26, d: 26 } }, 0],
    ['paddock agrandi vers l\'est et le nord', { paddock: { x: -14, z: 24, w: 26, d: 34 } }, 0],
    ['paddock déplacé au nord', { paddock: { x: -16, z: 36, w: 22, d: 26 } }, 0],
    ['écurie de 12 box', null, 1],
    ['écurie de 16 box', null, 2],
  ];
  for (const [name, layout, ext] of cases) {
    it(`${name} : le cheval arrive au box, de l'intérieur du paddock et du pré`, () => {
      const world = farm(layout, ext);
      const pd = nav.enclosure('paddock');
      const box = roomCenter(world, 'box0');
      // (dont un cheval juste à l'ouest du milieu, sur le chemin de la porte : l'obstacle de saut n'y est plus)
      for (const start of [{ x: pd.x + pd.hw - 3, z: pd.z + pd.hd - 3 }, { x: pd.x - pd.hw + 3, z: pd.z }, { x: pd.x - 1, z: pd.z }, { x: 0, z: 58 }]) {
        const r = walk(world, start, box);
        expect(r.t, `${name} depuis ${start.x},${start.z} : bloqué en ${r.pos.x.toFixed(1)},${r.pos.z.toFixed(1)}`).toBeLessThan(200);
      }
    });
  }
});

describe('paddock réduit contre l\'écurie', () => {
  for (const rect of [{ x: -12, z: 14, w: 14, d: 14 }, { x: -13, z: 20, w: 16, d: 26 }]) {
    it(`${rect.w} × ${rect.d} m : les chevaux restés dehors au sud-ouest rentrent par la porte`, () => {
      const world = farm({ paddock: rect });
      const pd = nav.enclosure('paddock');
      const goal = { x: pd.x, z: pd.z };
      for (const start of [{ x: -25, z: 10 }, { x: -25, z: 8 }, { x: -22, z: 9 }, { x: -25, z: 12 }]) {
        const r = walk(world, start, goal);
        expect(r.t, `depuis ${start.x},${start.z} : bloqué en ${r.pos.x.toFixed(1)},${r.pos.z.toFixed(1)}`).toBeLessThan(200);
      }
    });
  }

  it('un coin de contournement n\'est jamais pris dans un bâtiment', () => {
    farm({ paddock: { x: -13, z: 20, w: 16, d: 26 } });
    // Coin sud-ouest du paddock (−23,2 ; 4,8) : dans l'écurie. Le cheval part par le nord-ouest.
    const w = nav.navTarget({ x: -25, z: 10 }, { x: -13, z: 20 }, false);
    expect(w.z).toBeGreaterThan(10);
  });
});

describe('du terrain de concours à l\'écurie', () => {
  it('l\'avatar touche l\'écurie depuis le bord de la carrière : il fait le tour par le sud jusqu\'à la porte', () => {
    const world = farm();
    const door = world.interactables.find((i) => i.kind === 'stable');
    // (−33,3 ; 6,4) : où l'on se retrouve après un parcours ; les autres : entre la carrière et l'écurie, où
    // l'avatar tournait en rond (le coin nord-ouest de l'écurie est un cul-de-sac : le paddock touche son côté nord).
    for (const start of [{ x: -33.3, z: 6.4 }, { x: -29.6, z: 8.2 }, { x: -29.2, z: 7.3 }, { x: -28.7, z: 6.7 }, { x: -30.5, z: 7.7 }]) {
      const r = walk(world, start, door, 60, 0.35);
      expect(r.t, `depuis ${start.x},${start.z} : bloqué en ${r.pos.x.toFixed(1)},${r.pos.z.toFixed(1)}`).toBeLessThan(30);
    }
  });
});

/** Un visiteur qui arrive (src/game/arriveWalk.js), image par image : durée (s), chemin (m), vitesse des derniers mètres. */
function visit(world, { from, to }) {
  const stage = { resolveCollisions: (p, r) => pushOut(world, p, r) };
  const who = { position: { ...from }, heading: Math.atan2(to.x - from.x, to.z - from.z), speed: 0 };
  const dt = 1 / 30;
  let length = 0;
  let lastPace = 0;
  for (let t = 0; t < 60; t += dt) {
    const left = Math.hypot(to.x - who.position.x, to.z - who.position.z);
    if (left <= 0.5) return { t, length, lastPace };
    if (left < 8) lastPace = Math.max(lastPace, who.speed);
    arrive.walkStep(who, to, { dt, world: stage, run: 3 });
    length += who.speed * dt;
  }
  return { t: Infinity, length, lastPace };
}

describe('les visiteurs d\'une balade', () => {
  for (const [place, isHome] of [['à la ferme', true], ['en voyage', false]]) {
    it(`${place} : chacun arrive à sa place sans tourner en rond, et finit au pas`, () => {
      const world = farm();
      for (const i of [0, 1, 2, 3, 4, 5]) {
        const r = visit(world, arrive.visitorWay(i, isHome));
        expect(r.t, `place ${i}`).toBeLessThan(25);
        expect(r.length, `place ${i} : un seul détour (${r.length.toFixed(0)} m)`).toBeLessThan(45); // (27 m tout droit)
        expect(r.lastPace, `place ${i}`).toBeLessThan(1.8);
      }
    });
  }
});

describe('sans aller-retour sans fin', () => {
  it('la joueuse arrive là où elle a touché, même avec deux enclos sur le chemin', () => {
    const world = farm();
    // (ces trajets tournaient en rond : d'un coin de l'écurie, du clapier ou de l'enclos des moutons à l'autre)
    const trips = [[6.8, -5.4, 14.4, 16.1], [-12.1, 1.4, 26.8, 42.9], [20.3, 17.6, -7.6, 33.7], [-41.1, 25.4, 7.6, 20.7], [16.2, -0.3, 14.7, 30.5], [23.2, -35.3, -17.6, -10.7]];
    for (const [x, z, gx, gz] of trips) {
      const r = walk(world, { x, z }, { x: gx, z: gz }, 60, 0.35);
      expect(r.t, `${x},${z} vers ${gx},${gz} : bloqué en ${r.pos.x.toFixed(1)},${r.pos.z.toFixed(1)}`).toBeLessThan(60);
    }
  });
});
