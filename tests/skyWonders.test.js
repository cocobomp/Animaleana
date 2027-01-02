// 🌈 L'arc-en-ciel après la pluie (src/sim/skyWonders.js) : juste après la pluie, soleil ni couché ni trop haut, moins
// d'une heure ; la météo de la tranche d'avant (src/sim/places.js previousWeather) avec la même clé que le jeu.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { rainbowAt, rainbowStrength, RAINBOW, RAINBOW_SEEN, followSky, rainbowSince } from '../src/sim/skyWonders.js';
import { weatherKey, previousWeather, rollWeather, PLACES } from '../src/sim/places.js';
import { MEMORIES, PHOTO_MEMORIES } from '../src/sim/memories.js';
import { placeRainbowPhotoCamera, createRainbow, PHOTO_BOOST } from '../src/game/rainbow.js';

let i18n;
beforeAll(async () => {
  globalThis.document = globalThis.document ?? { documentElement: {} };
  i18n = await import('../src/i18n.js');
});

const after = (o = {}) => ({ prevWeather: 'rain', weather: 'clear', sunElevDeg: 20, minutesIntoBlock: 20, ...o });

describe('🌈 rainbowAt', () => {
  it('la pluie (ou l\'orage) vient de s\'arrêter : un arc-en-ciel, même sous quelques nuages', () => {
    expect(rainbowAt(after())).toBe(true);
    expect(rainbowAt(after({ prevWeather: 'storm' }))).toBe(true);
    expect(rainbowAt(after({ weather: 'cloudy' }))).toBe(true);
  });

  it('il pleut encore, ou il n\'a pas plu : rien', () => {
    expect(rainbowAt(after({ weather: 'rain' }))).toBe(false);
    expect(rainbowAt(after({ weather: 'storm' }))).toBe(false);
    for (const prev of ['clear', 'cloudy', 'fog', 'snow', undefined]) expect(rainbowAt(after({ prevWeather: prev })), prev).toBe(false);
    for (const now of ['fog', 'snow']) expect(rainbowAt(after({ weather: now })), now).toBe(false);
  });

  it('la nuit, ou le soleil au ras de l\'horizon : rien', () => {
    expect(rainbowAt(after({ sunElevDeg: -10 }))).toBe(false);
    expect(rainbowAt(after({ sunElevDeg: 2 }))).toBe(false);
    expect(rainbowAt(after({ sunElevDeg: 4 }))).toBe(true);
  });

  it('un soleil trop haut (plus de 42°) : l\'arc serait sous l\'horizon', () => {
    expect(rainbowAt(after({ sunElevDeg: 41 }))).toBe(true);
    expect(rainbowAt(after({ sunElevDeg: 43 }))).toBe(false);
    expect(rainbowAt(after({ sunElevDeg: 65 }))).toBe(false);
  });

  it('il ne dure pas : fini une heure après la pluie', () => {
    expect(rainbowAt(after({ minutesIntoBlock: 0 }))).toBe(true);
    expect(rainbowAt(after({ minutesIntoBlock: 59 }))).toBe(true);
    expect(rainbowAt(after({ minutesIntoBlock: 60 }))).toBe(false);
    expect(rainbowAt(after({ minutesIntoBlock: 200 }))).toBe(false);
    expect(rainbowAt(after({ minutesIntoBlock: -5 }))).toBe(false);
  });
});

describe('🌈 rainbowStrength', () => {
  it('il arrive doucement, reste bien visible, puis s\'efface', () => {
    const s = (m) => rainbowStrength(after({ minutesIntoBlock: m }));
    expect(s(0)).toBe(0);
    expect(s(RAINBOW.fadeIn / 2)).toBeGreaterThan(0);
    expect(s(RAINBOW.fadeIn / 2)).toBeLessThan(1);
    expect(s(20)).toBe(1);
    expect(s(50)).toBeLessThan(s(40));
    expect(s(59.9)).toBeLessThan(0.05);
    expect(s(60)).toBe(0);
    for (let m = 0; m < 60; m += 0.5) {
      expect(s(m)).toBeGreaterThanOrEqual(0);
      expect(s(m)).toBeLessThanOrEqual(1);
    }
  });

  it('plus pâle sous les nuages, et quand le soleil approche d\'une limite ; assez net pour le souvenir', () => {
    expect(rainbowStrength(after({ weather: 'cloudy' }))).toBeLessThan(rainbowStrength(after()));
    expect(rainbowStrength(after({ weather: 'cloudy' }))).toBeGreaterThanOrEqual(RAINBOW_SEEN);
    expect(rainbowStrength(after({ sunElevDeg: 4 }))).toBeLessThan(0.5);
    expect(rainbowStrength(after({ sunElevDeg: 41 }))).toBeLessThan(0.5);
    expect(rainbowStrength(after({ sunElevDeg: 80 }))).toBe(0);
  });
});

describe('🌈 la météo de la tranche d\'avant (src/sim/places.js)', () => {
  it('la clé est celle du jeu : le jour, la tranche de 6 h, la météo imposée (les parties gardent leur météo)', () => {
    expect(weatherKey(3, 0)).toBe('3-0');
    expect(weatherKey(3, 13.5)).toBe('3-2');
    expect(weatherKey(3, 23.99, 'storm')).toBe('3-3-storm');
    expect(weatherKey(3, 13.5, null)).toBe(`${3}-${Math.floor(13.5 / 6)}`); // (l'ancienne clé de Game.updateWeather)
    const src = readFileSync(new URL('../src/game/Game.js', import.meta.url), 'utf8');
    expect(src).toContain('const key = weatherKey(this.day, this.hour, forced?.weather);');
    expect(src).toContain('rollWeather(this.skyPlace, this.season, key)');
  });

  it('la tranche d\'avant : plus tôt le même jour, ou la veille au soir pour celle de minuit', () => {
    for (const place of Object.keys(PLACES)) {
      for (const season of ['spring', 'summer', 'autumn', 'winter']) {
        expect(previousWeather(place, season, 5, 13)).toBe(rollWeather(place, season, '5-1'));
        expect(previousWeather(place, season, 5, 6)).toBe(rollWeather(place, season, '5-0'));
        expect(previousWeather(place, season, 5, 2.5)).toBe(rollWeather(place, season, '4-3'));
      }
    }
  });

  it('il arrive pour de vrai : en Normandie, quelques fins de pluie par mois ont leur arc-en-ciel', () => {
    let n = 0;
    for (let day = 1; day <= 30; day++) {
      for (const hour of [6, 12, 18]) {
        const weather = rollWeather('maison', 'spring', weatherKey(day, hour));
        if (rainbowAt({ prevWeather: previousWeather('maison', 'spring', day, hour), weather, sunElevDeg: 20, minutesIntoBlock: 20 })) n++;
      }
    }
    expect(n).toBeGreaterThan(3);
  });
});

describe('🌈 le ciel vu pendant la partie (followSky, rainbowSince)', () => {
  // (une tranche de 6 h = 360 minutes ; la tranche n commence à n × 360)
  const at = (was, block, weather, minutes = 0) => followSky(was, { place: 'maison', block, weather, clock: block * 360 + minutes, blockStart: block * 360 });
  const since = (st, block, minutes, previous = () => 'rain') => rainbowSince(st, { clock: block * 360 + minutes, blockStart: block * 360, previous });
  const shows = (st, block, minutes, previous) => rainbowAt({ ...since(st, block, minutes, previous), weather: st.weather, sunElevDeg: 20 });

  it('la partie vient de s\'ouvrir : on se fie à la tranche d\'avant tirée au sort', () => {
    const st = at(null, 10, 'clear', 30);
    expect(st.known).toBe(false);
    expect(since(st, 10, 30)).toEqual({ prevWeather: 'rain', minutesIntoBlock: 30 });
    expect(shows(st, 10, 30)).toBe(true);
    expect(shows(st, 10, 30, () => 'clear')).toBe(false);
  });

  it('la pluie s\'arrête au changement de tranche, sous nos yeux : l\'arc-en-ciel, pendant moins d\'une heure', () => {
    let st = at(null, 10, 'rain', 200);
    st = at(st, 11, 'clear', 0.5);
    expect(st.ended).toEqual({ weather: 'rain', at: 11 * 360 });
    expect(shows(st, 11, 20)).toBe(true);
    expect(shows(st, 11, 61)).toBe(false);
  });

  it('un orage d\'événement qui finit au milieu d\'une tranche : l\'arc-en-ciel part de ce moment-là', () => {
    let st = at(null, 10, 'clear', 10);
    st = at(st, 10, 'storm', 60); // (l'événement impose l'orage)
    st = at(st, 10, 'clear', 150); // (il finit)
    expect(st.ended).toEqual({ weather: 'storm', at: 10 * 360 + 150 });
    expect(shows(st, 10, 170)).toBe(true);
    expect(shows(st, 10, 215)).toBe(false);
    // (encore là au changement de tranche, s'il ne pleut pas : le même arc-en-ciel)
    const next = at(st, 11, 'clear', 0);
    expect(next.ended).toEqual(st.ended);
  });

  it('vu sans pluie : pas d\'arc-en-ciel, même si la tranche d\'avant tirée au sort était pluvieuse (un événement l\'a cachée)', () => {
    let st = at(null, 10, 'clear', 200); // (une canicule impose le beau temps ; le tirage disait pluie)
    st = at(st, 11, 'clear', 0);
    expect(st.known).toBe(true);
    expect(shows(st, 11, 20, () => 'rain')).toBe(false);
  });

  it('un petit boulot de 2 h par-dessus le changement de tranche : la pluie a cessé au début de la tranche, pas au retour', () => {
    let st = at(null, 10, 'rain', 300);
    st = at(st, 11, 'clear', 60 + 20); // (revenu 80 minutes après le début de la tranche)
    expect(st.ended.at).toBe(11 * 360);
    expect(shows(st, 11, 80)).toBe(false);
  });

  it('un dodo (plusieurs tranches), un autre lieu, ou une autre partie plus tôt : on ne sait plus rien', () => {
    const rain = at(null, 10, 'rain', 300);
    expect(at(rain, 13, 'clear', 20)).toMatchObject({ known: false, ended: null });
    expect(followSky(rain, { place: 'islande', block: 11, weather: 'clear', clock: 11 * 360, blockStart: 11 * 360 })).toMatchObject({ known: false, ended: null });
    expect(at(rain, 4, 'clear', 20)).toMatchObject({ known: false, ended: null });
  });
});

describe('🌈 le souvenir et ses textes', () => {
  it('un souvenir avec sa photo, et ses textes en français et en anglais', () => {
    const { t, setLang } = i18n;
    expect(MEMORIES.find((m) => m.id === 'firstRainbow')?.icon).toBe('🌈');
    expect(PHOTO_MEMORIES.firstRainbow).toBeGreaterThan(0);
    for (const lang of ['fr', 'en']) {
      setLang(lang);
      expect(t('mem_firstRainbow')).not.toBe('mem_firstRainbow');
      expect(t('rainbow_seen')).toContain('🌈');
    }
    setLang('fr');
  });
});

describe('📸 la photo de l\'arc-en-ciel (placeRainbowPhotoCamera)', () => {
  const world = { insideBuilding: () => false, heightAt: () => 0 };
  const band = (780 / 1.6) / 1688; // (bande 16:10 gardée sur un téléphone en hauteur)
  const horse = { position: new THREE.Vector3(3, 0, -2), scale: 1 };

  for (const elev of [6, 20, 35]) {
    it(`soleil à ${elev}° : dos au soleil, l'arc et le cheval dans l'image ; la caméra remise après`, () => {
      const e = THREE.MathUtils.degToRad(elev);
      const sunDir = new THREE.Vector3(Math.cos(e) * 0.6, Math.sin(e), Math.cos(e) * 0.8).normalize();
      const cam = new THREE.PerspectiveCamera(60, 390 / 844, 0.1, 5000);
      cam.position.set(0, 5, 0);
      const before = cam.position.clone();
      const saved = placeRainbowPhotoCamera(cam, horse, world, { sunDir, band });
      const look = new THREE.Vector3();
      cam.getWorldDirection(look);
      expect(look.dot(sunDir)).toBeLessThan(0); // (dos au soleil)
      // le haut de l'arc (42° au-dessus du point à l'opposé du soleil), et les pieds de l'arc un peu au-dessus de l'horizon
      const anti = sunDir.clone().negate();
      const axis = new THREE.Vector3().crossVectors(anti, new THREE.Vector3(0, 1, 0)).normalize();
      const top = anti.clone().applyAxisAngle(axis, THREE.MathUtils.degToRad(-42));
      if (top.y < 0) top.applyAxisAngle(axis, THREE.MathUtils.degToRad(84));
      const s = cam.position.clone().addScaledVector(top, 1500).project(cam);
      expect(Math.abs(s.x)).toBeLessThan(0.98);
      expect(Math.abs(s.y)).toBeLessThan(band * 0.98);
      // le cheval (le garrot, la tête de la cavalière) : dans la bande, devant
      for (const h of [1.5, 2.6]) {
        const q = horse.position.clone().setY(h).project(cam);
        expect(Math.abs(q.x)).toBeLessThan(0.9);
        expect(Math.abs(q.y)).toBeLessThan(band * 0.98);
        expect(q.z).toBeLessThan(1);
      }
      restorePhoto(cam, saved);
      expect(cam.position.distanceTo(before)).toBeLessThan(1e-9);
      expect(cam.fov).toBe(60);
    });
  }

  it('un autre cheval devant le sien : la photo se prend d\'ailleurs', () => {
    const sunDir = new THREE.Vector3(0, 0.34, 1).normalize();
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 5000);
    placeRainbowPhotoCamera(cam, horse, world, { sunDir, band: 1 });
    const first = cam.position.clone();
    const mid = first.clone().lerp(horse.position, 0.5);
    placeRainbowPhotoCamera(cam, horse, world, { sunDir, band: 1, others: [mid] });
    expect(cam.position.distanceTo(first)).toBeGreaterThan(1);
    // (la nouvelle ligne de visée passe à plus d'un mètre de lui)
    const q = cam.position;
    const d = new THREE.Vector3(horse.position.x - q.x, 0, horse.position.z - q.z);
    const u = ((mid.x - q.x) * d.x + (mid.z - q.z) * d.z) / d.lengthSq();
    const closest = new THREE.Vector3(q.x + d.x * u, 0, q.z + d.z * u);
    expect(u <= 0.05 || u >= 0.9 || closest.distanceTo(mid.clone().setY(0)) > 1).toBe(true);
  });

  it('un autre cheval juste à côté de la caméra (il prenait tout un côté de la photo) : la photo se prend d\'ailleurs', () => {
    const sunDir = new THREE.Vector3(0, 0.34, 1).normalize();
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 5000);
    placeRainbowPhotoCamera(cam, horse, world, { sunDir, band: 1 });
    const first = cam.position.clone();
    const beside = first.clone().add(new THREE.Vector3(1.2, 0, 0.8)); // (à côté, pas sur la ligne de visée)
    placeRainbowPhotoCamera(cam, horse, world, { sunDir, band: 1, others: [beside] });
    expect(Math.hypot(cam.position.x - beside.x, cam.position.z - beside.z)).toBeGreaterThan(2.5);
  });

  it('le temps de la prise, l\'arc plus franc ; puis comme avant (et rien s\'il n\'y a pas d\'arc-en-ciel)', () => {
    const rb = createRainbow();
    const u = rb.mesh.material.uniforms.uStrength;
    rb.show(0.8, new THREE.Vector3(1, 2, 3), new THREE.Vector3(0, 0.3, 1).normalize());
    expect(rb.mesh.visible).toBe(true);
    expect(rb.mesh.position.toArray()).toEqual([1, 2, 3]);
    rb.forPhoto(true);
    expect(u.value).toBeCloseTo(0.8 * PHOTO_BOOST);
    rb.forPhoto(false);
    expect(u.value).toBeCloseTo(0.8);
    rb.show(0, new THREE.Vector3(), new THREE.Vector3(0, 0.3, 1).normalize());
    expect(rb.mesh.visible).toBe(false);
    rb.forPhoto(true);
    expect(u.value).toBeCloseTo(0.8); // (caché : on n'y touche pas)
  });

  it('pas dans un bâtiment : de l\'autre côté, ou plus près', () => {
    const sunDir = new THREE.Vector3(0, 0.34, 1).normalize(); // (l'arc vers -z : la caméra derrière, côté +z)
    const walled = { insideBuilding: (x) => x < 2, heightAt: () => 0 };
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 5000);
    placeRainbowPhotoCamera(cam, horse, walled, { sunDir, band: 1 });
    expect(walled.insideBuilding(cam.position.x)).toBe(false);
  });
});

function restorePhoto(cam, saved) {
  cam.position.copy(saved.pos);
  cam.quaternion.copy(saved.quat);
  cam.fov = saved.fov;
  cam.updateProjectionMatrix();
}
