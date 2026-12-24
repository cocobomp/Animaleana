// 🎄 Le temps de Noël : du 1er décembre au 6 janvier (le jour des Rois), au calendrier de l'appareil.

const DECEMBER = 11;
const JANUARY = 0;
const LAST_DAY = 6;

export function isChristmasTime(date = new Date()) {
  const month = date.getMonth();
  return month === DECEMBER || (month === JANUARY && date.getDate() <= LAST_DAY);
}
