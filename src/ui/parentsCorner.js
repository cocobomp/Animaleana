// 👪 Le coin des parents (⚙️ Réglages, ❓ Aide et écran des profils) : ce que le jeu fait des données, où sont les
// parties, la politique de confidentialité complète lue DANS le jeu (public/confidentialite.html, public/privacy.html :
// même adresse que le jeu, aucune navigation hors de lui), et comment nous écrire (src/native/contact.js).
// Dans l'appli des stores : rien ne quitte l'appareil. Sur le site : la sauvegarde en ligne et « 💌 Ton avis »,
// facultatives, sont expliquées. Ce qui sort du jeu (e-mail, lien) passe par le contrôle parental (src/ui/parentGate.js).
// 📱 Dans l'appli, seul le store de l'appareil est nommé (iPhone : App Store et iCloud ; Android : Google Play et
// Google) : Apple refuse une appli qui parle de l'autre plateforme.

import { h } from './dom.js';
import { t, getLang } from '../i18n.js';
import { APP, appPlatform } from '../native/platform.js';
import { audienceAvailable, audienceOn, setAudience } from '../cloud/audience.js';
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
 * Dans la page de la politique (cadre, même adresse que le jeu), une fois chargée : tout lien qui n'est ni l'autre
 * langue ni un « # » de la page perd son adresse (il n'y en a pas, mais une page modifiée un jour pourrait en avoir).
 * La vraie garantie est le test des pages (tests/app-storeui.test.js : leurs liens ne vont que de l'une à l'autre) ;
 * ceci n'est qu'un filet. Pourquoi pas une écoute des clics : le cadre n'a pas le droit d'exécuter de code (sandbox
 * sans allow-scripts), et les navigateurs (WebKit, Chromium) n'appellent alors aucun écouteur posé sur son document,
 * même par le jeu ; changer ses éléments, si. Sans ce filet, un lien vers un site l'ouvrirait DANS le cadre sur
 * iPhone (Capacitor ne confie au système que les navigations de la page principale), et dans le navigateur, sans
 * question, sur Android. Renvoie le nombre de liens désarmés, ou -1 si le document n'est pas lisible.
 */
export function disarmPolicyLinks(doc, base = doc?.baseURI ?? globalThis.location?.href) {
  if (typeof doc?.querySelectorAll !== 'function') return -1;
  let n = 0;
  for (const a of doc.querySelectorAll('a[href], area[href]')) {
    const href = a.getAttribute('href') ?? '';
    if (href.startsWith('#') || isPolicyPage(href, base)) continue;
    a.removeAttribute('href');
    a.removeAttribute('target');
    n++;
  }
  return n;
}

/** La version « à emporter » (un fichier ouvert depuis le disque) n'a pas les pages de la politique à côté d'elle. */
const policyHere = () => globalThis.location?.protocol !== 'file:';

/** Le texte propre au store de l'appareil (clé_ios, clé_android), sinon le texte commun (l'appli dans un navigateur). */
const storeKey = (key) => {
  const p = appPlatform();
  return p === 'ios' || p === 'android' ? `${key}_${p}` : key;
};

/** Remplace le contenu (listes aplaties ; rien pour null, que replaceChildren écrirait « null »). */
const fill = (root, ...nodes) => root.replaceChildren(...nodes.flat(Infinity).filter((n) => n !== null && n !== undefined && n !== false));

/** 📈 Ce que le site compte, et la case pour le couper (src/cloud/audience.js). */
function audienceChoice() {
  const box = h('input', { type: 'checkbox', onChange: () => { box.checked = setAudience(box.checked) ? box.checked : audienceOn(); } });
  box.checked = audienceOn();
  return [h('p', { class: 'note' }, t('par_audience')), h('label', { class: 'par-audience' }, box, ` ${t('par_audienceOn')}`)];
}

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
    // Le contact : l'e-mail (derrière la question) ; sans adresse, dans l'appli, la page du jeu sur son store. Sur le
    // site, sans adresse, rien : les applis ne sont pas encore sur les stores, et le site n'a pas d'autre moyen.
    const contact = mail
      ? [h('p', { class: 'par-contact' }, t('par_contactMail', { email })),
        h('button', { type: 'button', class: 'big par-mail', onClick: () => leave(mail, 'home') }, `✉️ ${t('par_contactBtn')}`)]
      : APP.native ? h('p', { class: 'par-contact' }, t(storeKey('par_contactStore'))) : null;
    fill(root,
      h('h2', { class: 'par-title' }, `👪 ${t('par_title')}`),
      h('p', { class: 'note par-intro' }, t('par_intro')),
      h('h3', {}, `🔒 ${t('par_dataTitle')}`),
      h('p', { class: 'par-data' }, t(APP.native ? 'par_dataApp' : 'par_dataWeb')),
      audienceAvailable() ? audienceChoice() : null,
      APP.native ? h('p', { class: 'note par-links' }, t('par_linksGated')) : null,
      h('h3', {}, `💾 ${t('par_savesTitle')}`),
      h('p', { class: 'par-saves' }, APP.native ? t('par_savesApp', { backup: t(storeKey('par_backup')) }) : t('par_savesWeb')),
      h('h3', {}, `📄 ${t('par_policyTitle')}`),
      policyHere()
        ? [h('p', {}, t('par_policyIntro')), h('button', { type: 'button', class: 'big par-read', onClick: () => policy() }, `📄 ${t('par_policyRead')}`)]
        : h('p', { class: 'par-policy-online' }, t('par_policyOnline', { url: `${POLICY_SITE}${POLICY_PAGES[getLang()] ?? POLICY_PAGES.fr}` })),
      contact ? [h('h3', {}, `✉️ ${t('par_contactTitle')}`), contact] : null,
      h('div', { class: 'row end' }, closeBtn(true)));
  };

  // La politique complète, dans un cadre (même adresse que le jeu). sandbox sans allow-scripts : aucun code ne tourne
  // dedans (si la page manquait, ce ne serait jamais un deuxième jeu), ni fenêtre, ni formulaire, ni navigation de la
  // page du jeu ; allow-same-origin : le jeu peut lire la page chargée et désarmer ses liens (disarmPolicyLinks).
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
      disarmPolicyLinks(doc);
      // 📱 Dans l'appli : la page non plus ne se sélectionne pas (pas de menu « Partager » ou « Rechercher »).
      if (APP.native && doc?.head) {
        const style = doc.createElement('style');
        style.textContent = '*{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}';
        doc.head.append(style);
      }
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
