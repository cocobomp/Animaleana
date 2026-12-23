// 🐴 Le poulain et le veau sur leurs pattes toutes neuves (la naissance, birth3d.js) : il essaie de se lever, retombe,
// on l'encourage, il y arrive ; sa mère se lève à son tour, et il marche jusqu'à elle pour téter. (Les étapes sont ajoutées
// à celles de la naissance.)

import { t } from '../../i18n.js';
import { around, standingNurse } from './birthPlaces.js';

const VIEW = [0.3, 0.3, 1];
/** Au premier essai il se redresse à peine, au deuxième presque (s) ; au troisième il est debout. */
const TRIES = [0.75, 1.1];
const TIME = { fall: 1.5, up: 1.4, rise: 3, longest: 9 };
const PART = 0.92; // (de la jauge)

export const RISE_STEPS = {
  on_stand() {
    this.tries ??= 0;
    this.isTrying = false;
    this.ctx.hint(t('bbb_stand', { g: this.baby.baby.sex }));
    this.frameBaby({ side: 0.72, top: 1.15, dir: VIEW });
    this.ctx.button(t('bbb_standBtn'), { cls: 'primary', onTap: () => this.cheer() });
    this.fill(PART);
  },

  cheer() {
    if (this.isTrying) return;
    this.isTrying = true;
    this.t = 0;
    this.ctx.clearButtons();
    this.baby.stand(true);
    const p = this.sc.project(this.baby.head());
    this.ctx.fx.burst(p.x, p.y - 20, '👏', 4);
    this.voice();
  },

  do_stand() {
    if (!this.isTrying) return;
    const isLast = this.tries >= TRIES.length;
    if (!isLast && this.t > TRIES[this.tries]) {
      this.tries += 1;
      this.baby.stand(false);
      this.enter('fall');
    } else if (isLast && (this.baby.isUp || this.t > TIME.longest)) this.enter('up');
  },

  on_fall() {
    this.ctx.hint(t('bbb_fall'));
  },

  do_fall() {
    if (this.t > TIME.fall) this.enter('stand');
  },

  on_up() {
    this.ctx.hint(t('bbb_up', { g: this.baby.baby.sex }), 'good');
    const p = this.sc.project(this.baby.head());
    this.ctx.fx.burst(p.x, p.y - 20, '🎉', 9);
    this.voice();
    this.mum.getUp();
    this.voiceOfMum();
  },

  /** Sa mère se lève aussi ; il marche jusqu'à elle, sur ses longues jambes. */
  do_up() {
    if (this.t < TIME.up) return;
    if (!this.goal) {
      this.goal = standingNurse(this.mum, this.baby);
      this.baby.walk.go(this.goal.x, this.goal.z, { k: 0.8, face: this.goal.heading });
      this.sc.frame([...this.mum.points(0.45), ...around([{ x: this.goal.x, z: this.goal.z, len: this.baby.len }], { side: 0.5, top: 1 })], { dir: VIEW, pad: 1.02, half: 0.8 });
    }
    this.lookAtBaby();
    if (this.t > TIME.rise && (this.baby.walk.isThere || this.t > TIME.longest)) this.enter('nurse');
  },
};
