// Les couleurs d'yeux qu'on peut donner à son vrai animal (src/sim/petOrders.js). Celles des chats sont plus vives, comme
// au catalogue ; une vache, une chèvre et un mouton gardent leurs yeux sombres (leur œil est peint dans leur image).

const CAT = { blue: 0x3f86dc, green: 0x6aa84a, yellow: 0xd8aa34, orange: 0xd9822a, brown: 0x9a5a24 };
const OTHERS = { blue: 0x6fb6e8, green: 0x7f9a52, yellow: 0xc89a3a, orange: 0xb9702a, brown: 0x2a1a10 };
const BY_SPECIES = { cat: CAT, dog: OTHERS, rabbit: OTHERS, horse: OTHERS };

/** { blue, green, yellow, orange, brown } de cette espèce, ou null si ses yeux ne changent pas. */
export const eyeColours = (species) => BY_SPECIES[species] ?? null;
