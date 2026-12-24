// 🧑‍🏫 Cours d'équitation (partie 3D) : un élève (un visiteur, comme les clients : src/game/Clients.js VisitorEntity)
// arrive à la ferme, le jour, et attend près de la carrière. On lui parle (toucher, ou la fiche) : on choisit un
// cheval calme à sa taille, on le panse et on le selle, puis le cours se joue dans la carrière (src/game/TeachSession.js).
// Logique : src/sim/ridingSchool.js ; fiche : src/ui/ridingSchool.js. Branché par Game (game.ridingSchool).

import { VisitorEntity, VISITOR_PATH } from './Clients.js';
import { SHOWGROUND } from '../sim/activities.js';
import { rsState, visitDue, nextVisitor, waitingStudent, sendAway, SCHOOL } from '../sim/ridingSchool.js';
import { isNight } from '../sim/time.js';
import { openRidingSchool } from '../ui/ridingSchool.js';
import { t } from '../i18n.js';
import { hasHorses } from '../sim/species.js'; // (ferme sans chevaux : rien de ce qui se monte)

/** Où l'élève attend : devant l'entrée de la carrière. */
export const STUDENT_SPOT = { x: SHOWGROUND.x + SHOWGROUND.hw + 3, z: SHOWGROUND.z + 3 };
const CHECK_EVERY = 1; // s réelles entre deux regards sur l'horloge
const ARRIVAL_CHANCE = 0.3; // à chaque regard, quand un élève peut venir
const SMALL_SCALE = 0.72; // un petit élève (enfant) : avatar à cette taille
const TOAST_MS = 5000;

/** Le visiteur d'un élève (même apparence à chaque visite). */
export function studentOwner(s) {
  let seed = 0;
  for (const ch of s.id) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  // Un petit élève est un enfant (corps d'enfant) ; les autres, des adultes.
  return { name: s.name, sex: s.sex, seed, rides: true, ...(s.height === 'small' ? { body: 'child' } : {}) };
}

export function studentScale(s) {
  return s.height === 'small' ? SMALL_SCALE : 1;
}

export class RidingSchool {
  constructor(game) {
    this.game = game;
    this.visitor = null; // { npc, id }
    this.acc = 0;
    this.lesson = null; // la séance en cours (TeachSession)
  }

  get st() {
    return rsState(this.game.profile);
  }

  /** Peut-on donner des cours ici et maintenant ? null si oui, sinon la raison (clé de texte). */
  blocked() {
    const g = this.game;
    if (g.level < SCHOOL.minPlayerLevel) return 'rs_locked';
    if (!g.isHome) return 'rs_away';
    if (isNight(g.profile.clock, g.sun)) return 'rs_night';
    return null;
  }

  update(dt) {
    const g = this.game;
    if (!g.running || !g.profile) return;
    this.visitor?.npc.update(dt);
    this.acc += dt;
    if (this.acc < CHECK_EVERY) return;
    this.acc = 0;
    const p = g.profile;
    const waiting = waitingStudent(p);
    // (partie rechargée ou retour de voyage : l'élève qui attendait est de nouveau là)
    if (waiting && !this.visitor && g.isHome && !this.lesson) this.spawn(waiting, true);
    if (!g.isHome && this.visitor) this.clear();
    if (waiting && isNight(p.clock, g.sun) && !this.lesson) this.goHome();
    if (this.blocked() || waiting || this.lesson || g.activities?.active || g.ui.isBlocking?.()) return;
    if (g.arrivals?.free() === false) return;
    const due = hasHorses(p) && visitDue(p, { clock: p.clock, hour: g.hour, night: false });
    if (due && Math.random() < ARRIVAL_CHANCE) this.arrive();
  }

  /** Un élève arrive (ou on l'appelle depuis la fiche). */
  arrive() {
    const g = this.game;
    const s = nextVisitor(g.profile);
    g.arrivals?.note?.();
    this.spawn(s, false);
    g.ui.toast(t('rs_arrived', { name: s.name, g: s.sex }), TOAST_MS);
    g.save();
    return s;
  }

  spawn(s, already) {
    this.clear();
    const g = this.game;
    const npc = new VisitorEntity(g, studentOwner(s));
    npc.avatar.root.scale.setScalar(studentScale(s));
    const { GATE, WAY } = VISITOR_PATH;
    if (already) npc.place(STUDENT_SPOT.x, STUDENT_SPOT.z);
    else npc.place(GATE.x, GATE.z);
    npc.walk(already ? [] : [WAY, STUDENT_SPOT], () => {
      npc.waving = true;
      npc.lookAt(g.player.position.x, g.player.position.z);
    });
    npc.bubble.visible = true;
    this.visitor = { npc, id: s.id };
  }

  /** L'élève (et celui qui repartait) quitte la scène tout de suite : voyage, autre lieu, autre partie. */
  clear() {
    this.visitor?.npc.dispose();
    this.visitor = null;
    this.leaving?.npc.dispose();
    this.leaving = null;
  }

  /** L'élève repart (sans cours, ou après) : il marche jusqu'au portail. */
  goHome(clock = this.game.profile.clock) {
    const v = this.visitor;
    sendAway(this.game.profile, clock);
    if (!v) return;
    this.visitor = null;
    v.npc.bubble.visible = false;
    v.npc.waving = false;
    const leaving = { npc: v.npc };
    this.leaving = leaving;
    v.npc.walk([VISITOR_PATH.WAY, VISITOR_PATH.GATE], () => {
      v.npc.dispose();
      if (this.leaving === leaving) this.leaving = null;
    });
  }

  /** Les élèves qui partent continuent de marcher (Game.frame). */
  updateLeaving(dt) {
    this.leaving?.npc.update(dt);
  }

  /** Toucher l'élève : on va lui parler. */
  onTap(raycaster) {
    const v = this.visitor;
    if (!v || this.lesson) return false;
    if (!raycaster.intersectObject(v.npc.root, true).length) return false;
    const g = this.game;
    g.walkTo(v.npc.position, 1.8, () => openRidingSchool(g.ui), true);
    return true;
  }

  focusNear(pp) {
    const v = this.visitor;
    if (!v || this.lesson) return null;
    const d = Math.hypot(v.npc.position.x - pp.x, v.npc.position.z - pp.z);
    return d < 2.6 ? { kind: 'ridingStudent', key: 'rs' } : null;
  }

  /** Le cours commence : l'élève monte sur le cheval choisi, dans la carrière. */
  startLesson(horse) {
    const g = this.game;
    const s = waitingStudent(g.profile);
    if (!s || !horse) return null;
    const session = g.activities.start('teach', { animal: horse, student: s, school: this });
    if (!session) return null;
    this.lesson = session;
    if (this.visitor) this.visitor.npc.root.visible = false;
    return session;
  }

  /** Fin du cours (ou arrêté) : l'élève redescend et repart. */
  endLesson() {
    this.lesson = null;
    if (this.visitor) {
      this.visitor.npc.root.visible = true;
      this.visitor.npc.place(STUDENT_SPOT.x, STUDENT_SPOT.z);
    }
    this.goHome();
  }
}
