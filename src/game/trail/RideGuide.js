// Ce qui montre la suite d'une balade : la lueur des panneaux du chemin, et la grosse flèche orange seulement quand on en a
// besoin (wayHelp.js), ou au-dessus de quelqu'un à aider.

import { guideArrow } from '../models/course.js';
import { WayHelp } from './wayHelp.js';

const ORANGE = 0xff8a1f;
const LEAD = 9; // (m devant nous, le long du chemin)
const FLOAT = { way: 2.7, someone: 3 }; // (m au-dessus du sol)
const BOB = { pace: 4, by: 0.25 };
const BIG = 1.4;

export class RideGuide {
  constructor(group, scenery) {
    Object.assign(this, { scenery, help: new WayHelp(), arrow: guideArrow(ORANGE) });
    this.arrow.visible = false;
    group.add(this.arrow);
  }

  /**
   * À chaque image. position, speed : les nôtres ; next : la prochaine étape ; someone : la place de quelqu'un à aider, ou
   * null ; isBusy : il y a quelque chose à faire ici ; time : l'horloge de la séance.
   */
  update(dt, { position, speed, next, someone = null, isBusy = false, time }) {
    const { away, ahead } = this.scenery.bearings(position, next);
    const isNeeded = this.help.step(dt, { away, speed, isBusy: isBusy || !!someone });
    this.arrow.visible = isNeeded || !!someone;
    if (!this.arrow.visible) return;
    const { x, z } = someone ?? ahead(LEAD);
    const up = someone ? FLOAT.someone : FLOAT.way;
    this.arrow.position.set(x, this.scenery.ground(x, z) + up + Math.sin(time * BOB.pace) * BOB.by, z);
    this.arrow.scale.setScalar(someone ? BIG : 1);
  }
}
