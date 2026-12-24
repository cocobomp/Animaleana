// 🎥 Les vues à cheval à la ferme : derrière le cheval, entre ses oreilles (CameraRig en 1re personne : la vue de la
// selle, RIDE_FP de src/game/Player.js), ou de côté (CameraRig.sideRide). En selle, le bouton 🎥 (et la touche C)
// passe à la vue suivante et la garde dans la partie ; à pied, il garde son rôle (1re ou 3e personne). En descendant
// de cheval, on retrouve la vue à pied d'avant. Logique : src/sim/rideViews.js. Branché par Game (game.rideCamera).

import { savedRideView, nextRideView, rigOfView } from '../sim/rideViews.js';
import { t } from '../i18n.js';

const TOAST_MS = 1600;

export class RideCamera {
  constructor(game) {
    this.game = game;
    this.riding = false;
  }

  /** En selle (et pas dans une activité qui mène sa propre caméra) ? */
  canChoose() {
    const g = this.game;
    return !!g.player?.mount && !g.activities?.session && !g.tripFlow?.active;
  }

  get view() {
    return savedRideView(this.game.profile?.settings);
  }

  /** À chaque image : on monte → la vue à cheval gardée ; on descend → la vue à pied d'avant. */
  update() {
    const riding = this.canChoose();
    if (riding === this.riding) return;
    this.riding = riding;
    const rig = this.game.rig;
    if (riding) {
      this.apply(this.view);
      rig.settle?.start(); // (elle passe derrière le cheval, en douceur)
    } else {
      rig.mode = this.game.profile?.settings?.camera ?? 'third';
      rig.sideRide = false;
    }
  }

  apply(view) {
    const rig = this.game.rig;
    const want = rigOfView(view);
    rig.mode = want.mode;
    rig.sideRide = want.side;
    // (entre les oreilles : on regarde tout de suite droit devant le cheval)
    const pl = this.game.player;
    if (want.mode === 'first' && pl) {
      rig.yaw = pl.heading;
      rig.fpPitch = 0;
    }
  }

  /** 🎥 en selle : la vue suivante (gardée). Renvoie false à pied (le bouton garde son rôle d'avant). */
  cycle() {
    if (!this.canChoose()) return false;
    const view = nextRideView(this.view);
    this.game.profile.settings.rideView = view;
    this.riding = true;
    this.apply(view);
    this.game.ui?.toast?.(`🎥 ${t(`rv_${view}`)}`, TOAST_MS);
    return true;
  }
}
