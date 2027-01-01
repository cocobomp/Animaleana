# Captures du jeu

Photographie le jeu sans ouvrir de fenêtre (Chromium headless), avec une partie de test : 5 chevaux, 3 chiens, 2 chats,
2 lapins et 4 poules. Le jeu n'est pas modifié : la partie est posée dans `localStorage` avant son démarrage.

```bash
node tools/captures/capturer.mjs --sortie /chemin/apres                     # tout : environ 3 min 40
node tools/captures/capturer.mjs --sortie /chemin/apres --groupes ferme --formats ordinateur   # environ 40 s
node tools/captures/capturer.mjs --sortie /chemin/neige --saison hiver --meteo neige --heure 16
```

| Option | Valeurs (par défaut : la première, ou tout) |
|---|---|
| `--sortie` | dossier des images (`captures`) : donne un dossier hors du dépôt |
| `--port` | `5391` ; prends un port à toi si un autre agent travaille |
| `--url` | un jeu déjà servi (sinon l'outil démarre Vite et l'arrête à la fin) |
| `--groupes` | `accueil,ferme,cour,soins,menus` |
| `--formats` | `ordinateur` (1280x720), `mobile` (390x844, tactile) |
| `--saison` | `ete`, `printemps`, `automne`, `hiver` |
| `--meteo` | `soleil`, `nuages`, `pluie`, `orage`, `neige` |
| `--heure` | `10` (0 à 23) |
| `--langue` | `fr`, `en` |
| `--qualite` | `high`, `low` (sinon le choix automatique du jeu) |

Images : `<format>-<scène>.jpg`. `mesures.json` garde, par scène, les triangles et les appels de dessin (médiane des 60
dernières images, ombres comprises, tous les rendus de la page) et, par passe, les erreurs de la console et du réseau.
Relancer un groupe ne remplace que ses mesures. Sortie 1 si une passe a raté.

À savoir :
- `accueil` crée le profil par l'interface ; les groupes suivants du même lancement y ajoutent les animaux. Sans lui, ils
  partent d'un profil neuf identique.
- Un navigateur par groupe, refermé après 4 minutes au plus ; une passe interrompue est reprise une fois.
- Le hasard est fixé, mais les animaux bougent au rythme des images : la place exacte change un peu d'une fois à l'autre.
- Les images par seconde dépendent de ce que fait l'ordinateur : indicatives seulement.
- La neige tient au sol avec le temps : au début de la partie, il neige sur un sol encore nu.
- En headless, le clavier paraît anglais (WASD) : ce n'est pas un défaut du jeu.
- Playwright et Chromium viennent d'ailleurs sur ce Mac : `PLAYWRIGHT_CORE` et `CHROMIUM` changent leurs chemins.

## Les captures des stores (`stores.mjs`)

Les 48 images de `store/captures` (6 scènes, 4 appareils, français et anglais), prises dans la version appli du jeu.
Voir [`store/LISEZMOI.md`](../../store/LISEZMOI.md) pour les scènes et où envoyer les images.

```bash
npm run build:native
```

```bash
node tools/captures/stores.mjs                                              # tout (48 images)
node tools/captures/stores.mjs --appareils iphone --langues fr --scenes 4    # une seule image
node tools/captures/stores.mjs --apercu --sortie /tmp/essai                  # aperçu rapide, pas aux tailles des stores
```

| Option | Valeurs (par défaut : tout) |
|---|---|
| `--sortie` | dossier des images (`store/captures`) ; elles vont dans `fr/` et `en/` |
| `--appareils` | `iphone` (1320 × 2868), `ipad` (2064 × 2752), `android` (1080 × 1920), `tablet` (1600 × 2560) |
| `--langues` | `fr`, `en` |
| `--scenes` | `1` à `6` |
| `--port` | `5392` : le petit serveur de `dist-native` |
| `--apercu` | densité 1 : bien plus rapide, pour régler une scène |

À savoir :
- La partie de test est celle des captures (`partie.mjs`), sans visiteurs de balade ni métier proposé, avec un licol
  pour Maya (menée en main dans la scène 01).
- Les scènes 01, 04 et 06 figent le temps du jeu au bon moment et placent la caméra elles-mêmes (`capture.figer`,
  `capture.cadrer` dans la page). Les messages du haut et les noms au-dessus des animaux sont cachés.
- Sans carte graphique (Linux), Chromium dessine avec SwiftShader : environ une image toutes les deux secondes. Les
  48 images y ont pris 30 min, en 4 lancements à la fois (un `--port` et des `--appareils` différents chacun).
  `PLAYWRIGHT_CORE` et `CHROMIUM` donnent les chemins, comme pour `capturer.mjs`.
- `SUIVI=1` écrit chaque étape avec l'état du jeu : utile quand une scène ne s'ouvre pas.
