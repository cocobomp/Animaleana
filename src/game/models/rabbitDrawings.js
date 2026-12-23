// Robes dessinées des lapins de race (rabbitCoat.js) : où la seconde couleur se pose sur le fond blanc. Mesures en
// longueurs de museau (cNose.w), en rayons d'œil (cEyeR) et le long du corps (u : 0 aux hanches, 1 aux épaules).
//   dutch     : hollandais — joues, oreilles et arrière-main ; liste en coin, museau, collier et bouts des pieds blancs ;
//   butterfly : papillon anglais — papillon sur le nez, cercles des yeux, tache de joue, raie du dos, taches des flancs ;
//   points    : californien — nez, oreilles, pieds et queue ;
//   rings     : blanc de Hotot — un trait autour des yeux.
export const RABBIT_DRAWINGS_F = /* glsl */ `
float dutchDrawing(vec3 p, vec4 k, float ax, float dn, float rag) {
  float u = (p.z - cLand.x) / (cLand.y - cLand.x);
  float blaze = mix(0.4, 0.12, smoothstep(0.7, 2.4, (cNose.z - p.z) / cNose.w));
  float cheek = k.z * smoothstep(blaze, blaze + 0.12, ax + rag * 0.05) * smoothstep(0.68, 0.82, dn);
  float toes = k.w * (1.0 - smoothstep(0.0, 0.06, (p.y - cLand.z) / (cLand.w - cLand.z))) * smoothstep(0.16, 0.2, u);
  float rear = (1.0 - k.z) * (1.0 - smoothstep(0.56, 0.6, u + rag * 0.05)) * (1.0 - toes);
  return max(max(k.x, cheek), max(rear, k.y));
}
float butterflyDrawing(vec3 p, vec4 k, float ax, float dn, float de, float rag, float blot) {
  float u = (p.z - cLand.x) / (cLand.y - cLand.x);
  float h = (p.y - cLand.z) / (cLand.w - cLand.z);
  vec3 lip = (p - cNose.xyz) / cNose.w;
  float wing = 1.0 - smoothstep(0.5, 0.6, length(vec3(ax - 0.26, lip.y + 0.12, lip.z + 0.2)));
  float stem = (1.0 - smoothstep(0.1, 0.17, ax)) * (1.0 - smoothstep(0.75, 0.9, dn));
  vec3 q = vec3(ax * cNose.w, p.yz) - cEye.xyz;
  float mole = 1.0 - smoothstep(0.36, 0.44, length(q - vec3(0.12, -0.78, -0.3) * cNose.w) / cNose.w);
  float circle = 1.0 - smoothstep(1.5, 1.68, de + rag * 0.2);
  float body = (1.0 - k.z) * (1.0 - k.y);
  float spine = body * smoothstep(0.7, 0.82, h) * (1.0 - smoothstep(0.2, 0.28, ax + rag * 0.22));
  float flank = body * smoothstep(0.66, 0.71, blot - 0.1 * smoothstep(0.35, 0.85, u)) * smoothstep(0.12, 0.3, h) * (1.0 - smoothstep(0.7, 0.85, h));
  float head = k.z * max(max(wing, stem), max(mole, circle));
  return max(max(k.x, k.y * smoothstep(0.25, 0.4, h)), max(head, max(spine, flank)));
}
float rabbitDrawing(vec3 p, vec4 part, float n) {
  float head = smoothstep(0.4, 0.6, part.z);
  float ear = smoothstep(0.3, 0.55, part.x);
  vec4 k = vec4(ear, smoothstep(0.35, 0.6, part.y), head * (1.0 - ear), part.w); // oreilles, queue, face, pattes
  float ax = abs(p.x - cMisc.x) / cNose.w;
  float dn = distance(p, cNose.xyz) / cNose.w;
  float de = distance(vec3(abs(p.x - cMisc.x), p.yz), cEye.xyz) / cEyeR;
  if (cPat < 3.5) return dutchDrawing(p, k, ax, dn, n - 0.5);
  if (cPat < 4.5) return butterflyDrawing(p, k, ax, dn, de, n - 0.5, cmpNoise(p * 62.0 + cSeed));
  if (cPat > 5.5) return k.z * (1.0 - smoothstep(1.36, 1.56, de));
  float smut = k.z * (1.0 - smoothstep(0.6, 1.05, dn + (n - 0.5) * 0.2));
  float feet = k.w * (1.0 - smoothstep(0.0, 0.17, (p.y - cLand.z) / (cLand.w - cLand.z)));
  return max(max(k.x, k.y), max(smut, feet));
}`;
