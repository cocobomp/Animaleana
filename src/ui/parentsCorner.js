// 👪 Le coin des parents (⚙️ Réglages, ❓ Aide et écran des profils) : ce que le jeu fait des données, où sont les
// parties, la politique de confidentialité complète lue DANS le jeu (public/confidentialite.html, public/privacy.html :
// même adresse que le jeu, aucune navigation hors de lui), et comment nous écrire (src/native/contact.js).
// Dans l'appli des stores : rien ne quitte l'appareil. Sur le site : la sauvegarde en ligne et « 💌 Ton avis »,
// facultatives, sont expliquées. Ce qui sort du jeu (e-mail, lien) passe par le contrôle parental (src/ui/parentGate.js).

import { h } from './dom.js';
import { t, getLang } from '../i18n.js';
import { APP } from '../native/platform.js';
import { CONTACT_EMAIL, mailtoUrl } from '../native/contact.js';
import { openOutside } from './parentGate.js';

/** Les deux pages de la politique de confidentialité (dans public/ : servies avec le jeu, et dans l'appli). */
export const POLICY_PAGES = { fr: 'confidentialite.html', en: 'privacy.html' };
/** Leur adresse sur le site (pour la version « à emporter », ouverte comme fichier, qui ne les a pas). */
export const POLICY_SITE = 'https://lafermeamadichelle.web.app/';

/** La page de la politique dans la langue du jeu : « ./confidentialite.html » ou « ./privacy.html ». */
export const policyPage = (lang = getLang()) => `./${POLICY_PAGES[lang] ?? POLICY_PAGES.fr}`;

/** Une adresse est-elle une des pages de la politique, à la même adresse que le jeu (base) ? */
export function isPolicyPage(href, base = globalThis.location?.href) {
  try {
    const u = new URL(href, base);
    const b = new URL(base);
    return u.origin === b.origin && Object.values(POLICY_PAGES).some((f) => u.pathname.endsWith(`/${f}`));
  } catch {
    return false;
  }
}

/**
 * Dans la page de la politique (cadre, même adresse que le jeu) : un lien vers l'autre langue reste dans le cadre ;
 * tout autre lien (il n'y en a pas, mais une page modifiée un jour pourrait en avoir) passe par leave(url), donc par
 * le contrôle parental, au lieu de sortir du jeu. Renvoie false si le document n'est pas lisible.
 */
export function guardPolicyLinks(doc, leave, base = doc?.baseURI ?? globalThis.location?.href) {
  if (!doc?.addEventListener) return false;
  doc.addEventListener('click', (e) => {
    const a = e.target?.closest?.('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || isPolicyPage(href, base)) return;
    e.preventDefault();
    leave(new URL(href, base).href);
  });
  return true;
}

/** La version « à emporter » (un fichier ouvert depuis le disque) n'a pas les pages de la politique à côté d'elle. */
const policyHere = () => globalThis.location?.protocol !== 'file:';

/** Remplace le contenu (listes aplaties ; rien pour null, que replaceChildren écrirait « null »). */
const fill = (root, ...nodes) => root.replaceChildren(...nodes.flat(Infinity).filter((n) => n !== null && n !== undefined && n !== false));

/**
 * Ouvre le coin des parents (une fenêtre). opts : view ('home' ou 'policy'), email (l'adresse de contact :
 * CONTACT_EMAIL, null tant qu'elle n'est pas choisie), outside (le contrôle parental puis l'ouverture : tests).
 */
export function openParentsCorner(ui, { view = 'home', email = CONTACT_EMAIL, outside = openOutside } = {}) {
  const opts = { email, outside };
  const root = h('div', { class: 'par-sheet' });
  // Ce qui sort du jeu : la fenêtre se ferme, le contrôle parental la remplace, puis elle revient (même vue).
  const leave = (url, back) => {
    ui.hideModal();
    Promise.resolve(outside(ui, url)).catch(() => false).finally(() => openParentsCorner(ui, { ...opts, view: back }));
  };
  const closeBtn = (primary) => h('button', { type: 'button', class: primary ? 'primary' : '', 'data-escape': primary ? true : null, onClick: () => ui.hideModal() }, t('close'));

  const home = () => {
    root.classList.remove('par-wide');
    const mail = mailtoUrl(email);
    fill(root,
      h('h2', { class: 'par-title' }, `👪 ${t('par_title')}`),
      h('p', { class: 'note par-intro' }, t('par_intro')),
      h('h3', {}, `🔒 ${t('par_dataTitle')}`),
      h('p', { class: 'par-data' }, t(APP.native ? 'par_dataApp' : 'par_dataWeb')),
      APP.native ? h('p', { class: 'note par-links' }, t('par_linksGated')) : null,
      h('h3', {}, `💾 ${t('par_savesTitle')}`),
      h('p', { class: 'par-saves' }, t(APP.native ? 'par_savesApp' : 'par_savesWeb')),
      h('h3', {}, `📄 ${t('par_policyTitle')}`),
      policyHere()
        ? [h('p', {}, t('par_policyIntro')), h('button', { type: 'button', class: 'big par-read', onClick: () => policy() }, `📄 ${t('par_policyRead')}`)]
        : h('p', { class: 'par-policy-online' }, t('par_policyOnline', { url: `${POLICY_SITE}${POLICY_PAGES[getLang()] ?? POLICY_PAGES.fr}` })),
      h('h3', {}, `✉️ ${t('par_contactTitle')}`),
      mail
        ? [h('p', { class: 'par-contact' }, t('par_contactMail', { email })),
          h('button', { type: 'button', class: 'big par-mail', onClick: () => leave(mail, 'home') }, `✉️ ${t('par_contactBtn')}`)]
        : h('p', { class: 'par-contact' }, t('par_contactStore')),
      h('div', { class: 'row end' }, closeBtn(true)));
  };

  // La politique complète, dans un cadre (même adresse que le jeu). sandbox sans allow-scripts : aucun code ne tourne
  // dedans (si la page manquait, ce ne serait jamais un deuxième jeu), ni fenêtre ni navigation hors du cadre ;
  // allow-same-origin : on peut y surveiller les liens (guardPolicyLinks).
  const policy = () => {
    root.classList.add('par-wide');
    const frame = h('iframe', {
      class: 'par-policy', src: policyPage(), title: t('par_policyTitle'), sandbox: 'allow-same-origin', referrerpolicy: 'no-referrer',
    });
    frame.addEventListener('load', () => {
      let doc = null;
      try {
        doc = frame.contentDocument;
      } catch {
        /* pas lisible : sandbox et pages sans liens vers l'extérieur suffisent */
      }
      guardPolicyLinks(doc, (url) => leave(url, 'policy'));
    });
    fill(root,
      h('h2', { class: 'par-title' }, `📄 ${t('par_policyTitle')}`),
      frame,
      h('div', { class: 'row end' },
        h('button', { type: 'button', 'data-escape': true, onClick: () => home() }, `← ${t('par_back')}`),
        closeBtn(false)));
  };

  if (view === 'policy' && policyHere()) policy();
  else home();
  ui.showModal(root);
  return root;
}

/** Le bouton « 👪 Coin des parents » (Réglages, Aide, écran des profils). cls : sa classe. */
export const parentsButton = (ui, cls = 'big') => h('button', { type: 'button', class: `${cls} par-open`.trim(), onClick: () => openParentsCorner(ui) }, `👪 ${t('par_title')}`);
