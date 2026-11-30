package com.cocobomp.madichelle;

import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/**
 * La ferme à Madichelle : le jeu dans le navigateur intégré de Capacitor (src/native/shell.js pour le reste).
 * Jeu plein écran : les barres d'état et de navigation sont cachées (SystemBars dans capacitor.config.json) ; un glissement
 * depuis le bord les montre un moment, par-dessus le jeu, puis elles repartent toutes seules. Elles sont recachées chaque
 * fois que l'appli reprend la main (retour d'une autre appli, de la feuille de partage, d'une fenêtre du système).
 */
public class MainActivity extends BridgeActivity {

    /** Quand l'écran a été relancé parce que le navigateur intégré s'est arrêté (gardé d'un écran à l'autre). */
    private static long lastRenderRestart = 0;
    /** Une seule relance par minute : s'il s'arrête de nouveau juste après, on ne tourne pas en boucle. */
    private static final long RENDER_RESTART_GAP_MS = 60_000;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Le moteur du navigateur intégré peut s'arrêter tout seul (mémoire pleine sur une tablette modeste). Sans rien
        // pour s'en occuper, Android ferme alors l'appli d'un coup. On relance plutôt l'écran : le jeu redémarre sur
        // l'écran des profils, et les parties sont déjà enregistrées (stockage du navigateur et fichiers de l'appli).
        // S'il s'arrête encore dans la minute, l'appli se ferme proprement au lieu de redémarrer sans fin.
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                long now = SystemClock.elapsedRealtime();
                boolean again = lastRenderRestart != 0 && now - lastRenderRestart < RENDER_RESTART_GAP_MS;
                lastRenderRestart = now;
                if (again) finishAndRemoveTask();
                else recreate();
                return true;
            }
        });
        super.onCreate(savedInstanceState);
        // Appli pour enfants : rien ne sort de l'appli sans un adulte (src/ui/parentGate.js). Le menu du texte
        // sélectionné (appui long) n'offre donc ni « Partager », ni « Rechercher sur le Web », ni les autres applis.
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().getSettings().setDisabledActionModeMenuItems(
                WebSettings.MENU_ITEM_SHARE | WebSettings.MENU_ITEM_WEB_SEARCH | WebSettings.MENU_ITEM_PROCESS_TEXT);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }
}
