// Poser un repère de balade à sa place : le moulin, le vieux chêne et sa balançoire, le point de vue, le cairn fleuri. Leur
// allure suit le pays (landmarkLooks.js) ; leurs arbres et leurs fleurs rejoignent les bois de la balade.

import { windPump } from '../western/windPump.js';
import { cairn } from './cairn.js';
import { millOf, MILLS, shadeOf } from './landmarkLooks.js';
import { lookout } from './lookout.js';
import { OAK_SIZE, oldOak } from './oldOak.js';
import { oldMill } from './oldMill.js';

const PUMP = { size: 1.2, room: 1.5 }; // (l'éolienne : taille, et demi-largeur à contourner, m)
const TRUNK = 0.75;
const BENCH = { wide: 1.2, shade: [-2.1, -1.5] }; // (m ; l'arbre du banc : à gauche et derrière)
const CAIRN = 1.25;
const OAK_SHAPE = 0.01; // (le tirage de grove.js qui donne le plus large des chênes)

/** Un point du repère local (x à droite, z devant) de { x, z, turn }. */
const local = ({ x, z, turn }, lx, lz) => ({ x: x + lx * Math.cos(turn) + lz * Math.sin(turn), z: z - lx * Math.sin(turn) + lz * Math.cos(turn) });

const POSE = {
  windmill(scenery, spot) {
    const look = MILLS[millOf(scenery.place)];
    if (look) {
      scenery.root.add(oldMill(scenery.site, scenery.batch, spot, { look, common: scenery.M }));
      return;
    }
    const pump = windPump();
    pump.position.set(spot.x, scenery.ground(spot.x, spot.z) - 0.05, spot.z);
    pump.rotation.y = spot.turn;
    pump.scale.setScalar(PUMP.size);
    scenery.root.add(pump);
    scenery.movers.push((dt, time) => pump.userData.turn(dt, time));
    scenery.block(spot, PUMP.room);
  },

  oldTree(scenery, spot) {
    const { bark, swing } = oldOak(spot, scenery.ground);
    bark.forEach((g) => scenery.batch.add(g, scenery.M.bark));
    scenery.root.add(swing);
    scenery.plant('deciduous', [{ ...spot, s: OAK_SIZE, r: OAK_SHAPE, species: 'oak' }]);
    scenery.block(spot, TRUNK);
  },

  viewpoint(scenery, spot) {
    scenery.root.add(lookout(scenery.batch, spot, scenery));
    const [species, size] = shadeOf(scenery.place);
    scenery.plant('deciduous', [{ ...local(spot, ...BENCH.shade), s: size, r: spot.turn, species }]);
    scenery.block(spot, BENCH.wide);
  },

  cairn(scenery, spot) {
    const { group, flowers } = cairn(spot, scenery);
    scenery.root.add(group);
    const isWinter = scenery.world.season === 'winter';
    scenery.plant('meadow', flowers, isWinter ? { heather: 1 } : { daisies: 3, poppies: 2, heather: 1 });
    scenery.block(spot, CAIRN);
  },
};

/** Le repère id (src/sim/activities.js) en spot { x, z, turn }. */
export const placeLandmark = (scenery, id, spot) => POSE[id](scenery, spot);
