// 🌲 Le cross depuis le menu : on est en selle, au petit galop, à quelques foulées du tronc n° 1 (règles et chrono :
// src/sim/crossCourse.js, src/game/FreeJumps.js).
import { t, ta } from '../../i18n.js';
import { logSpots } from '../../sim/freeJumps.js';
import { h } from '../../ui/dom.js';

const RUN_UP = 17; // (m d'élan)

function fade(ui) {
  const veil = h('div', { class: 'actv-fade' });
  ui.root.append(veil);
  setTimeout(() => veil.remove(), 700);
}

export function startCross(game, animal) {
  const e = game.entities.get(animal.id);
  const [log] = logSpots();
  const x = log.x - Math.sin(log.heading) * RUN_UP;
  const z = log.z - Math.cos(log.heading) * RUN_UP;
  const { player, ui } = game;
  ui.closePanel();
  if (player.mount && player.mount !== e) game.dismount();
  if (!player.mount) {
    e.position.set(x, 0, z);
    if (!game.ride(animal)) return false;
  }
  player.cancelGoTo();
  player.root.position.set(x, game.world.heightAt(x, z), z);
  player.heading = log.heading;
  player.speed = 0;
  e.position.copy(player.root.position);
  e.heading = log.heading;
  game.rig.yaw = log.heading;
  game.rig.reset();
  game.setRideGait?.('canter');
  fade(ui);
  ui.toast(game.profile.cross ? ta('we_crossGo', animal) : t('we_crossGo'), 6500);
  return true;
}
