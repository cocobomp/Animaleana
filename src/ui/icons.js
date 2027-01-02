// Les icônes de l'interface : un seul jeu au trait (src/ui/iconShapes.js) à la place des emoji des textes.
// - iconEl(nom) : une icône seule ; withIcons(texte) : le texte, ses emoji connus remplacés par leur icône.
// - installIcons : h() (src/ui/dom.js) et les textes posés autrement (textContent) passent par withIcons. L'emoji reste
//   dans la page, invisible : textContent, la recherche d'un bouton par son texte et les tests ne changent pas.
// - Au même endroit, la typographie française : l'espace devant « ! ? : ; » devient insécable (nbsp), pour qu'aucun de ces
//   signes ne commence une ligne. Les textes du jeu gardent de simples espaces.
// - Un emoji sans icône reste tel quel (drapeaux, objets d'un mini-jeu…). Sans installIcons (tests), rien ne change.

import { setTextMaker } from './dom.js';
import { ICON_SHAPES } from './iconShapes.js';
import { nbsp } from './minigames/frame.js';
import { t } from '../i18n.js';

/** Icône → les emoji qu'elle remplace. */
const EMOJI_OF = {
  coin: '🪙 💰', star: '⭐ 🌟', spark: '✨ 🎉 🎊', target: '🎯', trophy: '🏆', medal: '👑 🏅 🎖️ 🥇 🥈 🥉', gift: '🎁', flag: '🏁 🚩 🎈',
  heart: '❤️ ❤️‍🩹 💚 💛 💞 💕 💖 💗 💙', flame: '🔥', bolt: '⚡',
  saddle: '💺', horse: '🐴 🐎 🏇 🎠', dog: '🐕 🐶 🦮 🐩', cat: '🐱 🐈 🐈‍⬛', rabbit: '🐰 🐇', hen: '🐔 🐓', sheep: '🐑 🐐', cow: '🐄 🐮', paw: '🐾', ribbon: '🎀 🏵️',
  brush: '🧽', palette: '🎨', broom: '🧹 💩', drop: '💧 💦 🚿 ⛲', wheat: '🌾', bowl: '🍖 🥣 🍽️', steth: '🩺', bandage: '🩹', thermo: '🤒 🌡️', syringe: '💉', scissors: '✂️', bubbles: '🧼 🧴',
  home: '🏠 🏡 🏚️', tractor: '🚜', build: '🏗️ ⚒️ 🔨 🔧 🛠️', fence: '🚧', tools: '🧰', tree: '🌳 🌲', leaf: '🌱 🌿 🍀', tent: '🎪', bed: '🛏️', door: '🚪',
  van: '🚐 🚙 🚚', car: '🚗', plane: '✈️', compass: '🧭', map: '🗺️', pin: '📍 📌',
  check: '✓ ✔️', checkbox: '✅', square: '⬜', alert: '⚠️ ❗ 🆘', info: 'ℹ️', help: '❓', lock: '🔒', close: '❌ ✖️ ✕', plus: '➕', minus: '➖',
  right: '➡️ ➜', left: '⬅️', up: '⬆️ ⤴️', down: '⬇️', undo: '↩️ ↩', refresh: '🔄 🔁', turnL: '⟲', turnR: '⟳',
  play: '▶️ ▶', pause: '⏸️ ⏸', forward: '⏩', skip: '⏭️ ⏭', stop: '⏹️ ⏹', menu: '⋯', book: '📖 📒 📚', list: '📋 📝', calendar: '📅 🗓️', clock: '🕐', timer: '⏱️ ⏳ ⌛',
  briefcase: '💼', cap: '🎓', shirt: '👕', gear: '⚙️', user: '👤 🧑 🧒 🧍 🧑‍🌾 👩‍🌾 👨‍🌾 🧑‍🏫 👩‍🏫 🧑‍⚕️', cowboyHat: '🤠', barrel: '🛢️', link: '🤝', strength: '💪', ear: '👂', apple: '🍎', carrot: '🥕', biscuit: '🍪', pear: '🍐', banana: '🍌', watermelon: '🍉', egg: '🥚', letters: '🔤', image: '🖼️', trunk: '🪵', gait1: '🐢', users: '👥 👪 🏷️', chat: '💬', mail: '💌', hand: '✋ 🤚 🤲 👋', point: '👉', pointUp: '👆', pointDown: '👇', pointLeft: '👈', thumb: '👍',
  eye: '👀 👁️', search: '🔍', camera: '📷 📸', video: '🎥 🎬', bulb: '💡 🔦', bell: '🔔', sound: '🔊 🔉 🔈 🎵', mute: '🔇', horn: '📣', save: '💾', folder: '📂 📁', box: '📦 🧳 🧻', basket: '🧺', trash: '🗑️',
  cart: '🛒 🛍️', phone: '📱', offline: '📴', keyboard: '⌨️', mouse: '🖱️', robot: '🤖', scale: '⚖️', swap: '⇄', walk: '🚶', run: '🏃 🤸',
  smile: '😄 😀 😊 😌 🙂 😋', neutral: '😮‍💨 😐 😕', sad: '😣 💢 😢 😟 😞 😨 🤕', sun: '☀️ 🏖️', sunset: '🌅 🌇', cloud: '☁️ ⛅', rain: '🌧️ 🌦️', storm: '⛈️ 🌩️', snow: '❄️ 🌨️', fog: '🌫️', moon: '🌙 💤', wind: '💨',
};

const NAME = new Map();
for (const [name, list] of Object.entries(EMOJI_OF)) {
  for (const e of list.split(' ')) {
    NAME.set(e, name);
    NAME.set(e.replace(/\uFE0F/g, ''), name); // (avec ou sans le sélecteur « en couleur »)
  }
}
// Les plus longs d'abord (🐈‍⬛ avant 🐈). Un emoji suivi d'une liaison (🧑‍🏫, ❤️‍🩹) en est un autre : laissé tel quel.
const PATTERN = new RegExp(`(?<!\\u200D)(?:${[...NAME.keys()].sort((a, b) => b.length - a.length).join('|')})(?![\\uFE0F\\u200D\\u{1F3FB}-\\u{1F3FF}])`, 'gu');
const ELEMENT = 'i-ico';
const GROUP = 'i-txt';
const TIGHT = 'i-nb'; // (jamais coupé par un retour à la ligne)
const FIRST_MARK = /^\u00a0?[!?:;».,…)]+/;
const LAST_NUMBER = /[+−-]?\d[\d\u00a0\u202f]*[ \u00a0]$/;

/** Le nom de l'icône d'un emoji (null s'il n'en a pas). */
export const iconName = (emoji) => NAME.get(emoji) ?? null;

/** Le texte découpé : [{ text }, { emoji, name }…] ; null s'il n'a aucun emoji à remplacer. */
export function splitIcons(text) {
  const out = [];
  let at = 0;
  for (const m of text.matchAll(PATTERN)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    out.push({ emoji: m[0], name: NAME.get(m[0]) });
    at = m.index + m[0].length;
  }
  if (!out.length) return null;
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** Les icônes qui disent quelque chose que le texte ne dit pas : « 1260 » (pièces). Les autres sont décoratives. */
const SPOKEN = { coin: 'icon_coin' };

/** Une icône (glyph : l'emoji gardé dans le texte, invisible ; sinon vide). */
export function iconEl(name, glyph = '') {
  const el = document.createElement(ELEMENT);
  el.setAttribute('n', name);
  if (SPOKEN[name]) {
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', t(SPOKEN[name]));
  } else el.setAttribute('aria-hidden', 'true');
  if (glyph) el.append(document.createTextNode(glyph));
  return el;
}

const tightNode = (...nodes) => {
  const tight = document.createElement(TIGHT);
  tight.append(...nodes);
  return tight;
};

/** Le texte juste avant une pièce : son nombre à part, pour le tenir avec elle (« Vétérinaire · 50 🪙 » : la pièce partait seule à la ligne). */
function splitPrice(text) {
  const number = text.match(LAST_NUMBER)?.[0] ?? '';
  return [text.slice(0, text.length - number.length), number];
}

/**
 * Les nœuds d'un texte découpé. Tenus ensemble sur une ligne : une icône et le signe qui la suit (« 🤕 ! »), un prix et sa
 * pièce.
 */
function partNodes(parts) {
  const nodes = [];
  let price = '';
  parts.forEach(({ name, emoji, text }, i) => {
    if (name) {
      const icon = iconEl(name, emoji);
      nodes.push(price ? tightNode(document.createTextNode(price), icon) : icon);
      price = '';
      return;
    }
    const mark = nodes.length ? text.match(FIRST_MARK)?.[0] ?? '' : '';
    if (mark) nodes.push(tightNode(nodes.pop(), document.createTextNode(mark)));
    const words = text.slice(mark.length);
    const [before, number] = parts[i + 1]?.name === 'coin' ? splitPrice(words) : [words, ''];
    price = number;
    if (before) nodes.push(document.createTextNode(before));
  });
  return nodes;
}

/** Un texte prêt à poser : un nœud (les emoji connus en icônes ; texte et icônes tenus ensemble dans un groupe). */
export function withIcons(raw) {
  const text = nbsp(raw);
  const parts = splitIcons(text);
  if (!parts) return document.createTextNode(text);
  const nodes = partNodes(parts);
  if (nodes.length === 1) return nodes[0];
  const group = document.createElement(GROUP);
  group.append(...nodes);
  return group;
}

/** Les tracés d'une icône en SVG (masque : seule l'opacité compte ; la pièce est déjà un dessin en couleurs). */
export function iconSvg(name) {
  const shape = ICON_SHAPES[name];
  if (typeof shape === 'string') return shape;
  const paths = shape.map((d) => (d.startsWith('●') ? `<path fill="#000" stroke="none" d="${d.slice(1)}"/>` : `<path d="${d}"/>`)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}

/** La feuille de style : une règle par icône (son masque). */
export const iconCss = () => Object.keys(ICON_SHAPES).map((n) => `${ELEMENT}[n="${n}"]{--ic:url("data:image/svg+xml,${encodeURIComponent(iconSvg(n))}")}`).join('\n');

const SKIP = new Set(['I-ICO', 'SCRIPT', 'STYLE', 'TEXTAREA', 'OPTION', 'TITLE']);

function swapText(node) {
  const parent = node.parentNode;
  if (!parent || SKIP.has(parent.nodeName)) return;
  const text = nbsp(node.data);
  if (splitIcons(text)) parent.replaceChild(withIcons(text), node);
  else if (text !== node.data) node.data = text;
}

function swapTree(root) {
  if (root.nodeType === Node.TEXT_NODE) return swapText(root);
  if (root.nodeType !== Node.ELEMENT_NODE || SKIP.has(root.nodeName)) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
  nodes.forEach(swapText);
}

/** À appeler une fois au démarrage, avant de construire l'interface (src/main.js). */
export function installIcons(root = document.body) {
  const style = document.createElement('style');
  style.textContent = iconCss();
  document.head.append(style);
  setTextMaker(withIcons);
  // Les textes posés sans h() (el.textContent = …) : remplacés avant l'affichage de l'image.
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') swapText(r.target);
      else r.addedNodes.forEach(swapTree);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true });
}
