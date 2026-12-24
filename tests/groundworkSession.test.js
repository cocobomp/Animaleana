// Une séance de travail à pied jouée du début à la fin, sans écran (vrai cheval, vrai personnage, vraies collisions) : les
// ordres, la longe entre ta main et sa tête, les barrières qu'il ne traverse jamais, le matériel, et rien ne reste après.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { bodyGap } from '../src/sim/herdSpace.js';
import { mulberry32 } from '../src/sim/rng.js';
import { insidePen, intoFences, loadGroundwork, stage } from './fixtures/groundworkStage.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 120000 });

beforeAll(async () => {
  await loadGroundwork();
});

// (ses petites hésitations sont tirées au sort : ici, toujours le même tirage)
const DRAW = 7;
beforeEach(() => {
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(DRAW));
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** Un ordre, dit et entendu, puis t secondes. */
function say(g, cmd, t) {
  g.S.orders.give(cmd);
  g.play(t);
}

describe('une séance au milieu du paddock', () => {
  it('pas, trot, change de main, viens, recule, hanches : il fait tout, sans jamais toucher une barrière', () => {
    const g = stage();
    let deep = 0;
    const watch = () => { deep = Math.max(deep, intoFences(g.S.move, g.e.scale)); };
    g.play(0.2);
    // (le temps de finir l'exercice, puis le bravo)
    for (const [cmd, t, mode] of [
      ['faster', 30, 'circle'], ['faster', 30, 'circle'], ['change', 9, 'circle'], ['change', 9, 'circle'], ['come', 12, 'near'], ['back', 5, 'near'], ['hips', 5, 'near'],
    ]) {
      g.S.orders.give(cmd);
      g.play(t, watch);
      expect(g.S.move.mode, cmd).toBe(mode);
    }
    expect(deep).toBe(0);
    expect(g.said.filter((x) => x.badge).map((x) => x.badge)).toContain('listens');
    expect(g.e.emitted).toContain('⭐');
    g.S.dispose();
  });

  it('la longe va de ta main à l\'anneau de son licol, et ta main se tourne vers lui', () => {
    const g = stage();
    g.play(0.2);
    say(g, 'faster', 12);
    const { handler, body, line } = g.S;
    const { points } = line.line;
    expect(points[0].distanceTo(handler.ropeEnd)).toBeLessThan(1e-6);
    expect(points.at(-1).distanceTo(body.ring)).toBeLessThan(1e-6);
    expect(handler.ropeEnd.distanceTo(g.player.position.clone().setY(1.1))).toBeLessThan(0.8);
    expect(body.ring.distanceTo(g.e.position)).toBeLessThan(2.4);
    expect(Math.min(...points.map((p) => p.y))).toBeGreaterThan(0.2); // (elle ne traîne pas dans ses pieds)
    const toHim = Math.atan2(g.e.position.x - g.player.position.x, g.e.position.z - g.player.position.z);
    expect(Math.cos(toHim - g.player.heading)).toBeGreaterThan(0.95);
    g.S.dispose();
  });
});

describe('près des barrières', () => {
  it('dans un coin : le cercle se fait petit ou se décale, et il ne le traverse jamais', () => {
    const g = stage({ at: { x: 7.6, z: 7.6 } });
    let deep = 0;
    const watch = () => { deep = Math.max(deep, intoFences(g.S.move, g.e.scale)); };
    g.play(1);
    g.S.orders.give('faster');
    g.play(20, watch);
    expect(deep).toBeLessThan(0.02);
    expect(insidePen(g.S.move)).toBe(true);
    g.S.dispose();
  });

  it('un copain dort sur le cercle : il s\'arrête derrière lui, puis le cercle se décale et il repart', () => {
    const g = stage({ others: [{ x: 4.2, z: 0.6 }] });
    const [, buddy] = [...g.game.entities.values()];
    g.play(0.2);
    g.S.orders.give('faster');
    let near = 9;
    let arc = 0;
    g.play(60, () => {
      const { move } = g.S;
      arc += Math.abs(move.arc ?? 0);
      near = Math.min(near, bodyGap({ x: move.x, z: move.z, heading: move.heading, half: 0.75, r: 0.4 }, buddy.bodyShape()).gap);
    });
    expect(near).toBeGreaterThan(0);
    expect(arc / (2 * Math.PI)).toBeGreaterThan(1.5);
    g.S.dispose();
  });

  it('« finir » : il revient à côté de toi en quelques secondes, même avec une barrière à ta droite', () => {
    for (const [x, heading] of [[0, 0], [-8.4, 0], [8.4, Math.PI], [8.4, 0]]) {
      const g = stage();
      g.play(0.2);
      say(g, 'faster', 10);
      say(g, 'come', 8);
      // (tu vas contre la barrière, il est resté devant toi)
      g.player.position.x = x;
      Object.assign(g.S.move, { x: x - Math.sign(x) * 2.2, z: 0.5 });
      g.player.heading = heading;
      g.S.leave();
      const t = g.play(12);
      expect(t, `x ${x}, cap ${heading}`).not.toBeNull();
      expect(t, `x ${x}, cap ${heading}`).toBeLessThan(6);
      expect(g.e.position.distanceTo(g.player.position)).toBeLessThan(2.2);
      g.S.dispose();
    }
  });

  it('au join-up, tu longes la barrière et tu tournes dans le coin : il te suit du bon côté', () => {
    const g = stage({ at: { x: 0, z: 0 } });
    Object.assign(g.S, { isFree: true, hasTurned: true });
    g.S.orders.give('join');
    let deep = 0;
    // (la barrière est à ta droite, là où il marche d'habitude)
    for (const [heading, t] of [[-Math.PI / 2, 9], [0, 9], [Math.PI / 2, 14], [Math.PI, 14], [-Math.PI / 2, 12]]) {
      g.player.heading = heading;
      const go = g.walk(1.2);
      g.play(t, (dt) => {
        go(dt);
        deep = Math.max(deep, intoFences(g.S.move, g.e.scale));
        expect(insidePen(g.S.move)).toBe(true);
      });
    }
    expect(g.S.move.mode).toBe('join');
    expect(deep).toBeLessThan(0.02);
    // Tu t'arrêtes là, contre la barrière : tu y restes, et il s'arrête avec toi.
    const { x, z } = g.player.position;
    g.player.speed = 0;
    g.play(5);
    expect(g.player.position).toMatchObject({ x, z });
    expect(g.S.move.follow.stops).toBeGreaterThan(0);
    expect(g.S.move.speed).toBe(0);
    expect(Math.hypot(g.S.move.x - x, g.S.move.z - z)).toBeLessThan(2.6);
    g.S.dispose();
  });

  it('une barrière juste derrière lui : il ne recule pas, et le jeu dit pourquoi', () => {
    const g = stage({ at: { x: 0, z: 6.4 } });
    g.S.hasTurned = true;
    Object.assign(g.S.move, { mode: 'near', x: 0, z: 8.1, heading: Math.PI, speed: 0 });
    say(g, 'back', 4);
    expect(g.S.move.z).toBeLessThan(8.5);
    expect(g.said.some((x) => typeof x === 'string' && /derrière/.test(x))).toBe(true);
    g.S.dispose();
  });
});

describe('au join-up, tu tournes d\'un coup', () => {
  /** De ses naseaux à toi (m) : à ta taille, de côté ; plus haut, jusqu'à ta tête. */
  const noseToYou = (g) => {
    const md = g.e.model;
    const v = md.head.localToWorld(new THREE.Vector3().copy(md.mouth));
    return Math.hypot(v.x - g.player.position.x, Math.max(0, v.y - 1.6), v.z - g.player.position.z);
  };

  it.each(['selle_francais', 'shetland', 'percheron'])('%s : il écarte la tête, ses naseaux ne passent jamais à travers toi', (breed) => {
    const g = stage({ breed });
    Object.assign(g.S, { isFree: true, hasTurned: true });
    // (à chaque image, l'animation du jeu remet son encolure en place ; ici, à la main)
    const rest = [g.e.model.neck, g.e.model.head].map((o) => [o, o.quaternion.clone()]);
    g.S.orders.give('join');
    let near = 9;
    let turnT = 0;
    let k = 0;
    g.play(60, (dt) => {
      turnT -= dt;
      if (turnT <= 0) {
        turnT = 2.4;
        g.player.heading += [1.9, 0, -1.7, 0, 1.2, 0, -2, 0][k % 8];
        g.player.speed = k++ % 2 ? 0 : 1.25;
      }
      g.walk(g.player.speed)(dt);
      near = Math.min(near, noseToYou(g));
      for (const [o, q] of rest) o.quaternion.copy(q);
    });
    expect(near).toBeGreaterThan(0.2);
    expect(g.S.move.follow.stops).toBeGreaterThan(5);
    g.S.dispose();
  });
});

describe('n\'importe quel ordre, n\'importe où', () => {
  const box = (x, z, hw, hd) => ({ x, z, hw, hd });
  const pen = (w, d) => [box(0, d, w, 0.1), box(0, -d, w, 0.1), box(w, 0, 0.1, d), box(-w, 0, 0.1, d)];
  const LANDS = { 'petit enclos': pen(4.5, 4.5), couloir: pen(20, 2.5), 'coin de bâtiment': [box(6, 6, 4, 3), box(-7, 2, 2, 6), box(0, -9, 12, 0.1)] };
  const ORDERS = ['faster', 'faster', 'slower', 'change', 'come', 'back', 'hips', 'free', 'join'];

  it('il ne traverse jamais rien, et il ne saute jamais d\'une place à l\'autre', () => {
    let seed = 1;
    const random = vi.spyOn(Math, 'random').mockImplementation(() => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648));
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    for (const [name, colliders] of Object.entries(LANDS)) {
      for (const [k, breed] of ['selle_francais', 'shetland', 'percheron', 'selle_francais'].entries()) {
        seed = 1000 + k * 77;
        const g = stage({ breed, colliders });
        let last = { x: g.S.move.x, z: g.S.move.z };
        let orderT = 0;
        let walkT = 0;
        let speed = 0;
        g.play(40, (dt) => {
          orderT -= dt;
          walkT -= dt;
          if (orderT <= 0) {
            orderT = 1 + Math.random() * 5;
            g.S.orders.give(pick(ORDERS));
          }
          if (walkT <= 0) {
            walkT = 1.5 + Math.random() * 6;
            speed = pick([0, 0, 1.2]);
            if (speed) g.player.heading = Math.random() * 6.28;
          }
          g.walk(speed)(dt);
          const { move } = g.S;
          expect(intoFences(move, g.e.scale, colliders), `${name}, ${breed}, ${move.mode}`).toBeLessThan(0.02);
          expect(Math.hypot(move.x - last.x, move.z - last.z), `${name}, ${breed}, ${move.mode}`).toBeLessThan(0.25);
          last = { x: move.x, z: move.z };
        });
        expect([last.x, last.z, g.S.move.heading, g.S.move.speed].every(Number.isFinite)).toBe(true);
        g.S.dispose();
      }
    }
    random.mockRestore();
  });
});

describe('au clavier', () => {
  it('un chiffre par allure, une lettre par ordre ; le bouton d\'action se tait pendant le travail', async () => {
    const { Groundwork } = await import('../src/game/Groundwork.js');
    const said = [];
    const G = { session: { isTurning: true, orders: { gait: 'walk' } }, order: (cmd) => said.push(cmd) };
    const press = (code, on = G) => Groundwork.prototype.onKey.call(on, code);
    expect(['KeyE', 'Enter', 'Digit2', 'KeyV', 'Digit1'].map((c) => press(c))).toEqual([true, true, true, true, true]);
    expect(said).toEqual(['faster', 'come']);
    expect(press('KeyJ')).toBe(false);
    expect(press('KeyE', { session: null })).toBe(false);
  });
});

describe('le matériel', () => {
  it('stick, longue longe, plots et barres : posés, tenus, puis tout est rendu', () => {
    const freed = new Set();
    const spy = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose').mockImplementation(function dispose() { freed.add(this.uuid); });
    const g = stage({ tools: ['workStick', 'lungeLine', 'groundCones', 'groundPoles'] });
    for (const id of ['walk', 'trot', 'change', 'halt', 'come', 'back', 'hips']) (g.a.groundwork ??= { stars: {} }).stars[id] = 3;
    g.S.lesson.next();
    expect(g.S.lesson.exercise.id).toBe('poles');
    g.play(0.2);
    say(g, 'faster', 8);
    const { props, stick } = g.S;
    expect(stick).toBeTruthy();
    expect(props.main.kind).toBe('poles');
    expect(props.cones).toBeTruthy();
    const own = [props.main.set.root, props.cones.set.root].flatMap((root) => {
      const list = [];
      root.traverse((o) => o.isMesh && list.push(o.geometry.uuid));
      return list;
    });
    g.S.dispose();
    expect(g.scene.children.length).toBe(g.before);
    for (const id of own) expect(freed.has(id)).toBe(true);
    expect(g.e.scripted).toBe(false);
    spy.mockRestore();
  });

  it('sans rien acheter, ça marche aussi : avec sa cordelette, avec le caveçon, et pour un poney comme pour un cheval de trait', () => {
    for (const [breed, gear] of [
      ['shetland', { neckRope: { item: 'neckRope', color: 'brown' } }],
      ['percheron', { halter: { item: 'cavesson', color: 'brown' } }],
    ]) {
      const g = stage({ breed, gear });
      g.play(0.2);
      say(g, 'faster', 14);
      expect(g.S.move.mode, breed).toBe('circle');
      expect(Number.isFinite(g.S.body.ring.x), breed).toBe(true);
      say(g, 'come', 14);
      expect(g.S.move.mode, breed).toBe('near');
      const gap = Math.hypot(g.S.move.x - g.player.position.x, g.S.move.z - g.player.position.z);
      expect(gap, breed).toBeGreaterThan(0.7);
      expect(gap, breed).toBeLessThan(2.8);
      g.S.dispose();
    }
  });
});
