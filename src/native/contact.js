// ✉️ L'adresse de contact du jeu, pour les parents (👪 Coin des parents : src/ui/parentsCorner.js).
//
// PAS ENCORE CHOISIE : tant qu'elle vaut null, aucun e-mail n'est proposé. Dans l'appli, le coin des parents dit
// « Écrivez-nous depuis la page du jeu sur l'App Store » (iPhone) ou « … sur Google Play » (Android) : les stores
// montrent un moyen de contact sur la page du jeu. Sur le site, il n'a pas de partie « Nous contacter » (les applis
// n'y sont pas encore, et le site n'a pas d'autre moyen) ; ses pages de la politique, servies en ligne à chaque mise à
// jour de main, affichent « [adresse de contact] » tant qu'elle n'y est pas écrite.
// Le jour où elle est choisie : l'écrire ICI (une seule fois, par exemple 'contact@exemple.ch'), et aussi à la place
// de « [adresse de contact] » dans public/confidentialite.html et de « [contact address] » dans public/privacy.html
// (pages sans code du jeu : chercher « ADRESSE DE CONTACT » dans ces deux fichiers).

/** L'adresse e-mail de contact, ou null (pas encore choisie). */
export const CONTACT_EMAIL = null;

/** Une adresse e-mail qui a l'air vraie (rien d'autre ne part dans un lien mailto:). */
export const validEmail = (s) => typeof s === 'string' && /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/.test(s);

/** Le lien mailto: vers cette adresse (avec un sujet), ou null si elle n'est pas choisie ou pas valable. */
export function mailtoUrl(email = CONTACT_EMAIL, subject = 'La ferme à Madichelle') {
  if (!validEmail(email)) return null;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}
