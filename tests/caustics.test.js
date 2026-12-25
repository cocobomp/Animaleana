// Les lignes de lumière au fond de l'eau (src/game/caustics.js), et là où on les voit : la bassine et la gamelle.
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';

import { fakeDocument } from './fixtures/careCtx.js';

let caustics;
let petBath;
let petBowl;
beforeAll(async () => {
  fakeDocument();
  caustics = await import('../src/game/caustics.js');
  ({ petBath } = await import('../src/game/care/petBath.js'));
  ({ petBowl } = await import('../src/game/care/petProps.js'));
});

const standard = () => ({ uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader });
const look = (extra) => ({ level: { value: 0.1 }, scale: 2.6, force: 4.5, ...extra });

describe('lignes de lumière', () => {
  it('éclairent le fond avant les lumières (à l\'ombre, rien ne brille), en une seule lecture', () => {
    const mat = new THREE.MeshStandardMaterial();
    caustics.addCaustics(mat, look());
    const shader = standard();
    mat.onBeforeCompile(shader);
    const code = shader.fragmentShader;
    const at = code.indexOf('diffuseColor.rgb *= 1.0 + uFine');
    expect(at).toBeGreaterThan(code.indexOf('#include <color_fragment>'));
    expect(at).toBeLessThan(code.indexOf('#include <lights_fragment_begin>'));
    expect(code.match(/texture2D\(tCa/g)).toHaveLength(1);
    expect(code).toContain('if (uFine * uCaSun > 0.0)');
  });

  it('garde ce que la matière avait déjà de particulier', () => {
    const mat = new THREE.MeshStandardMaterial();
    let isCalled = false;
    mat.onBeforeCompile = () => { isCalled = true; };
    mat.customProgramCacheKey = () => 'zinc';
    caustics.addCaustics(mat, look());
    mat.onBeforeCompile(standard());
    expect(isCalled).toBe(true);
    expect(mat.customProgramCacheKey()).toBe('zinc-caustics');
  });

  it('s\'effacent la nuit et sous la pluie', () => {
    const sun = (day, overcast) => {
      caustics.sunOnWater(null, { day, overcast });
      return caustics.causticSun.value;
    };
    expect(sun(0, 0)).toBe(0);
    expect(sun(1, 0.8)).toBe(0);
    expect(sun(1, 0.24)).toBeGreaterThan(0.3); // (quelques nuages)
    expect(sun(1, 0)).toBe(1);
  });
});

describe('bassine et gamelle', () => {
  it('le fond de la bassine est au-dessus du tapis, et son eau laisse voir les lignes', () => {
    const bath = petBath({ size: { len: 0.7, h: 0.5, w: 0.3 }, rear: new THREE.Vector3(), neck: new THREE.Vector3() });
    const meshes = [];
    bath.group.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const tub = meshes.find((o) => o.geometry.type === 'LatheGeometry');
    tub.geometry.computeBoundingBox();
    expect(tub.geometry.boundingBox.min.y).toBeGreaterThan(0.01);
    expect(tub.material.customProgramCacheKey()).toContain('caustics');
    bath.dispose();
  });

  it('les lignes de la gamelle suivent le niveau de l\'eau ; une gamelle de croquettes n\'en a pas', () => {
    const lines = (content) => {
      const bowl = petBowl({ content });
      const lit = [];
      bowl.group.traverse((o) => { if (o.material?.customProgramCacheKey?.().includes('caustics')) lit.push(o.material); });
      return { bowl, lit };
    };
    expect(lines('food').lit).toHaveLength(0);
    const { bowl, lit: [enamel] } = lines('water');
    const shader = standard();
    enamel.onBeforeCompile(shader);
    bowl.setLevel(0.2);
    const low = shader.uniforms.uCaLevel.value;
    bowl.setLevel(0.8);
    expect(shader.uniforms.uCaLevel.value).toBeGreaterThan(low);
    bowl.dispose();
  });
});
