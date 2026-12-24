// La couleur voisine, plus claire ou plus foncée ; les autres restent les mêmes. (src/sim/markOrders.js, markCorrections.js)

const LIGHTER = {
  black: 'darkGrey', darkGrey: 'grey', grey: 'lightGrey', lightGrey: 'white',
  chocolate: 'brown', brown: 'tan', red: 'tan', tan: 'cream', gold: 'cream',
};
const DARKER = {
  white: 'cream', cream: 'tan', gold: 'tan', tan: 'brown', red: 'brown', brown: 'chocolate',
  lightGrey: 'grey', grey: 'darkGrey', darkGrey: 'black',
};

/** way : 1, plus claire ; -1, plus foncée ; sinon, telle quelle. */
export function toned(color, way) {
  if (!way) return color;
  return (way > 0 ? LIGHTER : DARKER)[color] ?? color;
}
