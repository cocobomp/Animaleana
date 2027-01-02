# La ferme à Madichelle 🐴🐶🐱🐰

Jeu 3D **gratuit** et **sans réseau** : adopte des animaux, occupe-toi d'eux comme dans la vraie vie et voyage avec eux à travers le monde, même à cheval.

Il fonctionne sur **téléphone** (joystick tactile) et sur **ordinateur** (clavier et souris), en français et en anglais.

## Jouer

```bash
npm install
npm run dev        # ouvre http://localhost:5173 (aussi accessible depuis un téléphone du même réseau)
```

La version installable et utilisable **hors ligne** est publiée sur GitHub Pages à chaque mise à jour de `main` :
**https://cocobomp.github.io/Animaleana/**. Ouvre-la une première fois, puis installe-la (« Ajouter à l'écran d'accueil » sur téléphone). Elle marche ensuite sans connexion. Les sauvegardes restent sur l'appareil. Quand une nouvelle version est publiée, un bandeau « Nouvelle version prête » propose de recharger (ou ⚙️ Réglages → Rechercher une mise à jour) ; l'écran d'accueil affiche la version en cours.

Pour vérifier le build sur l'ordinateur :

```bash
npm run build      # crée le dossier dist/
npm run preview    # http://localhost:4173 ; depuis un téléphone du même réseau, c'est du http : pas de cache hors ligne
```

### Jouer sur un ordinateur sans internet

Le site propose, sous le numéro de version de l'écran d'accueil, « 💾 Emporter le jeu sur un ordinateur » :
un seul fichier `La ferme à Madichelle.html` (script et styles inclus). On le télécharge depuis le téléphone, on
l'envoie par AirDrop, clé USB ou mail, puis on l'ouvre en double-cliquant : tout le jeu tourne depuis ce
fichier, sans serveur ni réseau. Les sauvegardes restent dans le navigateur de chaque appareil ; il faut
rouvrir le même fichier (au même endroit) pour les retrouver. Ce fichier est produit à chaque build
(`dist/ferme-madichelle.html`).

## Commandes

Les touches sont lues à leur place sur le clavier : **Z Q S D** sur un clavier français (AZERTY), **W A S D** sur un
clavier anglais (QWERTY), et le jeu montre les lettres du clavier de l'enfant. Sur ordinateur, un bandeau en bas de
l'écran dit les touches utiles (à pied, en selle) ; **H** ouvre la carte « Les touches » (montrée une fois, au début).

| Ordinateur | Téléphone | Action |
|---|---|---|
| ZQSD (AZERTY) / WASD (QWERTY) / flèches | joystick (à gauche) | marcher ; en selle, diriger (garder appuyé) |
| Maj | pousser le joystick jusqu'au bord, 🏃 | courir ; en selle, le grand galop |
| E ou Entrée | bouton vert | agir (ce que dit le bouton vert) ; en selle, descendre |
| 1 2 3, 0 | boutons d'allure | en selle : pas, trot, galop ; arrêt |
| Espace | ⤴️ 🤚 ⬆️ | en selle : sauter un tronc, « Bravo ! », trot enlevé |
| C | 🎥 | caméra 1ʳᵉ / 3ᵉ personne |
| J | 📖 | journal (ouvrir, fermer) |
| P | ⏸ / ▶ | pause, reprendre |
| N | ⇄ | quête suivante |
| H | — | la carte de toutes les touches |
| Échap | ✕ ; 📱 le bouton retour d'Android | fermer la fenêtre ouverte ; rien d'ouvert : le menu (sur l'écran des profils, l'appli se range) |
| glisser la souris, molette, pavé numérique 4 6 8 2 | glisser, pincer, ⟲ ⟳ | tourner la vue, zoomer |

## Contenu (version 1.0)

- Plusieurs profils, avatar personnalisable, modes **bac à sable** et **gestion** (argent, petits boulots ; une partie en bac à sable peut passer en gestion dans les Réglages, « Jouer avec un budget ») ; une **tirelire** 🐷 avec un objectif d'épargne, des primes « Bravo » pour les soins et corvées ★★★, 2 **défis du jour** avec un coffre surprise 🎁 (un trésor dedans : 8 tapis et couvertures à collectionner, dont 2 seulement dans le coffre doré), et un petit cadeau quand on revient jouer un autre jour
- 7 espèces et 116 races : chevaux, chiens, chats, lapins, moutons, chèvres, vaches (avec des races locales en voyage) ; chiens de troupeau
- Besoins réalistes, personnalités, maladies ; **vétérinaire à jouer soi-même** (examen, carnet, diagnostic, soin) et trousse de soins
- **Mini-jeux pour chaque corvée** : curer le box, pailler, balayer l'allée, ranger le salon, faire la vaisselle
- **Mini-jeux pour chaque soin** : nourrir, boire, brosser, laver, nettoyer, griffes, ferrer, caresser, friandise, jouer, longe, liberté, tonte et traite ; pour le cheval, une vraie **ration** (filet à foin bien plein, petite mesure de granulés : trop, c'est les coliques), un vrai **pansage** (étrille en petits ronds, brosse dans le sens du poil, cure-pied sur les quatre pieds du talon vers la pince, peigne pour les nœuds), le **sellage** (tapis et selle juste derrière le garrot, sangle serrée en deux fois) puis le **filet** (le mors par le coin des lèvres : il ouvre la bouche, une oreille puis l'autre, la sous-gorge avec un poing de place) ; « 🧰 Desseller » après la balade range tout : jamais de filet au box ni au pré) ; des pieds jamais curés finissent par cacher un caillou : il boite, le cure-pied ou le vétérinaire le soignent ; un **carnet de santé** (vermifuge, vaccins, dents, maréchal-ferrant) avec ses rappels, et « ☀️ Sa journée » : la routine du cheval (foin du matin et du soir, eau, pansage, travail, câlin) pour une journée parfaite, et près de lui une **bulle** dit ce qu'il te demande (🌾 💧 🪮 🏇 ❤️, 🧰 pour le desseller après la balade) : la toucher, ou E, le fait ; les **Galops 1 à 3**, comme au club : de la pratique avec ton cheval, puis un petit examen (robes, allures, sécurité, soins) ; ses **oreilles** disent comment il va ; « 📣 Appeler » : il vient au trot s'il te fait confiance ; à cheval, le **trot enlevé** en rythme (⬆️ ou Espace) et des **troncs à sauter** au galop le long du chemin de balade (⤴️), avec un **cross chronométré** (troncs numérotés) ; un **défi du jour** avec ton cheval ; le **carnet du cavalier** (dans les Galops) ; les **cartes « Le savais-tu ? »** : un fait vrai sur les chevaux à la fin de chaque mini-jeu, 27 cartes à collectionner (chaque soin cache les siennes, « 🃏 Mes cartes » montre où chercher) ; fin octobre, **Halloween au poney-club** : la chasse aux citrouilles à cheval sur le chemin de balade, pour gagner le tapis citrouille ; la **détente** au pas avant de trotter et le **retour au calme** au pas avant de descendre, comme au club ; « 📸 Ses souvenirs » dans sa fiche (vos premières fois, datées : les étapes du lien, la première balade sous la pluie, le premier voyage… et 🎂 « Un an ensemble », 12 jours après son arrivée ; les grandes premières fois en selle ont leur vraie photo) ; « 🔍 Ce que tu sais de lui » : son coin à gratouilles (gratté là, il tend la lèvre), sa friandise préférée (🥕 ou 🍎), ses goûts secrets pour 🍐 🍌 🍪 et 🍉 (l'été) et ce qui lui fait peur en balade, découverts en jouant ; ses **flots** de concours accrochés à la porte de son box ; un **lien** qui débloque des choses (à 50, il vient toujours à ton appel ; à 75, il te suit en liberté) ; **tout assorti** 🎨 : le tapis, les guêtres ou les cloches et ta bombe de la même couleur
- Les animaux grandissent, vieillissent et peuvent avoir des bébés
- Dressage de tours, entraînement (⭐ les **étoiles** du cheval : 0 à 5 par compétence, fêtées une à une, et qui se sentent en selle), longe et travail en liberté ; **équitation** (même à cru) avec de vraies allures (✋ arrêt, 🐢 pas, 🐴 trot, 💨 galop, grand galop) : le galop fatigue le cheval et le fait transpirer, et il fait parfois un écart ; le cheval t'accueille quand tu reviens (il hennit et vient vers toi) et se roule au pré après le travail ; promenade en laisse
- En selle, « 🤚 **Bravo !** » après un beau saut ou le retour au calme, et « **Rassure-le** » après un écart : des gratouilles au garrot (les chevaux se grattent là entre eux), et sa peur finit par s'en aller
- **Activités** : apprendre à sauter pas à pas, saut d'obstacles, agility, balade, lapin-hop, spectacles et concours sur le terrain de concours
- En descendant d'une balade à cheval, la carte « 🏇 **Ta balade** » : le temps, la distance, les allures, les troncs sautés, les tampons de la détente et du retour au calme, l'étoile qui approche et son record
- Chaque jour, un **fer porte-bonheur** 🍀 brille au bord du chemin de balade : ramassé à cheval, il est cloué sur la porte de son box (7 vrais fers à collectionner : de devant, de derrière, de poney, de trait, à crampons, en œuf, en aluminium)
- Quand la neige tient, un tas de neige attend devant la maison : un **bonhomme de neige** ⛄ à faire pièce par pièce (trois boules, le nez en carotte et les yeux en cailloux, ton écharpe) ; un animal vient le voir, et il fond quand la neige s'en va
- **Événements spéciaux** : orage, canicule, grand froid, animal blessé, cheval échappé, chiot perdu, voisin, naissance, fête du village
- **Métiers** (💼) : vétérinaire, gardien de pension et **toiletteur** ✂️ : on construit un salon de toilettage, des clients arrivent avec leur chien, leur chat ou leur lapin (puis cheval et mouton aux rangs suivants) ; chaque étape est un mini-jeu (bain, séchage sans faire peur, brossage et démêlage, coupe au pochoir, griffes, oreilles, dents, parfum) et on finit par un nœud ou un bandana ; avant / après, étoiles du client, paye, pourboire, réputation et trois rangs
- **Aides** à embaucher (palefrenier, berger, ouvrier agricole, vétérinaire) : on discute avec elles, on donne des consignes, elles font des pauses, gagnent de l'expérience et se forment
- **Métiers** (💼), avec un carnet d'actions, trois rangs et une réputation : vétérinaire, gardien de pension et **éducateur canin** (des maîtres amènent leur chien qui tire en laisse, saute sur les gens ou ne revient pas au rappel ; séances « assis, couché, pas bouger, au pied, rappel » où la friandise se donne au bon moment, démonstration au maître, paiement)
- 11 lieux : Normandie, Bretagne, Alpes suisses, Islande, Alberta, Kyoto, Cotswolds, Andalousie, Kentucky, Pampa, bush australien. Voyage réaliste en voiture, en van (chargement, pauses, stress), **à cheval en temps réel** (on chevauche sur les chemins, les autres animaux suivent ; pas, trot ou galop, qui fatigue le cheval), en bateau ou en avion ; on monte dans le 4x4 et le van à chevaux (le cheval monte le pont au licol, barres et filet à foin, coffre de transport, trajet suivi depuis la cabine)
- Jour et nuit, météo selon le lieu et la vraie saison (saisons inversées dans l'hémisphère sud) ; par temps froid, on voit le **souffle** des chevaux (plus rapide après un galop) ; au pré boueux, des **chaussettes de boue** 🧦 sur leurs jambes (la brosse les enlève, de haut en bas)
- **Sons** doux, tous fabriqués par le code : voix des animaux (hennissement, aboiement, miaulement, bêlement, meuglement…), pas selon le sol, oiseaux le jour, grillons la nuit, vent, pluie et tonnerre ; réglables dans ⚙️ Réglages
- Tutoriel guidé pour les enfants, l'**histoire de ton premier cheval** (23 chapitres : l'adopter au refuge, faire connaissance, le foin et l'eau, le pansage, monter, trotter puis galoper, le vétérinaire, le Galop 1, la première leçon, le premier saut, la première balade, puis tresser sa crinière, le dressage et le premier concours ; partie 2, vers le Galop 3 : l'appeler, le trot enlevé, trois journées parfaites, le Galop 2, les troncs, le cross et le Galop 3) et des **quêtes secondaires** à rejoindre (3 au plus) ; on **jongle** entre le chapitre et ses quêtes d'un toucher (⇄ sur le suivi de quête, touche N au clavier, ou les pastilles « Tes quêtes » de sa bulle) et on **passe** celle qu'on veut pour l'instant (⏭️ : un chapitre passé se reprend dans l'histoire, une quête passée dans « ⏭️ Mises de côté ») ; succès, mode Auto (le personnage prévoit et fait ses prochaines tâches simples)
- **Vue d'ensemble** (🗺️) : la ferme vue d'en haut, on donne des ordres à chaque bâtiment, enclos ou animal, et on **construit** niches, clapiers, paddocks, prés, abris, granges, carrières, écuries, ranchs et décorations ; on **déplace** aussi les équipements (mangeoires, abreuvoirs…), la bergerie, le paddock, la niche et le clapier (petit prix en mode gestion, gratuit en bac à sable)
- **Vue construction** (🏗️ Construire) : la ferme vue d'aplomb avec une grille de 1 m et les zones occupées en couleur ; on touche un enclos puis on **tire ses poignées** pour l'agrandir ou le réduire au mètre près (paddock de 22 × 26 m au départ, bergerie, enclos des lapins, paddocks, pré, carrière et ranch construits) : barrières, porte, places des animaux et équipements suivent. On y **rallonge l'écurie** (8 → 12 → 16 box), on déplace, tourne et vend
- **Métiers** (💼) aussi : **guide de randonnée** 🧭 (des cavaliers à emmener en balade, la liste à cocher avant de partir) et **concours de beauté** (inscription par classe, préparation, tresses, juge) ; concours de saut et de dressage à l'extérieur ; école vétérinaire
- Animaux **réalistes** (chevaux, chiens race par race, chats, lapins, moutons, chèvres, vaches) et cavalier assis en selle, pieds aux étriers ; un vrai saut d'obstacles (appel, bascule, réception)
- **Sauvegarde en ligne** facultative (compte Google) pour retrouver ses parties sur tous ses appareils ; sinon on joue en invité, tout reste sur l'appareil
- « 💌 **Ton avis** » (dans ⋯ Plus, ⚙️ Réglages et l'écran des profils du jeu en ligne) : un smiley, une idée, un bug ou un « j'aime » et un petit mot pour le développeur, envoyés sans prénom ni compte (gardés sur l'appareil et renvoyés plus tard sans Internet) ; où les lire : [docs/HEBERGEMENT.md](docs/HEBERGEMENT.md#-les-avis-des-joueurs) ; et, si on veut, un mail à chaque nouvel avis (un petit script Google, gratuit, à coller une fois : [docs/HEBERGEMENT.md](docs/HEBERGEMENT.md#-recevoir-un-mail-à-chaque-avis))
- Installable sur téléphone (« Ajouter à l'écran d'accueil ») et jouable sans réseau après la première ouverture
- 📱 **Appli iPhone, iPad et Android** (App Store, Google Play) : le même jeu, sans compte ni « Ton avis », qui ne collecte aucune donnée ; 👪 Coin des parents (politique de confidentialité, contrôle parental devant tout ce qui sort de l'appli). Comment la lancer et l'envoyer aux stores : [docs/APPLI.md](docs/APPLI.md)

Les règles du jeu sont décrites dans [docs/GDD.md](docs/GDD.md).

## Technique

- [Three.js](https://threejs.org) + [Vite](https://vitejs.dev), JavaScript.
- `src/sim/` : la logique du jeu (besoins, âge, voyages…), sans 3D, testée avec `npm test`.
- `src/game/` : le monde 3D. Tous les modèles, textures et sons (`audio.js`, Web Audio) sont générés par le code, il n'y a aucun fichier à télécharger.
- `src/ui/` : l'interface.
