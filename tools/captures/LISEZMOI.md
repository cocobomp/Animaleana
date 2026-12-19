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
