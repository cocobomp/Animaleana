// 👆 Ce qui est à portée de main, pour le bouton vert (la règle : src/sim/focusChoice.js) : un animal, une aide, un maître en
// visite, le bonhomme de neige, une porte ou un coin de la maison.
import { FocusChoice } from '../sim/focusChoice.js';
import { SNOWMAN } from '../sim/snowman.js';

/** (m) D'où on commence à viser. */
const REACH = { animal: 1.6, helper: 1.4, visitor: 2.4, door: 3, snowman: SNOWMAN.reach };
/** (m) Une porte passe après les animaux, et celui qui marche au pied après celui vers qui on va. */
const ASIDE = 1;
const HELPER_RADIUS = 0.4;
/** (m) Au-delà de sa portée et de cette marge, on ne le regarde même pas. */
const MARGIN = 2;
const WALKING = 0.3; // (m/s)

/** 1 droit devant, -1 dans son dos ; à moins d'un mètre, le sens compte de moins en moins. */
function facingOf({ heading }, x, z, far) {
  if (!far) return 1;
  const ahead = (x * Math.sin(heading) + z * Math.cos(heading)) / far;
  return 1 - (1 - ahead) * Math.min(1, far);
}

/** Ce que le bouton vise à cette image, ou null. */
export function nearFocus(game, dt) {
  const { player } = game;
  const pp = player.position;
  const things = [];
  const add = (who, focus, { at = who.position, radius = 0, reach, aside }) => {
    const x = at.x - pp.x;
    const z = at.z - pp.z;
    const far = Math.hypot(x, z);
    if (far - radius < reach + MARGIN) things.push({ who, focus, d: far - radius, reach, aside, facing: facingOf(player, x, z, far) });
  };
  for (const e of game.entities.values()) {
    if (e.inside || e.bagged || e.isNameless) continue; // rangé dans la maison des animaux ; 🎒 le chat dans le sac à dos ; 🏘️ en promenade en ville
    add(e, { kind: 'animal', entity: e }, { radius: e.radius, reach: REACH.animal, aside: e.data.following ? ASIDE : 0 });
  }
  for (const hp of game.helpers.values()) add(hp, { kind: 'helper', helper: hp, id: hp.data.id }, { radius: HELPER_RADIUS, reach: REACH.helper });
  const visitor = game.dogTrainer.focusNear(pp); // (maître en visite, éducateur canin)
  if (visitor) things.push({ who: visitor.focus.key, focus: visitor.focus, d: visitor.d, reach: REACH.visitor });
  const snow = game.snowman?.focusNear(pp); // ⛄ (le tas de neige, le bonhomme pas fini : src/game/Snowman.js)
  if (snow) things.push({ who: 'snowman', focus: snow.focus, d: snow.d, reach: REACH.snowman });
  for (const it of game.world.interactables) add(it, it, { at: it, reach: REACH.door, aside: ASIDE });
  game.focusChoice ??= new FocusChoice();
  return game.focusChoice.pick(things, dt, player.speed > WALKING)?.focus ?? null;
}
