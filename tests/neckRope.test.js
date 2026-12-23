// Cordelette (avis d'une joueuse, 2026-12-23) : dans la sellerie, en brun, brun et blanc, vert et bleu ; on guide le
// cheval avec elle, sans filet, en selle et à pied.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildGear, removeGear } from '../src/game/gearModels.js';
import { HeldRope } from '../src/game/models/heldRope.js';
import { buildRealHorseModel } from '../src/game/models/horseReal.js';
import { ROPE_R, ropePoint } from '../src/game/models/neckRope.js';
import { ropeMat } from '../src/game/models/tackModels.js';
import { createAnimal } from '../src/sim/animal.js';
import { tackReady } from '../src/sim/competitions.js';
import {
  COLORS, GEAR, SECOND_COLORS, TACK_CATEGORIES, buyGear, canLead, equip, freeStock, rideGear, tackUpForRide, tooYoungForTack, unequip,
} from '../src/sim/gear.js';
import { canLeadInHand, isLedInHand, leadHold } from '../src/sim/leading.js';
import { createProfile } from '../src/sim/profile.js';
import { SPECIES } from '../src/sim/species.js';
import { DAYS_PER_YEAR } from '../src/sim/time.js';
import { TACK_EN, TACK_FR } from '../src/ui/tackTexts.js';
import { loadRealHorseGltf } from './fixtures/realHorseGltf.js';

const ADULT_DAYS = (SPECIES.horse.rideYears + 3) * DAYS_PER_YEAR;
const horse = (breed = 'selle_francais', ageDays = ADULT_DAYS) => createAnimal({ species: 'horse', breed, colorIndex: 0, ageDays, seed: 11 });

/** Une partie avec un cheval, un filet et un licol rangés, et une cordelette achetée. */
function withRope() {
  const p = createProfile({ name: 'Léa' });
  const a = horse();
  p.animals = [a];
  buyGear(p, 'neckRope');
  return { p, a };
}

describe('la cordelette à la sellerie', () => {
  it('au rayon des licols, en quatre couleurs nommées en français et en anglais', () => {
    expect(GEAR.neckRope.colors).toEqual(['brown', 'brownWhite', 'green', 'blue']);
    expect(SECOND_COLORS.brownWhite).toBeTypeOf('number');
    expect(TACK_CATEGORIES.find((c) => c.id === 'halter').items).toContain('neckRope');
    for (const c of GEAR.neckRope.colors) {
      expect(COLORS[c]).toBeTypeOf('number');
      expect(TACK_FR[`col_${c}`]).toBeTruthy();
      expect(TACK_EN[`col_${c}`]).toBeTruthy();
    }
  });

  it('elle va à tous les chevaux (une seule taille), pas à un poulain trop jeune pour être monté', () => {
    const { p } = withRope();
    for (const breed of ['shetland', 'percheron']) expect(equip(p, horse(breed), 'neckRope', 'blue')).toMatchObject({ ok: true, item: 'neckRope' });
    expect(tooYoungForTack('neckRope', horse('selle_francais', DAYS_PER_YEAR))).toBe(true);
    expect(tooYoungForTack('neckRope', horse())).toBe(false);
  });
});

describe('monter avec la cordelette', () => {
  it('elle suffit pour monter, et on ne lui met pas de filet d\'office', () => {
    const { p, a } = withRope();
    expect(rideGear(a).ok).toBe(false);
    equip(p, a, 'neckRope', 'green');
    expect(rideGear(a)).toEqual({ ok: true, bareback: true });
    const bridles = freeStock(p, 'bridle', 'horse');
    expect(bridles).toBeGreaterThan(0);
    expect(tackUpForRide(p, a)).toEqual({ ok: true, item: null });
    expect(a.gear.bridle).toBeUndefined();
    unequip(a, 'neckRope');
    expect(tackUpForRide(p, a).item).toBe('bridle');
  });

  it('en concours, il faut toujours un filet', () => {
    const { p, a } = withRope();
    equip(p, a, 'neckRope', 'green');
    expect(tackReady(a, 'dressage')).toBe('needBridle');
  });
});

describe('mener à la cordelette, à pied', () => {
  it('elle suffit pour le tenir en main ; pour un voyage ou un concours, il faut un licol', () => {
    const { p, a } = withRope();
    expect(canLead(a).ok).toBe(false);
    equip(p, a, 'neckRope', 'brown');
    expect(leadHold(a)).toBe('neckRope');
    expect(canLead(a)).toEqual({ ok: true });
    expect(canLead(a, { strict: true }).ok).toBe(false);
    expect(canLeadInHand(a)).toEqual({ ok: true });
    a.following = true;
    expect(isLedInHand(a)).toBe(true);
  });

  it('avec son licol en plus, la longe est au licol', () => {
    const { p, a } = withRope();
    buyGear(p, 'halter');
    equip(p, a, 'neckRope', 'brown');
    equip(p, a, 'halter', 'red');
    expect(leadHold(a)).toBe('halter');
  });
});

describe('la cordelette sur le cheval', () => {
  let gltf;
  beforeAll(async () => {
    gltf = await loadRealHorseGltf();
  }, 60000);

  const dressed = (breed, gear = {}) => {
    const a = horse(breed);
    const model = buildRealHorseModel(a.look, a.breed, gltf);
    return { model, group: buildGear(model, a.look, { neckRope: { item: 'neckRope', color: 'blue' }, ...gear }) };
  };

  /** Rayon de la robe dans le plan de la boucle, vu du milieu de l'encolure, vers p (0 : pas de peau de ce côté). */
  function skinToward(coat, center, p) {
    const ray = new THREE.Raycaster(center, p.clone().sub(center).normalize(), 0, 1);
    const plain = new THREE.Mesh(coat.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    return ray.intersectObject(plain).reduce((d, h) => Math.max(d, h.distance), 0);
  }

  it('autour de l\'encolure de chaque gabarit : hors de la peau, tout près sur les côtés et le dessus', () => {
    for (const breed of ['selle_francais', 'percheron', 'shetland', 'arabe', 'frison']) {
      const { model, group } = dressed(breed);
      const { mesh, ends, knot } = group.userData.neckRope;
      expect(mesh.isSkinnedMesh, breed).toBe(true);
      const pos = mesh.geometry.attributes.position;
      expect([...pos.array].every(Number.isFinite), breed).toBe(true);
      // (les anneaux de la boucle : 72, de 9 sommets chacun ; le milieu d'un anneau est la moyenne de ses 8 premiers)
      const middles = Array.from({ length: 72 }, (_, i) => {
        const m = new THREE.Vector3();
        for (let j = 0; j < 8; j++) m.add(new THREE.Vector3().fromBufferAttribute(pos, i * 9 + j));
        return m.divideScalar(8);
      });
      const center = new THREE.Box3().setFromPoints(middles).getCenter(new THREE.Vector3());
      const top = middles.reduce((a, b) => (b.y > a.y ? b : a));
      for (const m of middles) {
        const gap = m.distanceTo(center) - skinToward(model.coatMesh, center, m);
        expect(gap, `${breed} : dans la peau`).toBeGreaterThan(ROPE_R * 0.9);
        if (m.y > center.y) expect(gap, `${breed} : flotte`).toBeLessThan(0.05);
      }
      expect(top.z, `${breed} : devant le garrot`).toBeGreaterThan(model.dims.zGirth);
      expect(ends[0].last.point.x * ends[1].last.point.x, 'un bout de chaque côté').toBeLessThan(0);
      const at = ropePoint(mesh, knot, new THREE.Vector3());
      expect(at.y, `${breed} : le nœud est en bas`).toBeLessThan(center.y);
      removeGear(group);
      expect(mesh.parent).toBeNull();
    }
  }, 60000);

  it('en selle, le dessus de la boucle passe par les deux mains ; descendu, elle revient entière', () => {
    const { model, group } = dressed('selle_francais');
    model.root.updateMatrixWorld(true);
    const rope = group.userData.neckRope;
    const whole = rope.mesh.geometry.index.count;
    expect(rope.low).toBeLessThan(whole);
    const hands = [0.1, -0.1].map((x) => {
      const h = new THREE.Object3D();
      h.position.set(x, 1.8, 0.35);
      h.updateMatrixWorld(true);
      return h;
    });
    const held = new HeldRope(new THREE.Scene());
    held.hold(rope, hands);
    expect(held.visible).toBe(true);
    expect(rope.mesh.geometry.drawRange.count).toBe(rope.low);
    const pos = held.mesh.geometry.attributes.position;
    for (const h of hands) {
      let near = Infinity;
      for (let i = 0; i < pos.count; i++) near = Math.min(near, h.position.distanceTo(new THREE.Vector3().fromBufferAttribute(pos, i)));
      expect(near, 'la corde passe dans la main').toBeLessThan(0.03);
    }
    held.release();
    expect(held.visible).toBe(false);
    expect(rope.mesh.geometry.drawRange.count).toBe(Infinity);
  }, 60000);

  it('la brune et blanche a sa matière à elle', () => {
    expect(ropeMat('brownWhite')).not.toBe(ropeMat('brown'));
    expect(ropeMat('brownWhite')).toBe(ropeMat('brownWhite'));
  });

  it('avec un filet, les rênes restent au filet et la corde autour de l\'encolure', () => {
    const { group } = dressed('selle_francais', { bridle: { item: 'bridle', color: 'brown' } });
    expect(group.userData.reins).toBeTruthy();
    expect(group.userData.neckRope).toBeTruthy();
  }, 60000);
});
