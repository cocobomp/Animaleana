// 📷 « D'après une photo » : envoie la photo recadrée au relais (relay/photo), qui dit quel animal c'est. Le jeu ne
// contient aucune clé : le relais est branché à un modèle de vision gratuit, ne garde pas la photo et compte les envois
// (20 par jour et par adresse). Seulement sur le site : l'appli des stores n'envoie rien sur Internet.

import { APP } from '../native/platform.js';

/** VITE_PHOTO_RELAY : un relais lancé sur cet ordinateur, pour essayer (relay/photo/README.md). */
export const RELAY_URL = import.meta.env?.VITE_PHOTO_RELAY || 'https://photo-ferme.bompard-digital.ch/';
/** Le modèle répond d'habitude en 2 à 4 secondes, parfois en 20. */
const TIMEOUT_MS = 40_000;
/** Ce que le relais refuse en le disant ; tout le reste est « offline » (pas de réseau, relais arrêté, trop long). */
const REFUSALS = new Set(['person', 'everyone', 'busy', 'photo']);

export function photoPetAvailable(loc = globalThis.location) {
  return !APP.native && /^https?:$/.test(loc?.protocol ?? '');
}

/** Un signal qui s'arrête avec le premier des deux : l'annulation du joueur, ou le délai. */
function limitTime(signal, ms) {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, ms);
  signal?.addEventListener('abort', stop, { once: true });
  const release = () => {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  };
  return { signal: controller.signal, release };
}

/**
 * Demande quel animal est sur la photo (un Blob JPEG). Renvoie { found } (null : pas d'animal de la ferme) ou
 * { reason } : 'person', 'everyone' (limite du jour), 'busy', 'photo', 'offline'. Ne lève jamais d'erreur, sauf
 * AbortError si signal est annulé (le joueur a fermé l'écran).
 */
export async function askPhotoPet(photo, { signal, fetcher = globalThis.fetch } = {}) {
  const limit = limitTime(signal, TIMEOUT_MS);
  try {
    const response = await fetcher(RELAY_URL, {
      method: 'POST', body: photo, credentials: 'omit', referrerPolicy: 'origin', headers: { 'Content-Type': 'image/jpeg' },
      signal: limit.signal,
    });
    const answer = await response.json();
    if (response.ok && 'found' in answer) return { found: answer.found };
    return { reason: REFUSALS.has(answer.reason) ? answer.reason : 'offline' };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { reason: 'offline' };
  } finally {
    limit.release();
  }
}
