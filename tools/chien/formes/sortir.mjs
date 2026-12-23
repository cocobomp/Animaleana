// Sort le chien du jeu (repère du chien : garrot vers 0,57 m, regard vers +z) dans un fichier plat pour Blender.
//   node sortir.mjs <shiba|jack> <sortie.json>
import { writeFileSync } from 'node:fs';

import { realDogBase } from '../../../src/game/models/dogReal.js';
import { loadRealDogGltf } from '../../../tests/fixtures/realDogGltf.js';

const [kind, out] = process.argv.slice(2);
const base = realDogBase(await loadRealDogGltf(kind), kind);
const { coat, eye } = base.prims;
const flat = (a, d = 1e6) => Array.from(a, (x) => Math.round(x * d) / d);
const boneOf = (name) => base.index.get(name) ?? -1;
const weightOf = (set) => {
  const w = new Float32Array(coat.count);
  for (let i = 0; i < coat.count; i++) for (let k = 0; k < 4; k++) if (set.has(coat.si[i * 4 + k])) w[i] += coat.sw[i * 4 + k];
  return w;
};
const tongue = new Set([1, 2, 3, 4, 5, 6].map((k) => boneOf(`tongue${k}`)).filter((i) => i >= 0));
writeFileSync(out, JSON.stringify({
  kind,
  pos: flat(coat.pos),
  index: Array.from(coat.index),
  uv: flat(coat.uv, 1e4),
  weld: Array.from(coat.weld.of ?? coat.weld),
  head: flat(base.W.head, 1e4),
  neck: flat(base.W.neck, 1e4),
  ear: flat(base.W.ear, 1e4),
  jaw: flat(weightOf(new Set([boneOf('jaw')])), 1e4),
  tongue: flat(weightOf(tongue), 1e4),
  eyes: flat(weightOf(new Set(['eyeL', 'eyeR'].map(boneOf))), 1e4),
  eyePos: eye ? flat(eye.pos) : null,
  eyeIndex: eye ? Array.from(eye.index) : null,
  names: base.names,
  joints: base.heads.map((h) => [h.x, h.y, h.z]),
  land: { ...base.land, head: base.land.head.toArray(), nose: base.land.nose.toArray() },
}));
console.log(kind, coat.count, coat.index.length / 3, base.land);
