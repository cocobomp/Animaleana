// 🌳 Le carnet de famille (src/sim/pedigree.js) : l'arbre d'un animal en cartes (vignette 3D, nom, race, robe),
// grands-parents en haut, parents, lui au milieu, puis ses frères et sœurs et ses petits. Toucher une carte montre la
// famille de cet animal-là. S'ouvre depuis la fiche de l'animal (🌳 Sa famille) et le 📖 Journal (onglet Familles).

import { h } from './dom.js';
import { t, L } from '../i18n.js';
import { SPECIES, getBreed } from '../sim/species.js';
import { DAYS_PER_YEAR } from '../sim/time.js';
import { pedigree, familySize } from '../sim/pedigree.js';
import { isFoster } from '../sim/openDay.js';
import { lifeStage } from '../sim/animal.js';
import { animalPic, animalThumbSpec } from './animalPic.js';
import { thumb } from '../game/thumbScenes.js';
import { coatName } from './names.js';
import './familyBook.css';

const CARD_PIC = { w: 96, h: 72 };
const SELF_PIC = { w: 160, h: 120 };

const sexIcon = (rec) => (rec.sex === 'f' ? '♀' : '♂');
const MONTHS_PER_YEAR = 12;

/** La race (« Croisé » pour un mélange). (Comme panels.js breedName, sans l'importer : pas de boucle d'imports.) */
const breedName = (rec) => (rec.breed === 'mix' ? t('mixBreed') : L(getBreed(rec.species, rec.breed)?.name));

/** L'âge : « 3 mois », « 2 ans ». */
function ageText(a) {
  const years = (a.ageDays ?? 0) / DAYS_PER_YEAR;
  if (years < 1) return t('months', { n: Math.max(0, Math.floor(years * MONTHS_PER_YEAR)) });
  return t('years', { n: Math.floor(years) });
}

const LIST_PIC = { w: 64, h: 48 };
const channels = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const colorGap = (a, b) => channels(a).reduce((s, v, i) => s + (v - channels(b)[i]) ** 2, 0);

/**
 * Vignette d'un croisé (robe mélangée, hors du catalogue) : le gabarit de la race de son parent principal
 * (look.breed) et la robe du catalogue la plus proche. null : rien de proche (on garde l'emoji).
 */
function nearSpec(rec) {
  const breed = getBreed(rec.species, rec.look?.breed) ?? SPECIES[rec.species]?.breeds?.[0];
  if (!breed?.colors?.length || rec.look?.coat === undefined) return null;
  let best = 0;
  breed.colors.forEach((c, i) => { if (colorGap(c.coat, rec.look.coat) < colorGap(breed.colors[best].coat, rec.look.coat)) best = i; });
  const st = lifeStage(rec);
  return { kind: 'animal', species: rec.species, breed: breed.id, colorIndex: best, sex: rec.sex, stage: st === 'senior' ? 'adult' : st, seed: rec.look.seed };
}

/** La vignette 3D d'un membre de la famille (même un croisé, au plus proche). */
function familyPic(g, rec, size, cls) {
  const spec = animalThumbSpec(rec) ?? nearSpec(rec);
  if (!spec || !g) return animalPic(g, rec, size.w, size.h, cls);
  return thumb(g, spec, { w: size.w, h: size.h, emoji: SPECIES[rec.species].emoji, cls, alt: rec.name ?? '' });
}

/** Les animaux de la ferme qui ont un carnet (pas ceux des clients, ni les chiens du refuge). */
export const familyAnimals = (profile) => (profile?.animals ?? []).filter((a) => !a.client && !a.guest && !isFoster(a));

/** Une carte « inconnu » : la silhouette (emoji de l'espèce, grisé) et « Maman inconnue ». */
function unknownCard(species, labelKey) {
  return h('div', { class: 'fam-card unknown', 'aria-label': t(labelKey) },
    h('span', { class: 'fam-pic-ph' }, SPECIES[species]?.emoji ?? '🐾', h('b', { class: 'fam-q' }, '?')),
    h('span', { class: 'fam-role' }, t(labelKey)));
}

/** Où il est parti : chez son acheteur (vendu), ou au ciel des animaux. */
function goneLine(rec) {
  if (rec.cause === 'sold') return rec.buyer ? t('fam_sold', { g: rec.sex, buyer: rec.buyer }) : t('fam_soldNoBuyer', { g: rec.sex });
  return t('fam_gone', { g: rec.sex });
}

/** Une carte d'un animal connu : vignette, rôle, nom, race et robe ; touchée, sa famille à lui. */
function knownCard(ui, rec, role, onPick, size = CARD_PIC, cls = '') {
  const coat = coatName(rec);
  return h('button', {
    type: 'button',
    class: `fam-card ${rec.gone ? 'gone' : ''} ${cls}`.trim(),
    onClick: () => onPick(rec.id),
  },
  familyPic(ui.game, rec, size, 'fam-pic'),
  role ? h('span', { class: 'fam-role' }, role) : null,
  h('b', { class: 'fam-name' }, `${rec.name} ${sexIcon(rec)}`),
  h('small', { class: 'fam-breed' }, [breedName(rec), coat].filter(Boolean).join(' · ')),
  rec.gone ? h('small', { class: 'fam-gone' }, goneLine(rec)) : null);
}

/** Une place de l'arbre : la carte de l'animal, ou « inconnu ». */
function slot(ui, rec, species, roleKey, unknownKey, onPick) {
  return rec.unknown ? unknownCard(species, unknownKey) : knownCard(ui, rec, t(roleKey), onPick);
}

/** Une rangée qui défile de côté (frères et sœurs, petits), ou une phrase s'il n'y a personne. */
function strip(ui, list, emptyKey, onPick) {
  if (!list.length) return h('p', { class: 'note' }, t(emptyKey));
  return h('div', { class: 'fam-strip' }, list.map((rec) => knownCard(ui, rec, rec.full === false ? t('fam_half') : '', onPick)));
}

function treeTop(ui, tree, onPick) {
  const sp = tree.self.species;
  const pair = (m, f) => h('div', { class: 'fam-pair' },
    slot(ui, m, sp, 'fam_grandMother', 'fam_unknownGrandMother', onPick),
    slot(ui, f, sp, 'fam_grandFather', 'fam_unknownGrandFather', onPick));
  return [
    h('h3', { class: 'fam-gen' }, t('fam_grand')),
    h('div', { class: 'fam-row fam-grand' }, pair(tree.grand.mm, tree.grand.mf), pair(tree.grand.fm, tree.grand.ff)),
    h('h3', { class: 'fam-gen' }, t('fam_parents')),
    h('div', { class: 'fam-row fam-parents' },
      slot(ui, tree.mother, sp, 'fam_mother', 'fam_unknownMother', onPick),
      slot(ui, tree.father, sp, 'fam_father', 'fam_unknownFather', onPick)),
  ];
}

function selfBlock(ui, tree) {
  const self = tree.self;
  const living = ui.game.profile.animals.find((a) => a.id === self.id);
  return h('div', { class: 'fam-self-wrap' },
    knownCard(ui, self, null, () => {}, SELF_PIC, 'fam-self'),
    living ? h('button', { type: 'button', class: 'fam-sheet', onClick: () => ui.openAnimal(living) }, t('fam_sheet')) : null,
    tree.bought ? h('p', { class: 'note fam-bought' }, t('fam_bought', { name: self.name, g: self.sex })) : null);
}

/** La fenêtre du carnet, ouverte sur cet animal (id). */
export function openFamilyBook(ui, id) {
  const state = { id, turn: 0 };
  const pick = (next) => {
    if (next === state.id) return;
    state.id = next;
    state.turn += 1;
    ui.renderPanel();
    if (ui.panelBody) ui.panelBody.scrollTop = 0; // (le nouvel arbre se lit depuis le haut)
  };
  ui.openPanel({
    title: () => t('fam_title', { name: pedigree(ui.game.profile, state.id)?.self.name ?? '' }),
    kind: 'family',
    live: false,
    render: () => {
      const tree = pedigree(ui.game.profile, state.id);
      if (!tree) return [h('p', { class: 'note' }, t('fam_none'))];
      // (la classe change à chaque animal : l'arbre réapparaît en douceur, voir familyBook.css)
      return [h('div', { class: `fam-tree turn-${state.turn % 2}` },
        ...treeTop(ui, tree, pick),
        selfBlock(ui, tree),
        h('h3', { class: 'fam-gen' }, t('fam_siblings')),
        strip(ui, tree.siblings, 'fam_siblingsNone', pick),
        h('h3', { class: 'fam-gen' }, t('fam_children')),
        strip(ui, tree.children, 'fam_childrenNone', pick),
        h('p', { class: 'note' }, t('fam_tapHint')))];
    },
  });
}

/** L'onglet 🌳 Familles du Journal : chaque animal de la ferme, et combien sont dans sa famille. */
export function familyTab(ui) {
  const p = ui.game.profile;
  const list = familyAnimals(p);
  if (!list.length) return [h('p', { class: 'note' }, t('fam_none'))];
  return [h('p', { class: 'note' }, t('fam_tabIntro')), h('div', { class: 'list' }, list.map((a) => {
    const n = familySize(pedigree(p, a.id));
    return h('button', { type: 'button', class: 'card fam-list-card', onClick: () => openFamilyBook(ui, a.id) },
      familyPic(ui.game, a, LIST_PIC, 'list-thumb'),
      h('span', { class: 'card-main' },
        h('b', {}, `${a.name} ${sexIcon(a)}`),
        h('small', {}, `${breedName(a)} · ${ageText(a)}`),
        h('small', {}, n ? t('fam_size', { n }) : t('fam_size0'))),
      h('span', { class: 'fam-go', 'aria-hidden': 'true' }, '🌳'));
  }))];
}
