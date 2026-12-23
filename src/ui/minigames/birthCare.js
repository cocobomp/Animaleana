// 🧖 Le petit vient d'arriver (la naissance, birth3d.js) : on le sèche avec la serviette, on le pose contre sa maman, il
// tète. (Étapes ajoutées à la classe de la naissance.)

import { audio } from '../../game/audio.js';
import { t } from '../../i18n.js';
import { around } from './birthPlaces.js';

const TIME = { dried: 1.1, nurse: 2.2 };
/** La part de la jauge pour chacun de ces moments. */
const PART = { dry: 0.3, put: 0.65, nurse: 0.8 };
const VIEW = [0.42, 0.72, 1];
const DROPS = { chance: 0.12, least: 0.3 }; // (des gouttes s'envolent sous la serviette, de moins en moins)
const UDDER = 0.42; // (part de la hauteur de sa mère debout)

export const CARE_STEPS = {
  // ---------------------------------------------------------------- la serviette

  on_dry() {
    this.ctx.hint(t('bbb_dry', { g: this.baby.baby.sex }));
    this.gestures.use('dry');
  },

  dried(part, p) {
    const { baby } = this;
    if (baby.wet <= 0) return;
    baby.soak(Math.max(0, baby.wet - part));
    audio.chore('scrub');
    this.fill(PART.dry + (PART.put - PART.dry) * (1 - baby.wet));
    if (Math.random() < DROPS.chance * (DROPS.least + baby.wet)) this.ctx.fx.float(p.x, p.y, '💧', 15);
    if (baby.wet > 0) return;
    this.t = 0;
    this.gestures.use(null);
    this.ctx.hint(t('bbb_dried', { g: baby.baby.sex }), 'good');
    this.ctx.fx.burst(p.x, p.y, '✨', 8);
    baby.unit.mood.nod = 0.8;
    this.voice();
  },

  do_dry() {
    if (this.baby.wet <= 0 && this.t > TIME.dried * this.pace) this.enter(this.isBig ? 'name' : 'put');
  },

  // ---------------------------------------------------------------- contre sa maman, il tète

  on_put() {
    this.ctx.hint(t('bbb_put', { g: this.baby.baby.sex }));
    const { x, z } = this.places[this.born];
    const { len } = this.baby;
    const y = this.mum.ground(x, z);
    this.sc.frame(around([{ x, z, len, y }, { x: this.baby.x, z: this.baby.z, len, y }], { side: 0.5, top: 0.6 }), { dir: VIEW, pad: 1.02, half: 0.45 });
    this.gestures.use('carry');
  },

  /** Lâché : il glisse jusqu'à sa place. */
  dropped() {
    this.gestures.use(null);
    this.baby.glideTo(this.places[this.born]);
    this.isLaid = true;
  },

  do_put() {
    if (!this.isLaid || this.baby.isGliding) return;
    this.isLaid = false;
    this.enter('nurse');
  },

  on_nurse() {
    const { baby } = this;
    this.ctx.hint(t('bbb_nurse', { g: baby.baby.sex }), 'good');
    baby.nurse(true, this.isBig ? this.mum.shape.h * UDDER : null);
    this.mum.look(baby.unit.holder.position, { nuzzle: 0.4 });
    if (!this.isBig) this.frameNurse();
    this.fill(PART.nurse);
  },

  do_nurse() {
    this.puff(0.5);
    if (this.t > TIME.nurse * this.pace) this.enter(this.isBig ? 'family' : 'name');
  },
};
