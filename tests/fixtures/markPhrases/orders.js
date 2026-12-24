// Les ordres attendus, écrits court, pour les tables de phrases (tests/markWords.test.js).

const LEGS = ['foreleg', 'hindleg'];
const PAWS = ['forepaw', 'hindpaw'];

const add = (zone, side, color, size = 'm') => ({ do: 'add', zone, side, color, size });
const remove = (zone, side = 'both', color = null) => ({ do: 'remove', zone, side, color });
const resize = (zone, size, side = 'both') => ({ do: 'resize', zone, side, size });

export const say = {
  add,
  remove,
  resize,
  /** Les quatre pattes, ou les quatre bouts de pattes : deux ordres. */
  legs: (color, size, side = 'both') => LEGS.map((zone) => add(zone, side, color, size)),
  paws: (color, size) => PAWS.map((zone) => add(zone, 'both', color, size)),
  noLegs: (color) => LEGS.map((zone) => remove(zone, 'both', color)),
  /** Deux couleurs au même endroit : la première en grand, la deuxième en petit par-dessus. */
  twoColours: (zone, side, first, second) => [add(zone, side, first, 'l'), add(zone, side, second, 's')],
  coat: (color) => ({ do: 'coat', color }),
  shade: (by) => ({ do: 'shade', by }),
  eyes: (side, color) => ({ do: 'eyes', side, color }),
  noPlace: (color, size = 'm', side = null) => ({ lacks: 'place', heard: { zone: null, side, color, size } }),
  noColour: (zone, side, size = 'm') => ({ lacks: 'colour', heard: { zone, side, color: null, size } }),
};
