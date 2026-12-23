# Le relais « Mon vrai animal »

Un petit programme en ligne (Cloudflare Worker) entre le jeu et un modèle de vision. Le jeu lui envoie une photo recadrée
(JPEG de 512 px), il répond par des identifiants du jeu :

```json
{ "found": { "species": "dog", "breed": "cocker", "colour": 0, "breed2": null, "fur": [14926221, 12887156], "young": false }, "left": 19 }
```

`found: null` : pas d'animal de la ferme sur la photo. `fur` : les deux vraies teintes du pelage. `left` : ce qu'il reste
aujourd'hui à cette personne. Refus : `{ "reason": … }` avec `photo` (400), `person` ou `everyone` (429, limites du jour),
`busy` (503).

| Fichier | Rôle |
|---|---|
| `src/worker.js` | La porte : vérifie, compte, interroge le modèle, répond |
| `src/rules.js` | Les règles : qui peut envoyer, quelle image, combien par jour |
| `src/questions.js` | Les deux questions au modèle et la lecture des réponses |
| `src/day-counter.js` | Le compteur du jour (Durable Object) |

Les règles, les questions et la porte sont testées dans `tests/photoRelay.test.js`.

## Ce qu'il garantit

- Aucune clé : Workers AI est branché au relais (`[ai]` dans `wrangler.toml`).
- Rien n'est gardé : ni photo, ni journal (`observability` coupé), ni adresse. Le compteur garde des empreintes brouillées
  par un sel du jour, effacées à minuit UTC.
- Gratuit : une photo coûte environ 10 « neurones », Cloudflare en offre 10 000 par jour. Les limites (20 par adresse,
  300 en tout) restent loin dessous.

## L'essayer sur son ordinateur

Le modèle tourne chez Cloudflare même en local : il faut être connecté (`npx wrangler login`), et les photos d'essai
comptent dans la part gratuite du jour.

```bash
cd relay/photo && npx wrangler@4 dev --port 8792 --var PERSON_LIMIT:200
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
