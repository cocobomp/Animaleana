// La peau nue du sphynx : des plis étroits entre des bourrelets ronds (front, cou, épaules, derrière les coudes), une
// peau marbrée de rose et de crème, plus rouge au fond des plis et au bout des pattes, un duvet qui mange les reflets.
// Lue par la robe du chat (catCoat.js), dans son repère de repos : elle suit la peau quand il bouge.

export const BARE_SKIN_F = /* glsl */ `
// Un pli étroit tous les PI, un bourrelet rond entre deux (0 au fond du pli, 1 sur le bourrelet).
float skinFold(float x) {
  float s = 1.0 - abs(sin(x));
  return 1.0 - s * s * s * s;
}
// Les plis du corps : de fines lignes sinueuses, en travers du flanc, qui s'effacent par endroits.
float skinCrease(vec3 p) {
  float n = abs(cmpNoise(vec3(p.x * 9.0, p.y * 11.0, p.z * 34.0) + 5.0) - 0.5);
  return (1.0 - smoothstep(0.0, 0.045, n)) * smoothstep(0.42, 0.62, cmpNoise(p * 21.0 + 11.0));
}
float catWrinkleH(vec3 p, vec4 part) {
  float headLen = cNose.w;
  float hz = (p.z - cHead.z) / headLen;
  float face = part.z * (1.0 - part.x);
  // front : plis en travers entre les oreilles et les yeux ; cou et épaules : plis en anneaux
  float brow = face * smoothstep(cEye.y - 0.1 * headLen, cEye.y + 0.25 * headLen, p.y) * (1.0 - smoothstep(0.15, 0.55, hz));
  float neck = (1.0 - part.z) * (1.0 - part.w * 0.7) * (1.0 - part.y) * smoothstep(cLand.y - 0.05, cLand.y + 0.03, p.z) * (1.0 - smoothstep(cHead.z - 0.01, cHead.z + 0.02, p.z));
  float body = (1.0 - part.z) * (1.0 - part.y) * (1.0 - part.x) * 0.55;
  float f1 = (1.0 - skinFold(p.y * 150.0 + cmpNoise(p * 60.0) * 2.6)) * brow;
  float f2 = (1.0 - skinFold(p.z * 120.0 + cmpNoise(p * 42.0 + 3.0) * 3.4)) * neck;
  return 1.0 - clamp(max(max(f1, f2), skinCrease(p) * body), 0.0, 1.0);
}
// La couleur de la peau : coat, celle de la race ; near (0 à 1) : assez près pour voir les plis et les pores.
vec3 catBareSkin(vec3 coat, vec3 p, vec4 part, float near) {
  float patches = cmpNoise(CMP_ROT * p * 26.0) * 0.65 + cmpNoise(CMP_ROT * p * 71.0 + 2.0) * 0.35;
  vec3 skin = coat * mix(vec3(0.84, 0.8, 0.82), vec3(1.08, 1.03, 0.97), smoothstep(0.25, 0.75, patches));
  float low = part.w * (1.0 - smoothstep(0.02, 0.085, p.y));
  skin *= mix(vec3(1.0), vec3(1.0, 0.82, 0.8), max(low * 0.8, part.x * 0.45)); // (doigts et oreilles : le sang dessous)
  float pores = cmpNoise(CMP_ROT * p * 620.0) - 0.5;
  float h = catWrinkleH(p, part);
  return skin * (1.0 + 0.1 * pores * near) * mix(vec3(1.0), mix(vec3(0.6, 0.45, 0.43), vec3(1.0), h), near);
}`;
