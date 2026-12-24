// Ombres au sol des animaux et des personnages sur téléphone : leurs propres volumes, couchés à l'opposé du soleil.
import { beforeAll, describe, it, expect } from 'vitest';
import * as THREE from 'three';

import { CastBlobs, castArea, sunFrame } from '../src/game/castBlobs.js';
import { contactArea } from '../src/game/castContact.js';
import { castLight } from '../src/game/castLight.js';
import { MAX_PARTS, PART_SIZE, plainParts, readParts, shadowSkeleton } from '../src/game/castParts.js';
import { castMaterial } from '../src/game/castShade.js';
import { contactShadows } from '../src/game/contactShadows.js';
import { gfx } from '../src/game/gfx.js';
import { SAND_OFFSET } from '../src/game/models/buildings.js';
import { contactShadow as petContact } from '../src/game/models/petReal.js';
import { contactShadow as sheepContact } from '../src/game/models/sheepReal.js';
import { unrollLoops } from '../src/game/shaderLoops.js';
import { fakeDocument } from './fixtures/careCtx.js';

const HORSE = { heading: 0, len: 1.8, height: 1.3, thick: 0.6 };
const NOON = { x: 0.3, y: 0.95, z: 0 };
const EVENING = { x: 0.95, y: 0.3, z: 0 };

const areaOf = (body, sun) => {
  const parts = new Float32Array(MAX_PARTS * PART_SIZE);
  const { left, right, from, to } = castArea(parts, plainParts(body, parts), sunFrame(sun));
  return { width: right - left, length: to - from, from, to };
};

/** Un chat fait de ses seuls os, posé en (x, z) : un tronc d'un mètre pour la mesure. */
function boneCat(x = 0, z = 0) {
  const root = new THREE.Group();
  const bone = (name, ...at) => {
    const b = Object.assign(new THREE.Bone(), { name });
    b.position.set(...at);
    root.add(b);
    return b;
  };
  bone('pelvis', 0, 0.3, -0.155);
  bone('neck1', 0, 0.3, 0.155);
  bone('humerusL', 0.05, 0.25, 0.1);
  bone('toesL', 0.05, 0.02, 0.1);
  root.position.set(x, 0, z);
  root.updateMatrixWorld(true);
  return root;
}

describe("la place de l'ombre", () => {
  it("elle est bien plus longue quand le soleil est bas, et part à l'opposé de lui", () => {
    const [noon, evening] = [areaOf(HORSE, NOON), areaOf(HORSE, EVENING)];
    expect(evening.length).toBeGreaterThan(noon.length * 1.8);
    expect(evening.to).toBeGreaterThan(-evening.from * 3);
    expect(sunFrame(EVENING).down.x).toBeCloseTo(-1);
  });

  it("elle est large quand le soleil voit l'animal de côté, étroite quand il le voit de face", () => {
    const side = areaOf(HORSE, EVENING).width;
    const front = areaOf(HORSE, { x: 0, y: 0.3, z: 0.95 }).width;
    expect(side).toBeGreaterThan(HORSE.len * 0.8);
    expect(front).toBeLessThan(HORSE.len * 0.6);
  });

  it('un soleil au ras du sol ne l’étire pas à l’infini', () => {
    const low = areaOf(HORSE, { x: 0.999, y: 0.02, z: 0 });
    expect(low.length).toBeLessThan(HORSE.height * 6);
  });
});

describe('la lumière qui fait l’ombre', () => {
  const moonDir = new THREE.Vector3(0, 0.4, 0.9);
  const lightAt = (y, clear = 1) => castLight({ sunDir: new THREE.Vector3(Math.sqrt(1 - y * y), y, 0), moonDir, sun: { shadow: { intensity: clear } } });

  it('le soleil de jour, la lune plus pâle la nuit, et presque rien sous les nuages', () => {
    expect(lightAt(0.8)).toMatchObject({ share: 0.62, night: 0 });
    expect(lightAt(-0.6)).toMatchObject({ from: moonDir, night: 1 });
    expect(lightAt(-0.6).share).toBeLessThan(lightAt(0.8).share);
    expect(lightAt(0.8, 0.07).share).toBeLessThan(0.05);
  });

  it('du soleil à la lune, elle s’éteint puis renaît sans à-coup', () => {
    expect(lightAt(0.001).share).toBe(0);
    expect(lightAt(0).share).toBe(0);
    for (const what of ['share', 'night']) {
      for (let y = 0.2; y > -0.2; y -= 0.002) expect(Math.abs(lightAt(y)[what] - lightAt(y - 0.002)[what]), `${what} ${y}`).toBeLessThan(0.03);
    }
  });

  it('dans une pièce, la lampe', () => {
    const lamp = new THREE.Vector3(0, 1, 0);
    expect(castLight({ sunDir: NOON, sun: { shadow: { intensity: 0.62 } } }, lamp)).toMatchObject({ from: lamp, night: 0 });
  });
});

describe('le contact avec le sol', () => {
  const contactOf = (body, sun = EVENING) => {
    const parts = new Float32Array(MAX_PARTS * PART_SIZE);
    return contactArea(parts, plainParts(body, parts), sunFrame(sun));
  };

  it('le sol s’assombrit tout autour des pieds, à quelques dizaines de centimètres', () => {
    const { left, right, from, to } = contactOf(HORSE);
    expect(right - left).toBeGreaterThan(HORSE.len * 0.8);
    for (const beyond of [-from - HORSE.thick / 2, to - HORSE.thick / 2]) {
      expect(beyond).toBeGreaterThan(0.1);
      expect(beyond).toBeLessThan(1.3);
    }
  });

  it('le soir, il reste au pied de la bête quand l’ombre s’allonge ; un petit en a un petit', () => {
    expect(contactOf(HORSE).to).toBeLessThan(areaOf(HORSE, EVENING).to / 2);
    const kitten = contactOf({ heading: 0, len: 0.3, height: 0.2, thick: 0.08 });
    expect(kitten.right - kitten.left).toBeLessThan(0.7);
  });

  it('un corps haut dans les airs n’en a pas', () => {
    const parts = new Float32Array(MAX_PARTS * PART_SIZE);
    const count = plainParts({ heading: 0, len: 0.3, height: 0.2, thick: 0.08 }, parts);
    for (let i = 0; i < count; i++) for (const y of [1, 4]) parts[i * PART_SIZE + y] += 2;
    const { left, right } = contactArea(parts, count, sunFrame(NOON));
    expect(left).toBeGreaterThan(right);
  });
});

describe('les volumes du corps', () => {
  it("ils suivent les os, à la taille de l'animal, comptés depuis ses pieds", () => {
    const root = boneCat(12, -7);
    const skeleton = shadowSkeleton('cat', root);
    expect(skeleton.scale).toBeCloseTo(2);
    const parts = new Float32Array(MAX_PARTS * PART_SIZE);
    expect(readParts(skeleton, root, parts)).toBe(2);
    const [trunk, foreleg] = [parts.slice(0, PART_SIZE), parts.slice(PART_SIZE, 2 * PART_SIZE)];
    expect(trunk[2]).toBeCloseTo(-0.155);
    expect(trunk[5]).toBeCloseTo(0.155);
    expect(foreleg[4]).toBeGreaterThanOrEqual(0);
    expect(foreleg[6]).toBeGreaterThan(foreleg[7]);
  });

  it("un animal qui vient d'arriver, pas encore dessiné, a déjà la bonne taille d'ombre", () => {
    const parts = new Float32Array(MAX_PARTS * PART_SIZE);
    const trunkOf = (cat) => {
      readParts(shadowSkeleton('cat', cat), cat, parts);
      return parts[6];
    };
    const full = trunkOf(boneCat());
    const root = new THREE.Group();
    const body = boneCat();
    body.scale.setScalar(0.01);
    body.children.forEach((bone) => bone.matrixWorld.makeScale(100, 100, 100).setPosition(bone.position.clone().multiplyScalar(100)));
    root.add(body);
    expect(trunkOf(root)).toBeCloseTo(full * 0.01, 6);
  });

  it('ils bougent avec le corps', () => {
    const root = boneCat();
    const skeleton = shadowSkeleton('cat', root);
    const parts = new Float32Array(MAX_PARTS * PART_SIZE);
    readParts(skeleton, root, parts);
    const before = parts[PART_SIZE + 5];
    root.getObjectByName('toesL').position.z = 0.4;
    root.updateMatrixWorld(true);
    readParts(skeleton, root, parts);
    expect(parts[PART_SIZE + 5]).toBeGreaterThan(before + 0.2);
  });

  it('un petit mis à sa taille après coup a une petite ombre, qui grandit avec lui', () => {
    const root = boneCat();
    const skeleton = shadowSkeleton('cat', root);
    const parts = new Float32Array(MAX_PARTS * PART_SIZE);
    const trunkAt = (size) => {
      root.scale.setScalar(size);
      root.updateMatrixWorld(true);
      readParts(skeleton, root, parts);
      return parts[6];
    };
    const adult = trunkAt(1);
    expect(trunkAt(0.3)).toBeCloseTo(adult * 0.3, 5);
    expect(trunkAt(0.6)).toBeCloseTo(adult * 0.6, 5);
  });

  it('un modèle sans os connus reçoit un corps simple, une espèce inconnue aussi', () => {
    expect(shadowSkeleton('cat', new THREE.Group())).toBeNull();
    expect(shadowSkeleton('chicken', boneCat())).toBeNull();
    const parts = new Float32Array(MAX_PARTS * PART_SIZE);
    const count = plainParts(HORSE, parts);
    expect(count).toBeLessThanOrEqual(MAX_PARTS);
    expect(Math.max(...parts.filter((_, i) => i % PART_SIZE === 4))).toBeCloseTo(HORSE.height);
  });
});

describe('qui fait de l’ombre', () => {
  const walker = () => Object.assign(new THREE.Group(), { heading: 0 });
  const gameWith = (children, player = { root: walker(), position: new THREE.Vector3() }) => (
    { entities: new Map(), helpers: new Map(), player, scene: { children } });

  it('le joueur et les visiteurs présents, tournés comme eux', () => {
    const visitor = new THREE.Group();
    visitor.userData.visitor = {};
    visitor.rotation.y = 1.2;
    const gone = new THREE.Group();
    gone.userData.visitor = {};
    gone.visible = false;
    const bodies = CastBlobs.prototype.bodies.call({}, gameWith([visitor, gone, new THREE.Group()]));
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toMatchObject({ position: visitor.position, heading: 1.2 });
  });

  it("en selle, l'ombre du cavalier part des pieds du cheval", () => {
    const mount = { root: walker(), position: new THREE.Vector3(3, 0, 4) };
    const [rider] = CastBlobs.prototype.bodies.call({}, gameWith([], { root: walker(), position: new THREE.Vector3(3, 1.4, 4), mount }));
    expect(rider.anchor).toBe(mount.root);
    expect(rider.position).toBe(mount.position);
  });
});

describe("l'ombre posée sur le sol", () => {
  beforeAll(() => fakeDocument());
  const SOLE = 0.015; // (m : plus haut, elle passe devant les pattes et les teinte d'une bande grise)
  const slope = (x, z) => 0.3 * x - 0.12 * z;
  const heightsOver = (mesh, heightAt) => {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(0, matrix);
    const corners = mesh.geometry.getAttribute('position');
    return Array.from({ length: corners.count }, (_, i) => {
      const corner = new THREE.Vector3().fromBufferAttribute(corners, i).applyMatrix4(matrix);
      return corner.y - heightAt(corner.x, corner.z);
    });
  };

  it('ses quatre coins suivent la pente, au ras du sol', () => {
    const world = { heightAt: slope, sunDir: new THREE.Vector3(0.6, 0.5, 0.62), sun: { shadow: { intensity: 1 } } };
    const blobs = new CastBlobs({ add: () => {} }, world);
    const root = Object.assign(new THREE.Group(), { heading: 0.4 });
    root.position.set(5, slope(5, 9), 9);
    blobs.update({ entities: new Map(), helpers: new Map(), player: { root, position: root.position, heading: 0.4 }, scene: { children: [] } });
    expect(blobs.mesh.count).toBe(1);
    for (const height of heightsOver(blobs.mesh, slope)) {
      expect(height).toBeGreaterThan(0);
      expect(height).toBeLessThan(SOLE);
    }
  });

  it("au pied d'un arbre, elle reste sous les pattes d'une bête qui passe", () => {
    const mesh = contactShadows([{ x: 3, z: -2, radius: 1.7 }], () => 0);
    expect(Math.max(...heightsOver(mesh, () => 0))).toBeLessThan(SOLE);
  });

  it("le sable, avancé vers l'œil, ne coupe pas la tache sous une bête ou un personnage", () => {
    for (const { material, position } of [petContact(0.1, 0.4), sheepContact(0.2, 1)]) {
      expect(material.polygonOffset).toBe(true);
      expect(material.polygonOffsetFactor).toBeLessThan(SAND_OFFSET.polygonOffsetFactor);
      expect(material.polygonOffsetUnits).toBeLessThan(SAND_OFFSET.polygonOffsetUnits);
      expect(position.y).toBeLessThan(SOLE);
    }
  });
});

describe('de jour comme de nuit', () => {
  beforeAll(() => fakeDocument());
  const disc = () => petContact(0.1, 0.4);
  /** La joueuse et une bête à away mètres d'elle, chacune avec son disque flou. */
  const scene = ({ sunY = 0.8, clear = 1, away = 5, species = 'cat' } = {}) => {
    const world = {
      heightAt: () => 0, sunDir: new THREE.Vector3(Math.sqrt(1 - sunY * sunY), sunY, 0), moonDir: new THREE.Vector3(0.6, 0.5, 0.62),
      sun: { shadow: { intensity: clear } },
    };
    const root = new THREE.Group();
    const avatar = { root: new THREE.Group() };
    const own = disc();
    root.add(avatar.root, own);
    const pet = { root: new THREE.Group(), position: new THREE.Vector3(away, 0, 0), heading: 0, scale: 1, data: { species, look: { bodyLen: 0.5 } } };
    pet.model = { root: new THREE.Group() };
    pet.model.root.add(disc());
    pet.root.add(pet.model.root);
    const game = { entities: new Map([[1, pet]]), helpers: new Map(), player: { root, avatar, position: root.position, heading: 0 }, scene: { children: [] } };
    return { blobs: new CastBlobs({ add: () => {} }, world), game, own, pet, petDisc: pet.model.root.children[0] };
  };
  const shares = (blobs, i) => [blobs.each.castShare.getX(i), blobs.each.castShare.getY(i)];

  it('la nuit et sous la pluie aussi, chaque corps proche assombrit le sol', () => {
    for (const light of [{ sunY: -0.5 }, { clear: 0.02 }, { sunY: 0.01 }]) {
      const { blobs, game } = scene(light);
      blobs.update(game);
      expect(blobs.mesh.visible).toBe(true);
      expect(blobs.mesh.count).toBe(2);
      expect(shares(blobs, 0)[1]).toBe(1);
    }
  });

  it('au loin : le contact s’efface, puis l’ombre de la lune, puis celle du soleil', () => {
    const farShares = (o) => {
      const { blobs, game } = scene(o);
      blobs.update(game);
      return blobs.mesh.count > 1 ? shares(blobs, 0) : null; // (les bêtes d'abord, puis la joueuse)
    };
    expect(farShares({ away: 17 })[1]).toBeCloseTo(0.5);
    expect(farShares({ away: 25 })).toEqual([1, 0]);
    expect(farShares({ away: 33 })).toBeNull();
    expect(farShares({ away: 12, sunY: -0.5 })[0]).toBeCloseTo(0.5);
    expect(farShares({ away: 25, sunY: -0.5 })).toBeNull();
  });

  it('le contact remplace les disques flous, qui reviennent quand l’appareil peine, au loin et quand tout s’arrête', () => {
    const { blobs, game, own, pet, petDisc } = scene();
    const [before, petBefore] = [own.material.opacity, petDisc.material.opacity];
    blobs.update(game);
    for (const { material } of [own, petDisc]) expect(material.visible).toBe(false);
    gfx.fine.value = 0.5;
    blobs.update(game);
    expect(own.material.opacity).toBeCloseTo(before / 2);
    own.material.opacity = before * 0.8; // (un saut : son modèle l'éclaircit)
    blobs.update(game);
    expect(own.material.opacity).toBeCloseTo(before * 0.4);
    gfx.fine.value = 1;
    pet.position.x = 40;
    blobs.update(game);
    expect(petDisc.material).toMatchObject({ visible: true, opacity: petBefore });
    blobs.dispose();
    expect(own.material).toMatchObject({ visible: true, opacity: before * 0.8 });
  });

  it('dans un nid ou sur une table, plus haut que le sol, le disque reste', () => {
    const { blobs, game, pet, petDisc } = scene();
    pet.position.y = 0.12;
    blobs.update(game);
    expect(petDisc.material.visible).toBe(true);
    expect(shares(blobs, 0)[1]).toBe(0);
  });

  it('le cheval garde le sien, avec l’ombre de ses sabots', () => {
    const { blobs, game, petDisc } = scene({ species: 'horse' });
    petDisc.name = 'soleShadows';
    blobs.update(game);
    expect(petDisc.material.visible).toBe(true);
  });

  it('sur un téléphone qui peine, ni contact, ni ombre de nuage : rien n’est dessiné', () => {
    gfx.fine.value = 0;
    const { blobs, game, own } = scene({ clear: 0.02 });
    blobs.update(game);
    gfx.fine.value = 1;
    expect(blobs.mesh.visible).toBe(false);
    expect(own.material.visible).toBe(true);
  });
});

describe('un personnage refait', () => {
  it("l'ombre suit le personnage du moment : celui d'avant la bombe ne laisse pas la sienne plantée au sol", () => {
    const [before, after] = [new THREE.Group(), new THREE.Group()];
    const player = { root: new THREE.Group(), position: new THREE.Vector3(), heading: 0, avatar: { root: before } };
    const game = { entities: new Map(), helpers: new Map(), scene: new THREE.Scene(), player };
    expect(CastBlobs.prototype.bodies.call({}, game)[0].root).toBe(before);
    player.avatar = { root: after };
    expect(CastBlobs.prototype.bodies.call({}, game)[0].root).toBe(after);
  });
});

describe("la matière de l'ombre", () => {
  const compiled = () => {
    const material = castMaterial({ castData: { value: null }, sunFrame: { value: new THREE.Matrix3() }, upInSun: { value: null }, sunShare: { value: 0 } });
    const { vertexShader, fragmentShader } = THREE.ShaderLib.shadow;
    const shader = { uniforms: {}, vertexShader, fragmentShader };
    material.onBeforeCompile(shader);
    return shader;
  };

  it("elle compte les volumes devant le soleil et s'efface dans l'ombre d'un bâtiment, où reste le contact", () => {
    const shader = compiled();
    expect(shader.vertexShader).toContain('vCast = gl_InstanceID;');
    expect(shader.fragmentShader).toContain('vec2( sunShare * inSun, 1.0 - sunShare )');
    expect(shader.fragmentShader).toContain('directionalLightShadows[ 0 ].shadowIntensity');
    expect(shader.uniforms.castData).toBeDefined();
  });

  it("le contact suit l'aisance de l'appareil sans recompiler, et la boucle s'écrit tour par tour", () => {
    const shader = compiled();
    expect(shader.uniforms.uFine).toBe(gfx.fine);
    expect(shader.fragmentShader).toContain('if (contact > 0.0)');
    expect(unrollLoops(shader.fragmentShader).match(/texelFetch\(castData/g)).toHaveLength(MAX_PARTS);
  });
});
