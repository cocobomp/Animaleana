// ✉️ L'adresse de contact du jeu, pour les parents (👪 Coin des parents : src/ui/parentsCorner.js).
//
// La même adresse est écrite en texte dans public/confidentialite.html, public/privacy.html, public/assistance.html et
// public/support.html (chercher « ADRESSE DE CONTACT ») : la changer aux cinq endroits. Si elle vaut null, aucun e-mail n'est proposé, et le coin
// des parents de l'appli renvoie vers la page du jeu sur le store.

/** L'adresse e-mail de contact, ou null (aucune). */
export const CONTACT_EMAIL = 'bompard.digital@gmail.com';

/** Une adresse e-mail qui a l'air vraie (rien d'autre ne part dans un lien mailto:). */
export const validEmail = (s) => typeof s === 'string' && /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[A-Za-z]{2,}$/.test(s);

/** Le lien mailto: vers cette adresse (avec un sujet), ou null si elle est absente ou pas valable. */
export function mailtoUrl(email = CONTACT_EMAIL, subject = 'La ferme à Madichelle') {
  if (!validEmail(email)) return null;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}`;
}
