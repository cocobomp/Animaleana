# 📱 L'appli sur l'App Store et Google Play

Le même jeu que le site, emballé par [Capacitor](https://capacitorjs.com) (version 8) pour iPhone, iPad et Android.
Ce document dit comment la lancer sur le Mac, l'envoyer aux stores, et quoi répondre aux questionnaires.

## En résumé

| | Le site (lafermeamadichelle.web.app) | L'appli des stores |
|---|---|---|
| Build | `npx vite build` → `dist/` | `npm run build:native` → `dist-native/`, copié dans `ios/` et `android/` par `npx cap sync` |
| Hors ligne | service worker | toujours (tout le jeu est dans l'appli) |
| Mises à jour | automatiques (la nouvelle version s'ouvre toute seule sur l'accueil) | une nouvelle version envoyée aux stores |
| Compte Google, sauvegarde en ligne | oui (facultatif) | **non** |
| « 💌 Ton avis » | oui | **non** |
| Données envoyées | voir [la politique de confidentialité](../public/confidentialite.html) | **aucune** |
| Parties | dans le navigateur | dans l'appli, recopiées dans des fichiers de l'appli (jamais effacées par le système) |
| Liens vers Internet, e-mail, envoi d'un fichier de partie | directs | derrière la question pour les adultes (`src/ui/parentGate.js`) |
| 👪 Coin des parents | oui | oui (écran des profils, ⚙️ Réglages, ❓ Aide) : données, parties, politique de confidentialité lue dans l'appli |

Dans le code, `APP.native` (`src/native/platform.js`) dit si on est dans l'appli. Les plugins Capacitor ne sont
chargés que dans l'appli : le site ne les contient pas.

**L'adresse de contact** (obligatoire pour les stores) : `CONTACT_EMAIL` dans `src/native/contact.js`, et la ligne
marquée « ADRESSE DE CONTACT » dans `public/confidentialite.html`, `public/privacy.html`, `public/assistance.html` et
`public/support.html` (les tests vérifient que les cinq sont pareilles).

**La page d'assistance** (obligatoire pour l'App Store) : `https://lafermeamadichelle.web.app/assistance.html` en
français, `https://lafermeamadichelle.web.app/support.html` en anglais (`public/assistance.html`, `public/support.html`).
L'adresse, les questions des parents, les boutons du jeu à toucher. **Ne jamais renommer ces deux pages** : Apple ne
laisse pas changer l'URL d'assistance sans envoyer une nouvelle version. `tests/supportPage.test.js` vérifie que chaque
bouton cité existe dans le jeu, et que les versions d'iOS et d'Android annoncées sont celles des projets.

**iOS 16.4 au moins** (`IPHONEOS_DEPLOYMENT_TARGET = 16.4` dans Xcode) : le jeu s'en sert dès son chargement (recherches
« lookbehind » `(?<!…)` dans `src/ui/icons.js` et `src/ui/crossName.js`, `roundRect` des étiquettes des animaux, `Array.at`,
`Object.hasOwn`). En dessous, l'appli resterait bloquée sur l'écran de chargement. Cela n'écarte aucun appareil de plus
qu'iOS 16.0 (iPhone 8 et plus récents). Pour descendre plus bas, il faudrait d'abord retirer ces usages du code. Sur
Android, le jeu demande une « Android System WebView » récente (Chromium 99 au moins, pour `roundRect`) : c'est le cas de
tout appareil mis à jour par le Play Store. Si elle est plus vieille (`android.minWebViewVersion: 99` dans
`capacitor.config.json`), ou si la page du jeu ne se charge pas, l'appli ouvre `public/webview.html`
(`server.errorPath`) : une page sans script, en français puis en anglais, qui dit quoi mettre à jour.

**À ne jamais changer** après le premier envoi aux stores :
- l'identifiant `com.cocobomp.madichelle` (`capacitor.config.json`, Xcode, `android/app/build.gradle`) : c'est
  l'identité de l'appli dans les deux stores ;
- `server.hostname`, `androidScheme`, `iosScheme` dans `capacitor.config.json` : le stockage du navigateur intégré
  en dépend, les changer cacherait les parties des enfants.

## Sur le Mac : lancer l'appli dans les simulateurs

Il faut : Node 22 ou plus, Xcode (26 ou 27, avec un simulateur iPhone), Android Studio (récent, avec le SDK
Android 16 / API 36 et un émulateur). CocoaPods n'est pas nécessaire (Capacitor 8 utilise Swift Package Manager).

```bash
git pull
npm ci
npm run app:ios        # construit l'appli, puis ouvre Xcode : choisir un simulateur, puis ▶
npm run app:android    # construit l'appli, puis ouvre Android Studio : choisir un émulateur, puis ▶
```

`npm run app:sync` reconstruit et recopie le jeu dans les deux projets sans les ouvrir (à refaire après chaque
changement du jeu). GitHub vérifie aussi à chaque mise à jour que les deux applis se construisent
(`.github/workflows/app.yml`) ; l'APK de test Android est dans l'onglet Actions (artefact « android-debug-apk »).

À essayer à chaque version, sur un simulateur iPhone, un émulateur Android et si possible un vrai téléphone :
- créer un profil, adopter le cheval, un mini-jeu de soin, monter à cheval ;
- tourner l'écran (portrait, paysage), les bords d'écran (encoche, barre de gestes) ;
- Android : le bouton retour ferme la fenêtre ouverte, puis le panneau, puis ouvre le menu ; sur l'écran des
  profils, il met l'appli en arrière-plan ;
- mettre l'appli en arrière-plan puis la rouvrir : la partie et le son reviennent ;
- 💾 Sauvegarder ma partie (la feuille de partage s'ouvre) et 📂 Restaurer ;
- ⚙️ Réglages → 👪 Coin des parents : la question pour les adultes, la politique de confidentialité.

## Android : Google Play

Ton compte Play est un compte personnel créé après le 13 novembre 2023 : Google demande un **test fermé avec
au moins 12 testeurs inscrits pendant 14 jours d'affilée** avant d'ouvrir la publication. Le compteur commence
quand les testeurs sont inscrits : envoyer une première version au test fermé le plus tôt possible (on peut la
mettre à jour pendant le test).

### 1. Créer l'appli dans la Play Console
- Créer une appli : nom « La ferme à Madichelle », langue par défaut français, **Jeu**, **Gratuit**.
- Paramètres → Signature d'application : garder la signature par Google Play (proposée par défaut).

### 2. Construire le fichier à envoyer (AAB signé)
Dans Android Studio (`npm run app:android`) : Build → Generate Signed App Bundle or APK → Android App Bundle →
**Create new…** (la clé d'envoi, « upload key »). Garde ce fichier `.jks` et ses mots de passe en lieu sûr
(gestionnaire de mots de passe, sauvegarde) : **jamais dans le dépôt**. Choisir `release`. Le fichier est dans
`android/app/release/app-release.aab`.

À chaque nouvelle version : augmenter `versionCode` (et `versionName`) dans `android/app/build.gradle`.

### 3. Le test fermé
- Tests → Test fermé → créer une piste → Testeurs : une **liste d'adresses** ou un **Google Group** (le plus simple :
  un groupe où tu ajoutes les adultes de la famille et des amis qui ont un Android). Viser 15 testeurs.
- Envoyer l'AAB, notes de version, puis « Examiner et déployer ».
- Envoyer le **lien d'inscription** aux testeurs : ils acceptent, installent l'appli depuis Google Play et y jouent
  un peu. Ils doivent rester inscrits 14 jours. Pas de services payants de « testeurs » : Google peut refuser.
- Après 14 jours : Tableau de bord → **Demander l'accès à la production** (un questionnaire sur le test : qui a
  testé, ce qui a été corrigé…).

### 4. Ce que la Play Console demande (Contenu de l'appli, Fiche du Play Store)
- Règles de confidentialité : `https://lafermeamadichelle.web.app/confidentialite.html`
- Coordonnées (Paramètres du Store → Coordonnées de la fiche) : e-mail `bompard.digital@gmail.com` (obligatoire),
  site Web `https://lafermeamadichelle.web.app/assistance.html` (un seul champ pour toutes les langues : la page mène à
  la version anglaise), téléphone : rien.
- Accès à l'appli : tout est accessible sans identifiants.
- Annonces : **non**.
- Classification du contenu (questionnaire IARC) : jeu ; pas de violence, pas de peur, pas de langage grossier,
  pas de jeu d'argent, pas d'achats, pas de partage de position, pas d'échanges entre joueurs. (Les animaux peuvent
  tomber malades ou se blesser et être soignés par le vétérinaire. Dans l'appli, les parties sont en mode Facile : les
  animaux ne meurent jamais ; très vieux, ils prennent leur retraite. Le mode Hardcore, où ils peuvent mourir, n'existe
  que sur le site.)
- Public cible : **6-8 ans** et **9-12 ans** (le règlement « Familles » s'applique).
- Sécurité des données : **aucune donnée collectée, aucune donnée partagée**.
- Fiche : icône 512 × 512 (`store/icone-512.png`), image de présentation 1024 × 500, au moins 2 captures téléphone (et tablette si
  possible), description courte (80 caractères) et complète : voir `store/` et « Textes des fiches » plus bas.
- Statut de commerçant (UE, avant le 1ᵉʳ février 2027) : **non-commerçant** si le jeu reste un loisir gratuit
  (c'est ta déclaration à faire, pas la mienne).

## iPhone et iPad : App Store

### 1. Créer l'appli
- developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → **+** → App IDs → App :
  Bundle ID explicite `com.cocobomp.madichelle`, sans capacité particulière.
- App Store Connect → Apps → **+** → Nouvelle app : iOS, nom « La ferme à Madichelle », langue principale
  français, bundle ID `com.cocobomp.madichelle`, SKU `madichelle`.

### 2. Envoyer une version
Dans Xcode (`npm run app:ios`) : cible App → Signing & Capabilities → Team : ton équipe, « Automatically manage
signing » coché. Puis choisir « Any iOS Device (arm64) » → Product → **Archive** → Distribute App → App Store
Connect → Upload. Au bout de quelques minutes, la version arrive dans App Store Connect → TestFlight (essai interne
sans vérification d'Apple).

À chaque nouvelle version : augmenter « Version » et « Build » (cible App → General). Depuis le 28 avril 2026,
Xcode 26 au minimum ; à partir d'avril 2027, Xcode 27 (SDK iOS 27).

### 3. La fiche et les questionnaires
- Catégorie : **Enfants**, tranche **9-11 ans** (seule façon d'écrire « pour enfants » sur la fiche ; les règles :
  pas de pub, pas d'analyse d'audience, pas de lien vers l'extérieur sans contrôle parental — c'est le cas).
- Classification par âge (nouveau questionnaire 2025) : pas de contenu sensible, pas de contenu créé par les
  utilisateurs, pas de messagerie, pas d'accès libre au web → **4+**.
- Confidentialité de l'app : **Données non collectées**. URL de la politique :
  `https://lafermeamadichelle.web.app/confidentialite.html` (et `privacy.html` pour l'anglais).
- URL d'assistance (une par langue, fiche de la version) : français
  `https://lafermeamadichelle.web.app/assistance.html`, anglais `https://lafermeamadichelle.web.app/support.html`.
  Elle doit être en ligne avant l'envoi, et ne se change plus sans nouvelle version.
- Chiffrement : l'appli déclare déjà qu'elle n'utilise pas de chiffrement non exempté
  (`ITSAppUsesNonExemptEncryption`).
- Statut de commerçant (UE, DSA) : **non-commerçant** pour un jeu gratuit de loisir (ta déclaration).
- Captures : iPhone 6,9 pouces (1320 × 2868) et iPad 13 pouces (2064 × 2752) : voir `store/`.
- Sortie : « Publier manuellement », pour sortir le même jour que sur Google Play si tu le souhaites.

## Textes des fiches

**Nom** : La ferme à Madichelle — **Sous-titre (App Store, 30 caractères)** : « Soigne et monte ton cheval »

**Description courte (Google Play, 80 caractères)** :
- FR : « Adopte ton cheval, soigne-le comme en vrai, monte-le et voyage dans le monde. »
- EN : « Adopt your horse, care for it like for real, ride it and travel the world. »

**Description** (FR) :

> Adopte ton premier cheval au refuge et occupe-toi de lui comme dans la vraie vie : le foin et l'eau, le pansage
> (étrille, brosse, cure-pied), la selle et le filet, le vétérinaire et le maréchal-ferrant.
> Monte-le au pas, au trot et au galop, saute des troncs en balade, passe tes Galops et ton premier concours.
> Chiens, chats, lapins, moutons, chèvres et vaches t'attendent aussi, et tu peux voyager avec eux dans 10 pays.
>
> - Un jeu gratuit, sans publicité, sans achat, sans compte
> - Il marche sans Internet
> - Aucune donnée ne quitte l'appareil
> - En français et en anglais

**Description** (EN) :

> Adopt your first horse at the rescue centre and look after it like in real life: hay and water, grooming
> (curry comb, brush, hoof pick), saddle and bridle, the vet and the farrier.
> Ride at a walk, trot and canter, jump logs on the trail, pass your riding levels and your first show.
> Dogs, cats, rabbits, sheep, goats and cows are waiting too, and you can travel with them to 10 countries.
>
> - Free, no ads, no purchases, no account
> - Works offline
> - No data ever leaves the device
> - In French and English

**Mots-clés (App Store, 100 caractères)** : FR « cheval,poney,équitation,ferme,animaux,soins,vétérinaire,écurie,galop,chien » ;
EN « horse,pony,riding,farm,animals,care,vet,stable,equestrian,dog ».

## L'icône et les écrans de lancement

Tout vient de 3 images de `assets/` (l'icône entière, et pour Android le premier plan et le fond de l'icône
adaptative). `python3 tools/icone/generer.py` (Pillow : `pip install pillow`) refait toutes les tailles : appli
iPhone et Android, écrans de lancement, icônes et onglet du site. Puis `npm run app:sync`.

## Une nouvelle version

1. Changer le numéro dans `package.json` (« version ») ;
2. Android : `versionCode` + 1 et `versionName` dans `android/app/build.gradle` ;
   iOS : Version et Build dans Xcode ;
3. `npm run app:sync`, essayer sur les simulateurs, puis envoyer (Android Studio : AAB signé ; Xcode : Archive).
