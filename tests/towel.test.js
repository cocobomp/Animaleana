// 🧖 La serviette de la naissance (src/game/care/towel.js) : elle épouse le petit qu'elle couvre et ne traverse pas le nid.
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { fakeDocument } from './fixtures/careCtx.js';

let Towel;

beforeAll(async () => {
  fakeDocument();
  ({ Towel } = await import('../src/game/care/towel.js'));
});

const RADIUS = 0.3;
/** Un petit tout rond, posé en (0, 0, 0), avec une grande oreille. */
function roundBaby() {
  const points = [];
  for (let i = 0; i < 40; i++) {
    for (let j = 0; j <= 20; j++) {
      const [a, b] = [(i / 40) * Math.PI * 2, (j / 20) * (Math.PI / 2)];
      points.push(Math.cos(a) * Math.cos(b) * RADIUS, Math.sin(b) * RADIUS, Math.sin(a) * Math.cos(b) * RADIUS);
    }
  }
  for (let k = 0; k < 10; k++) points.push(0.15, 0.25 + k * 0.02, 0); // (jusqu'à 0,43)
  return Float32Array.from(points);
}

function stageAndHand() {
  const camera = new PerspectiveCamera(38, 1, 0.1, 10);
  camera.position.set(0, 1.2, 1.2);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const hand = { hand: { visible: true }, normal: new Vector3(0, 1, 0), pos: new Vector3(0, RADIUS + 0.02, 0), lift: 0.02, over: { value: 0 } };
  return { stage: { scene: new Scene(), camera }, hand };
}

describe('la serviette', () => {
  it('elle couvre le dos et l\'oreille sans les traverser, et reste au-dessus du nid', () => {
    const { stage, hand } = stageAndHand();
    const towel = new Towel(stage, 1, { ground: () => 0.05 });
    const skin = roundBaby();
    for (let i = 0; i < 20; i++) towel.follow(hand, 1 / 30, skin);
    const { array } = towel.geo.attributes.position;
    let [top, low] = [-Infinity, Infinity];
    for (let i = 0; i < array.length; i += 3) {
      const [x, y, z] = [array[i], array[i + 1], array[i + 2]];
      low = Math.min(low, y);
      if (Math.hypot(x - 0.15, z) < 0.05) top = Math.max(top, y);
      const d = Math.hypot(x, z);
      if (d < RADIUS * 0.8) expect(y).toBeGreaterThan(Math.sqrt(RADIUS * RADIUS - d * d));
    }
    expect(top).toBeGreaterThan(0.43); // (par-dessus l'oreille)
    expect(low).toBeGreaterThan(0.05);
    expect(hand.over.value).toBeGreaterThan(0); // (la main se dessine par-dessus)
    towel.dispose();
    expect(hand.over.value).toBe(0);
    expect(stage.scene.children).toHaveLength(0);
  });

  it('sans main, on ne la voit pas', () => {
    const { stage, hand } = stageAndHand();
    const towel = new Towel(stage, 1);
    hand.hand.visible = false;
    towel.follow(hand, 1 / 30, roundBaby());
    expect(towel.mesh.visible).toBe(false);
    towel.dispose();
  });
});
