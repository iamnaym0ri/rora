package com.rorasocial.trial;

import java.net.URI;

/** The packaged app document is the only origin allowed to capture media. */
final class CallCapturePolicy {
    static final String AUDIO = "android.webkit.resource.AUDIO_CAPTURE";
    static final String VIDEO = "android.webkit.resource.VIDEO_CAPTURE";

    // The OS grant is authoritative. Once asked/observed, a revoked or denied
    // permission is repaired in Settings, never by another per-call prompt.
    static boolean mayPrompt(boolean granted, boolean asked) { return !granted && !asked; }

    static boolean trusted(String value) {
        try {
            URI uri = URI.create(value);
            return "https".equals(uri.getScheme()) && "localhost".equals(uri.getHost())
                && uri.getPort() == -1 && uri.getRawUserInfo() == null;
        } catch (Exception invalid) { return false; }
    }

    static boolean permits(String origin, String document, String[] resources) {
        if (!trusted(origin) || !trusted(document) || resources == null || resources.length == 0) return false;
        for (String resource : resources) if (!AUDIO.equals(resource) && !VIDEO.equals(resource)) return false;
        return true;
    }
}
