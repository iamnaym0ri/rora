package com.rorasocial.trial;

import java.io.IOException;
import java.net.CookieHandler;
import java.net.URI;
import java.util.Collections;
import java.util.List;
import java.util.Map;

/**
 * Keeps the WebView's cookies off the notification display routes.
 *
 * Capacitor installs a process-wide CookieHandler backed by the WebView's jar
 * (CapacitorCookies.load() does it even with CapacitorCookies disabled), and
 * HttpURLConnection consults it on every request. So the renderer's display,
 * avatar and binding requests carried connect.sid and XSRF-TOKEN, and any
 * Set-Cookie they got back was written into the jar (measured on the A16, 8B
 * round 3). Those routes take only the display credential (contract r5 §4),
 * so this wrapper hands them no cookies and keeps their answers' cookies out
 * of the jar; every other request goes to the handler it wraps unchanged.
 */
final class DisplayCookieGuard extends CookieHandler {
    private static final String DISPLAY_PATH = "/rora/main/push/display";
    private final CookieHandler wrapped;

    private DisplayCookieGuard(CookieHandler wrapped) {
        this.wrapped = wrapped;
    }

    /** Wraps the current process-wide handler, once; none installed means no cookies at all. */
    static synchronized void install() {
        CookieHandler current = CookieHandler.getDefault();
        if (current == null || current instanceof DisplayCookieGuard) return;
        CookieHandler.setDefault(new DisplayCookieGuard(current));
    }

    static boolean isDisplay(URI uri) {
        String path = uri == null ? null : uri.getPath();
        return path != null && (path.equals(DISPLAY_PATH) || path.startsWith(DISPLAY_PATH + "/"));
    }

    @Override public Map<String, List<String>> get(URI uri, Map<String, List<String>> requestHeaders) throws IOException {
        if (isDisplay(uri)) return Collections.emptyMap();
        return wrapped.get(uri, requestHeaders);
    }

    @Override public void put(URI uri, Map<String, List<String>> responseHeaders) throws IOException {
        if (isDisplay(uri)) return;
        wrapped.put(uri, responseHeaders);
    }
}
