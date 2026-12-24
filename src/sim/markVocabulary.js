// Les mots que le jeu comprend quand on lui dit les marques d'un animal, en français et en anglais (src/sim/markWords.js).
// Sans accents ni majuscules. Une ligne : ce que le mot veut dire, les mots français, les mots anglais. Les pluriels et les
// fautes qui s'entendent pareil se retrouvent tout seuls (src/sim/markSpelling.js).

const zone = (name, more) => ({ kind: 'zone', zone: name, ...more });
const colour = (color, more) => ({ kind: 'colour', color, ...more });
const size = (value, more) => ({ kind: 'size', size: value, ...more });

// 'leg' et 'paw' : une patte ou son bout, devant ou derrière selon le reste de la phrase.
// end : à côté d'une patte, le mot dit laquelle (« patte de derrière », « front leg ») ; isMarking : le mot dit déjà une tache.
const ZONES = [
  [zone('ear'), 'oreille', 'ear'],
  [zone('eye'), 'oeil oeuil euil eil paupiere', 'eye eyelid'],
  [zone('eye', { isMany: true }), 'yeux yeu zieu zieux', 'eyes'],
  [zone('eye', { isAround: true, isMany: true, isMarking: true }), 'lunettes cernes', 'glasses'],
  [zone('cheek', { isShaky: true }), 'joue', 'cheek'],
  [zone('forehead', { end: 'fore' }), '', 'front'], // le même mot en français, mais « front leg » n'est qu'en anglais
  [zone('forehead'), '', 'forehead brow'],
  [zone('forehead', { isMarking: true }), 'etoile', 'star'],
  [zone('blaze'), 'chanfrein', ''],
  [zone('blaze', { isMarking: true }), 'liste', 'blaze'],
  [zone('muzzle'), 'museau nez truffe moustache babine bouche levre naseau narine mufle', 'muzzle nose snout mouth whisker lip nostril'],
  [zone('muzzle', { isMarking: true }), 'masque', 'mask'],
  [zone('eye', { isAround: true, isMarking: true }), 'sourcil', 'eyebrow'],
  [zone('chin'), 'menton gorge barbe barbiche', 'chin throat beard'],
  [zone('head'), 'tete visage figure face crane', 'head'],
  [zone('neck'), 'cou encolure nuque', 'neck nape'],
  [zone('neck', { isMarking: true }), 'collier', 'collar'],
  [zone('chest'), 'poitrail poitrine torse', 'chest breast'],
  [zone('chest', { end: 'fore', isShaky: true }), 'avant devant', ''],
  [zone('chest', { isMarking: true }), 'plastron jabot bavette', 'bib'],
  [zone('back'), 'dos garrot', 'spine withers'],
  [zone('back', { end: 'hind', isShaky: true }), '', 'back'],
  [zone('belly'), 'ventre bidon bedaine', 'belly tummy stomach'],
  [zone('rump', { end: 'hind' }), 'arriere', 'rear bottom'],
  [zone('rump', { end: 'hind', isBehind: true }), 'derriere', 'behind'],
  [zone('rump'), 'fesse croupe popotin', 'rump backside'],
  [zone('shoulder'), 'epaule', 'shoulder'],
  [zone('side'), 'flanc', 'flank'],
  [zone('side', { isSideWord: true }), 'cote', 'side'],
  [zone('thigh'), 'cuisse hanche', 'thigh hip'],
  [zone('leg'), 'patte papatte jambe membre', 'leg'],
  [zone('leg', { end: 'fore' }), 'anterieur anterieure', 'foreleg'],
  [zone('leg', { end: 'hind' }), 'posterieur posterieure', 'hindleg'],
  [zone('paw'), 'pied doigt orteil sabot', 'paw foot toe hoof'],
  [zone('paw', { isMarking: true }), 'chaussette chausson gant balzane botte moufle', 'sock stocking boot mitten'],
  [zone('paw', { isMany: true }), '', 'feet hooves'],
  [zone('tail'), 'queue', 'tail'],
];

// eye : la même couleur pour un œil ; eyes : seulement quand on parle des deux (« un œil noir », c'est une tache).
const COLOURS = [
  [colour('black', { eyes: 'brown' }), 'noir noire', 'black'],
  [colour('white'), 'blanc blanche', 'white'],
  [colour('brown', { eye: 'brown' }), 'brun brune marron bai', 'brown bay'],
  [colour('chocolate', { eye: 'brown' }), 'chocolat foie', 'chocolate liver'],
  [colour('red', { eye: 'orange' }), 'roux rousse rousseur orange caramel rouge alezan alezane cuivre', 'ginger red chestnut copper'],
  [colour('tan', { eye: 'brown' }), 'fauve sable noisette feu', 'tan fawn sandy hazel'],
  [colour('gold', { eye: 'yellow' }), 'dore doree blond blonde jaune miel ambre', 'gold golden yellow honey amber'],
  [colour('cream'), 'creme beige ecru ivoire', 'cream ivory'],
  [colour('grey', { eyes: 'blue' }), 'gris grise', 'grey gray'],
  [colour('lightGrey'), 'argent argente argentee', 'silver'],
  [colour('darkGrey'), 'anthracite ardoise', 'slate charcoal'],
  [colour('darkGrey', { eye: 'blue' }), 'bleu bleue', 'blue'],
  // Des couleurs qu'un poil n'a pas : l'écran en propose d'autres.
  [colour(null, { eye: 'green' }), 'vert verte', 'green'],
  [colour(null), 'rose violet violette mauve turquoise', 'pink purple'],
  [{ kind: 'tone', tone: 1 }, 'clair claire pale', 'light pale'],
  [{ kind: 'tone', tone: -1 }, 'fonce foncee foncer sombre', 'dark'],
  [{ kind: 'tone', tone: 1, isCompared: true }, 'eclaircis eclaircir', 'lighter lighten'],
  [{ kind: 'tone', tone: -1, isCompared: true }, 'assombris assombrir', 'darker darken'],
];

const SIZES = [
  [size('s'), 'petit petite ptit ptite tite minuscule mini fin fine court courte', 'small tiny little thin short'],
  [size('m'), 'moyen moyenne', 'medium'],
  [size('l'), 'grand grande gros grosse enorme geant geante large immense long longue', 'big huge giant wide long'],
  [size('s', { isCompared: true }), 'reduis reduire retrecis rapetisse', 'smaller shorter shrink'],
  [size('l', { isCompared: true }), 'agrandis agrandir grossis', 'bigger larger longer enlarge'],
  [{ kind: 'whole' }, 'tout toute tous entier entiere entierement completement', 'all whole entire entirely completely everything'],
  // degree : « plus grand » va dans le sens du mot, « trop grand » dans l'autre.
  [{ kind: 'degree', degree: 1 }, 'plus plu encore', 'more'],
  [{ kind: 'degree', degree: -1 }, 'trop tro moins', 'too less'],
];

const PLACES = [
  [{ kind: 'side', side: 'left' }, 'gauche', 'left'],
  [{ kind: 'side', side: 'right' }, 'droite droit', 'right'],
  [{ kind: 'other' }, 'autre', 'other another'],
  [{ kind: 'end', end: 'fore' }, '', 'fore'],
  [{ kind: 'end', end: 'hind' }, '', 'hind'],
  [{ kind: 'tip' }, 'bout bas pointe extremite', 'tip end'],
  [{ kind: 'between' }, 'entre', 'between'],
  [{ kind: 'around' }, 'autour otour tour contour', 'around'],
  [{ kind: 'on' }, 'sur dans sous vers dessus dessous', 'on in at under above over near'],
  [{ kind: 'on', isMany: false }, 'au', ''],
  [{ kind: 'on', isMany: true }, 'aux', ''],
  [{ kind: 'of' }, 'de d', 'of'],
  [{ kind: 'of', isMany: false }, 'du', ''],
  [{ kind: 'of', isMany: true, isSome: true }, 'des', ''],
];

// isMany : un seul ou plusieurs ; isNew : on parle d'une autre tache (« une… », « a… ») ; isSome : « des… ».
const SMALL_WORDS = [
  [{ kind: 'article', isMany: false }, 'l le la son sa mon ma ton ta ce cet cette leur seul seule', 'this'],
  [{ kind: 'article', isMany: false, isNew: true }, 'un une', 'an one'],
  [{ kind: 'article', isMany: true }, 'les ses mes tes ces nos vos leurs toutes chaque plusieurs quatre 4', 'four each every'],
  [{ kind: 'article', isMany: true, count: 3 }, 'trois 3', 'three'],
  [{ kind: 'article', isMany: true, count: 2 }, 'deux 2', 'both two'],
  [{ kind: 'article' }, 'en', 'the his her its my your their some any'],
  [{ kind: 'same' }, 'celle celles celui ceux', 'ones'],
  [{ kind: 'and' }, 'et avec puis ensuite', 'and with then'],
  [{ kind: 'but' }, 'mais', 'but'],
  [{ kind: 'except' }, 'sauf excepte', 'except'],
  [{ kind: 'is' }, 'est es sont soit etait etre s e', 'is are was be'],
  [{ kind: 'has' }, 'ai as ont avait', 'has have had'],
  [{ kind: 'has', isNew: true }, 'a', ''],
  [{ kind: 'enough' }, 'assez', 'enough'],
  [{ kind: 'ne' }, 'n ne', ''],
  [{ kind: 'filler' }, 'tres plutot vraiment bien presque aussi couleur peu mettre ajouter faire peindre', 'very really quite almost just so color colour'],
];

const VERBS = [
  [{ kind: 'mark' }, 'tache marque rond cercle truc machin chose morceau trace', 'spot patch mark marking thing'],
  [{ kind: 'mark', isLine: true }, 'ligne raie bande trait rayure flamme', 'stripe line'],
  [{ kind: 'mark', size: 's' }, 'point', 'dot'],
  [{ kind: 'remove' }, 'enleve enlever enlevez retire retirer retirez supprime supprimer supprimez efface effacer effacez ote oter', 'remove delete erase clear wipe off away rid'],
  [{ kind: 'put' }, 'mets met mettez mette mettes ajoute ajoutez rajoute fais fait fasse fasses peins peint colorie dessine', 'put add make paint painted draw drawn'],
  [{ kind: 'forgot' }, 'oublie oublier oublies oubliez manque mis mi mise vu', 'forget forgot forgotten missed missing didnt havent'],
  [{ kind: 'not' }, 'pas pa jamais', 'not never doesnt isnt arent hasnt'],
  [{ kind: 'not', isNone: true }, 'sans aucun aucune ni', 'no without'],
  [{ kind: 'name' }, 'appelle appele apelle nomme nom prenom', 'name named called'],
];

const ANIMALS = [
  [{ kind: 'subject', isPronoun: true }, 'il elle', 'he she it him'],
  [{ kind: 'subject', isPronoun: true, isMany: true }, 'ils elles', 'they them'],
  [{ kind: 'subject' }, 'chien chienne chiot toutou chat chatte chaton minou minette matou cheval jument poney poulain ane vache veau taureau mouton brebis agneau chevre bouc lapin lapine animal bete',
    'dog puppy cat kitten kitty horse pony foal mare donkey cow calf bull sheep lamb goat rabbit bunny pet'],
  [{ kind: 'subject' }, 'labrador caniche berger husky teckel bouledogue cocker boxer setter dalmatien siamois persan chartreux angora shetland camargue frison', 'lab poodle shepherd bulldog dachshund collie terrier beagle spaniel retriever'],
  [{ kind: 'coat' }, 'poil pelage robe fourrure laine toison corps', 'fur coat hair wool fleece body'],
  [{ kind: 'coat', isShaky: true }, 'reste', 'rest'],
];

// De vrais mots qui ressemblent aux nôtres : on n'y touche pas (« voir » n'est pas « noir », « coup » n'est pas « cou »).
const REAL_WORDS = [
  [{ kind: 'unknown' }, 'banc beaute bond boucher boue branche cane canne coller coup coupe cuire dernier derniere doit dors dort eleve elever faisait faisais fete foi fois font grain grandir hache jouait jouer jouet lever leve lievre linge livre mauvais orage oreiller patate phase pointu pont roue russe sale seuil stable vente ver verre volet',
    'beast bell blank blend bottle chess cot dear door fast list listen live move moth nest path spin teeth true'],
];

const toEntries = ([meaning, french, english]) => [
  ...french.split(' ').map((word) => [word, { ...meaning, word }]),
  ...english.split(' ').map((word) => [word, { ...meaning, word, isEnglish: true }]),
];

/** Chaque mot connu, et ce qu'il veut dire. */
export const WORDS = new Map([ZONES, COLOURS, SIZES, PLACES, SMALL_WORDS, VERBS, ANIMALS, REAL_WORDS].flat().flatMap(toEntries).filter(([word]) => word));
