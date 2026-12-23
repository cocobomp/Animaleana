// La plaque à son nom sur la clôture du pré (stall.js, farmBarn.js) : toujours lisible, ou absente.

import * as THREE from 'three';

const HEAD_ROOM = 0.34; // m autour du milieu de sa tête
const UNREADABLE = 10; // (une seule gêne)
const RESEARCH_MOVE = 0.15 ** 2; // m²

/**
 * Dans le pré, la plaque à son nom est vissée sur la lisse du haut de la clôture du fond, juste derrière l'encolure :
 * la tête et le cou du cheval la cachaient (on lisait « nnerre »). Une fois la caméra posée (et à chaque nouveau
 * cadrage), elle glisse le long de la lisse jusqu'à la place la plus proche où on la lit en entier : dans l'image,
 * sous les réglettes du haut, et rien de l'animal devant elle, ni sa tête, qui bouge, tout près. Aucune place où la lire :
 * pas de plaque (un bout de nom derrière sa tête ne dit rien). Renvoie fit(stage).
 */
export function railPlateFitter(plate, rail) {
  let isCrowded = false; // (rien ne va d'emblée à ce cadrage : on ne cherche à nouveau que si la caméra bouge vraiment)
  const lastCam = new THREE.Vector3(1e9, 0, 0);
  let lastKey = '';
  const ray = new THREE.Ray();
  const c = new THREE.Vector3();
  /** Ce qui gêne la lecture de la plaque centrée en x : 0 si on la lit en entier ; on cesse de compter à limit. */
  const bad = (st, x, limit = Infinity) => {
    const v = st.view;
    const { y, z } = plate.position;
    let n = 0;
    for (const [dx, dy] of [[-0.31, -0.1], [0.31, -0.1], [-0.31, 0.1], [0.31, 0.1]]) {
      const q = st.project(c.set(x + dx, y + dy, z + 0.02));
      if (q.behind || q.x < v.x0 + 6 || q.x > v.x1 - 6 || q.y < v.y0 + 70 || q.y > v.y1 - 20) n += 2;
    }
    const head = st.live?.('head');
    if (head) {
      const at = st.project(head);
      const reach = st.projectRadius(head, HEAD_ROOM * (st.double?.scale ?? 1));
      for (const dx of [-0.28, 0, 0.28]) {
        const q = st.project(c.set(x + dx, y, z + 0.02));
        if (Math.hypot(q.x - at.x, q.y - at.y) < reach) n++;
      }
    }
    const cam = st.camera.position;
    for (const dx of [-0.28, -0.14, 0, 0.14, 0.28]) {
      for (const dy of [-0.05, 0.05]) {
        // (chaque rayon teste tout le pelage : inutile dès que la place est moins bonne que la meilleure)
        if (n >= limit) return n;
        c.set(x + dx, y + dy, z + 0.02);
        const d = c.distanceTo(cam);
        ray.set(cam, c.clone().sub(cam).normalize());
        const h = st.proxy?.hit?.(ray, -9, 1e9);
        if (h && h.point.distanceTo(cam) < d - 0.04) n++;
      }
    }
    return n;
  };
  return (st) => {
    if (!st.view || !st.proxy) return;
    const key = `${Math.round(st.viewY ?? 0)}|${st.size?.w}|${st.size?.h}|${st.view?.y0}`;
    if (st.camera.position.distanceToSquared(lastCam) < (isCrowded ? RESEARCH_MOVE : 1e-4) && key === lastKey) return;
    lastCam.copy(st.camera.position);
    lastKey = key;
    plate.parent?.updateMatrixWorld(true);
    // (la place la plus lisible, la plus proche de la sienne ; à défaut d'une place parfaite, la moins gênée)
    let best = { x: plate.position.x, s: bad(st, plate.position.x) * 10 };
    isCrowded = best.s > 0;
    plate.visible = true;
    if (!isCrowded) return;
    for (let x = rail.x0; x <= rail.x1; x += 0.1) {
      const cost = Math.abs(x - rail.x) * 0.5;
      if (cost >= best.s) continue;
      const sc = bad(st, x, (best.s - cost) / 10) * 10 + cost;
      if (sc < best.s) best = { x, s: sc };
    }
    plate.position.x = best.x;
    plate.visible = best.s < UNREADABLE;
  };
}
