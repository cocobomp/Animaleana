import { describe, it, expect } from 'vitest';
import {
  LEAD, canLeadInHand, leadSlot, slotPoint, leadSpeed, leadCap, ropePoints, isLedInHand, leadAim, pullIn,
} from '../src/sim/leading.js';

const horse = (gear = {}) => ({ species: 'horse', name: 'Tempête', sex: 'f', gear, bond: 0 });
const HALTER = { halter: { item: 'halter', color: 'red' } };

describe('mener un cheval au licol', () => {
  it('il faut un licol (ou un filet) pour le mener en main', () => {
    expect(canLeadInHand(horse(), { led: 0 })).toEqual({ ok: false, reason: 'needHalter' });
    expect(canLeadInHand(horse(HALTER), { led: 0 }).ok).toBe(true);
    expect(canLeadInHand(horse({ bridle: { item: 'bridle' } }), { led: 0 }).ok).toBe(true);
    expect(canLeadInHand({ species: 'dog', gear: {} }, { led: 0 })).toEqual({ ok: false, reason: 'notHorse' });
  });

  it('à pied on mène un cheval, à cheval on peut en mener deux de plus', () => {
    expect(canLeadInHand(horse(HALTER), { led: LEAD.maxOnFoot })).toEqual({ ok: false, reason: 'tooMany' });
    expect(canLeadInHand(horse(HALTER), { led: 1, mounted: true }).ok).toBe(true);
    expect(canLeadInHand(horse(HALTER), { led: LEAD.maxMounted, mounted: true })).toEqual({ ok: false, reason: 'tooManyMounted' });
  });

  it('un cheval qui suit avec son licol est mené en main (la corde se voit) ; sans licol, il suit en liberté', () => {
    expect(isLedInHand({ ...horse(HALTER), following: true })).toBe(true);
    expect(isLedInHand({ ...horse(), following: true })).toBe(false);
    expect(isLedInHand({ ...horse(HALTER), following: false })).toBe(false);
  });

  it('à pied, le cheval marche à droite de l\'enfant, l\'épaule à sa hauteur', () => {
    const s = leadSlot(0, { mounted: false });
    expect(s.side).toBe(1);
    // face à +z (cap 0), la droite de l'enfant est vers -x
    const p = slotPoint({ x: 0, z: 0, heading: 0 }, s, { halfWidth: 0.35, halfLength: 1.1 });
    expect(p.x).toBeLessThan(-0.6);
    expect(p.z).toBeLessThan(0); // le centre du cheval est un peu derrière son épaule
    expect(p.z).toBeGreaterThan(-1.1);
  });

  it('à cheval, le premier mené va à droite, le deuxième à gauche, un peu en arrière', () => {
    const a = leadSlot(0, { mounted: true });
    const b = leadSlot(1, { mounted: true });
    expect(a.side).toBe(1);
    expect(b.side).toBe(-1);
    const size = { halfWidth: 0.35, halfLength: 1.1 };
    const pa = slotPoint({ x: 0, z: 0, heading: Math.PI / 2 }, a, size); // face à +x : sa droite est vers +z
    expect(pa.z).toBeGreaterThan(1);
    const pb = slotPoint({ x: 0, z: 0, heading: Math.PI / 2 }, b, size);
    expect(pb.z).toBeLessThan(-1);
    expect(pa.x).toBeLessThan(0);
  });

  it('il s\'arrête quand on s\'arrête, et suit à notre allure', () => {
    expect(leadSpeed(0, 0.1, 5)).toBe(0);
    expect(leadSpeed(1.6, 0, 5)).toBeCloseTo(1.6);
    // en retard : il rattrape (un peu plus vite), sans dépasser son galop
    expect(leadSpeed(1.6, 2, 5)).toBeGreaterThan(1.6);
    expect(leadSpeed(4.5, 10, 5)).toBe(5);
    // on vient de s'arrêter mais il est encore à 1 m de sa place : il fait ses derniers pas
    expect(leadSpeed(0, 1, 5)).toBeGreaterThan(0);
    expect(leadSpeed(0, 1, 5)).toBeLessThan(1.5);
  });

  it('à pied avec un cheval en main, l\'enfant marche au pas du cheval, et trotte à côté de lui en courant', () => {
    expect(leadCap(false)).toBe(LEAD.walkCap);
    expect(leadCap(true)).toBe(LEAD.trotCap);
    expect(LEAD.walkCap).toBeLessThan(LEAD.trotCap);
    // un poney a de petites foulées : on ralentit pour lui, sans descendre sous un pas d'enfant
    expect(leadCap(false, 0.8)).toBeLessThan(LEAD.walkCap);
    expect(leadCap(false, 0.3)).toBe(LEAD.minCap);
  });
});

describe('la longe qui pend entre la main et le licol', () => {
  const hand = { x: 0, y: 1, z: 0 };
  it('relie la main au licol, en pendant au milieu', () => {
    const pts = ropePoints(hand, { x: 1, y: 1, z: 0 }, 2, 9);
    expect(pts).toHaveLength(9);
    expect(pts[0]).toEqual(hand);
    expect(pts[8]).toMatchObject({ x: 1, y: 1, z: 0 });
    expect(pts[4].y).toBeLessThan(0.75); // corde lâche : elle pend
  });

  it('tendue quand le cheval est au bout de la longe, sans passer sous le sol', () => {
    const tight = ropePoints(hand, { x: 2.5, y: 1, z: 0 }, 2, 9);
    expect(tight[4].y).toBeCloseTo(1, 1);
    const long = ropePoints({ x: 0, y: 0.3, z: 0 }, { x: 0.2, y: 0.3, z: 0 }, 3, 9);
    for (const p of long) expect(p.y).toBeGreaterThanOrEqual(LEAD.ropeFloor);
  });
});

describe('le cheval mené garde sa place', () => {
  const fwd = { x: 0, z: 1 };
  it('en retard, il vise sa place et accélère', () => {
    const a = leadAim({ x: 0, z: -2 }, { x: 0, z: 0 }, fwd, 1.6, 5);
    expect(a).toMatchObject({ x: 0, z: 0 });
    expect(a.speed).toBeGreaterThan(1.6);
  });
  it('en avance, il ralentit sans faire demi-tour', () => {
    const a = leadAim({ x: 0, z: 1 }, { x: 0.3, z: 0 }, fwd, 1.6, 5);
    expect(a.z).toBeGreaterThan(1); // il vise devant lui
    expect(a.x).toBeCloseTo(0.3); // en glissant vers sa place
    expect(a.speed).toBeLessThan(1.6);
  });
});

describe('la longe ne s\'étire pas', () => {
  it('un cheval trop loin de sa place y est ramené au bout de la longe', () => {
    const p = pullIn({ x: 10, z: 0 }, { x: 0, z: 0 });
    expect(p.x).toBeCloseTo(LEAD.maxGap);
    expect(pullIn({ x: 1, z: 1 }, { x: 0, z: 0 })).toEqual({ x: 1, z: 1 });
    expect(pullIn({ x: 10, z: 0 }, { x: 0, z: 0 }, { maxStep: 0.2 }).x).toBeCloseTo(9.8); // (petit à petit, pas d'un bond)
  });
});

describe('anciennes parties', async () => {
  const { migrate, createProfile } = await import('../src/sim/profile.js');
  const { createAnimal } = await import('../src/sim/animal.js');
  it('un poney miniature qui avait une selle la rend à la sellerie ; à pied, un seul cheval reste en main', () => {
    const p = createProfile('Léa', 'sandbox');
    const mk = (breed, name) => ({ ...createAnimal({ species: 'horse', breed, ageDays: 72, name, rng: () => 0.4 }), gear: { ...HALTER }, following: true });
    const fala = mk('falabella', 'Pip');
    fala.gear.saddle = { item: 'saddlePony', color: 'brown', size: 'pony' };
    p.animals.push(fala, mk('selle_francais', 'A'), mk('haflinger', 'B'));
    const out = migrate(JSON.parse(JSON.stringify(p)));
    const by = (n) => out.animals.find((a) => a.name === n);
    expect(by('Pip').gear.saddle).toBeUndefined();
    expect(by('Pip').lastSaddle.item).toBe('saddlePony');
    expect(out.animals.filter(isLedInHand)).toHaveLength(LEAD.maxOnFoot);
  });
});
