// L'appli des stores (iPhone, iPad, Android) : le même jeu que le site, emballé par Capacitor (ios/, android/).
//
// Le build de l'appli (npm run build:native = vite build --mode native, voir vite.config.js) définit __NATIVE__ à
// true ; le site, à false. Tout ce qui change dans l'appli passe par APP.native :
// - pas de compte Google ni de sauvegarde en ligne (src/cloud/firebase.js cloudSupported), pas de « 💌 Ton avis »
//   (src/cloud/feedback.js) : l'appli ne collecte aucune donnée ;
// - pas de service worker, de bandeau « Nouvelle version », de « Rechercher une mise à jour » ni de fichier « à
//   emporter » : l'appli marche toujours sans réseau, ses mises à jour passent par les stores ;
// - les parties sont aussi gardées dans des fichiers de l'appli (src/native/saveFiles.js) ;
// - le bouton retour d'Android, la barre d'état, l'écran de lancement (src/native/shell.js) ;
// - les liens vers Internet passent par le coin des parents (src/ui/parentGate.js).
//
// Les plugins Capacitor ne sont chargés que dans l'appli (import() dans un if (__NATIVE__) : le build du site les
// retire). Les tests remplacent APP.native et les plugins (FAKE_PLUGINS) sans rien charger.

const BUILD_NATIVE = typeof __NATIVE__ !== 'undefined' && __NATIVE__ === true;

/** native : c'est l'appli des stores. platform : 'ios', 'android', ou 'web' (l'appli ouverte dans un navigateur, en test). */
export const APP = { native: BUILD_NATIVE, platform: null };

export const isApp = () => APP.native;

/** 'ios', 'android' ou 'web'. Dans le site, toujours 'web'. */
export function appPlatform() {
  if (!APP.native) return 'web';
  if (APP.platform) return APP.platform;
  try {
    return globalThis.Capacitor?.getPlatform?.() ?? 'web';
  } catch {
    return 'web';
  }
}

/** Plugins de remplacement pour les tests : { App, Filesystem, Share, SplashScreen, StatusBar }. */
export const FAKE_PLUGINS = {};

/**
 * Un plugin Capacitor (App, Filesystem, Share, SplashScreen, StatusBar), ou null hors de l'appli ou s'il manque.
 * Ne lève jamais d'erreur.
 */
export async function plugin(name) {
  if (name in FAKE_PLUGINS) return FAKE_PLUGINS[name];
  if (!APP.native) return null;
  try {
    if (BUILD_NATIVE) {
      switch (name) {
        case 'App': return (await import('@capacitor/app')).App;
        case 'Filesystem': return (await import('@capacitor/filesystem')).Filesystem;
        case 'Directory': return (await import('@capacitor/filesystem')).Directory;
        case 'Encoding': return (await import('@capacitor/filesystem')).Encoding;
        case 'Share': return (await import('@capacitor/share')).Share;
        case 'SplashScreen': return (await import('@capacitor/splash-screen')).SplashScreen;
        case 'StatusBar': return (await import('@capacitor/status-bar')).StatusBar;
        case 'SystemBars': return (await import('@capacitor/core')).SystemBars; // (dans Capacitor : barres d'état et de navigation)
        default: return null;
      }
    }
  } catch {
    /* plugin absent : l'appli continue sans lui */
  }
  return null;
}
