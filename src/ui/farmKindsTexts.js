// Textes des élevages de la ferme (src/sim/farmKinds.js) : l'écran « Ta ferme » de la création de partie,
// « Ajouter un élevage » (Menu Ferme, refuge, animalerie) et le tutoriel d'une ferme sans chevaux.

export const FARM_KINDS_TXT_FR = {
  fk_title: 'Ta ferme',
  fk_help: 'Qui veux-tu élever ?',
  fk_horses: 'Chevaux',
  fk_cows: 'Vaches',
  fk_sheep: 'Moutons et chèvres',
  fk_pets: 'Chiens et chats',
  fk_rabbits: 'Lapins',
  fk_hens: 'Poules',
  fk_all: 'Un peu de tout',
  fk_go: 'C\'est parti',
  fk_add: 'Ajouter un élevage',
  fk_addHelp: 'Ses bâtiments arrivent avec lui.',
  fk_addConfirm: 'Ajouter « {name} » à ta ferme ?',
  fk_addConfirmPrice: 'Ajouter « {name} » à ta ferme pour {price} 🪙 ?',
  fk_added: '{name} : c\'est installé !',
  fk_free: 'Gratuit',
  welcome_any: 'Bienvenue {name} ! Va au refuge adopter ton premier animal.',
  tuto_welcome_any_hint: 'On commence par choisir ton premier animal.',
  tuto_welcome_none_hint: 'On commence par faire le tour de ta ferme.',
  tuto_adopt_any: 'Choisis ton premier animal et touche « Adopter ».',
  tuto_adopt_any_hint: 'Tu pourras lui donner un nom.',
  tuto_end_any_hint: 'La suite : tes quêtes 🎯.',
  tuto_end_any_money: '+{money} 🪙. La suite : tes quêtes 🎯.',
  tuto_skipped_any: 'Tes quêtes 🎯 restent sur le côté de l\'écran.',
};

export const FARM_KINDS_TXT_EN = {
  fk_title: 'Your farm',
  fk_help: 'Who do you want to raise?',
  fk_horses: 'Horses',
  fk_cows: 'Cows',
  fk_sheep: 'Sheep and goats',
  fk_pets: 'Dogs and cats',
  fk_rabbits: 'Rabbits',
  fk_hens: 'Hens',
  fk_all: 'A bit of everything',
  fk_go: 'Let\'s go',
  fk_add: 'Add animals to raise',
  fk_addHelp: 'Their buildings come with them.',
  fk_addConfirm: 'Add "{name}" to your farm?',
  fk_addConfirmPrice: 'Add "{name}" to your farm for {price} 🪙?',
  fk_added: '{name}: all set up!',
  fk_free: 'Free',
  welcome_any: 'Welcome {name}! Go to the shelter to adopt your first animal.',
  tuto_welcome_any_hint: 'First, let\'s choose your first animal.',
  tuto_welcome_none_hint: 'First, let\'s look around your farm.',
  tuto_adopt_any: 'Choose your first animal and press "Adopt".',
  tuto_adopt_any_hint: 'You can give it a name.',
  tuto_end_any_hint: 'Next: your quests 🎯.',
  tuto_end_any_money: '+{money} 🪙. Next: your quests 🎯.',
  tuto_skipped_any: 'Your quests 🎯 stay on the side of the screen.',
};

/** Les textes qui parlent du premier cheval → ceux d'une ferme sans chevaux. */
const NO_HORSE_KEYS = {
  welcome: 'welcome_any',
  tuto_welcome_hint: 'tuto_welcome_any_hint',
  tuto_adopt: 'tuto_adopt_any',
  tuto_adopt_hint: 'tuto_adopt_any_hint',
  tuto_end_hint: 'tuto_end_any_hint',
  tuto_end_money: 'tuto_end_any_money',
  tuto_skipped: 'tuto_skipped_any',
};

/** …et ceux d'une ferme où il n'y a personne à adopter (que des poules). */
const NO_ANIMAL_KEYS = { tuto_welcome_hint: 'tuto_welcome_none_hint' };

/**
 * La clé du texte à dire. offered : les espèces proposées dans cette ferme (offeredSpeciesIds, src/sim/species.js).
 */
export function farmTextKey(key, offered) {
  if (offered.includes('horse')) return key;
  return (!offered.length && NO_ANIMAL_KEYS[key]) || NO_HORSE_KEYS[key] || key;
}
