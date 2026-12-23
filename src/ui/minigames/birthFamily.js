// 💛 La fin de la naissance (birth3d.js) : toute la famille réunie, des confettis doux, la photo souvenir ; et les voix, les
// regards et les petits cœurs de toute la scène. (Ajoutés à la classe de la naissance.)

import { Vector3 } from 'three';
import { audio } from '../../game/audio.js';
import { t } from '../../i18n.js';

const TIME = { photo: 1.4 };
const VIEW = { nest: [0.42, 0.72, 1], standing: [0.3, 0.3, 1] };
const BABY_VOICE = { pitch: 1.75, gain: 0.55 };
const CONFETTI = { count: 34, colors: ['#f7b7c5', '#ffd86b', '#a9dcc3', '#b9d4f5', '#f6c79b'] };

export const FAMILY_STEPS = {
  on_family() {
    if (this.isBig && this.born < this.litter.length) this.countBorn();
    const names = this.litter.map((x) => x.name);
    const last = names.pop();
    this.ctx.hint(t('bbb_welcome', { names: names.length ? `${names.join(', ')} ${t('bbb_and')} ${last}` : last }), 'good');
    this.cover?.away();
    this.mum.look(this.middle(), { nuzzle: 0.35 });
    this.frameNurse({ dir: this.mum.isUp ? VIEW.standing : VIEW.nest });
    this.confetti();
    this.voiceOfMum();
    this.fill(1);
  },

  do_family() {
    this.puff(0.35);
    if (this.t < TIME.photo || this.ctx.done) return;
    this.sc.render();
    // (où ils sont dans l'image, de haut en bas : la photo se recadre sur eux)
    const at = this.sc.live('body') ?? this.sc.holder.position.clone();
    this.onPhoto(this.sc.canvas, 0.5 - at.lerp(this.middle(), 0.5).project(this.sc.camera).y / 2);
    this.ctx.finish(1, t('bbb_family', { n: this.litter.length }));
  },

  /** De petits papiers pastel qui tombent doucement (sans animations : aucun). */
  confetti() {
    if (this.ctx.reducedMotion) return;
    const { x0, y0, w } = this.ctx.view;
    const { count, colors } = CONFETTI;
    for (let i = 0; i < count; i++) {
      this.ctx.fx.dot(x0 + Math.random() * w, y0 - Math.random() * 90, colors[i % colors.length], 3 + Math.random() * 3, {
        vx: (Math.random() - 0.5) * 34, vy: 46 + Math.random() * 42, grav: 14, life: 3 + Math.random() * 1.6,
      });
    }
  },

  /** Le milieu des petits. */
  middle() {
    const list = this.babies.filter(Boolean);
    return list.reduce((v, b) => v.add(b.unit.holder.position), new Vector3()).multiplyScalar(1 / list.length);
  },

  // ---------------------------------------------------------------- voix et petits cœurs

  voice() {
    audio.animal?.(this.mother.species, 'happy', this.baby.baby.id, BABY_VOICE);
  },

  voiceOfMum() {
    audio.animal?.(this.mother.species, 'happy', this.mother.id, { gain: 0.6 });
  },

  lookAtBaby() {
    this.mum.look(this.baby.head(), { amount: 0.9 });
  },

  heart(p, every) {
    if (this.heartIn > 0) return;
    this.heartIn = every;
    this.ctx.fx.float(p.x, p.y - 14, this.mum.isExhaling ? '💗' : '💛', this.mum.isExhaling ? 28 : 20);
  },

  /** De petits cœurs au-dessus d'elle et des petits. */
  puff(every) {
    if (this.heartIn > 0) return;
    const list = this.babies.filter(Boolean);
    const who = Math.random() < 0.5 ? this.sc.live('head') : list[Math.floor(Math.random() * list.length)].head();
    this.heartIn = every;
    const q = this.sc.project(who ?? this.sc.holder.position);
    if (!q.behind) this.ctx.fx.float(q.x + (Math.random() - 0.5) * 20, q.y - 16, '💕', 20);
  },
};
