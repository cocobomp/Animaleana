package com.cocobomp.madichelle;

import android.os.Bundle;
import android.webkit.RenderProcessGoneDetail;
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

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Le moteur du navigateur intégré peut s'arrêter tout seul (mémoire pleine sur une tablette modeste). Sans rien
        // pour s'en occuper, Android ferme alors l'appli d'un coup. On relance plutôt l'écran : le jeu redémarre sur
        // l'écran des profils, et les parties sont déjà enregistrées (stockage du navigateur et fichiers de l'appli).
        bridgeBuilder.addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                recreate();
                return true;
            }
        });
        super.onCreate(savedInstanceState);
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
