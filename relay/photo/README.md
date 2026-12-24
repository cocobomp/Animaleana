# Le relais « Mon vrai animal »

Un petit programme en ligne (Cloudflare Worker) entre le jeu et des modèles de vision. Le jeu lui envoie une photo recadrée
(JPEG de 512 px), il répond par des identifiants du jeu :

```json
{
  "found": {
    "species": "dog", "breed": "jack_russell", "colour": 1, "breed2": null, "fur": [16777215, 1710618], "young": false,
    "marks": [{ "zone": "ear", "side": "right", "color": 1775639, "size": "l" }],
    "eyes": { "left": "blue", "right": "brown" }
  },
  "left": 19
}
```

- `found: null` : pas d'animal de la ferme sur la photo.
- `fur` : les deux vraies teintes du pelage.
- `marks` : ses taches, 0 à 8 (parties du corps et tailles de `src/sim/ownMarks.js`). Gauche et droite sont ses côtés à lui.
- `eyes` : `null` si on ne les voit pas nettement ; sinon `blue`, `green`, `yellow`, `orange` ou `brown` de chaque côté.
- `left` : ce qu'il reste aujourd'hui à cette personne.

Refus : `{ "reason": … }` avec `photo` (400), `person` ou `everyone` (429, limites du jour), `busy` (503). Un jeu plus ancien
ne lit pas `marks` et `eyes` : il marche comme avant.

| Fichier | Rôle |
|---|---|
| `src/worker.js` | La porte : vérifie, compte, interroge les modèles, répond |
| `src/rules.js` | Les règles : qui peut envoyer, quelle image, combien par jour |
| `src/questions.js` | Les deux premières questions (quel animal, quelle race du jeu) et la lecture des réponses |
| `src/coat-palette.js` | Les couleurs de l'animal : le fond de sa robe, puis celles de ses taches |
| `src/mark-topics.js` | Où chercher les taches : une question par endroit, et ce que veut dire chaque réponse |
| `src/mark-questions.js` | La troisième question : ces endroits, sa tête, ses yeux |
| `src/mark-reading.js` | Des réponses aux taches et aux yeux ; c'est ici que gauche et droite sont calculées |
| `src/day-counter.js` | Le compteur du jour (Durable Object) |

Tests : `tests/photoRelay.test.js` (la porte, les règles, les deux premières questions) et `tests/photoMarks.test.js` (les
taches et les yeux).

## Comment il trouve les taches

1. Un premier modèle dit l'espèce, la race, la robe et ses couleurs ; puis la race et la robe du jeu les plus proches.
2. Un deuxième modèle, à questions fermées, regarde la photo une fois pour toutes les questions : « quelles oreilles sont
   noires ? la gauche de l'image, la droite, les deux, aucune ». Il n'écrit rien : il donne une probabilité à chaque réponse.
3. Le code garde ce qui est sûr à 70 %. Une tache fausse gêne plus qu'une tache oubliée : l'enfant ajoute ce qui manque.
   Deux couleurs au même endroit : la plus sûre l'emporte, si elle devance l'autre de 15 points ; sinon, on se tait.

On ne demande jamais « son côté gauche » au modèle, il se trompe : il dit où il voit la tache sur l'image et où va la tête.
De face, la gauche de l'image est le côté droit de l'animal ; de profil, on voit le côté où va son nez.

Si ce deuxième modèle échoue ou traîne plus de 3 secondes, l'animal arrive sans taches, jamais avec une erreur.

Essais du 24.12.2026, sur des photos jamais vues pendant les réglages, la vérité écrite avant de mesurer :

| Photos | Taches rendues | Justes | Fausses | Mauvais côté | Oubliées |
|---|---|---|---|---|---|
| 10, premier essai | 28 | 18 (64 %) | 9 | 1 | 10 sur 19 |
| 10 autres, plus nettes | 33 | 29 (88 %) | 3 | 1 | 7 sur 30 |
| 8 autres, après la correction des règles | 28 | 25 (89 %) | 3 | 0 | 9 sur 27 |

Erreurs typiques : un reflet clair pris pour du blanc, une seule patte blanche rendue des deux côtés, un animal foncé à
qui le jeu a trouvé une robe blanche, un cou noir dit brun (on ne demande pas la couleur du fond). Oublis typiques : une
oreille foncée mêlée d'une autre couleur, un nez coloré, les marques feu d'un chien tricolore.

## Ce qu'il garantit

- Aucune clé : Workers AI est branché au relais (`[ai]` dans `wrangler.toml`).
- Rien n'est gardé : ni photo, ni journal (`observability` coupé), ni adresse. Le compteur garde des empreintes brouillées
  par un sel du jour, effacées à minuit UTC.
- Aucune phrase : le jeu ne reçoit que des mots pris dans des listes, jamais un texte du modèle ni une description de la photo.
- Gratuit : une photo coûte environ 20 « neurones » (dont 6 pour les taches), 33 pour la plus chère, dont une question avait
  été reposée. Cloudflare en offre 10 000 par jour. Aux limites (20 par adresse, 130 en tout), 2 600 environ, et moins de
  10 000 même un jour où le modèle de secours répondrait à tout.
- Rapide : 3 secondes d'habitude. Une question reste parfois coincée 20 ou 30 secondes : au bout de 4, elle est reposée ;
  au bout de 9, l'autre modèle prend le relais.

## L'essayer sur son ordinateur

Les modèles tournent chez Cloudflare même en local : il faut être connecté (`npx wrangler login`), et les photos d'essai
comptent dans la part gratuite du jour. Avec wrangler 4.68.1, l'essai est refusé (« Could not create remote preview
session ») ; il marche avec la 4.177.0.

```bash
cd relay/photo && npx wrangler@4.177.0 dev --port 8792 --var PERSON_LIMIT:200
```

```bash
VITE_PHOTO_RELAY=http://127.0.0.1:8792/ npm run dev
```

## Le mettre en ligne

À refaire après chaque changement des races ou des robes (`src/sim/species.js`) : le relais en contient la liste. Sans
ça, il marche encore, mais il ne propose pas les nouvelles races.

```bash
cd relay/photo && npx wrangler@4 deploy
```
