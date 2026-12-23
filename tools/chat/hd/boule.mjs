// node boule.mjs chat.glb ancien_chaton.glb sortie.glb : reporte sur le squelette du chat la « boule sur le flanc » animée
// pour l'ancien chaton du jeu (clips sleep et curl_up), sous les noms sleep_side et curl_up_side.
import { createRequire } from 'node:module';
import fs from 'node:fs';

const rq = createRequire(`${process.env.GT}/x.js`);
const { NodeIO } = rq('@gltf-transform/core');
const { ALL_EXTENSIONS } = rq('@gltf-transform/extensions');
const { MeshoptDecoder, MeshoptEncoder } = rq('meshoptimizer');
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const STEP = 1 / 15; // (mouvements lents : 15 images par seconde suffisent)
const mul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const inv = (q) => [-q[0], -q[1], -q[2], q[3]];

const [, , catFile, kittenFile, out] = process.argv;
const doc = await io.read(catFile);
const kit = await io.read(kittenFile);
const jointsOf = (d) => new Map(d.getRoot().listSkins()[0].listJoints().map((j) => [j.getName(), j]));
const J = jointsOf(doc);
const K = jointsOf(kit);
const hipOf = (m) => m.get('femurL').getWorldTranslation()[1];
const scale = hipOf(J) / hipOf(K);

/** Valeur d'une piste au temps t (quaternions : interpolation normalisée). */
function sample(ch, t) {
  const s = ch.getSampler();
  const T = s.getInput().getArray();
  const V = s.getOutput();
  let i = 0;
  while (i < T.length - 2 && T[i + 1] < t) i++;
  const f = T.length < 2 ? 0 : Math.min(1, Math.max(0, (t - T[i]) / (T[i + 1] - T[i])));
  const a = V.getElement(i, []);
  const b = V.getElement(Math.min(i + 1, T.length - 1), []);
  const sign = a.length === 4 && a.reduce((d, x, k) => d + x * b[k], 0) < 0 ? -1 : 1;
  const v = a.map((x, k) => x + (sign * b[k] - x) * f);
  const l = a.length === 4 ? Math.hypot(...v) : 1;
  return v.map((x) => x / l);
}

const buffer = doc.getRoot().listBuffers()[0];
const accessor = (type, array) => doc.createAccessor().setType(type).setArray(new Float32Array(array)).setBuffer(buffer);
const order = [...J.keys()].sort((a, b) => depth(J.get(a)) - depth(J.get(b)));
function depth(n) { let d = 0; for (let p = n.getParentNode(); p; p = p.getParentNode()) d++; return d; }

for (const name of ['sleep', 'curl_up']) {
  const src = kit.getRoot().listAnimations().find((a) => a.getName() === name);
  const chan = new Map(src.listChannels().map((c) => [`${c.getTargetNode().getName()}.${c.getTargetPath()}`, c]));
  const end = Math.max(...src.listSamplers().map((s) => s.getInput().getMax([])[0]));
  const steps = Math.round(end / STEP);
  const times = Array.from({ length: steps + 1 }, (_, i) => (end * i) / steps);
  const rot = new Map(order.map((n) => [n, []]));
  const move = [];
  for (const t of times) {
    const kw = new Map(); // rotations du chaton dans le monde
    const world = (n) => {
      if (kw.has(n)) return kw.get(n);
      const c = chan.get(`${n.getName()}.rotation`);
      const local = c ? sample(c, t) : n.getRotation();
      const p = n.getParentNode();
      const w = p ? mul(world(p), local) : local;
      kw.set(n, w);
      return w;
    };
    const cw = new Map();
    for (const n of order) {
      const j = J.get(n);
      const p = j.getParentNode();
      const pw = cw.get(p) ?? (p ? p.getWorldRotation() : [0, 0, 0, 1]);
      const k = K.get(n);
      const w = k ? mul(mul(world(k), inv(k.getWorldRotation())), j.getWorldRotation()) : mul(pw, j.getRotation());
      cw.set(j, w);
      rot.get(n).push(mul(inv(pw), w));
    }
    const c = chan.get('root.translation');
    const rest = K.get('root').getTranslation();
    const v = c ? sample(c, t) : rest;
    move.push(...J.get('root').getTranslation().map((x, i) => x + (v[i] - rest[i]) * scale));
  }
  doc.getRoot().listAnimations().filter((a) => a.getName() === name).forEach((a) => {
    a.listSamplers().forEach((x) => x.dispose());
    a.dispose();
  });
  const anim = doc.createAnimation(name);
  const input = accessor('SCALAR', times);
  const add = (node, path, type, values) => {
    const s = doc.createAnimationSampler().setInput(input).setOutput(accessor(type, values)).setInterpolation('LINEAR');
    anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(s));
  };
  for (const [n, q] of rot) {
    for (let i = 1; i < q.length; i++) if (q[i].reduce((d, x, k) => d + x * q[i - 1][k], 0) < 0) q[i] = q[i].map((x) => -x);
    const still = q.every((x) => x.every((y, k) => Math.abs(y - J.get(n).getRotation()[k]) < 1e-4));
    if (!still) add(J.get(n), 'rotation', 'VEC4', q.flat());
  }
  add(J.get('root'), 'translation', 'VEC3', move);
  console.log(name, times.length, 'images', anim.listChannels().length, 'canaux');
}
for (const a of doc.getRoot().listAccessors()) if (a.listParents().every((p) => p === doc.getRoot())) a.dispose();
await io.write(out, doc);
console.log(fs.statSync(catFile).size, '->', fs.statSync(out).size);
