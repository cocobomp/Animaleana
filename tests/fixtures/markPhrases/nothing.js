// Ce qui n'est pas une demande de tache : le jeu ne peint rien, et dit qu'il n'a rien compris.

const LONG = 5000;

export const NOTHING = [
  '', '   ', '😀', '?!...', '123456',
  'bonjour', 'hello', 'merci beaucoup', 'c\'est trop bien', 'il est trop mignon', 'il est petit',
  'j\'aime les frites', 'il s\'appelle Noiraud', 'il s\'appelle Blanche', 'son nom est Caramel', 'his name is Ginger',
  'le ciel est bleu', 'mon vélo est rouge', 'il joue avec une balle rouge', 'a red ball',
  'il était une fois un roi', 'je veux voir mon chien', 'la dernière fois', 'enlève la tache', 'il n\'est pas noir',
  '<script>alert("oreille noire")</script>', '<b style="color:black">oreille noire</b>',
  'const oreille = () => { return noir; }', 'https://exemple.fr/oreille-noire', '__proto__ constructor toString',
  'a'.repeat(LONG), '<'.repeat(LONG), 'oreille'.repeat(LONG),
];
