// Outils de carte graphique des lointains (collines, montagnes, bois) : une nappe de bruit (hillNoise), un volume
// (hillVolume : pas de traînées sur les pentes raides), et la brume qui sépare les plans.

export const HILL_NOISE = `
float hillHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hillNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hillHash(i), hillHash(i + vec2(1.0, 0.0)), f.x), mix(hillHash(i + vec2(0.0, 1.0)), hillHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float hillVolume(vec3 p) {
  float layer = floor(p.y);
  float t = fract(p.y);
  return mix(hillNoise(p.xz + layer * 17.3), hillNoise(p.xz + (layer + 1.0) * 17.3), t * t * (3.0 - 2.0 * t));
}`;

/**
 * Remplace fog_fragment : par beau temps, la brume plafonne au loin — sinon les collines pâlissent jusqu'au pastel ; sous la
 * pluie et dans le brouillard, rien ne change. share : expression GLSL, la part de brume gardée par beau temps.
 */
export const clearHaze = (share) => `#ifdef USE_FOG
  float veil = smoothstep(fogNear, fogFar, vFogDepth);
  veil *= mix(1.0, ${share}, smoothstep(320.0, 540.0, fogFar));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, veil);
#endif`;
