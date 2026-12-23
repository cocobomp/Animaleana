// Tête affinée (affiner.py) → modèle du jeu : node appliquer.mjs <entrée.glb> <dossier> <sortie.glb> [part des cornes gardée]
//
// Un sommet ajouté prend la moyenne des attributs de ses deux parents (UV, poids, masques, cibles de forme). Images,
// os et allures ne changent pas. Sortie sans version réduite ni _AO : lod.mjs puis bake-ao.mjs ensuite.
import { readFileSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [inp, dir, out, hornKeep = '1'] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(inp);
const root = doc.getRoot();
const buffer = root.listBuffers()[0];
const base = JSON.parse(readFileSync(`${dir}/base.json`));
const made = JSON.parse(readFileSync(`${dir}/affine.json`));

for (const n of root.listNodes().filter((k) => /lod/.test(k.getName()))) {
  const m = n.getMesh();
  n.dispose();
  for (const p of m?.listPrimitives() ?? []) p.dispose();
  m?.dispose();
}
const node = root.listNodes().find((n) => n.getMesh() && n.getSkin());
const prim = node.getMesh().listPrimitives()[0];
const M = base.toMetres;
const count = made.pos.length;
const raw = (a) => Array.from({ length: a.getCount() }, (_, i) => Array.from(a.getArray().slice(i * a.getElementSize(), (i + 1) * a.getElementSize())));
const grow = (rows) => {
  for (const [i, j] of made.parents) rows.push(rows[i].map((x, k) => (x + rows[j][k]) / 2));
  return rows;
};
const store = (old, rows) => {
  const isFloat = old.getArray() instanceof Float32Array;
  const data = new (old.getArray().constructor)(rows.flat().map((x) => (isFloat ? x : Math.round(x))));
  const fresh = doc.createAccessor(old.getName()).setType(old.getType()).setArray(data).setNormalized(old.getNormalized()).setBuffer(buffer);
  if (fresh.getCount() !== count) throw new Error(`${old.getName()} : ${fresh.getCount()} éléments au lieu de ${count}`);
  return fresh;
};

/** Poids par sommet : os de l'œil rendus à la tête, moyenne des parents, quatre os les plus lourds. */
function skinning() {
  const [joints, weights] = [raw(prim.getAttribute('JOINTS_0')), raw(prim.getAttribute('WEIGHTS_0'))];
  const total = weights[0].reduce((s, x) => s + x, 0);
  const maps = joints.map((row, i) => {
    const m = new Map();
    row.forEach((b, k) => {
      const bone = made.toHead.includes(b) ? made.head : b;
      if (weights[i][k] > 0) m.set(bone, (m.get(bone) ?? 0) + weights[i][k]);
    });
    return m;
  });
  for (const [i, j] of made.parents) {
    const m = new Map();
    for (const q of [i, j]) for (const [b, w] of maps[q]) m.set(b, (m.get(b) ?? 0) + w / 2);
    maps.push(m);
  }
  const top = maps.map((m) => {
    const list = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = list.reduce((s, [, w]) => s + w, 0);
    const row = list.map(([b, w]) => [b, Math.round((w / sum) * total)]);
    row[0][1] += total - row.reduce((s, [, w]) => s + w, 0);
    while (row.length < 4) row.push([0, 0]);
    return row;
  });
  return { joints: top.map((r) => r.map(([b]) => b)), weights: top.map((r) => r.map(([, w]) => w)) };
}

const skin = skinning();
const full = (a) => (a.getArray() instanceof Float32Array ? 1 : 2 ** (a.getComponentSize() * 8 - 1) - 1);
const rowsOf = {
  POSITION: (a) => made.pos.map((p) => p.map((x, k) => ((x - M[12 + k]) / M[k * 5]) * full(a))),
  NORMAL: (a) => made.nor.map((n) => n.map((x) => x * full(a))),
  JOINTS_0: () => skin.joints,
  WEIGHTS_0: () => skin.weights,
};
for (const name of prim.listSemantics()) {
  const old = prim.getAttribute(name);
  prim.setAttribute(name, name === '_AO' ? null : store(old, rowsOf[name]?.(old) ?? grow(raw(old))));
}
for (const target of prim.listTargets()) for (const name of target.listSemantics()) target.setAttribute(name, store(target.getAttribute(name), grow(raw(target.getAttribute(name)))));
prim.setIndices(doc.createAccessor('index').setType('SCALAR').setArray(Uint16Array.from(made.index)).setBuffer(buffer));

// Cornes du bélier (maillage à part, plus lourd que tout le corps) : allégées.
const horns = root.listMeshes().find((m) => m.listPrimitives()[0]?.getMaterial()?.getName() === 'sheep_horn')?.listPrimitives()[0];
if (horns && Number(hornKeep) < 1) {
  const a = horns.getAttribute('POSITION');
  const p = new Float32Array(a.getCount() * 3);
  for (let i = 0; i < a.getCount(); i++) p.set(a.getElement(i, []), i * 3);
  const index = Uint32Array.from(horns.getIndices().getArray());
  const [less] = MeshoptSimplifier.simplify(index, p, 3, Math.floor((index.length * Number(hornKeep)) / 3) * 3, 0.02, []);
  horns.setIndices(doc.createAccessor('horn_index').setType('SCALAR').setArray(Uint16Array.from(less)).setBuffer(buffer));
  console.log(`cornes : ${index.length / 3} → ${less.length / 3} triangles`);
}
const extras = root.listScenes()[0].getExtras();
Object.assign(Object.values(extras).find((x) => x?.naturalSpeeds), { eyeBall: made.eyeBall, nostril: made.nostril });
for (const a of root.listAccessors()) if (!a.listParents().some((p) => p !== root)) a.dispose();
await io.write(out, doc);
console.log(`écrit ${out} : ${made.index.length / 3} triangles, ${count} sommets`);
