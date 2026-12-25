// Les mots qui n'en font qu'un (« belle face »), et ceux qui n'ajoutent rien (« tu sais quoi »), avant de couper la phrase en mots.
// Le texte est sans accents ni majuscules, sans apostrophes (« s il te plait »), et « à » y est écrit « au ». (src/sim/markTokens.js)

/** Ce qui se dit autour d'une demande, et qui n'y ajoute rien. */
const SMALL_TALK = [
  's ?il (?:te|vous) pl[a-z]+', 'd ?acc(?:ord)?', 'merci d avance', 'thank you(?: (?:so|very) much)?', 'merci (?:beaucoup|bien)', 'pretty please', 'bien sur', 'voila(?: c ?est)? tout', '(?:une|deux|2) (?:sec|secondes?|minutes?)',
  '(?:si|quand|des que) (?:tu|vous) (?:peux|veux|pouvez|voulez)(?: bien)?', 'si (?:c ?est )?possible',
  'j(?:e | )?(?:(?:te|t|vous|le) )?(?:crois|pense|precise|signale|rappelle|confirme|jure|assure|promets|repete)(?: que?)?',
  'j(?:e | en )?suis (?:presque )?sure?(?: que?)?', 'j ai oublie de (?:te |vous )?(?:le )?(?:dire|preciser)(?: que?)?', 'j ai (?:un truc|quelque chose) au dire',
  'tu sais quoi', 'tu vois ce que je veux dire', 'tu (?:sais|vois|comprends)(?! (?:pas?|que?|quoi|plus)\\b)', 'dis(?: donc| moi)(?: que?)?',
  '(?:on|vous|tu) (?:m|nous) (?:a|avez|as) dit que?', 'il (?:(?:me|te|nous) )?(?:semble|parait)(?: que?)?', 'il se trouve que?', 'il faut savoir que?', 'n ?oublie pas que', '(?:tu|t|vous) (?:as|avez) oublie que',
  'comme (?:tu|vous|on) (?:(?:peux|peut|pouvez) )?(?:le )?(?:vois|voit|voyez|voir|sais)', 'regarde[rz]? (?:bien|la photo)',
  '(?:comme )?(?:sur|dans|d apres) (?:la|sa|ma|cette) (?:photo|foto|image)', '(?:comme )?en vrai', 'dans la vraie vie', 'normalement', 'd ?habitude', 'd ?abord', 'du coup', 'quand meme', 'sinon', 'cette fois',
  'en (?:gros|verite|realite|principe|general|ce moment)', 'au (?:mon avis|vrai dire|toi de jouer)', '(?:selon|d apres) (?:moi|toi|nous)',
  'pour (?:de vrai|l instant|le moment|finir|commencer|info|dire)', 'depuis (?:toujours|sa naissance|qu il est nee?|qu elle est nee?|tout petite?)',
  '(?:encore une|une autre|une derniere|une petite|autre|derniere) (?:chose|precision)', 'petite precision', 'point (?:final|barre)', 'c ?est (?:(?:super|tres|hyper) )?important',
  'trop (?:bien|cool|beau|belle|mignonn?e?|chou|top|genial|fort)', 'pas mal(?! de\\b)', 'en plus(?! (?:clair|fonc|sombre|pale|gr[ao]|petit|large|long|court|fin|haut|bas))',
  'i (?:think|guess|promise|swear|told you|believe)(?: that)?', 'i m (?:pretty |quite )?sure(?: that)?', '(?:just )?so you know', 'you (?:know|see)(?: what)?',
  '(?:like )?(?:in|on|from) (?:the|this|his|her|my) (?:photo|picture|pic)', '(?:like )?in real life', 'as you (?:can|will) see', 'you can see that', 'it (?:looks|seems) like(?! (?:a|he|she|it)\\b)',
  '(?:if|when) (?:you|u) (?:can|want|could)', 'if (?:it is |it s )?possible', 'by the way', 'to be honest', 'the thing is', 'for now', 'just like that', 'since (?:he|she|it) was born',
  '(?:one more|one last|another|last|other) thing(?! (?:on|in|at|under|near|over)\\b)', 'too (?:cute|cool|good|funny)',
];

/** … et ce qui ne le fait qu'à la fin d'une phrase (« … c'est tout », « … can you fix it? »). */
const LAST_WORDS = [
  '(?:et )?c ?est tout', 'quoi', '(?:tu|vous) (?:peux|pouvez|pourrais) (?:le |me le )?faire(?: ca)?', 'regarde',
  '(?:tu|t) as vu', 'is that ok(?:ay)?', '(?:and )?that s (?:all|it)', '(?:(?:can|could) (?:you|u) (?:please )?)?(?:fix|do) (?:it|that|this)', 'right ?(?=[?])',
];

const [SAID_ANYWHERE, SAID_LAST] = [SMALL_TALK, LAST_WORDS].map((list) => list.join('|'));

/** Chaque tournure, et ce qui la remplace. */
const EXPRESSIONS = [
  [/(^|\n) *[0-9] ?[).:/-]/g, '$1 '], [/[:;=]-?(?:[()*|]+|[dp]\b)/g, ' '], // « 1) », « 2 - », « :-) »
  // « ma fille dit que… », « la maîtresse a dit que… », « my mum says… »
  [/\b(?:(?:ma|mon|notre|la|le|my|his|her) )?\w+ (?:a |me |m a |has )?(?:dit?|says?|said|thinks?) (?:que?|that)\b/g, ' '],
  [/\b(?:ma|mon|notre|la|le|my|his|her|the) \w+ (?:a |me |m a |has )?(?:dit|says?|said|thinks?)\b/g, ' '],
  [new RegExp(`\\b(?:${SAID_ANYWHERE})\\b`, 'g'), ' '],
  [new RegExp(`\\b(?:${SAID_LAST})(?= *(?:$|[.,;:!?\\n]))`, 'g'), ' '],
  [/^\s*(?:au fait|look|listen|regarde[rz]?|bon(?: alors| ben)?)\b(?! (?:at|like|sur|endroit|cote|oeil))/g, ' '],
  [/\bla (?=(?:les?|l|une?|des|ses|son|sa|mon|ma|il|elle|c|ya|y|tu|on|deux|trois|quatre)\b)/g, ' '], // « là les oreilles sont noires »

  // Ce que les gens abrègent : « patte av. g », « patte arr. gauche ».
  [/\b(av|avant|arr?|arriere|ant|post|oreille|oeil|joue|patte|cuisse|epaule)\.? g\b/g, '$1 gauche'],
  [/\b(av|avant|arr?|arriere|ant|post|oreille|oeil|joue|patte|cuisse|epaule)\.? d\b(?! ?(?:avant|arriere|en|un|une|ours)\b)/g, '$1 droite'],
  [/\b(av|arr?|ant|post|gche?|drt?e?|gde?|pte?)\./g, '$1 '],
  [/\bc(?:est|t)\b|\bsest\b/g, 'c est'], [/\b(he|she)s\b/g, '$1 is'], [/\bi(?= (?:son|sont|est|e)\b)/g, 'il'], [/\bele?\b/g, 'elle'],
  [/\+(?= ?(?:fonc|clair|grand|gros|petit|sombre))/g, 'plus '], [/(^| )-(?= ?(?:fonc|clair|grand|gros|petit|sombre))/g, '$1moins '],
  [/\b(?:dont|do(?:e?s|se)nt)(?= (?:have|put|want|paint|make|add|need|get)\b)/g, 'not'],

  // Des endroits en plusieurs mots.
  [/\bmarque (?:blanche )?en[ -]tete\b/g, 'entete'], [/(^\s*|[.,;:!?\n]\s*|\bet )en[ -]tete\b/g, '$1entete'], [/\ben[ -]tete\b/g, 'sur entete'],
  [/\bbelle[ -]face\b/g, 'belleface'], [/\bbald face\b/g, 'baldface'], [/\braie[ -]de[ -]mulet\b/g, 'raiedemulet'],
  [/\bbas du corps?\b/g, 'ventre'], [/\bhaut du corps?\b/g, 'dos'], [/\bcrins laves\b/g, 'crinslaves'], [/\bcochon d ?inde\b|\bguinea pig\b/g, 'cobaye'], [/\btaches? de ladre\b/g, 'ladre'],
  [/\b(?:back|rear|hind) half\b|\bmoitie arriere\b/g, 'croupe'], [/\bfront half\b|\bmoitie avant\b/g, 'poitrail'],
  [/\bat the top\b/g, ' '], [/\bat the bottom\b/g, 'at tip'], [/\bbottom of\b/g, 'tip of'],
  [/\bextremites\b(?! d)/g, 'pieds'], [/\b(?:le reste|rest) (?:des? |of )(?=(?:\w+ )?(?:patte|leg|paw|feet))/g, 'autres '],
  [/\b(?:trop )?en (?:arriere|avant)\b/g, ' '], [/\bau? partir d/g, 'sous d'],
  [/\b(?:au|a (?:la|cet?)) meme (?:endroit|place)\b|\bin the same (?:place|spot|area)\b/g, 'aumemeendroit'],
  // Le blanc de sa liste descend jusqu'aux lèvres.
  [/\bboi[a-z]* (?:dans (?:son|le|du) blanc|(?:d[eu]s?|aux?) (?:la |l |deux |2 )?(?:naseau|nazeau|levre)[a-z]*)\b/g, 'et buvant'],

  // Des couleurs.
  [/\boff[ -]white\b/g, 'cream'], [/\bblanc(?:he)? casse\b/g, 'creme'], [/\bgris (?:souris|perle|acier|bleu)\b/g, 'gris'], [/\bdans le noir\b/g, 'ailleurs'], [/\bin the dark\b/g, 'elsewhere'],

  // À enlever, à garder, ou à la place d'autre chose.
  [/\blaisse tomber\b/g, 'enleve'], [/\blose(?= (?:the|that|this)\b)/g, 'remove'],
  [/\b(?:doi(?:ven)?t|devrai(?:en)?t) (?:partir|disparaitre)\b(?! d)|\bn ?(?:a|ont) rien au? (?:faire|foutre) (?:la|ici)\b/g, 'aenlever'],
  [/\b(?:should|must|(?:has|have|needs?) to|gotta) (?:go(?= away| and|\s*(?:$|[.,;:!?]))|disappear|be (?:gone|removed|deleted|erased))\b(?: away\b)?/g, 'aenlever'],
  [/\b(?:does|do) not belong (?:there|here)\b/g, 'aenlever'],
  [/\brien au? (?:changer|modifier|dire|redire|toucher|signaler)\b|\bnothing to change\b/g, 'garde'],
  [/\bau? la place\b(?! d)|\binstead\b(?! of)/g, 'enechange'], [/\bla ou (?:il )?y ?a\b/g, 'sur'],
  [/\bla ou (?:c ?(?:est|etait|e)?|(?:il|elle) e(?:st|tait)?)\b/g, 'au lieu de'],
  [/\b(?:apart|aside) from\b/g, 'except'], [/\b(?:mis )?a part\b|\bhormis\b/g, 'sauf'], [/\bother way (?:a)?round\b/g, 'opposite'],
  [/\bn ?importe quoi\b/g, 'non'], [/\ben fait?e?\b/g, 'enfait'], [/\bpar contre (?=(?:elle|il|c|est|sont)\b)/g, ' '], [/\bpar contre\b|\ben revanche\b|\bhowever\b/g, 'mais'],

  // « la tache que tu as mise sur le dos », « the spot you put on… »
  [/\bque? (?:tu|t|vous|on|j|je) (?:as|avez|a|ai) (?:mis|fait|peint|dessine|ajoute|pose)e?s?\b/g, ' '],
  [/\b(spot|patch|mark|stripe|one|white|black|brown)(e?s)? (?:that )?(?:you|u|i) (?:put|made|painted|drew|added|did)\b/g, '$1$2'],
  [/\b(?:tout )?le reste (?:est |n ?a |a )?(?:sans|pas de|aucune?|rien)(?: autres?)?(?: (?:marque|tache)s?)?\b/g, ' '],

  // De petits mots.
  [/\bun (?:petit )?(?:poil|chouia)(?= (?:plus|moins|trop)\b)|\bun (?:tout )?(?:petit )?peu\b(?! d)/g, ' '],
  [/\b(?:est|sont|etait) censee?s?\b/g, 'doit'], [/\bqu (?=une?\b)/g, 'que '], [/\btout au? fait\b/g, 'vraiment'], [/\b[cs]ett?e\b/g, 'cette'],
  [/\ben forme d(?:e )? ?\w+/g, ' '], [/\bshaped like an? \w+/g, ' '], [/\w+[ -]shaped\b/g, ' '], // « en forme de cœur »
  [/\ball over\b/g, 'everywhere'], [/\bdont(?= (?:une?|deux|l|la|le)\b)/g, 'et'], [/\bwhat about\b/g, ' '], [/\bse (?:situe|trouve)\b/g, 'est'], [/\bau niveau d(?=[eu])/g, 'sur d'],
  [/\bso (?:is|are|does|do|has|have)\b/g, 'likewise'], [/\bainsi que\b|\bc ?est au? dire(?: que)?\b|\bas well as\b/g, 'ainsique'],
  [/\bpas comme ca\b/g, 'pas ca'], [/\bcomme (?:ca|cela|celle(?:[- ](?:la|ci))?)\b/g, 'pareil'], [/\blike (?:that|this)\b/g, 'same'],
];

/** Une phrase où chaque tournure est devenue un seul mot, ou rien. */
export const joinWords = (text) => EXPRESSIONS.reduce((joined, [from, to]) => joined.replace(from, to), text);
