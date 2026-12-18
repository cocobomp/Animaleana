# La ferme à Madichelle : plan d'amélioration en 3 vagues

## Diagnostic en 5 lignes
1. **3D** : les animaux sont déjà bien faits (recoloration des robes par shader, coques de poils, crins en mèches). Ce qui fait « mal fait », c'est le contexte : l'avatar en primitives rigides, le tone mapping ACES qui ternit les couleurs, les scènes de soin en extérieur éclairées par une pièce intérieure, les arbres low poly à facettes, et les chiens et lapins sans normal map.
2. **Mini-jeux** : les repères sont dessinés en 2D par-dessus la 3D (cercles en pointillés, « ‹‹ », flèches emoji), il y a 2 à 3 jauges pour une même valeur, aucune démonstration du geste, et la réussite n'a pas de moment fort. Correction de la remarque du propriétaire : la scène qu'il cite est le **brossage** (`pets3d.js:941-971`), pas le lavage.
3. **Interface** : les tokens sont définis mais pas utilisés (224 couleurs, 15 rayons, 68 tailles de police). On a une police système, des pictogrammes emoji dont plusieurs s'affichent en carrés vides sur Android 7 à 13, une modale sans animation, et environ 20 cibles à l'écran sur téléphone.
4. **Performance** : un seul fichier JS de 4,7 Mo, 7,6 Mo de GLB chargés même sans les animaux, un nouveau contexte WebGL à chaque soin, un gel de 1,66 s à la première image et 669 objets qui projettent une ombre.
5. **Difficulté** : aujourd'hui, un animal ne meurt que de vieillesse. Les fondations utiles existent déjà (`p.memorial`, `askParent`, `migrate`).

## Direction artistique retenue (une seule) : « réalisme doux »
- **Animaux** : on garde les modèles actuels et on améliore leurs matériaux (normal maps, sheen, roughness variable, bon environnement). Pas de pack low poly.
- **Humains** : stylisés mais lisses et bien proportionnés : Quaternius **Universal Base Characters** + **Universal Animation Library** (CC0), avec la personnalisation par shader.
- **Nature** : stylisée et texturée (Quaternius **Stylized Nature MegaKit**, CC0).
- **Lumière** : NeutralToneMapping et environnement du ciel, partout.
- **Repris le 2026-12-18** : Rocketbox pour les humains, d'abord écarté (risque d'« uncanny valley », peu personnalisable) : Coco demande du réalisme. Quatre enfants au choix pour l'avatar et six adultes pour les visiteurs et les aides (`tools/personnage-reel`), le personnage dessiné reste au choix (« Dessiné »).
- **Écartés** : Quaternius Ultimate Animated Animals (non texturé), Kenney Mini Characters et Cube Pets (style cubique), Mixamo (redistribution des fichiers bruts interdite).

## Contradictions tranchées
- **Rugosité du chien** : 0.82 en base mais 0.48 sur les robes sombres (`dogReal.js:2176`), et 0.45 mouillé (`dogCoat.js:1338`). Décision : un plancher à 0.70 (sec) et 0.55 (mouillé), plus du sheen. La roughnessMap viendra en vague 2.
- **Environnement des soins** : en vague 1, on réutilise le PMREM du ciel de `World.js` dehors (rien à télécharger). L'HDRI meadow_2 n'arrive qu'en vague 2, si le rendu le justifie. `barn.js:789` (env = null) passe à un RoomEnvironment chaud.
- **Icônes** : Fluent Emoji **Flat en SVG** dans un sprite pour le DOM. Pour le canvas des mini-jeux, on dessine ces mêmes SVG en ImageBitmap mis en cache. Pas de PNG « 3D ».
- **Jauges** : on n'en garde qu'une, celle du cadre. Les autres indicateurs doivent être diégétiques (seau, brouette, mousse).
- **Sortie des fenêtres** : on anime un clone fantôme. La logique `modalQueue` ne change pas.
- **Mode facile** : besoins à ×0.75 (et non ×0.7), parce que toutes les anciennes parties y basculent et que les quêtes dépendent du rythme actuel.

---

## Vague 1 : gros effet visible, risque faible (environ 1 à 2 semaines)

| # | Tâche | Fichiers | Ce qui change pour l'enfant | Effort | Risque |
|---|---|---|---|---|---|
| 1.1 | Passer à `NeutralToneMapping`, exposure 0.95, hemi et sun environ -10 % | `src/game/Game.js:184`, `src/game/care/stage.js:296`, `src/ui/screens.js:233` | Robes, herbe et ciel retrouvent des couleurs vives et justes | S | Faible (comparer les vignettes `thumbs.js`) |
| 1.2 | Environnement des soins : dehors `game.scene.environment` (comme `RoadView.js:128`), envIntensity 0.6 ; à l'intérieur RoomEnvironment ; corriger `barn.js:789` | `care/home.js:529,733`, `care/stall.js:367`, `care/barn.js:789`, `care/outdoor.js:232` | L'animal paraît posé dans le pré, avec des reflets de ciel dans les yeux et sur le poil | S | Faible |
| 1.3 | Pelage moins plastique : roughness au moins 0.70 (0.55 mouillé, albedo ×0.7 quand il est mouillé) | `dogCoat.js:1323,1338`, `dogReal.js:2176`, `gltfAnimal.js:127` | Le chien au bain ne ressemble plus à un jouet en plastique | S | Faible |
| 1.4 | Supprimer les « ‹‹ » et les cercles en pointillés, et les remplacer par le `pulseRing` 3D existant (une pulsation lente de 1,2 s, depthTest, affiché seulement après 4 s d'inaction) ; retirer « ‹‹ » des textes i18n | `minigames/pets3d.js:941-971`, `farmBrush3d.js:249`, `pansage3d.js:733-775`, `horse3dKit.js:118`, `i18n.js:2106,4489` | Le repère est collé au corps de l'animal, plus d'« autocollant » plat illisible | S–M | Faible |
| 1.5 | Une seule jauge : retirer `rule.dial` des jeux 3D, barre du cadre de 26 px avec l'icône de l'outil qui avance | `grooming.js:86,163`, `petWash3d.js:403`, `pets3d.js:985`, `farmBrush3d.js:269`, `style.css:2004` | Un seul endroit où regarder | S | Faible |
| 1.6 | Bouton « ✅ C'est bon » : grisé avant la zone, puis rebond 0.9 → 1.08 → 1 en 220 ms et son à l'entrée dans la zone | `grooming.js:141`, `pets3d.js:800`, `petWash3d.js:217`, `farmBrush3d.js:108`, `pansage3d.js:240` | Plus de fin ratée à 1 étoile parce qu'il a tapé le bouton trop tôt | S | Faible (tests `score.test.js`) |
| 1.7 | Interface, étape 1 : tokens v2 (rayons, ombres, `--primary:#237a52`, `--muted:#55615a`, échelle de texte avec plancher à 13 px, durées) ; boutons « chunky » ; contrastes de `#jump-btn` et `#praise-btn` | `style.css:1-27, 47-75, 313, 814, 833, 864` | Interface plus nette, textes lisibles, gros boutons qui s'enfoncent | M | Faible (CSS seul) |
| 1.8 | Entrée et sortie animées de la modale et du panneau (sheet-in 280 ms spring, sortie par clone fantôme en 200 ms) | `UI.js:1115, 1257, 1423`, `style.css:531-569, 686-713` | Les fenêtres arrivent et partent en douceur, sans coupure sèche | M | Faible à moyen (file des modales inchangée) |
| 1.9 | prefers-reduced-motion complet : règle générale `animation-iteration-count:1`, helper `reducedMotion()` dans `dom.js`, `ctx.reducedMotion` dans les mini-jeux | `style.css:3219`, `ui/piggy.js:156`, `ui/dom.js`, `minigames.js:102` | Plus de clignotements en boucle pour les enfants sensibles | S | Faible |
| 1.10 | Remplacer tout de suite les emoji absents : 🪮 → 🧽, 🫧 → 🧼, 🪢 → 🐴, repli pour 🪙 sous Android 11 | `UI.js:352-368`, `actions.js:164`, `i18n.js` | Plus de carrés vides sur les vieux téléphones (la monnaie !) | S | Faible |
| 1.11 | Perf sans risque : `compileAsync` et `initTexture` par lots avant d'entrer dans la ferme, avec une barre de progression ; un seul `WebGLRenderer` de soin gardé pour la session (sans `forceContextLoss`) ; PMREM dans une cible réutilisée ; boucle à 10 images/s hors partie | `Game.js:262,1451`, `care/stage.js:288,806,922`, `World.js:212-227` | Plus de gel de 1,7 s à l'entrée ; un soin s'ouvre presque instantanément dès la deuxième fois ; le téléphone chauffe moins | S–M | Moyen sur iOS (perte de contexte) : tester sur appareil réel |
| 1.12 | Ombre de contact sous l'avatar et les visiteurs (`contactShadow` de `petReal.js:390`) | `avatarModel.js:145`, `petReal.js:390` | Le personnage ne flotte plus | S | Faible |
| 1.13 | Arbres : normales lissées (`mergeVertices` + `computeVertexNormals`) au chargement | `models/gltfNature.js` | Fin des couronnes à facettes délavées, en attendant le MegaKit | S | Faible |
| 1.14 | Stabiliser les 3 tests liés au temps (projet vitest « lourds » avec `testTimeout` à 20 s, seuils relatifs) | `tests/dogFinish.test.js`, `tests/decors-vie.test.js`, `vite.config.js:206` | Rien de visible, mais la CI redevient fiable | S | Faible |

### Ressources à télécharger en vague 1
Une seule ressource a une licence vérifiée par les audits et sert dès la vague 1 :

| Ressource | URL | Licence | Taille |
|---|---|---|---|
| Grass 004 (couleur et normale seulement, en WebP 512) | https://ambientcg.com/view?id=Grass004 | CC0 1.0 (vérifiée sur https://docs.ambientcg.com/license/) | zip 1K de 10 Mo, environ 150 Ko dans le jeu |

Usage : l'herbe des scènes de soin (`care/outdoor.js`, grassField), qui est floue et étirée sur 4-pansage.jpg. Elle tient dans la tâche 1.2.

**Licence annoncée mais pas vérifiée explicitement**, à confirmer par le fichier LICENSE ou OFL.txt avant tout téléchargement. Une fois confirmées, ces ressources rejoignent la vague 1 (polices et icônes) :
- Nunito : https://github.com/googlefonts/nunito, OFL 1.1, environ 45 Ko en woff2 latin.
- Fredoka : https://fonts.google.com/specimen/Fredoka, OFL 1.1, environ 25 Ko.
- Fluent Emoji Flat : https://github.com/microsoft/fluentui-emoji, MIT, moins de 150 Ko pour 30 à 40 SVG.
- Kenney Particle Pack et Interface Sounds : CC0 annoncé, pour la vague 2.

**Ressources vérifiées réservées aux vagues suivantes** : HDRI meadow_2 (https://polyhaven.com/a/meadow_2, CC0, 1K HDR de 1 à 2 Mo, environ 150 Ko après réduction), Kloofendal puresky (CC0), Stylized Nature MegaKit, Universal Base Characters, Universal Animation Library (CC0).

---

## Vague 2 : le fond (environ 3 à 5 semaines)

**Mini-jeux : kit partagé `src/ui/minigames/cues.js`** (M, risque faible à moyen)
- Contenu du kit : `halo`, `path`, `drop`, `ghostHand` (via `ctx.demo({path, kind})`, réutilise `care/petHand.js`) et un `CUE_THEME` dans `draw.js:8`.
- Il remplace les copies faites à la main dans `barnClean3d.js:340`, `hoofTrim3d.js:293`, `petNails3d.js:436`, `pets3d.js:645`, `floor3d.js:534`, `chores3d.js:322`, `care3d.js:264`, `pet3d.js:261`, `groom3d.js:545`, `saddle3d.js:585` et `beauty3d.js:861`.
- Pour l'enfant : le geste est montré par une main, avec le même langage visuel dans tous les jeux.

**Décal effaçable** (M, risque moyen pour la perf)
- Un masque canvas de 64×64 par tache, en `destination-out`, mis à jour au plus toutes les 50 ms.
- Fichiers : `pets3d.js:731,851`, `petWash3d.js:250`, `farmBrush3d.js`, `care/petTextures.js:453`.
- Pour l'enfant : la saleté part exactement sous la brosse.

**`ctx.celebrate()` et carte de fin** (M, risque faible)
- Bond de joie en squash and stretch, zoom de la caméra, au plus 20 particules 3D, étoiles qui s'envolent vers la carte, rebond `cubic-bezier(.34,1.56,.64,1)` et une note par étoile.
- Fichiers : `minigames.js:441,616`, `style.css:2087`, `audio.js:619`.

**Lavage du chien** (M)
- Un voile de saleté à couvrir au savon, une mousse en grappes de bulles, une seule façon de rincer (le doigt), et la mousse qui coule vers le bas.
- Fichiers : `petWash3d.js:52-82, 206, 409`.

**Corvées** (M)
- Les compteurs « n / N » deviennent des pastilles qui se remplissent ; `drop()` sur la brouette ou le sac, avec squash et un « plof ».
- Fichiers : `petClean3d.js:414`, `floor3d.js:530`, `chores3d.js:309`.

**Bouton 🔊 « Lis-moi » et vibrations** (S, risque faible)
- 🔊 dans `.mg-hint`, en réutilisant `speak()` de `tutorial.js:384`.
- `@capacitor/haptics` (MIT, nouvelle dépendance, version alignée sur Capacitor 8) appelé dans `Fx.text`, `justRule.show` et `finish`.

**Matériaux des animaux** (M, risque faible)
- Chiens : normal map de mèches générée dans `tools/chien/` à partir du grain, passée à `coatMaterial` (`dogCoat.js:1321`).
- Sheen physique (MeshPhysicalMaterial) en qualité haute, avec repli sur `SHEEN_F` en qualité basse.
- roughnessMap dérivée de la luminance pour le chien, le chat et gltfAnimal.
- Lapins : texture de `rabbit_lop` rebakée en 512 px et normal map de poil (`public/models/rabbit_lop.glb`, `rabbit.glb`).
- Pour l'enfant : les chiens et les lapins atteignent le niveau des chats.

**Végétation** (M, risque moyen sur le nombre de triangles)
- Stylized Nature MegaKit (CC0, partie gratuite) à la place de `tree_*.glb`, `bush.glb` et `rock_*.glb`, avec feuillages en alphaTest.
- Fichier : `gltfNature.js`.

**Décor de la ferme : fait le 16/12/2026** (au-delà de la végétation prévue ci-dessus)
- Sol en photos ambientCG (herbe, terre battue, gravier, neige, feuilles mortes) mêlées par leur relief, carte fine de
  la cour (chemins, gravier au pied des murs, ombre de contact) : `src/game/terrainMaterial.js`, `src/game/groundMask.js`.
- Arbres, buissons, fleurs et rochers du MegaKit (`public/models/nature.glb`, `tools/nature/`, `models/natureKit.js`),
  vrais brins d'herbe instanciés (`models/grassField.js`).
- Façades en photos posées à l'échelle réelle (`models/facade.js`), fenêtres à croisée et vitres qui reflètent le ciel,
  volets, jardinières, avant-toit (`models/exteriorKit.js`), objets de la cour (`farmProps.js`).
- Saisons pour les yeux : hiver enneigé (pré, toits, branches, collines), automne roux ; ciel plus bleu, brume au loin
  seulement, soir plus doré (`World.js`).

**HDRI meadow_2 pour les soins en extérieur** (S)
- PMREM calculé une seule fois par session, en 256×128.
- Seulement si le ciel de la vague 1 ne suffit pas.

**Interface, étape 2** (M, risque moyen car c'est un changement d'habitude)
- HUD sur téléphone : 5 boutons de 64 px (Animaux, Ferme, Voyager, Journal, Plus) dans une seule pilule floutée (`UI.js:326-370`, `style.css:255-327`).
- Barre du temps réduite à ▶/⏩ + 🤖.
- Écran des profils : cartes de 88 px avec la vignette 3D de l'avatar, « Gérer » pour supprimer, bloc « Pour les parents » fermé par défaut (`screens.js:29-110`).
- Fiche d'actions : groupes Soins, Sortir et Plus ; pastilles d'effet ; bouton 📝 sorti de la cible principale (`actions.js:161-300`, `style.css:1088,1126`).
- Feuille du bas : poignée, glisser pour fermer, onglets segmentés.
- Polices et sprite d'icônes, si les licences sont confirmées.
- Flou (`backdrop-filter`) regroupé dans un seul conteneur, et coupé quand `body[data-quality=low]`.

**Perf, étape 2** (M)
- Charger les GLB seulement pour les espèces présentes (`Game.js:281-331`, remplacé par un tableau `loadSpecies`).
- Précalculer `furLow` hors ligne (`petReal.js:186`, `dogReal.js:408`, `sheepReal.js:88`).
- `import()` dynamique pour les mini-jeux, les soins, le vétérinaire, le tutoriel et l'anglais, avec un build séparé `inlineDynamicImports` pour la version à emporter (`vite.config.js:96`).
- Objectif : premier fichier JS sous 1,5 Mo et moins de 100 appels de dessin en qualité basse.
- Cache de matières (`shapes.js`), fusion des bâtiments, `castShadow` réservé aux objets de plus de 0,5 m (`assets.js:63`).
- Cache du service worker indexé par contenu (`vite.config.js:39,50`, `firebase.json`).
- Pour l'enfant : démarrage plus rapide, moins de plantages sur iOS.

**Mode Facile / Hardcore** (gros effort, risque moyen ; à faire en TDD, un commit par étape)

1. `src/sim/difficulty.js` (nouveau) et `tests/difficulty.test.js` :
   - `DIFFICULTY_RULES` easy : `{needDecay:0.75, neglectLimit:30, healthFloors actuels, canDie:false, oldAge:'retire'}` ;
   - `DIFFICULTY_RULES` hardcore : `{needDecay:1.15, neglectLimit:14, floors 0, starvePerHour:1.5, weakAt:40, criticalAt:20, lastChanceHours:12}` ;
   - fonction `vitalTick`.
2. `src/sim/animal.js:313,350,367-373` : lit `ctx.rules`. Sans règles, le comportement reste identique, et `tests/animal.test.js:57-67` passe tel quel.
3. `profile.js` : `createProfile(name, {mode, home, difficulty})`, et `migrate` qui met `'easy'` par défaut. Validation dans `saveFile.js:103,175` et `saveStore.js:40`.
4. `Game.js` :
   - règles passées à `tickAnimal` (l. 1002, 1609, 3361) et `skipped:true` ;
   - événements weak, critical et lastChance (l. 1424) ;
   - `animalDied` avec une cause (l. 1431) ;
   - sommeil, skipTo, skipAhead et doJob bloqués s'il y a un animal critique ;
   - vétérinaire gratuit en urgence (l. 3113) ;
   - protections pendant le sommeil, un saut de temps, un voyage, pour les animaux de clients et les bébés de moins de 2 jours, et au plus une mort par jour de jeu.
5. Interface :
   - cartes de difficulté dans `newProfile` (`screens.js:131-178`), avec Hardcore derrière `askParent` (`parentGate.js:55`) ;
   - « Passer en Facile » toujours permis (`panels.js:781`) ;
   - alerte critique avec un gros bouton « Le soigner », pastille ❤️‍🩹 et carte 🆘 en tête de liste ;
   - Souvenirs : ⭐ pour la négligence, 🌈 pour la vieillesse ;
   - étoiles du souvenir dans le ciel de nuit (un seul `THREE.Points`).
6. Textes `diff_*` en FR et EN (avec variantes `_f`) et fiche d'aide (`i18n.js`, `help.js`).
7. Avant la mise en ligne : mettre à jour `docs/APPLI.md:89-91` (qui déclare aujourd'hui « jamais par négligence »), `store/LISEZMOI.md` et `parentsCorner.js`, puis **refaire les questionnaires IARC et Apple**.

Pour l'enfant : en Facile, aucune mort et des besoins plus lents. En Hardcore, choisi avec un adulte, l'animal ne meurt qu'après au moins 3 avertissements et 12 h de jeu en « dernière chance », jamais pendant une absence.

---

## Vague 3 : chantiers lourds
- **Avatar et visiteurs en Universal Base Characters + Universal Animation Library** (gros effort, risque moyen à fort)
  - Couleurs de peau et de vêtements par uniformes, visage `avatarFace.js` réutilisé, LOD décimé à environ 4k triangles pour les visiteurs, contact shadow.
  - Fichiers : `avatarModel.js`, `avatarRig.js`, `avatarMotion.js`, `Clients.js`, `HelperEntity.js`, `TrailGuide.js`, `Events.js`.
  - Pour l'enfant : un vrai personnage souple à la place d'un mannequin.
  - **Fait (corps)** : trois corps, `public/models/avatar_body.glb` (enfant), `avatar_body_woman.glb` et
    `avatar_body_man.glb` (Superhero_Female et Superhero_Male de la version gratuite, lissés, redessinés section par
    section et habillés par `tools/personnage`), accrochés au squelette du jeu par `avatarBody.js` (`look.body`) ;
    l'enfant a une tête plus grosse et une silhouette ronde, les adultes sont plus grands. L'animation procédurale
    (marche, vie, gestes, cheval, amazone) est gardée, la tête, le visage et les coiffures aussi. Reste : clips de
    l'Universal Animation Library (pas utilisés : l'animation du jeu couvre déjà tout), membres plus courts pour
    l'enfant (il faudrait des articulations propres à chaque corps, donc revoir la pose à cheval et les mini-jeux).
- **KTX2** (ETC1S pour les couleurs, UASTC pour les normales) dans `tools/*/build` et `KTX2Loader` dans `assets.js`, puis textures en 2048 pour les gros plans (M–L). Dépend du précalcul de `furLow`.
- **Coques de poils** pour les chiens et les lapins en qualité haute, dans les soins (M).
- **LOD des animaux** au-delà de 15 m et nettoyage des clips d'animation inutilisés dans les GLB (M).
- **Soins dessinés avec `game.renderer`** : un seul contexte WebGL (M, risque moyen).
- **Découpage des fichiers géants** au fil des chantiers (L, risque faible si fait mécaniquement) : `away.js:254` (1429 lignes), `extras.js:1228`, `openMinigame` (`minigames.js:259`), `i18n` découpé par langue, sortie de `pets3d/brush.js` et `justRule.js`.

---

## Décisions à prendre par le propriétaire
1. **Direction « réalisme doux »** : la valides-tu ? Pour Universal Base Characters, choisir entre la version gratuite (2 modèles, 5 coiffures) et la version Source (19,99 $, 20 coiffures). Ce paiement, c'est toi qui le fais.
2. **Vieillesse en mode Facile** : « doyen à la retraite » (jamais de mort, conforme à la demande) ou garder la mort douce de vieillesse, déjà déclarée aux stores ?
3. **Hardcore sur les stores** : accepter de refaire IARC et Apple (risque de passer en 9+, ce qui reste compatible avec la tranche Enfants 9-11 ans) ou réserver le mode au web (`APP.native`) ?
4. **Anciennes sauvegardes en Facile avec besoins ×0.75** : c'est un changement de rythme des quêtes et des défis du jour. Préfères-tu ×1.0 pour les anciennes parties ?
5. **HUD réduit à 5 boutons** : Métiers, Activités, Avatar, Aide et Réglages passent dans « Plus ». D'accord ?
6. **Police** : Nunito + Fredoka (plus « jeu ») ou Andika (plus lisible pour un lecteur débutant) ?
7. **Icônes** : Fluent Emoji Flat (MIT, uniforme) ou garder les emoji système avec des replis ?
8. **Rinçage du lavage** : supprimer le bouton auto « 🚿 » (une seule méthode) ou le garder comme aide d'accessibilité ?
9. **Option « petits »** dans le coin des parents (arrêt automatique dans la zone verte) et lecture vocale automatique des consignes : on les active ?
10. **Nouvelles dépendances** : `@capacitor/haptics` et, en vague 3, la chaîne KTX2 (`toktx` comme outil de build). Tu valides ?

Après chaque livraison notable (fin de vague 1, puis mode Hardcore), il faudra mettre à jour la vitrine bompard-digital.ch avec la skill `updating-portfolio`, et faire valider le texte avant publication.
