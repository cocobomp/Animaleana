// Une séance de travail à pied jouée du début à la fin, sans écran (vrai cheval, vrai personnage, vraies collisions) : les
// ordres, la longe entre ta main et sa tête, les barrières qu'il ne traverse jamais, le matériel, et rien ne reste après.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import { insidePen, intoFences, loadGroundwork, stage } from './fixtures/groundworkStage.js';

vi.setConfig({ testTimeout: 60000, hookTimeout: 120000 });

beforeAll(async () => {
  await loadGroundwork();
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
