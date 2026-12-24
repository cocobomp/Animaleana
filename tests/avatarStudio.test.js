// Lumière de l'aperçu de l'avatar (src/ui/avatarStudio.js) : soleil à ombre douce sur un sol invisible, lumière de
// face, ombre de contact sous les pieds ; la photo du ciel (src/game/hdri.js, Poly Haven, CC0) est créditée, servie
// hors ligne et incluse dans la version « à emporter ».
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import * as THREE from 'three';
import { describe, it, expect } from 'vitest';

import { HDRI_FILE, hdriEnvironment, loadHdri } from '../src/game/hdri.js';
import { setupAvatarStudio } from '../src/ui/avatarStudio.js';
import { MODEL_CREDITS } from '../src/ui/credits.js';
import { gameFiles } from '../tools/build/offline.mjs';

describe('aperçu de l\'avatar : un studio dehors', () => {
  it('un soleil projette une ombre floutée sur un sol invisible, sans écraser le visage', () => {
    const renderer = { shadowMap: { enabled: false } };
    const scene = new THREE.Scene();
    const studio = setupAvatarStudio(renderer, scene);
    expect(renderer.shadowMap.enabled).toBe(true);
    expect(renderer.shadowMap.type).toBe(THREE.VSMShadowMap);
    const suns = scene.children.filter((o) => o.isDirectionalLight);
    const caster = suns.find((l) => l.castShadow);
    expect(caster).toBeTruthy();
    expect(caster.shadow.radius).toBeGreaterThan(1);
    // (la lumière de face, douce, ne projette rien)
    expect(suns.filter((l) => !l.castShadow)).toHaveLength(1);
    const floor = scene.children.find((o) => o.isMesh && o.material.isShadowMaterial);
    expect(floor.receiveShadow).toBe(true);
    expect(floor.material.opacity).toBeLessThan(0.3);
    studio.dispose();
  });

  it('le personnage projette son ombre et a sa tache de contact sous les pieds', () => {
    const scene = new THREE.Scene();
    const studio = setupAvatarStudio({ shadowMap: {} }, scene);
    const holder = new THREE.Group();
    // (un personnage réduit à deux formes : buildAvatar peint des textures sur un canevas, absent ici)
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.2, 0.2)), new THREE.Mesh(new THREE.SphereGeometry(0.12)));
    const avatar = { root };
    holder.add(avatar.root);
    studio.setAvatar(avatar, holder);
    const meshes = [];
    avatar.root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    expect(meshes.length).toBeGreaterThan(0);
    expect(meshes.every((m) => m.castShadow)).toBe(true);
    expect(avatar.shadow?.parent).toBe(holder);
    studio.dispose();
  });

  it('sans navigateur, pas de photo du ciel : les lampes restent seules', async () => {
    expect(await loadHdri()).toBe(null);
    expect(hdriEnvironment({}, null)).toBe(null);
  });
});

describe('la photo du ciel (Poly Haven, CC0)', () => {
  it('est légère, créditée dans le jeu, CREDITS.md et LICENSES', () => {
    const size = fs.statSync(new URL(`../public/textures/${HDRI_FILE}`, import.meta.url)).size;
    expect(size).toBeLessThan(150 * 1024);
    const c = MODEL_CREDITS.find((x) => x.id === 'skyphoto');
    expect(c.file).toContain(HDRI_FILE);
    expect(c.license.name).toBe('CC0 1.0');
    expect(c.url).toContain('polyhaven.com');
    expect(fs.readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8')).toContain(HDRI_FILE);
    expect(fs.existsSync(new URL('../public/models/LICENSES/polyhaven-belfast-farmhouse.txt', import.meta.url))).toBe(true);
  });

  it('est servie hors ligne et incluse dans la version à emporter', () => {
    expect(gameFiles(fileURLToPath(new URL('../public', import.meta.url)))).toContain(`textures/${HDRI_FILE}`);
    expect(fs.readFileSync(new URL('../vite.config.js', import.meta.url), 'utf8')).toMatch(/\(webp\|hdr\)/);
  });
});
