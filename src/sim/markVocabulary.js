// Les mots que le jeu comprend quand on lui dit les marques d'un animal, en français et en anglais (src/sim/markWords.js).
// Sans accents ni majuscules. Une ligne : ce que le mot veut dire, les mots français, les mots anglais. Les pluriels et les
// fautes qui s'entendent pareil se retrouvent tout seuls (src/sim/markSpelling.js).

const zone = (name, more) => ({ kind: 'zone', zone: name, ...more });
const colour = (color, more) => ({ kind: 'colour', color, ...more });
const size = (value, more) => ({ kind: 'size', size: value, ...more });

// 'leg' et 'paw' : une patte ou son bout, devant ou derrière selon le reste de la phrase.
// isMarking : le mot dit déjà une tache. end : à côté d'une patte, le mot dit laquelle (« patte de derrière », « front leg »).
// isPart : suivi de « de », c'est une partie d'un autre endroit (« l'arrière de la tête ») ; isBehind : ou même sans « de »
// (« derrière l'oreille »). isShaky : un endroit seulement si les mots d'à côté le montrent (« on joue » n'est pas une joue).
// usual : sa couleur quand on ne la dit pas (une balzane est blanche) ; isEveryday : si la phrase parle bien de l'animal
// (« il y a des étoiles dans le ciel »). isJoint : « blanche jusqu'au genou » dit la hauteur, pas une autre patte.
const ZONES = [
  [zone('ear'), 'oreille orelle', 'ear eer'],
  [zone('eye'), 'oeil oeuil euil eil paupiere', 'eye eyelid'],
  [zone('eye', { isMany: true }), 'yeux yeu zieu zieux', 'eyes'],
  [zone('eye', { isAround: true, isMany: true, isMarking: true }), 'lunettes cernes', 'glasses goggles'],
  [zone('cheek', { isShaky: true }), 'joue', ''],
  [zone('cheek'), 'pommette bajoue', 'cheek jowl'],
  [zone('forehead', { end: 'fore', isPart: true }), 'front', 'front'],
  [zone('forehead'), '', 'forehead brow'],
  [zone('forehead', { isMarking: true, usual: 'white' }), 'pelote entete', ''],
  [zone('forehead', { isMarking: true, usual: 'white', isEveryday: true }), 'etoile', 'star'],
  [zone('blaze'), 'chanfrein', ''],
  [zone('blaze', { isMarking: true, usual: 'white', isEveryday: true }), 'liste', ''],
  [zone('blaze', { isMarking: true, usual: 'white' }), '', 'blaze'],
  [zone('blaze', { isMarking: true, usual: 'white', size: 'l' }), 'belleface', 'baldface'],
  [zone('muzzle'), 'museau nez truffe babine bouche levre naseau narine mufle gueule', 'muzzle nose snout mouth whisker lip nostril'],
  [zone('muzzle', { isMarking: true, usual: 'white' }), 'ladre buvant', 'snip'],
  [zone('muzzle', { isMarking: true }), 'masque moustache', 'mask mustache'],
  [zone('eye', { isAround: true, isMarking: true }), 'sourcil', 'eyebrow'],
  [zone('chin'), 'menton gorge barbe barbiche barbichette', 'chin throat beard goatee'],
  [zone('head'), 'tete visage figure face crane frimousse bouille', 'head hed face'],
  [zone('neck'), 'cou encolure nuque', 'neck nek nape'],
  [zone('neck', { isMarking: true, isCloth: true }), 'collier', 'collar'],
  [zone('neck', { isMarking: true, usual: 'white', isEveryday: true }), 'collerette', 'ruff'],
  [zone('chest'), 'poitrail poitrine torse', 'chest breast'],
  [zone('chest', { end: 'fore', isPart: true, isShaky: true }), 'avant av devant', ''],
  [zone('chest', { isMarking: true, usual: 'white', isEveryday: true }), 'plastron jabot bavette bavoir cravate', 'bib'],
  [zone('back'), 'dos garrot echine', 'spine withers saddle'],
  [zone('back', { isMarking: true, usual: 'black' }), 'raiedemulet', 'dorsal'],
  [zone('back', { end: 'hind', isPart: true, isShaky: true }), '', 'back bak'],
  [zone('back', { isPart: true, isBehind: true, isShaky: true }), 'dessus', 'top'],
  [zone('belly'), 'ventre bidon bidou bedaine sangle', 'belly tummy tum stomach underbelly'],
  [zone('belly', { isPart: true, isBehind: true, isShaky: true }), 'dessous', 'underneath underside'],
  [zone('rump', { end: 'hind', isPart: true }), 'arriere arr ar', 'rear bottom'],
  [zone('rump', { end: 'hind', isPart: true, isBehind: true }), 'derriere', 'behind'],
  [zone('rump'), 'fesse croupe popotin croupion', 'rump backside bum butt hindquarter'],
  [zone('shoulder'), 'epaule', 'shoulder'],
  [zone('side'), 'flanc', 'flank'],
  [zone('side', { isSideWord: true }), 'cote', 'side'],
  [zone('thigh'), 'cuisse hanche', 'thigh hip haunch'],
  [zone('leg'), 'patte papatte jambe membre', 'leg'],
  [zone('leg', { end: 'fore', isJoint: true }), 'genou coude', 'knee elbow'],
  [zone('leg', { end: 'hind', isJoint: true }), 'jarret', 'hock'],
  [zone('leg', { end: 'fore' }), 'anterieur anterieure ant', 'foreleg'],
  [zone('leg', { end: 'hind' }), 'posterieur posterieure post', 'hindleg'],
  // Comme les cavaliers les écrivent : antérieur gauche, postérieur droit ; « left fore », « right hind ».
  [zone('leg', { end: 'fore', side: 'left' }), 'ag', 'lf'],
  [zone('leg', { end: 'fore', side: 'right' }), 'ad', 'rf'],
  [zone('leg', { end: 'hind', side: 'left' }), 'pg', 'lh'],
  [zone('leg', { end: 'hind', side: 'right' }), 'pd', 'rh'],
  [zone('paw'), 'pied doigt orteil sabot', 'paw foot toe hoof'],
  [zone('paw', { isMarking: true, usual: 'white' }), 'balzane', ''],
  [zone('paw', { isMarking: true, usual: 'white', isEveryday: true, isCloth: true }),
    'chaussette socquette soquette chausson gant botte moufle mitaine', 'sock stocking boot mitten glove'],
  [zone('paw', { isMarking: true, isMany: true, usual: 'white', isEveryday: true }), '', 'sox'],
  [zone('paw', { isMany: true }), '', 'feet hooves'],
  [zone('tail'), 'queue crins', 'tail tale'], // (les crins : la crinière et la queue)
  [zone('tail', { isMarking: true, usual: 'cream' }), 'crinslaves', ''],
  // Des endroits que le jeu ne peint pas : « la crinière et la queue noires », c'est la queue.
  [zone(null), 'criniere toupet corne langue', 'mane forelock horn tongue'],
];

// eye : la même couleur pour un œil ; eyes : seulement quand on parle des deux (« un œil noir », c'est une tache).
const COLOURS = [
  [colour('black', { eyes: 'brown' }), 'noir noire ebene noircir noircis noirci charbonne charbonnee', 'black blacken'],
  [colour('white'), 'blanc blanche blanchir blanchis blanchi chausse chaussee', 'white whiten'],
  [colour('brown', { eye: 'brown' }), 'brun brune marron bai baie chatain', 'brown bay'],
  [colour('chocolate', { eye: 'brown' }), 'chocolat foie', 'chocolate liver'],
  [colour('red', { eye: 'orange' }), 'roux rousse rousseur orange caramel rouge alezan alezane cuivre', 'ginger red chestnut copper orange sorrel caramel'],
  [colour('tan', { eye: 'brown' }), 'fauve sable noisette feu isabelle', 'tan fawn sandy hazel dun buckskin'],
  [colour('gold', { eye: 'yellow' }), 'dore doree blond blonde jaune miel ambre palomino', 'gold golden yellow honey amber blond blonde palomino'],
  [colour('cream'), 'creme beige ecru ivoire', 'cream ivory beige flaxen'],
  [colour('grey', { eyes: 'blue' }), 'gris grise', 'grey gray'],
  [colour('lightGrey'), 'argent argente argentee', 'silver'],
  [colour('darkGrey'), 'anthracite ardoise', 'slate charcoal'],
  [colour('darkGrey', { eye: 'blue' }), 'bleu bleue', 'blue'],
  // Des couleurs qu'un poil n'a pas : l'écran en propose d'autres.
  [colour(null, { eye: 'green' }), 'vert verte', 'green'],
  [colour(null), 'rose violet violette mauve turquoise', 'pink purple'],
  [{ kind: 'tone', tone: 1 }, 'clair claire pale', 'light lite pale'],
  [{ kind: 'tone', tone: -1 }, 'fonce foncee sombre', 'dark'],
  [{ kind: 'tone', tone: 1, isCompared: true }, 'eclaircis eclaircir', 'lighter lighten'],
  [{ kind: 'tone', tone: -1, isCompared: true }, 'foncer assombris assombrir', 'darker darken'],
];

const SIZES = [
  [size('s'), 'petit petite ptit ptite tite pt pte minuscule mini fin fine court courte etroit etroite', 'small smol smoll lil tiny teeny little mini thin narrow short'],
  [size('m'), 'moyen moyenne', 'medium'],
  [size('l'), 'grand grande gd gde gros grosse enorme geant geante large immense long longue', 'big huge giant wide large long'],
  // La hauteur d'une balzane (« trop haute », d'une autre tache : c'est sa place, et le jeu ne la choisit pas si finement).
  [size('s', { isHeight: true }), 'basse', 'low lower'],
  [size('l', { isHeight: true }), 'haute haut', 'high tall higher'],
  [size('s', { isCompared: true }), 'reduis reduire retrecis rapetisse diminue diminuer', 'smaller shorter thinner narrower shrink'],
  [size('l', { isCompared: true }), 'agrandis agrandir grossis elargis', 'bigger larger longer wider enlarge'],
  [{ kind: 'whole' }, 'tout tou toute tous tt tte full entier entiere entierement completement', 'all whole entire entirely completely'],
  [{ kind: 'whole', isEverywhere: true }, 'partout zain', 'everywhere everything'], // (« noir zain » : sans une tache)
  // degree : « plus grand » va dans le sens du mot, « trop grand » dans l'autre.
  [{ kind: 'degree', degree: 1 }, 'plus plu pluss plusse encore', 'more'],
  [{ kind: 'degree', degree: -1 }, 'trop tro trot trp moins', 'too less'],
];

const PLACES = [
  [{ kind: 'side', side: 'left' }, 'gauche gche', 'left'],
  [{ kind: 'side', side: 'right' }, 'droite droit dte drt', 'right rite wright'],
  [{ kind: 'other' }, 'autre lautre otre lotre autr lautr aut', 'other another otha uther othr'],
  [{ kind: 'end', end: 'fore' }, '', 'fore fores'],
  [{ kind: 'end', end: 'hind' }, '', 'hind hinds'],
  [{ kind: 'tip' }, 'bout bas pointe extremite', 'tip end'],
  [{ kind: 'between' }, 'entre', 'between'],
  [{ kind: 'around' }, 'autour otour tour contour', 'around'],
  [{ kind: 'on' }, 'sur sure su dsu dans dan dens ds', 'on onto from'],
  [{ kind: 'on', isAt: true }, 'au aux o', 'in at to'],
  [{ kind: 'on', isNear: true }, 'sous vers pres', 'under above over near below beside toward towards'],
  [{ kind: 'on', isNear: true, isUpTo: true, isCopy: true }, 'jusqu jusque', 'until'],
  [{ kind: 'of' }, 'de d en', 'of much many'],
  [{ kind: 'of', isMany: false }, 'du', ''],
  [{ kind: 'of', isMany: true }, 'des', ''],
];

// isNear : « sur la joue près de l'œil », une seule tache, sur la joue.
// isMany : un seul ou plusieurs ; isNew : on parle d'une autre tache (« une… », « a… ») ; isOwn : de celle qu'il a en vrai.
const SMALL_WORDS = [
  [{ kind: 'article', isMany: false }, 'l le la ce cet cette se seul seule', 'this'],
  [{ kind: 'article', isMany: false, isOwn: true }, 'son sa mon ma ton ta leur', ''],
  [{ kind: 'article', isMany: false, isNew: true }, 'un une ine unne 1', 'an one'],
  [{ kind: 'article', isMany: true }, 'les ces toutes chaque plusieurs quatre katre quatr 4', 'four each every'],
  [{ kind: 'article', isMany: true, isOwn: true }, 'ses mes tes nos vos leurs', ''],
  [{ kind: 'article', isMany: true, count: 3 }, 'trois troi 3', 'three'],
  [{ kind: 'article', isMany: true, count: 2 }, 'deux deu 2', 'both two'],
  [{ kind: 'article' }, '', 'the teh da th some any'],
  [{ kind: 'article', isOwn: true }, '', 'his her its my your their'],
  [{ kind: 'same' }, 'celle celles celui ceux cel', 'ones'],
  [{ kind: 'and' }, 'et puis ensuite', 'and then'],
  [{ kind: 'and', isCopy: true }, 'ainsique', ''], // « ainsi que », « c'est-à-dire » : de la même couleur
  [{ kind: 'and', isWith: true }, 'avec avek aveque avecque avc', 'with wit wiv wiht'],
  [{ kind: 'but' }, 'mais', 'but'],
  [{ kind: 'instead' }, 'lieu lieux aulieu', 'instead insted'],
  [{ kind: 'except' }, 'sauf excepte', 'except'],
  [{ kind: 'is' }, 'est es sont soit etait etre s e', 'is are was be being r'],
  [{ kind: 'has' }, 'ai as avons avez ont avait', 'has have ve had got'],
  [{ kind: 'has', isNew: true }, 'a ya', 'a'],
  [{ kind: 'enough' }, 'assez ase asez', 'enough'],
  [{ kind: 'ne' }, 'n ne', ''],
  [{ kind: 'only' }, 'que', ''],
  [{ kind: 'again' }, 'aumemeendroit', ''], // « mets une tache blanche au même endroit »
  [{ kind: 'only', isFix: true }, 'seulement juste', 'only just'],
  [{ kind: 'filler' }, 'qui tres si vraiment bien presque surtout peu', 'very really quite that almost mostly so'],
  [{ kind: 'filler', isNoun: true }, 'couleur peinture interieur exterieur partie', 'color colour colored coloured part'],
  [{ kind: 'filler' }, 'tricolore bicolore faire peindre peux peut pouvez pourrai pourrais pourrait pourriez devrais', 'can could would should must'],
  [{ kind: 'filler' }, 'alors moi ca cela dernier derniere', 'last'],
  // Des mots de politesse ou d'hésitation : la phrase se lit sans eux.
  [{ kind: 'silent' }, 'euh heu ben bah donc oui ouais ok okay bonjour salut coucou ecoute attends stp svp merci voila hein genre bref mdr ptdr lol xd', 'well yes yeah hello hi hey um uh please pls plz thanks thank thx tbh irl haha'],
  [{ kind: 'silent' }, 'ah oh eh zut mince wesh frr bro mec attention promis franchement serieux enfin premierement', 'wow dude mate'],
];

// Ce qui parle d'une tache déjà posée (src/sim/markCorrections.js). isFix : elle est mal placée, ou pas de la bonne couleur ;
// isCopy : il en veut une autre pareille ; isSwap : la gauche et la droite sont inversées.
const CORRECTIONS = [
  [{ kind: 'filler', isFix: true, isInPlace: true }, 'enechange', ''], // « mets du noir à la place »
  [{ kind: 'filler', isFix: true }, 'non nan nn nope plutot enfait finalement', 'nah rather actually'],
  [{ kind: 'unknown', isFix: true }, 'realite erreur trompe tromper tronpe tronper pardon oups voulais dit di dis', 'wrong sorry oops meant mean said'],
  [{ kind: 'unknown', isFix: true }, 'change changer deplace deplacer bouge bouger decale decaler', 'move moved'],
  [{ kind: 'filler', isCopy: true }, 'aussi egalement', 'also'],
  [{ kind: 'too' }, '', 'likewise'], // « … and so is his chest »
  [{ kind: 'filler', isCopy: true, isAlike: true }, 'pareil pareille meme mm idem identique', 'same'], // « une tache pareille »
  [{ kind: 'unknown', isCopy: true }, 'descend monte remonte continue etend deborde', 'goes extends covers'], // « elle descend sur la joue »
  [{ kind: 'unknown', isKeep: true }, 'garde garder gardez laisse laisser laissez', 'keep leave'], // « garde que la tache du dos »
  [{ kind: 'unknown', isTouch: true }, 'touche toucher touchez', 'touch'],
  [{ kind: 'unknown', isSwap: true }, 'inverse inverser echange echanger contraire', 'opposite'],
  [{ kind: 'unknown', isSwap: true, isFix: true }, '', 'swap switch'],
];

const VERBS = [
  [{ kind: 'mark' }, 'tache marque rond cercle truc machin chose morceau trace medaille medaillon', 'spot patch mark marking thing ring circle splotch blob'],
  [{ kind: 'mark' }, 'tachete tachetee mouchete mouchetee', 'spotted'],
  [{ kind: 'mark', isLine: true }, 'ligne raie bande trait rayure flamme raye rayee', 'stripe striped line'],
  [{ kind: 'mark', size: 's' }, 'point', 'dot'],
  [{ kind: 'remove' }, 'enleve enlever enlevez retire retirer retirez supprime supprimer supprimez supp suppr', 'remove delete erase clear wipe undo drop'],
  [{ kind: 'remove' }, 'vire virer viree degage degager gomme gommer annule annuler', ''],
  [{ kind: 'remove' }, 'efface effacer effacez ote oter', ''],
  [{ kind: 'remove', isAfter: true }, '', 'off away rid'], // « take the white off his paws »
  [{ kind: 'remove', isBackward: true }, 'aenlever', ''], // « la tache du dos doit partir »
  [{ kind: 'put' }, 'mets met mettez mette mettes mettre metre cree creer ajoute ajoutez ajouter rajoute rajouter pose poser veux veut voudrais voudrait voulait aimerais faut faudrait faudra fau', 'put add'],
  [{ kind: 'put' }, 'fais fait fasse fasses peins peint colorie dessine', 'make made paint painted draw drawn'],
  [{ kind: 'forgot' }, 'oublie oublier oublies oubliez manque', 'forget forgot forgotten missed missing didnt havent'],
  [{ kind: 'forgot' }, 'mis mi mise vu voit vois voi', 'see seen'],
  [{ kind: 'not' }, 'pas pa pah po jamais', 'not nto nott never doesnt isnt arent hasnt'],
  [{ kind: 'not', isNone: true }, 'sans aucun aucune ni rien', 'no without nothing'],
];

const ANIMALS = [
  [{ kind: 'subject', isPronoun: true }, 'il elle', 'he she it him'],
  [{ kind: 'subject', isPronoun: true, isMany: true }, 'ils elles', 'they them'],
  [{ kind: 'subject' }, 'animal bete mien mienne', 'pet mine'],
  [{ kind: 'subject' }, 'chien chienne chiot toutou chat chatte chaton minou minette matou lapin lapine', 'dog puppy cat kitten kitty rabbit bunny'],
  [{ kind: 'subject' }, 'cheval jument poney ponette poulain pouliche hongre etalon ane mule vache veau taureau', 'horse mare pony foal gelding stallion donkey mule cow calf bull'],
  [{ kind: 'subject' }, 'mouton brebis agneau chevre bouc', 'sheep lamb goat'],
  [{ kind: 'subject' }, 'cochon cobaye hamster furet souris rat poule coq poussin canard oie dinde', 'pig piggy hamster ferret mouse hen chicken duck goose'],
  [{ kind: 'subject' }, 'bebe bestiole compagnon loulou louloute doudou', 'baby'],
  // Des races, souvent en deux mots (« un berger australien noir »).
  [{ kind: 'subject' }, 'berger australien allemand belge border malinois beauceron', 'shepherd australian german collie'],
  [{ kind: 'subject' }, 'labrador caniche husky teckel bouledogue cocker boxer setter dalmatien', 'lab poodle bulldog dachshund'],
  [{ kind: 'subject' }, 'basset braque epagneul bichon chihuahua carlin yorkshire york spitz shiba russell westie', 'terrier beagle spaniel retriever corgi mutt'],
  [{ kind: 'subject' }, 'siamois persan chartreux angora europeen tigre tigree maine coon ragdoll bengal', 'tabby calico tuxedo siamese persian'],
  [{ kind: 'subject' }, 'shetland camargue frison haflinger fjord connemara appaloosa percheron comtois', 'cob pinto'],
  [{ kind: 'coat' }, 'poil pelage robe fourrure laine toison corps corp', 'fur coat hair wool fleece body'],
  [{ kind: 'coat', isShaky: true }, 'reste', 'rest'],
];

// Comment est fait un endroit, et non de quelle couleur (« les oreilles tombantes »).
const SHAPES = [
  [{ kind: 'shape' }, 'tombant tombante pendant pendante pointu pointue dresse dressee casse cassee coupe coupee ouvert ouverte ferme fermee', 'floppy pointy droopy'],
  [{ kind: 'shape' }, 'poilu poilue touffu touffue frise frisee boucle bouclee epais epaisse mou molle doux douce', 'curly fluffy bushy furry hairy soft'],
];

// De vrais mots qui ressemblent aux nôtres : on n'y touche pas (« voir » n'est pas « noir », « coup » n'est pas « cou »).
// isAside : son nom, ce qu'il porte ou ce qu'il mange ; la couleur qui suit n'est pas celle de son poil (« il s'appelle Blanche »).
// isStory : ce qu'on lui fait (« caresse son oreille ») ; isPerson : pareil, s'il s'agit d'elle (« ma sœur a les yeux bleus », mais « le chat de ma sœur a les yeux bleus »).
const OTHER_WORDS = [
  [{ kind: 'unknown', isAside: true }, 'appelle appele apelle nomme nom prenom quoi', 'name named called what'],
  [{ kind: 'unknown', isAside: true, isThing: true }, 'balle ballon harnais selle couverture manteau ruban noeud', 'ball harness blanket ribbon'],
  [{ kind: 'unknown', isAside: true }, 'mange manger boue neige peur montre montrer tourne tourner', 'eat eats eating ate mud afraid scared show turn'],
  [{ kind: 'unknown', isAside: true }, 'coussinet coussinets griffe griffes', 'pad pads claw claws'],
  [{ kind: 'unknown', isStory: true }, 'regarde regarder caresse caresser brosse brosser lave laver gratte gratter', 'look pet brush wash ride hug nap'],
  [{ kind: 'unknown', isPerson: true, isCall: true }, 'frere monsieur madame', 'man miss'], // « frère, il a une tache »
  [{ kind: 'unknown', isPerson: true }, 'garcon fille fils mere pere maman papa soeur mamie papi papy tonton tata cousin cousine copain copine voisin voisine docteur', 'boy girl daughter mother father mum mom dad sister brother grandma grandpa uncle aunt woman mr mrs doctor'],
  [{ kind: 'unknown', isHalf: true }, 'moitie', 'half'],
  [{ kind: 'unknown' }, 'ans banc beaute bond boucher branche brin cane canne coller chasse chasser code coup cour cours cran cuire', 'bake bare beast bear bell blank blend bottle chess choose core cot'],
  [{ kind: 'unknown' }, 'doit dors dort ecrase eleve elever faisait faisais fete feux foi fois font james', 'dear deer door fast for forest jar mile'],
  [{ kind: 'unknown' }, 'grain grandir hache jean jouait jouer jouet lever leve lievre linge livre longe loutre mauvais', 'hate haze list listen live moth nest otter pal'],
  [{ kind: 'unknown' }, 'orage oreiller patate pause phase pont posait posee roue russe sale seuil sort stable super vente ver verre volet', 'path retired sand shine shot spin stare strip teeth true type'],
];

/** isShared : écrit pareil dans les deux langues (« orange », « face ») ; la phrase dit laquelle. */
function toEntries([meaning, ...languages]) {
  const [french, english] = languages.map((words) => words.split(' '));
  return [
    ...french.map((word) => [word, { ...meaning, word, ...(english.includes(word) ? { isShared: true } : {}) }]),
    ...english.filter((word) => !french.includes(word)).map((word) => [word, { ...meaning, word, isEnglish: true }]),
  ];
}

/** Chaque mot connu, et ce qu'il veut dire. */
export const WORDS = new Map(
  [ZONES, COLOURS, SIZES, PLACES, SMALL_WORDS, CORRECTIONS, VERBS, ANIMALS, SHAPES, OTHER_WORDS].flat().flatMap(toEntries).filter(([word]) => word),
);
