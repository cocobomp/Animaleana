// Ce qui éclaire la ville la nuit : les réverbères et leur rond de lumière sur les pavés, les vitrines des boutiques, et
// l'étoile du sapin.

const LAMP = { size: 4.2, pool: { r: 4.4, gain: 0.42 } }; // (diamètre du halo et rayon de la tache, m ; force)
const WINDOW = { size: 4, ahead: 0.35, pool: { r: 3, gain: 0.4, ahead: 1.2 } }; // (ahead : devant la façade, m)
const STAR = { size: 1.5 };

/** Les lueurs de la rue (réglages de lampGlow.js). lamps, windows : townStreet.js ; star : sa place, ou null. */
export function streetGlows(world, { lamps, windows, star }) {
  const glows = lamps.map((l) => ({ ...l, size: LAMP.size, pool: { ...LAMP.pool, y: world.heightAt(l.x, l.z) } }));
  for (const { x, y, z, face } of windows) {
    const { r, gain, ahead } = WINDOW.pool;
    const poolX = x + face * ahead;
    glows.push({ x: x + face * WINDOW.ahead, y, z, size: WINDOW.size, pool: { r, gain, x: poolX, z, y: world.heightAt(poolX, z) } });
  }
  if (star) glows.push({ ...star, size: STAR.size });
  return glows;
}
