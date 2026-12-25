// Distance signée à une vraie peau, faite des plans de ses sommets proches (1 / distance⁶) : les mèches de la nuque du
// cheval s'y couchent (horseReal.js pollCards). Les sommets retenus sont recopiés côte à côte, et la dernière place
// demandée est gardée : on demande presque toujours la distance, puis la pente, au même endroit.

const STRIDE = 6; // position, normale
const TOUCH = 1e-5; // (m²) : pas de division par zéro sur un sommet

/** pos, nrm : tableaux (x, y, z) ; on : les sommets retenus. Renvoie field(p) → distance ; field.grad(p, out) → pente. */
export function skinField(pos, nrm, on) {
  const near = new Float64Array(on.length * STRIDE);
  on.forEach((v, k) => {
    for (let c = 0; c < 3; c++) {
      near[k * STRIDE + c] = pos[v * 3 + c];
      near[k * STRIDE + 3 + c] = nrm[v * 3 + c];
    }
  });
  const last = { x: NaN, y: NaN, z: NaN, dist: 0, nx: 0, ny: 0, nz: 0 };
  const measure = ({ x, y, z }) => {
    let sum = 0;
    let dist = 0;
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let o = 0; o < near.length; o += STRIDE) {
      const dx = x - near[o];
      const dy = y - near[o + 1];
      const dz = z - near[o + 2];
      const q = dx * dx + dy * dy + dz * dz + TOUCH;
      const w = 1 / (q * q * q);
      const a = near[o + 3];
      const b = near[o + 4];
      const c = near[o + 5];
      sum += w;
      dist += w * (dx * a + dy * b + dz * c);
      nx += w * a;
      ny += w * b;
      nz += w * c;
    }
    Object.assign(last, { x, y, z, dist: dist / sum, nx, ny, nz });
  };
  const field = (p) => {
    if (p.x !== last.x || p.y !== last.y || p.z !== last.z) measure(p);
    return last.dist;
  };
  field.grad = (p, out) => {
    field(p);
    return out.set(last.nx, last.ny, last.nz).normalize();
  };
  return field;
}
