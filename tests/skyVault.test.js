// La voûte du ciel (src/game/skyVault.js) : le dessin de skyShader.js coupé en deux, le même à l'œil pour bien moins cher.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { describe, expect, it } from 'vitest';

import { paintSky } from '../src/game/skyShader.js';
import { raiseVault, vaultGeometry } from '../src/game/skyVault.js';

/** Le ciel de la ferme et le texte de ses deux dessins, comme three.js les compile. */
function raised() {
  const sky = new Sky();
  sky.renderOrder = 2;
  paintSky(sky.material, 'low');
  const isRaised = raiseVault(sky);
  const drawings = [sky, ...sky.children].map(({ material: m }) => {
    const sh = { vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, uniforms: m.uniforms };
    m.onBeforeCompile(sh);
    return sh;
  });
  return { sky, isRaised, drawings };
}

describe('la voûte du ciel', () => {
  it('sait couper le ciel de skyShader.js (si ce test casse : revoir les endroits où skyVault.js le coupe)', () => {
    expect(raised().isRaised).toBe(true);
  });

  it('le ciel clair ne porte plus le calcul du plafond de nuages', () => {
    const [fair, dull] = raised().drawings;
    const drawnPart = (sh) => sh.fragmentShader.split('void main() {')[1];
    expect(drawnPart(fair)).not.toContain('cloudFbm');
    expect(drawnPart(dull)).toContain('cloudFbm');
    for (const sh of [fair, dull]) {
      expect(drawnPart(sh)).toContain('hazeColor');
      expect(drawnPart(sh)).toContain('atSun');
      expect(sh.vertexShader).toContain('vSky = retColor;');
    }
  });

  it('ne déclare rien deux fois et ne garde que les passages utiles', () => {
    for (const sh of raised().drawings) {
      const names = [...sh.vertexShader.matchAll(/^\s*(?:uniform|const|varying)\s+\w+\s+(\w+)/gm)].map((m) => m[1]);
      expect(new Set(names).size).toBe(names.length);
      const passed = (glsl) => [...glsl.matchAll(/varying \w+ (\w+);/g)].map((m) => m[1]).sort();
      expect(passed(sh.vertexShader)).toEqual(['vLook', 'vSky', 'vSunDirection']);
      expect(passed(sh.fragmentShader)).toEqual(['vLook', 'vSky', 'vSunDirection']);
    }
  });

  it('partage ses réglages entre les deux dessins', () => {
    const { sky } = raised();
    expect(sky.children[0].material.uniforms).toBe(sky.material.uniforms);
    expect(sky.children[0].renderOrder).toBe(2);
  });

  it('fait tout le tour, du sol au zénith, plus serrée à l\'horizon', () => {
    const at = vaultGeometry().attributes.position;
    const caps = Array.from({ length: at.count }, (_, i) => at.getX(i));
    const heights = [...new Set(Array.from({ length: at.count }, (_, i) => Math.round((at.getY(i) * 1800) / Math.PI) / 10))];
    expect(Math.max(...caps)).toBeCloseTo(Math.PI, 5);
    expect(Math.min(...caps)).toBeCloseTo(-Math.PI, 5);
    expect(heights[0]).toBe(-90);
    expect(heights.at(-1)).toBe(90);
    expect(heights.filter((h) => h >= 0 && h < 15)).toHaveLength(10);
  });

  it('laisse tranquille un ciel qu\'elle ne sait pas couper', () => {
    const sky = new Sky();
    const before = sky.geometry;
    expect(raiseVault(sky)).toBe(false);
    expect(sky.geometry).toBe(before);
    expect(sky.children).toHaveLength(0);
    expect(sky.material).toBeInstanceOf(THREE.ShaderMaterial);
  });
});
