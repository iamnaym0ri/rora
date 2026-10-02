package com.rorasocial.trial;

import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.splashscreen.SplashScreenViewProvider;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Logger;

public class MainActivity extends BridgeActivity {
    /**
     * The launch screen stays over the app until the web start screen is drawn
     * beneath it. Left to itself, Android removes it at the WebView's first
     * frame, which is empty: on a Galaxy A16 that put about 0.8 s of black
     * between the launch screen's star and the same star on the web start
     * screen, on every cold start. Taking the launch screen over (the exit
     * listener) lets the WebView render under it; the app's index.html
     * (scripts/mobile/startScreen.mjs) reports once its start screen has been
     * drawn (RoraDevicePlugin.startScreenShown), and only
     * then does the launch screen give way. The limit means a page that never
     * reports cannot keep the app covered.
     */
    private static final long LAUNCH_SCREEN_LIMIT_MS = 2_500;
    private static final long LAUNCH_SCREEN_FADE_MS = 180;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable giveWayRegardless = () -> {
        Logger.debug("RoraLaunch", "launch screen limit reached");
        giveWay();
    };
    private SplashScreenViewProvider launchScreen;
    private boolean webStartScreenShown = false;
    private boolean launchScreenLeaving = false;

    /**
     * Handed over, the launch screen is laid out inside the window's system-bar
     * padding (Capacitor's SystemBars), which centres its star a few dp above
     * where Android drew it. This keeps it centred on the screen, where Android
     * drew it, until it leaves; it then settles onto the web start screen's
     * star, which sits in the same padded area, and goes (giveWay).
     */
    private final View.OnLayoutChangeListener holdLaunchScreenCentred = (view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
        if (launchScreenLeaving) return;
        View window = getWindow().getDecorView();
        if (window.getHeight() > 0) view.setTranslationY(window.getHeight() / 2f - (top + bottom) / 2f);
    };

    @Override public void onCreate(Bundle savedInstanceState) {
        SplashScreen splashScreen = SplashScreen.installSplashScreen(this);
        registerPlugin(RoraDevicePlugin.class);
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // Android adds the launch screen to the window before drawing it there,
            // and only tells the exit listener after that first frame; catch it as
            // it is added, so that frame is already centred.
            ViewGroup window = (ViewGroup) getWindow().getDecorView();
            window.setOnHierarchyChangeListener(new ViewGroup.OnHierarchyChangeListener() {
                @Override public void onChildViewAdded(View parent, View child) {
                    if (!(child instanceof android.window.SplashScreenView)) return;
                    window.setOnHierarchyChangeListener(null);
                    child.addOnLayoutChangeListener(holdLaunchScreenCentred);
                }
                @Override public void onChildViewRemoved(View parent, View child) {}
            });
        }
        splashScreen.setOnExitAnimationListener(provider -> {
            Logger.debug("RoraLaunch", "launch screen held over the app");
            View view = provider.getView();
            view.removeOnLayoutChangeListener(holdLaunchScreenCentred);
            view.addOnLayoutChangeListener(holdLaunchScreenCentred);
            if (view.isLaidOut()) holdLaunchScreenCentred.onLayoutChange(view, view.getLeft(), view.getTop(), view.getRight(), view.getBottom(), 0, 0, 0, 0);
            launchScreen = provider;
            if (webStartScreenShown) giveWay();
            else handler.postDelayed(giveWayRegardless, LAUNCH_SCREEN_LIMIT_MS);
        });
    }

    /** Main thread. The web start screen is on screen (under the launch screen, if it is still up). */
    void onWebStartScreenShown() {
        Logger.debug("RoraLaunch", "web start screen drawn");
        webStartScreenShown = true;
        giveWay();
    }

    private void giveWay() {
        SplashScreenViewProvider provider = launchScreen;
        if (provider == null) return;
        launchScreen = null;
        launchScreenLeaving = true;
        handler.removeCallbacks(giveWayRegardless);
        View view = provider.getView();
        if (webStartScreenShown) {
            // The web start screen beneath is the same picture, centred in the
            // padded area: slide onto it, then go, so the swap cannot be seen.
            // Fading while sliding showed both at once for a moment, about 13 px
            // apart, as a double image (8B device recording).
            view.animate().translationY(0f).setDuration(LAUNCH_SCREEN_FADE_MS)
                .withEndAction(provider::remove).start();
            return;
        }
        // Nothing drawn beneath yet (the limit ran out): fade instead.
        view.animate().alpha(0f).translationY(0f).setDuration(LAUNCH_SCREEN_FADE_MS)
            .withEndAction(provider::remove).start();
    }

    @Override public void onDestroy() {
        handler.removeCallbacks(giveWayRegardless);
        super.onDestroy();
    }
}
