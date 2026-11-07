package com.rorasocial.trial;

import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.splashscreen.SplashScreenViewProvider;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Logger;

public class MainActivity extends BridgeActivity {
    private RoraWebChromeClient capturePermissions;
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
        registerPlugin(RoraAgeSignalsPlugin.class);
        registerPlugin(RoraSharePlugin.class);
        super.onCreate(savedInstanceState);
        capturePermissions = new RoraWebChromeClient(getBridge());
        getBridge().getWebView().setWebChromeClient(capturePermissions);
        keepKeyboardOverTheApp();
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

    /**
     * The keyboard slides over the app instead of resizing it (owner, 8B:
     * "whenever the keyboard comes up it should not compress the screen at all
     * or push anything up"). Capacitor's SystemBars padded the window by the
     * keyboard's height, which squeezed every screen into the space above it
     * (and, on the login page, tripped its short-screen layout). This takes
     * over the window's insets (SystemBars' handling is off in
     * capacitor.config.ts): the system bars are handled as SystemBars handled
     * them, the keyboard never pads anything, and the page is told how much of
     * it the keyboard covers, so it lifts only what has to stay in view (a DM's
     * composer, a sheet), as the iPhone app does (nativeKeyboard.js).
     *
     * WebView 140+ draws the page edge to edge (the app's viewport-fit=cover)
     * and the page reads the bars from env(safe-area-inset-*), so their insets
     * pass through; on older WebViews the window is padded for the bars and
     * the page sees none. The keyboard's insets never reach the page, so the
     * WebView does not resize or pan for it either.
     */
    private void keepKeyboardOverTheApp() {
        View window = getWindow().getDecorView();
        ViewCompat.setOnApplyWindowInsetsListener(window, (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            boolean keyboard = insets.isVisible(WindowInsetsCompat.Type.ime());
            boolean edgeToEdge = webViewMajorVersion() >= 140;
            WindowInsetsCompat.Builder forPage = new WindowInsetsCompat.Builder(insets);
            int coveredPx;
            if (edgeToEdge) {
                view.setPadding(0, 0, 0, 0);
                coveredPx = keyboard ? ime.bottom : 0;
            } else {
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                coveredPx = keyboard ? Math.max(0, ime.bottom - bars.bottom) : 0;
                forPage.setInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(), Insets.NONE);
            }
            try {
                forPage.setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE);
                forPage.setVisible(WindowInsetsCompat.Type.ime(), false);
            } catch (IllegalArgumentException ignored) {
                // Older Android cannot rebuild the keyboard's insets; it never had them to pass.
            }
            reportKeyboardCover(coveredPx);
            return forPage.build();
        });
    }

    private int lastKeyboardCover = -1;

    /** Main thread. Tells the page, in CSS px, how much of its bottom the keyboard covers (0: closed). */
    private void reportKeyboardCover(int coveredPx) {
        int cover = Math.round(coveredPx / getResources().getDisplayMetrics().density);
        if (cover == lastKeyboardCover || getBridge() == null || getBridge().getWebView() == null) return;
        lastKeyboardCover = cover;
        getBridge().getWebView().evaluateJavascript(
            "window.__roraKeyboardCover=" + cover + ";window.dispatchEvent(new CustomEvent('rora:keyboard',{detail:{cover:" + cover + "}}));",
            null
        );
    }

    private int webViewMajorVersion() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return 0;
        PackageInfo info = WebView.getCurrentWebViewPackage();
        if (info == null || info.versionName == null) return 0;
        try {
            return Integer.parseInt(info.versionName.split("\\.")[0]);
        } catch (NumberFormatException ignored) {
            return 0;
        }
    }

    @Override public void onStop() {
        if (capturePermissions != null) capturePermissions.stop();
        super.onStop();
    }

    @Override public void onDestroy() {
        if (capturePermissions != null) capturePermissions.stop();
        handler.removeCallbacks(giveWayRegardless);
        super.onDestroy();
    }
}
