// ❓ Aide : des fiches « Comment faire ? » avec les étapes et l'endroit où aller,
// une recherche (« acheter une laisse ») et un bouton « Montre-moi » qui guide l'enfant.

import { h, isDesk } from './dom.js';
import { t, L, getLang, textVariant } from '../i18n.js';
import { creditsBlock } from './credits.js'; // ℹ️ À propos : crédits des modèles 3D (CC-BY des chiens)
import { anyAvailable, LIVESTOCK_IDS as LIVESTOCK } from '../sim/species.js';

/** Les fiches du cheval : cachées dans une ferme sans chevaux. */
const HORSE = ['horse'];
import { newsList } from './news.js'; // 🐴 quoi de neuf ?
import { moveKeys } from './keys.js'; // ⌨️ ({move} : Z Q S D sur un clavier français, W A S D ailleurs)
import { keycaps, openKeysCard } from './controls.js';
import { farmWording } from './farmWords.js'; // « à l'étable » dans une ferme de vaches
import { cloudSupported } from '../cloud/firebase.js'; // (fiches web : seulement dans le jeu en ligne)
import { feedbackShown } from '../cloud/feedback.js'; // (la fiche 💌 : seulement quand le bouton est là)
import { APP } from '../native/platform.js';
import { hardcoreOffered, isHardcore } from '../sim/difficulty.js'; // (la fiche 🌱 : là où Hardcore existe)
import { parentsButton } from './parentsCorner.js'; // 👪 coin des parents (en bas de l'aide)
import { GROUNDWORK_HELP } from './groundworkTexts.js';

// where : bâtiment ('refuge', 'petshop', 'stable', 'tackroom', 'pen', 'paddock', 'kennel', 'hutch', 'vet', 'house', 'jobs')
//         ou bouton de l'écran ('hud:farm', 'hud:travel', 'hud:journal', 'hud:animals', 'hud:time')
// needs : la fiche ne parle que d'espèces pas encore proposées (OFFERED_SPECIES, src/sim/species.js) : cachée
//         tant que la partie n'en a pas. more : { needs, fr, en } (ou une liste) : des étapes de plus, seulement
//         pour ces espèces.
// web : la fiche ne parle que de ce qui n'existe que dans le jeu en ligne (pas dans la version « à emporter »).
const TOPICS = [
  { id: 'adopt', icon: '🐾', where: 'refuge',
    title: { fr: 'Recueillir un animal (gratuit)', en: 'Adopt an animal (free)' },
    keys: 'adopter recueillir refuge gratuit animal chien chat adopt shelter free',
    steps: { fr: ['Va au refuge (le bâtiment vert).', 'Touche « Adopter un animal ».', 'Choisis un animal et donne-lui un nom.'], en: ['Go to the shelter (the green building).', 'Tap "Adopt an animal".', 'Choose an animal and give it a name.'] } },
  { id: 'buy', icon: '🛒', where: 'petshop',
    title: { fr: 'Acheter un animal de la race de ton choix', en: 'Buy an animal of the breed you want' },
    keys: 'acheter animalerie race couleur buy pet shop breed colour',
    steps: { fr: ['Va à l\'animalerie (toit rouge, près de la maison).', 'Choisis l\'espèce, la race, la couleur, le sexe et l\'âge.', 'Appuie sur « Acheter » et choisis son nom.'], en: ['Go to the pet shop (red roof, near the house).', 'Choose species, breed, coat, sex and age.', 'Tap "Buy" and choose a name.'] } },
  // 🐾 Les croisés (src/ui/crossPicker.js, src/sim/crossBreed.js)
  { id: 'cross', icon: '🐾', where: 'petshop',
    title: { fr: 'Avoir un animal croisé (deux races)', en: 'Get a crossbreed (two breeds)' },
    keys: 'croisé croise croisée croiser croisement bâtard batard corniaud mélange melange race races deux labradoodle cross crossbreed mix mixed mutt mongrel breed breeds two',
    steps: { fr: ['Va à l\'animalerie et touche « Un croisé ».', 'Choisis deux races. Le dé 🎲 te montre une autre allure. Quand il te plaît, adopte-le !', 'Tu peux aussi faire des bébés avec deux animaux de races différentes : chaque petit est un mélange à lui.', 'On dit « un croisé ». Certains disent « un bâtard » : c\'est la même chose, et ils sont tout aussi géniaux.'], en: ['Go to the pet shop and tap "A crossbreed".', 'Choose two breeds. The dice 🎲 shows another look. When you like it, adopt it!', 'You can also have babies with two animals of different breeds: each baby is its own mix.', 'We say "a crossbreed". Some people say "a mutt": it is the same thing, and they are just as great.'] } },
  // 🐔 Le poulailler : poules, œufs, vente (src/sim/hens.js, src/ui/coop.js)
  { id: 'hens', icon: '🐔', where: 'hud:hud_build',
    title: { fr: 'Avoir des poules et vendre leurs œufs', en: 'Keep hens and sell their eggs' },
    keys: 'poule poules coq poulailler œuf oeuf oeufs œufs pondre ponte ramasser panier grain vendre boîte marché client couleur couleurs bleu bleue noire dorée chocolat crème arc-en-ciel chicken hen hens rooster coop hen house egg eggs lay collect basket grain sell box market customer colour color blue black golden chocolate cream rainbow',
    steps: {
      fr: ['Construis un poulailler : 🏗️ Construire (en haut de l\'écran) → Bâtiments → Poulailler.',
        'Va à la porte du poulailler et touche « Le poulailler ». Achète des poules (et un coq si tu veux) : chaque race pond des œufs de sa couleur, bruns, blancs, bleu-vert, chocolat ou crème.',
        'Chaque jour : donne du grain 🌾, remplis l\'abreuvoir 💧 et mets de la paille propre 🧹. Des poules contentes pondent un œuf chaque matin !',
        '🥚 Ramasser les œufs : garde le doigt sur la poule pour qu\'elle se lève doucement, ou frotte la paille. Puis pose chaque œuf tout doucement dans le panier : trop vite, il se casse !',
        'Avec 6 œufs, tu as une boîte : vends-la au marché, ou garde-la pour le client du jour, qui paie mieux.',
        '🌈 Avec un œuf de chaque couleur, remplis une boîte arc-en-ciel : elle se vend encore plus cher !'],
      en: ['Build a hen house: 🏗️ Build (top of the screen) → Buildings → Hen house.',
        'Go to the hen house door and tap "The hen house". Buy hens (and a rooster if you like): each breed lays eggs of its own colour, brown, white, blue-green, chocolate or cream.',
        'Every day: give grain 🌾, fill the water 💧 and put in clean straw 🧹. Happy hens lay an egg every morning!',
        '🥚 Collect the eggs: keep your finger on the hen so she gets up gently, or rub the straw. Then put each egg very gently in the basket: too fast and it breaks!',
        'With 6 eggs you have a box: sell it at the market, or keep it for today\'s customer, who pays more.',
        '🌈 With one egg of each colour, fill a rainbow box: it sells for even more!'],
      } },
  // 🤝 Vendre un animal (src/ui/sellAnimal.js)
  { id: 'sell', icon: '🤝', where: 'hud:animals',
    title: { fr: 'Vendre un de mes animaux', en: 'Sell one of my animals' },
    keys: 'vendre vente prix argent acheteur sell sale price money buyer',
    steps: {
      fr: ['Touche 🐾 Animaux, puis l\'animal à vendre.', 'En bas de sa fiche, touche « 🤝 Vendre ».', 'Regarde son prix : il dépend de sa race, de son âge, de sa santé et de son dressage.', 'Touche « Oui, vendre » : il part avec un acheteur gentil. Tu ne peux pas vendre ton dernier animal, ni un animal de client.'],
      en: ['Tap 🐾 Animals, then the animal to sell.', 'At the bottom of its card, tap "🤝 Sell".', 'Look at its price: it depends on breed, age, health and training.', 'Tap "Yes, sell": it leaves with a kind buyer. You cannot sell your last animal, or a client\'s animal.'],
    } },
  // 🌱 Facile / 🔥 Hardcore (src/sim/difficulty.js). hardcore : dans l'appli, où on ne joue qu'en Facile, seulement pour une
  // partie Hardcore venue du site par un fichier (sinon la fiche parlerait d'un mode et d'un bouton qui n'y sont pas).
  { id: 'difficulty', icon: '🌱', where: null, hardcore: true,
    title: { fr: 'Mode Facile ou Hardcore', en: 'Easy or Hardcore mode' },
    keys: 'facile hardcore difficile mode mourir mort danger urgence vétérinaire easy hard die death emergency vet',
    steps: {
      fr: ['🌱 Facile : tes animaux ne meurent jamais. Très vieux, ils prennent leur retraite à la ferme.', '🔥 Hardcore : un animal oublié devient faible, puis va très mal. Tu es toujours prévenu plusieurs fois avant qu\'il meure.', '🆘 Quand un animal va très mal, touche « Le soigner » : le vétérinaire d\'urgence est gratuit.', 'Trop dur ? Dans ⚙️ Réglages, touche « 🌱 Passer en Facile ».'],
      en: ['🌱 Easy: your animals never die. When very old, they retire on the farm.', '🔥 Hardcore: a forgotten animal gets weak, then very unwell. You are always warned several times before it dies.', '🆘 When an animal is very unwell, tap "Look after them": the emergency vet is free.', 'Too hard? In ⚙️ Settings, tap "🌱 Switch to Easy".'],
    } },
  // Quêtes principales (l'histoire de la ferme) et secondaires (src/sim/quests.js, src/ui/quests.js)
  { id: 'quests', icon: '⭐', where: 'hud:journal',
    title: { fr: 'Les quêtes : l\'histoire de la ferme et mes quêtes', en: 'Quests: the farm\'s story and my quests' },
    keys: 'quête quêtes histoire chapitre passer enlever rejoindre bloqué bloquée objectif journal mission quest quests story chapter skip remove join stuck goal journal mission',
    steps: {
      fr: ['⭐ L\'histoire de la ferme : un chapitre à la fois, il s\'affiche sur le côté de l\'écran.',
        'Trop dur pour l\'instant ? Touche son nom, puis « ⏭️ Passer pour l\'instant » : le chapitre suivant arrive. Tu pourras le reprendre dans 📖 Journal avec ↩️ Reprendre.',
        'Dans 📖 Journal → 🎯 Quêtes : choisis d\'autres quêtes avec ➕ Rejoindre (3 au maximum), et ✖️ Enlever celles dont tu ne veux plus.',
        '🔒 Une quête pas encore possible te dit ce qu\'il faut d\'abord (un cheval, de l\'argent, un niveau…). Enlève-la ou passe-la : tu ne perds rien.',
        '🧭 Suivre te montre chaque étape. Toute quête finie te donne sa récompense, même sans l\'avoir rejointe.'],
      en: ['⭐ The farm\'s story: one chapter at a time, shown on the side of the screen.',
        'Too hard for now? Tap its name, then "⏭️ Skip for now": the next chapter arrives. You can pick it up again in the 📖 Journal with ↩️ Pick up again.',
        'In 📖 Journal → 🎯 Quests: choose more quests with ➕ Join (3 at most), and ✖️ Remove the ones you don\'t want any more.',
        '🔒 A quest that isn\'t possible yet tells you what you need first (a horse, coins, a level…). Remove it or skip it: you lose nothing.',
        '🧭 Follow shows you each step. Every finished quest gives its reward, even if you didn\'t join it.'],
    } },
  // 🌳 Carnet de famille (src/sim/pedigree.js, src/ui/familyBook.js)
  { id: 'family', icon: '🌳', where: 'hud:journal',
    title: { fr: 'Voir la famille d\'un animal (son arbre)', en: 'See an animal\'s family (its tree)' },
    keys: 'famille arbre généalogique pedigree parents maman papa grands-parents frères sœurs petits bébés carnet family tree pedigree parents mum dad grandparents brothers sisters babies',
    steps: {
      fr: ['Touche ton animal → « 🌳 Sa famille », ou 📖 Journal → 🌳 Familles.',
        'En haut, ses grands-parents ; puis sa maman et son papa ; au milieu, lui ; en bas, ses frères et sœurs et ses petits.',
        'Touche une carte pour voir la famille de cet animal-là.',
        'Un animal acheté ou recueilli n\'a pas de papiers : ses parents sont « inconnus ». Ses bébés, eux, auront un arbre !'],
      en: ['Tap your animal → "🌳 Family", or 📖 Journal → 🌳 Families.',
        'At the top, the grandparents; then mum and dad; in the middle, your animal; at the bottom, brothers, sisters and babies.',
        'Tap a card to see that animal\'s family.',
        'An animal you bought or adopted has no papers: its parents are "unknown". Its babies will have a tree!'],
    } },
  // 🎪 Portes ouvertes et chiens du refuge (src/sim/openDay.js, src/game/OpenDay.js, src/ui/openDay.js)
  { id: 'openDay', icon: '🎪', where: 'hud:journal',
    title: { fr: 'Organiser une journée portes ouvertes', en: 'Hold an open day' },
    keys: 'portes ouvertes visiteurs fête journée planche clôture décorer décoration fanions ballons refuge adopter adoption famille open day visitors fence board decorate flags balloons shelter adopt family',
    steps: {
      fr: ['📖 Journal → 🎪 Portes ouvertes → « 📅 Prévoir » : elles auront lieu 2 jours plus tard (une fois par saison).',
        'Avant le jour J : change les planches abîmées (🔨 sur les clôtures), pose les décorations (🎈 sur l\'allée), nourris et brosse les animaux, nettoie les boxes et la cour.',
        'Le jour J : « 🎪 Ouvrir les portes ! ». Les visiteurs se promènent et donnent une note de 1 à 5 étoiles : plus la ferme est prête, plus ils paient de billets.',
        '🐶 Le refuge te confie des chiens : soigne-les bien. Heureux et en bonne santé, l\'un d\'eux peut partir avec une famille pendant les portes ouvertes.'],
      en: ['📖 Journal → 🎪 Open day → "📅 Plan": it will be 2 days later (once a season).',
        'Before the day: replace the broken boards (🔨 on the fences), put up the decorations (🎈 on the drive), feed and brush the animals, clean the stalls and the yard.',
        'On the day: "🎪 Open the gates!". Visitors walk around and give 1 to 5 stars: the readier the farm, the more tickets they buy.',
        '🐶 The shelter leaves dogs with you: look after them. Once happy and healthy, one may leave with a family during the open day.'],
    } },
  { id: 'feed', icon: '🍖', where: null,
    title: { fr: 'Nourrir et donner à boire', en: 'Feed and give water' },
    keys: 'nourrir manger faim boire soif eau croquettes foin feed hungry water thirsty',
    steps: { fr: ['Touche ton animal (ou son nom).', 'Choisis « Nourrir » ou « Donner à boire » et fais le petit jeu.', 'Plus tard : installe une mangeoire automatique dans 🚜 Ferme.'], en: ['Tap your animal (or its name).', 'Choose "Feed" or "Give water" and play the mini-game.', 'Later: install an automatic feeder in 🚜 Farm.'] } },
  { id: 'leash', icon: '🦮', where: 'tackroom',
    title: { fr: 'Acheter une laisse et promener son chien', en: 'Buy a leash and walk your dog' },
    keys: 'laisse collier promener promenade chien acheter leash collar walk dog',
    steps: { fr: ['Entre dans la sellerie (à côté de l\'écurie) : collier et laisse sont sur le comptoir.', 'Achète un collier et une laisse.', 'Touche ton chien → « Plus… » → Équipement → Mettre.', 'Touche ton chien → « Promener en laisse ».'], en: ['Go into the tack room (next to the stable): collars and leashes are on the counter.', 'Buy a collar and a leash.', 'Tap your dog → "More…" → Equipment → Put on.', 'Tap your dog → "Walk on a leash".'] } },
  // 🧺 « Son panier » (src/ui/petBed.js)
  { id: 'petBed', icon: '🧺', where: 'hud:animals', needs: ['dog', 'cat'],
    title: { fr: 'Choisir le panier de mon chien ou de mon chat', en: 'Choose my dog\'s or cat\'s bed' },
    keys: 'panier paniers lit coussin niche tente canapé donut osier dormir chiot chaton bed beds basket cushion tent sofa sleep puppy kitten',
    steps: { fr: ['Touche 🐾 Animaux, puis ton chien ou ton chat.', 'À « Son panier », touche « Changer ».', 'Choisis un modèle et une couleur. Il y dort dans la maison des animaux !'], en: ['Tap 🐾 Animals, then your dog or cat.', 'Next to "Bed", tap "Change".', 'Choose a model and a colour. That is where it sleeps, in the pets\' house!'] } },
  // 🛍️ La grande animalerie, en ville (src/game/town/PetMarket.js)
  { id: 'petMarket', icon: '🛍️', where: null, needs: ['dog', 'cat'],
    title: { fr: 'Essayer un panier ou un jouet en ville', en: 'Try a bed or a toy in town' },
    keys: 'ville magasin animalerie grande essayer jouet jouets balle corde peluche os gamelle arbre à chat tunnel plumeau souris panier friandises town shop toy toys ball rope plush bone bowl cat tree tunnel feather mouse bed treats',
    steps: { fr: ['Va en ville en voiture avec ton chien ou ton chat, et entre dans la grande animalerie.', 'Va vers un rayon, ou touche ce qui te plaît.', '« L\'essayer » : il le teste tout de suite ! Touche le bouton vert, et c\'est à lui.', 'À la maison, il dort dans son panier et joue avec ses jouets.'], en: ['Drive to town with your dog or cat, and walk into the big pet shop.', 'Go to a shelf, or tap what you like.', '"Try it": your pet tests it right away! Tap the green button and it is yours.', 'At home, it sleeps in its bed and plays with its toys.'] } },
  { id: 'tack', icon: '🏇', where: 'tackroom', needs: HORSE,
    title: { fr: 'Choisir une selle, un filet, une couverture', en: 'Choose a saddle, a bridle, a blanket' },
    keys: 'sellerie western cow-boy cowboy chapeau poitrail étriers sangle bonnet hat stirrups breast collar selle filet mors hackamore bride tapis guêtres cloches couverture licol cordelette corde bombe casque acheter essayer taille poney trait western dressage obstacle randonnée tack saddle bridle bit pad boots blanket halter neck rope helmet buy try size pony draft',
    steps: { fr: ['Touche la sellerie, à côté de l\'écurie : la boutique s\'ouvre.', 'Choisis un rayon (Western, Selles et filets…) : tu vois l\'objet sur ton cheval.', 'Change la couleur avec les pastilles, puis « Acheter ».', '« Mettre à … » : ton cheval le porte tout de suite.'],
      en: ['Tap the tack room, next to the stable: the shop opens.', 'Pick a shelf (Western, Saddles and bridles…): you see the item on your horse.', 'Change the colour with the round buttons, then "Buy".', '"Put on …": your horse wears it right away.'] } },
  { id: 'ride', icon: '🏇', where: 'paddock', needs: HORSE,
    title: { fr: 'Monter à cheval', en: 'Ride a horse' },
    keys: 'monter cheval équitation selle filet licol cordelette cru galoper ride horse saddle bridle neck rope gallop',
    steps: { fr: ['Ton cheval doit porter un filet, un licol ou une cordelette (fiche → Équipement).', 'Touche le cheval → « Monter » (ou « Monter à cru »).', 'Avance avec le joystick, ou au clavier avec {move} (garde appuyé) ; 🏃 ou Maj pour le grand galop.', 'Touche « Descendre » pour mettre pied à terre.'], en: ['Your horse needs a bridle, a halter or a neck rope (card → Equipment).', 'Tap the horse → "Ride" (or "Ride bareback").', 'Move with the joystick, or on the keyboard with {move} (hold it down); 🏃 or Shift to gallop.', 'Tap "Get off" to dismount.'] } },
  // 🐴 Chevaux au licol et au pré (src/game/Leading.js, src/game/HorseRoundup.js)
  { id: 'lead', icon: '🐴', where: 'paddock', needs: HORSE,
    title: { fr: 'Mener un cheval au licol, au pré, au box', en: 'Lead a horse on the halter, to the field or the stall' },
    keys: 'mener licol cordelette longe pré paddock box rentrer sortir chien rassembler mini falabella poney lead halter rope field stall bring in turn out dog gather miniature pony',
    steps: { fr: ['Mets un licol ou une cordelette à ton cheval (fiche → Équipement).', 'Touche-le → « Mener au licol » : il marche à ta droite. Marche : il va au pas. Cours : il trotte.', 'Au paddock, le gros bouton « Lâcher au pré » : il broute, se roule et joue. Dans l\'écurie : « Mettre au box ».', 'À cheval, tu peux en mener deux de plus. Ou demande au chien : paddock → « Le chien rentre les chevaux ».', 'Les poneys miniatures (Falabella, Mini-Shetland) ne se montent pas, mais ils adorent être menés.'],
      en: ['Put a halter or a neck rope on your horse (card → Equipment).', 'Tap it → "Lead on the halter": it walks on your right. Walk: it walks. Run: it trots.', 'In the paddock, the big "Turn out" button: it grazes, rolls and plays. In the stable: "Put in the stall".', 'On horseback you can lead two more. Or ask the dog: paddock → "The dog brings the horses in".', 'Miniature ponies (Falabella, Mini Shetland) are not ridden, but they love being led.'] } },
  GROUNDWORK_HELP, // 🐴 il tourne autour de toi (src/game/Groundwork.js)
  { id: 'sidesaddle', icon: '👒', where: 'tackroom', needs: HORSE,
    title: { fr: 'Monter en amazone', en: 'Ride side saddle' },
    keys: 'amazone selle d\'amazone jambes côté monter side saddle sidesaddle ride legs',
    steps: { fr: ['À la sellerie, « Selles et filets », achète une « Selle d\'amazone ».', 'Touche ton cheval → « Seller et monter · Monter en amazone ».', 'Tes deux jambes sont du côté gauche : la droite passe par-dessus le pommeau.'],
      en: ['At the tack room, "Saddles and bridles", buy a "Side saddle".', 'Tap your horse → "Tack up and ride · Ride side saddle".', 'Both your legs are on the left side: the right one goes over the pommel.'] } },
  { id: 'dressage', icon: '🎠', where: 'showground', needs: HORSE,
    title: { fr: 'Faire du dressage (plat, figures, reprise)', en: 'Do dressage (flat work, figures, test)' },
    keys: 'dressage reprise plat figures allure pas trot galop juge note lettres rectangle arrêt reculer dressage test flat figures gait walk trot canter judge mark letters halt rein back',
    steps: { fr: ['Ton cheval doit porter un filet (et une selle pour les concours).', 'Va au terrain de concours, puis 🏆 Activités → 🎠 Séance de plat, 🔤 Figures ou 🎠 Reprise.', 'Change d\'allure avec le gros bouton (ou 1, 2, 3) et suis les pastilles jusqu\'à la lettre.', 'Le juge à C note chaque figure sur 10 : son petit mot te dit quoi améliorer.'], en: ['Your horse needs a bridle (and a saddle for shows).', 'Go to the showground, then 🏆 Activities → 🎠 Flat work, 🔤 Figures or 🎠 Dressage test.', 'Change gait with the big button (or 1, 2, 3) and follow the discs to the letter.', 'The judge at C marks each figure out of 10: their comment tells you what to improve.'] } },
  // 🤸 La voltige (src/sim/vaulting.js, src/game/Vaulting.js)
  { id: 'vaulting', icon: '🤸', where: 'showground', needs: HORSE,
    title: { fr: 'Faire de la voltige (gymnastique à cheval)', en: 'Go vaulting (gymnastics on horseback)' },
    keys: 'voltige voltiger gymnastique acrobatie surfaix poignées tapis longe longeur chambrière cercle tonneau cheval de bois drapeau moulin ciseaux debout flanc assise rythme équilibre juges petit poney shetland vaulting gymnastics acrobatics surcingle handles pad lunge lunger whip circle barrel wooden horse flag mill scissors stand flank seat rhythm balance judges small pony',
    steps: {
      fr: ['Commence sur le 🛢️ tonneau (un cheval de bois) : il est toujours là, même sans cheval.',
        'Avec ton cheval : achète un surfaix de voltige et un tapis de voltige à la sellerie (« Selles et filets », tout en bas), et mets-les-lui. Le surfaix remplace la selle.',
        'Va au terrain de concours, puis 🏆 Activités → 🤸 Voltige : choisis le tonneau, « Au pas » ou « Au galop » (le galop après 6/10 au pas).',
        'Ton cheval tourne en cercle, tenu à la longe. Touche le gros bouton rond quand l\'anneau le touche : c\'est le rythme de sa foulée.',
        'Quand une figure tient (assise, drapeau, debout), glisse le doigt pour garder la bulle dans le vert : c\'est ton équilibre.',
        'Trois juges notent chaque figure sur 10. Un cheval trop jeune, trop petit (un Shetland), blessé ou fatigué ne fait pas de voltige.'],
      en: ['Start on the 🛢️ barrel (a wooden horse): it is always there, even without a horse.',
        'With your horse: buy a vaulting surcingle and a vaulting pad at the tack room ("Saddles and bridles", at the very bottom), and put them on. The surcingle replaces the saddle.',
        'Go to the showground, then 🏆 Activities → 🤸 Vaulting: choose the barrel, "At walk" or "At canter" (canter after 6/10 at walk).',
        'Your horse goes round in a circle on the lunge line. Tap the big round button when the ring touches it: that\'s the rhythm of the stride.',
        'When a move is held (seat, flag, stand), slide your finger to keep the bubble in the green: that\'s your balance.',
        'Three judges mark each move out of 10. A horse that is too young, too small (a Shetland), hurt or tired can\'t do vaulting.'],
    } },
  // 🤠 Le western et le cross (src/game/western/, src/sim/crossCourse.js)
  { id: 'western', icon: '🤠', where: 'showground', needs: HORSE,
    title: { fr: 'Faire du western (tonneaux, lasso, country)', en: 'Go western (barrels, lasso, country)' },
    keys: 'western cow-boy cowboy cow-girl rodéo tonneau tonneaux lasso corde veau veaux vache attraper country musique portail pont slalom spin arrêt glissé chapeau barrel racing calf calves cattle roping catch rodeo music gate bridge sliding stop hat',
    steps: {
      fr: ['Touche 🏆 Activités → 🤠 Western, puis une des trois cartes. La selle et le chapeau sont prêtés.',
        'Les tonneaux : fais le tour des trois sans les toucher, puis rentre au galop.',
        'Le lasso : galope derrière le veau, tiens le bouton pour faire tourner la corde, lâche quand le cercle est vert, puis ramène-le au parc.',
        'Le country : suis le chemin doré, une figure après l\'autre.'],
      en: ['Tap 🏆 Activities → 🤠 Western, then one of the three cards. The saddle and the hat are lent.',
        'Barrels: ride around all three without touching them, then gallop home.',
        'Lasso: gallop behind the calf, hold the button to swing the rope, let go when the circle is green, then lead it to the pen.',
        'Country: follow the golden path, one move after another.'],
    } },
  { id: 'crossCountry', icon: '🌲', where: 'hud:actv_hud', needs: HORSE,
    title: { fr: 'Faire du cross', en: 'Ride the cross-country course' },
    keys: 'cross troncs tronc rondins sauter chrono médaille record galop cross-country logs jump timer medal gallop',
    steps: {
      fr: ['Touche 🏆 Activités → Cross : tu es en selle, devant le tronc n° 1.', 'Le chrono part quand tu le sautes. Suis les numéros et galope !'],
      en: ['Tap 🏆 Activities → Cross-country: you are in the saddle, facing log no. 1.', 'The timer starts when you jump it. Follow the numbers and gallop!'],
    } },
  { id: 'shows', icon: '🚐', where: 'hud:actv_hud',
    title: { fr: 'Aller à un concours ailleurs', en: 'Go to a show elsewhere' },
    keys: 'concours ailleurs inscription inscrire calendrier van remorque rampe coffre podium coupe cavalier métier sponsor show elsewhere enter entry calendar trailer ramp trunk podium trophy rider career',
    steps: { fr: ['🏆 Activités → 📅 Concours → « Grands concours ailleurs » → S\'inscrire.', '« Mes inscriptions » → 🚐 Partir au concours : ton cheval monte dans le van par la rampe.', 'Le coffre emporte sa selle et son filet à sa taille : vérifie avant de partir.', 'Le jour J (10 h – 18 h), va à la carrière : 🏇 Seller, 🔥 Échauffement, puis 🏁 Participer.', 'Avec le métier 💼 Cavalier de concours : inscriptions moins chères et plus grosses primes.'], en: ['🏆 Activities → 📅 Shows → "Big shows elsewhere" → Enter.', '"My entries" → 🚐 Go to the show: your horse walks up the ramp into the van.', 'The trunk takes its saddle and bridle in its size: check before leaving.', 'On the day (10 am – 6 pm), go to the arena: 🏇 Tack up, 🔥 Warm-up, then 🏁 Compete.', 'With the 💼 Show rider career: cheaper entries and bigger prizes.'] } },
  { id: 'vet', icon: '🩺', where: 'vet',
    title: { fr: 'Soigner un animal malade', en: 'Treat a sick animal' },
    keys: 'malade soigner vétérinaire santé blessé sick vet health hurt',
    steps: { fr: ['Un animal malade a 🤒 au-dessus de sa tête.', 'Va à la clinique vétérinaire (croix verte).', 'Choisis l\'animal et fais l\'examen, la température et le soin.'], en: ['A sick animal has 🤒 above its head.', 'Go to the vet clinic (green cross).', 'Choose the animal and do the exam, temperature and treatment.'] } },
  { id: 'clean', icon: '🧹', where: 'stable',
    title: { fr: 'Ramasser les crottins et nettoyer', en: 'Pick up droppings and clean' },
    keys: 'crottin caca nettoyer propre curer box litière paille clean poop droppings stall litter',
    steps: { fr: ['Touche un crottin pour le ramasser.', 'À l\'écurie : « Curer les box ».'], en: ['Tap a dropping to pick it up.', 'At the stable: "Muck out".'] },
    more: [
      { needs: LIVESTOCK, fr: 'À la bergerie : « Ramasser les crottins ».', en: 'At the sheepfold: "Pick up droppings".' },
      { needs: ['cat', 'rabbit'], fr: 'Pour les chats et lapins : « Changer la litière » / « Nettoyer le clapier ».', en: 'For cats and rabbits: "Change the litter" / "Clean the hutch".' },
    ] },
  { id: 'tricks', icon: '🎓', where: null,
    title: { fr: 'Apprendre des tours et entraîner', en: 'Teach tricks and train' },
    keys: 'tour dresser dressage entraîner assis patte au pied obéissance couché parler révérence coup de tête trick train sit paw heel down speak bow headbutt',
    steps: { fr: ['D\'abord, crée un lien : joue, caresse et brosse ton animal.', 'Touche-le → « Plus… » → Tours ou Entraînement.', 'Répète plusieurs fois : il progresse petit à petit.'], en: ['First build a bond: play, pet and brush your animal.', 'Tap it → "More…" → Tricks or Training.', 'Repeat several times: it improves little by little.'] } },
  { id: 'babies', icon: '🍼', where: null,
    title: { fr: 'Avoir des petits', en: 'Have babies' },
    keys: 'bébé bébés petits naissance naître portée poulain chiot chaton présenter ventre nid reproduction baby babies birth born foal puppy kitten introduce belly nest',
    steps: {
      fr: ['Il te faut un mâle et une femelle de la même espèce, adultes et en bonne santé, et une place libre pour un petit.',
        'Touche l\'un d\'eux → « Plus… » → Avoir des petits → « Présenter » : ils font connaissance.',
        'Elle attend ses petits pendant 1 jour de jeu : son ventre s\'arrondit, et sa fiche dit combien de minutes il reste.',
        'Quand c\'est l\'heure, elle se couche dans son nid et t\'attend. Touche « J\'y vais » : rien ne naît sans toi !'],
      en: ['You need a male and a female of the same species, grown up and healthy, and a free spot for a baby.',
        'Tap one of them → "More…" → Have babies → "Introduce": they get to know each other.',
        'She waits for her babies for 1 game day: her belly gets rounder, and her card tells you how many minutes are left.',
        'When it\'s time, she lies down in her nest and waits for you. Tap "I\'m coming": nothing is born without you!'],
    } },
  { id: 'trailGuide', icon: '🧭', where: 'stable', needs: HORSE,
    title: { fr: 'Devenir guide de randonnée', en: 'Become a trail guide' },
    keys: 'guide randonnée balade guidée visiteurs cavaliers débutant métier trousse trail guide guided ride visitors riders beginner career',
    steps: { fr: ['Dès le niveau 4, des visiteurs arrivent près de l\'écurie (entre 9 h et 17 h) : va leur parler.', 'Accepte, puis prépare : un cheval calme pour chaque cavalier, un poney pour les enfants, « Seller » (à leur taille), gourde, goûter et trousse de soins.', 'Guide la balade : suis les balises, attends ceux qui traînent, rassure le cheval qui a peur, soigne le cavalier qui tombe, photo et pause boisson.', 'Au retour : étoiles, paiement, réputation et carnet du métier (💼 Métiers).'], en: ['From level 4, visitors arrive near the stable (9 am – 5 pm): go and talk to them.', 'Accept, then prepare: a calm horse for each rider, a pony for children, "Tack up" (in their size), water, a snack and the first-aid kit.', 'Guide the ride: follow the markers, wait for stragglers, reassure the scared horse, patch up the rider who falls, photo and drink break.', 'Back home: stars, payment, reputation and the career notebook (💼 Careers).'] } },
  // 🧑‍🏫 Donner des cours d'équitation (src/ui/ridingSchool.js)
  { id: 'ridingSchool', icon: '🧑‍🏫', where: 'showground', needs: HORSE,
    title: { fr: 'Donner des cours d\'équitation', en: 'Give riding lessons' },
    keys: 'cours leçon élève moniteur monitrice prof apprendre enfant poney carrière consigne pas trot lesson pupil teacher instructor teach child pony arena walk trot',
    steps: { fr: ['Des élèves viennent le jour (9 h à 17 h) et attendent devant la carrière. Touche l\'élève, ou 🎪 Activités → 🧑‍🏫 Cours d\'équitation.', 'Choisis un cheval calme : un poney pour les petits.', 'Panse-le 🧽 et selle-le 🏇.', 'Dans la carrière, regarde le repère qui brille : quand le cheval arrive dessus, appuie sur la bonne consigne (au pas, au trot, stop, tourne).', 'L\'élève paie, progresse de niveau, et revient !'],
      en: ['Pupils come in the daytime (9 am to 5 pm) and wait by the arena. Tap the pupil, or 🎪 Activities → 🧑‍🏫 Riding lessons.', 'Pick a calm horse: a pony for small children.', 'Groom it 🧽 and saddle it 🏇.', 'In the arena, watch the shining marker: when the horse reaches it, press the right order (walk, trot, stop, turn).', 'The pupil pays, levels up, and comes back!'] } },
  // 🎥 Les vues à cheval (src/game/rideCamera.js)
  { id: 'rideViews', icon: '🎥', where: null, needs: HORSE,
    title: { fr: 'Changer de vue à cheval', en: 'Change the view on horseback' },
    keys: 'vue caméra oreilles côté derrière cheval selle première personne view camera ears side behind horse saddle first person',
    steps: { fr: ['En selle, appuie sur 🎥 (ou la touche C).', 'Chaque appui passe à la vue suivante : derrière le cheval, entre ses oreilles, de côté.', 'Ta vue préférée est gardée, à la ferme comme en balade.'],
      en: ['In the saddle, tap 🎥 (or the C key).', 'Each tap shows the next view: behind the horse, between its ears, from the side.', 'Your favourite view is kept, at the farm and on rides.'] } },
  { id: 'helpers', icon: '🧑‍🌾', where: 'hud:farm',
    title: { fr: 'Embaucher une aide', en: 'Hire a helper' },
    keys: 'aide employé embaucher palefrenier berger petsitter helper hire groom shepherd',
    steps: { fr: ['Ouvre 🚜 Ferme → Aides.', 'Embauche une aide (débloquée avec les niveaux).', 'Touche-la pour lui parler et lui donner ses tâches.'], en: ['Open 🚜 Farm → Helpers.', 'Hire a helper (unlocked with levels).', 'Tap them to talk and give them tasks.'] } },
  { id: 'auto', icon: '🥣', where: 'hud:farm',
    title: { fr: 'Mangeoires et abreuvoirs automatiques', en: 'Automatic feeders and troughs' },
    keys: 'automatique mangeoire abreuvoir distributeur fontaine litière automatic feeder trough',
    steps: { fr: ['Ouvre 🚜 Ferme → Équipements.', 'Installe un équipement (débloqué avec les niveaux).', 'Les animaux y vont tout seuls quand ils en ont besoin.'], en: ['Open 🚜 Farm → Equipment.', 'Install equipment (unlocked with levels).', 'Animals use it by themselves when they need it.'] } },
  { id: 'grow', icon: '🏗️', where: 'hud:hud_build',
    title: { fr: 'Agrandir le paddock ou un enclos', en: 'Make the paddock or an enclosure bigger' },
    keys: 'agrandir grandir réduire taille paddock bergerie enclos clapier écurie box construire construction grille poignée bigger grow resize size enclosure sheepfold stable stalls build',
    steps: { fr: ['Appuie sur 🏗️ Construire (en haut de l\'écran).', 'Touche le paddock (ou un autre enclos) : des ronds blancs apparaissent.', 'Tire un rond pour agrandir ou réduire, au mètre près : la taille et le prix s\'affichent.', 'Touche ✅ Valider. Pour l\'écurie : touche-la puis « +4 box ».'], en: ['Tap 🏗️ Build (top of the screen).', 'Tap the paddock (or another enclosure): white dots appear.', 'Drag a dot to make it bigger or smaller, metre by metre: the size and price show up.', 'Tap ✅ Confirm. For the stable: tap it, then "+4 stalls".'] } },
  { id: 'herd', icon: '🐑', where: 'pen', needs: LIVESTOCK,
    title: { fr: 'Conduire le troupeau', en: 'Drive the herd' },
    keys: 'troupeau mouton chèvre vache bergerie pré chien de troupeau herd sheep goat cow field',
    steps: { fr: ['Va à la bergerie.', 'Choisis « Emmener au pré » ou « Rentrer le troupeau ».', 'Avec un chien de troupeau ou un berger, c\'est automatique ; sinon fais-le toi-même (à cheval c\'est plus facile).'], en: ['Go to the sheepfold.', 'Choose "Take to the field" or "Bring the herd in".', 'With a herding dog or a shepherd it\'s automatic; otherwise do it yourself (easier on horseback).'] } },
  { id: 'town', icon: '🚗', where: 'hud:travel',
    title: { fr: 'Aller en ville', en: 'Go to town' },
    keys: 'ville voiture animalerie magasin panier jouet conduire rue marché town city car shop pet shop basket toy drive street',
    steps: { fr: ['Touche ta voiture, à côté de la maison.', 'Choisis qui vient : tes chiens et tes chats.', 'En ville, l\'animalerie est sur la place, près de la fontaine.', 'Pour rentrer : touche ta voiture.'], en: ['Tap your car, next to the house.', 'Choose who comes: your dogs and cats.', 'In town, the pet shop is on the square, by the fountain.', 'To go home: tap your car.'] } },
  { id: 'travel', icon: '🧭', where: 'hud:travel',
    title: { fr: 'Voyager', en: 'Travel' },
    keys: 'voyage voyager pays avion bateau van travel country plane boat',
    steps: { fr: ['Appuie sur 🧭 Voyager.', 'Choisis la destination, qui vient avec toi et le transport.', 'Les longs voyages fatiguent les animaux : pense à les laisser au voisin.'], en: ['Tap 🧭 Travel.', 'Choose the destination, who comes and the transport.', 'Long trips tire animals: consider leaving them with the neighbour.'] } },
  { id: 'time', icon: '⏩', where: 'hud:time',
    title: { fr: 'Gérer le temps', en: 'Manage time' },
    keys: 'temps pause vite avancer nuit dormir time pause fast skip night sleep',
    steps: { fr: ['Sous l\'horloge : ⏸ pause, ▶ vitesse normale, ⏩ avance rapide.', '🤖 Auto : ton personnage fait tout seul les tâches simples.', 'Pour passer la nuit : va dormir dans la maison (à partir de 19 h).', 'En hiver, la nuit tombe tôt (vers 17 h) ; en été, il fait jour jusqu\'à 22 h.', 'Dans Réglages : la durée d\'une journée.'], en: ['Under the clock: ⏸ pause, ▶ normal speed, ⏩ fast forward.', '🤖 Auto: your character does the simple chores by itself.', 'To get through the night: go to sleep in the house (from 7 pm).', 'In winter night falls early (around 5 pm); in summer it stays light until 10 pm.', 'In Settings: the length of a day.'] } },
  { id: 'tasks', icon: '📝', where: null,
    title: { fr: 'Préparer ma liste de tâches', en: 'Plan my task list' },
    keys: 'liste tâches automatique manuel planifier task list auto manual plan',
    steps: { fr: ['Dans un menu d\'actions, appuie sur 📝 à côté d\'une action.', 'Dans « Ma liste » (en bas à droite), choisis 🤖 Auto ou ✋ Moi.', 'Appuie sur ▶ Lancer.'], en: ['In an action menu, tap 📝 next to an action.', 'In "My list" (bottom right), choose 🤖 Auto or ✋ Me.', 'Tap ▶ Start.'] } },
  { id: 'tools', icon: '🧰', where: 'tackroom',
    title: { fr: 'Acheter du matériel (shampooing, longe…)', en: 'Buy tools (shampoo, lunge line…)' },
    keys: 'matériel outil tondeuse seau shampooing coupe-griffes acheter tools shears pail shampoo buy',
    steps: { fr: ['Entre dans la sellerie (à côté de l\'écurie) et touche le comptoir.', 'Dans « Outils », achète l\'outil qu\'il te faut.', 'Le soin correspondant devient possible.'], en: ['Go into the tack room (next to the stable) and tap the counter.', 'In "Tools", buy the tool you need.', 'The matching care becomes possible.'] } },
  { id: 'money', icon: '🪙', where: 'jobs',
    title: { fr: 'Gagner de l\'argent', en: 'Earn money' },
    keys: 'argent pièces gagner travail boulot laine lait tirelire objectif prime bravo étoiles défi défis coffre retour money coins earn job wool milk piggy bank goal bonus stars challenge chest',
    steps: { fr: ['Fais des petits boulots (panneau près de la maison).', 'Termine des quêtes (📖 Journal) : l\'histoire de la ferme ⭐ et celles que tu rejoins.',
      'Touche tes pièces 🪙 en haut : ta tirelire, ton objectif 🎯, et tes 2 défis du jour. Fais les 2 : un coffre surprise 🎁 !',
      'Un soin ou une corvée en mini-jeu : ★★★ +5 🪙, ★★ +2 🪙 (20 🪙 au plus par jour). Et quand tu reviens jouer un autre jour : +10 🪙.'],
    en: ['Do odd jobs (board near the house).', 'Complete quests (📖 Journal): the farm\'s story ⭐ and the ones you join.',
      'Tap your coins 🪙 at the top: your piggy bank, your goal 🎯 and your 2 daily challenges. Do both: a surprise chest 🎁!',
      'A care or chore mini-game: ★★★ +5 🪙, ★★ +2 🪙 (20 🪙 at most per day). And when you come back to play on another day: +10 🪙.'] },
    more: { needs: LIVESTOCK, fr: 'Vends la laine et le lait (tonte et traite).', en: 'Sell wool and milk (shearing and milking).' } },
  { id: 'sleep', icon: '🛏️', where: 'house',
    title: { fr: 'Dormir', en: 'Sleep' },
    keys: 'dormir nuit lit maison sleep night bed house',
    steps: { fr: ['Va à la maison le soir (à partir de 19 h).', 'Touche « Dormir jusqu\'au matin ».'], en: ['Go to the house in the evening (from 7 pm).', 'Tap "Sleep until morning".'] } },
  // 💌 Ton avis (src/ui/feedbackWindow.js)
  { id: 'feedback', icon: '💌', where: null, web: true, feedback: true,
    title: { fr: 'Donner mon avis sur le jeu', en: 'Give my feedback on the game' },
    keys: 'avis idée idées bug bogue suggestion proposer développeur créateur feedback opinion idea ideas suggest developer creator',
    steps: { fr: ['Touche ⚙️ Réglages (ou ⋯ Plus) → 💌 Ton avis.', 'Choisis un smiley, ce que c\'est (une idée, un bug…) et écris un petit mot.', 'Touche « Envoyer ». Sans Internet, il partira tout seul plus tard.'],
      en: ['Tap ⚙️ Settings (or ⋯ More) → 💌 Your feedback.', 'Pick a smiley, what it is (an idea, a bug…) and write a few words.', 'Tap "Send". Without internet, it will be sent by itself later.'] } },
  // Concours de beauté (src/ui/beauty.js)
  { id: 'beauty', icon: '🎀', where: 'showground',
    title: { fr: 'Concours de beauté : préparer et présenter', en: 'Beauty contest: prepare and show' },
    keys: 'beauté concours tresse tresser crinière ruban nœud bandana lustrer briller juge présenter inscription inscrire classe écharpe handler beauty contest braid mane ribbon bow shine judge show enter class sash',
    steps: {
      fr: ['Au terrain de concours : « Concours de beauté » → « S\'inscrire » (une classe par espèce).',
        'Touche ton animal → « Plus… » → « Préparer pour le concours » : bain, brossage, tresses ou nœud, lustrage. Un licol ou un collier de la couleur des rubans : bonus !',
        'Garde-le propre et heureux (à manger, à boire, des câlins) : le juge le voit.',
        'Le jour du concours (9 h – 18 h) : « Entrer dans la carrière », puis présente-le au juge (au pas, halte, immobile, demi-tour, trot).'],
      en: ['At the showground: "Beauty contest" → "Enter" (one class per species).',
        'Tap your animal → "More…" → "Prepare for the contest": bath, brushing, braids or a bow, coat shine. A halter or collar matching the ribbons: bonus!',
        'Keep them clean and happy (food, water, cuddles): the judge can tell.',
        'On contest day (9 am – 6 pm): "Enter the ring", then show them to the judge (walk, halt, stand still, turn, trot).'],
    } },
];

const norm = (str) => str.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Fiches qui correspondent à la question tapée (meilleures d'abord). */
const STOP = new Set(['les', 'des', 'une', 'mon', 'mes', 'ton', 'tes', 'est', 'sont', 'comment', 'faire', 'pour', 'avec', 'que', 'qui', 'quoi', 'the', 'how', 'and', 'can', 'est-ce', 'faut', 'peux', 'veux']);

/** La fiche est-elle montrée dans cette partie ? (needs : espèces pas encore proposées qu'on n'a pas ; web : en ligne ;
 *  hardcore : là où on peut choisir Hardcore, ou dans une partie Hardcore) */
const topicShown = (topic, profile) => (!topic.web || cloudSupported()) && (!topic.feedback || feedbackShown())
  && (!topic.hardcore || hardcoreOffered(APP) || isHardcore(profile)) && (!profile || anyAvailable(profile, topic.needs));

/** Les étapes d'une fiche, avec l'étape en plus (more) si ses espèces comptent pour la partie. */
export function topicSteps(topic, profile = null) {
  const lang = getLang();
  const steps = [...(topic.steps[lang] ?? topic.steps.fr)];
  const more = topic.more ? [topic.more].flat() : [];
  for (const m of more) if (!profile || anyAvailable(profile, m.needs)) steps.push(m[lang] ?? m.fr);
  return steps.map((s) => farmWording(s, lang, textVariant()).replace('{move}', moveKeys()));
}

/** profile : seulement les fiches de cette partie (pas celles des espèces pas encore proposées). */
export function searchHelp(query, profile = null) {
  const topics = TOPICS.filter((topic) => topicShown(topic, profile));
  const words = norm(query).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w));
  if (!words.length) return topics;
  const wordsOf = (str) => norm(str).split(/[^a-z0-9]+/);
  const hayOf = (topic) => wordsOf(`${topic.keys} ${topic.title.fr} ${topic.title.en} ${topic.steps.fr.join(' ')}`);
  // On compare des mots entiers (ou leur début : « cheva » trouve « cheval »).
  const has = (hay, w) => hay.some((x) => x === w || (w.length > 3 && x.startsWith(w)) || (x.length > 3 && w.startsWith(x)));
  // Un mot rare (présent dans peu de fiches) compte plus qu'un mot fréquent.
  const weight = (w) => 3 / Math.max(1, TOPICS.filter((x) => has(hayOf(x), w)).length);
  return topics
    .map((topic) => {
      const hay = hayOf(topic);
      const keys = wordsOf(topic.keys);
      const score = words.reduce((n, w) => n + (has(hay, w) ? weight(w) * (has(keys, w) ? 2 : 1) : 0), 0);
      const title = wordsOf(`${topic.title.fr} ${topic.title.en}`);
      // (le mot entier compte double : « cross » est le parcours de troncs avant « crossbreed »)
      const inTitle = words.filter((w) => has(title, w)).length + words.filter((w) => title.includes(w)).length;
      return { topic, score, inTitle };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.inTitle - a.inTitle) // (à égalité : celle dont c'est le titre)
    .map((x) => x.topic);
}

/** « Montre-moi » : on fait clignoter le bouton de l'écran, ou on guide vers le bâtiment. */
function showMe(ui, where) {
  const g = ui.game;
  ui.closePanel();
  if (where?.startsWith('hud:')) {
    // Le bouton est reconnu par la clé de son libellé (data-id, UI.hudTarget) ; rangé dans le menu : on l'ouvre.
    const id = where === 'hud:time' ? 'timeFast' : where.slice(4);
    if (ui.hudTarget(id)?.classList.contains('more')) ui.openMore();
    const el = ui.hudTarget(id);
    el?.classList.add('pulse');
    setTimeout(() => el?.classList.remove('pulse'), 5000);
    return;
  }
  const spot = g.buildingSpot(where);
  if (!spot) return ui.toast(t('helpNotHere'));
  if (g.marker?.show) g.marker.show(spot);
  ui.toast(t('helpGoing'));
  g.walkTo(spot, 1.5, () => ui.openBuilding(where));
}

export function openHelp(ui) {
  const st = { q: '', open: null };
  // Le champ et son en-tête sont créés une seule fois et ne sont jamais redessinés : déplacer le champ
  // dans la page lui fait perdre le focus (sur iPhone, le clavier se fermait après chaque lettre).
  // Taper ne redessine que la liste des fiches (results).
  const input = h('input', {
    type: 'search', id: 'help-search', placeholder: t('helpSearch'), value: '',
    enterkeyhint: 'search', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false',
  });
  const results = h('div', { class: 'help-results' });
  const head = [h('p', { class: 'note' }, t('helpIntro')), h('label', { class: 'field' }, input)];
  // ⌨️ Sur ordinateur : toutes les touches, sur une carte (comme H)
  if (isDesk()) head.unshift(h('button', { class: 'big help-keys', onClick: () => openKeysCard(ui) }, `⌨️ ${t('kc_helpBtn')}`, keycaps(['KeyH'], 'kb-badge')));
  const drawList = () => {
    const list = searchHelp(st.q, ui.game?.profile);
    results.replaceChildren(
      list.length ? '' : h('p', { class: 'note' }, t('helpNothing')),
      h('div', { class: 'help-list' }, list.map((topic) => {
        const open = st.open === topic.id || (st.q && list[0] === topic);
        return h('div', { class: `help-topic ${open ? 'open' : ''}` },
          h('button', { class: 'help-title', onClick: () => { st.open = open ? null : topic.id; drawList(); } }, `${topic.icon} ${L(topic.title)}`),
          open ? h('ol', { class: 'help-steps' }, topicSteps(topic, ui.game?.profile).map((step) => h('li', {}, step))) : null,
          open && topic.where ? h('button', { class: 'primary', onClick: () => showMe(ui, topic.where) }, `👉 ${t('helpShowMe')}`) : null);
      })));
  };
  input.addEventListener('input', () => { st.q = input.value; drawList(); });
  // Entrée (« Rechercher » du clavier) : on garde les résultats et on ferme le clavier pour les voir.
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    input.blur();
  });
  // 🐴 Quoi de neuf ? (src/ui/news.js) : repliable, en bas de l'aide.
  const news = h('details', { class: 'help-news' }, h('summary', {}, `🐴 ${t('news_title')}`), newsList(false, null, ui.game?.profile));
  ui.openPanel({
    title: `❓ ${t('help')}`,
    render: () => {
      drawList();
      // (les liens des crédits passent par le contrôle parental dans l'appli : il lui faut ui)
      return [...head, results, news, creditsBlock(ui), parentsButton(ui)];
    },
  });
}
