// Le compteur du jour (un seul objet Durable Object pour tout le relais) : combien de photos ont été lues, par
// personne et en tout. Il ne garde ni photo ni adresse : une empreinte de l'adresse, mélangée à un sel tiré au hasard
// chaque jour (impossible de relier deux jours), et tout est effacé à minuit UTC.

import { DurableObject } from 'cloudflare:workers';
import { countPhoto, dayOf, emptyDay, nextMidnight } from './rules.js';

const KEY = 'today';
const FINGERPRINT_BYTES = 12;
const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

async function fingerprint(salt, address) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${address}`));
  return toHex(new Uint8Array(hash).slice(0, FINGERPRINT_BYTES));
}

export class DayCounter extends DurableObject {
  /** Une photo de plus pour cette adresse : { reason, left } (voir countPhoto). */
  async take(address, limits) {
    const now = Date.now();
    const today = await this.today(now);
    const { state, reason, left } = countPhoto(today, await fingerprint(today.salt, address), limits);
    if (!reason) await this.ctx.storage.put(KEY, state);
    return { reason, left };
  }

  async today(now) {
    const saved = await this.ctx.storage.get(KEY);
    if (saved?.day === dayOf(now)) return saved;
    await this.ctx.storage.setAlarm(nextMidnight(now));
    return emptyDay(dayOf(now), toHex(crypto.getRandomValues(new Uint8Array(16))));
  }

  /** Minuit : on efface tout, même si personne ne revient. */
  async alarm() {
    await this.ctx.storage.deleteAll();
  }
}
