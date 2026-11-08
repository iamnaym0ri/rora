package com.rorasocial.trial;

import org.junit.Test;
import static org.junit.Assert.*;

public class CallCapturePolicyTest {
    @Test public void onlyFirstUseMayPromptAndRevocationNeedsSettings() {
        assertTrue(CallCapturePolicy.mayPrompt(false, false));
        assertFalse(CallCapturePolicy.mayPrompt(false, true));
        assertFalse(CallCapturePolicy.mayPrompt(true, false));
        assertFalse(CallCapturePolicy.mayPrompt(true, true));
    }
    private final String app = "https://localhost/main/messages";
    @Test public void voiceAndVideoOnlyForPackagedApp() {
        assertTrue(CallCapturePolicy.permits("https://localhost/", app, new String[]{CallCapturePolicy.AUDIO}));
        assertTrue(CallCapturePolicy.permits("https://localhost/", app, new String[]{CallCapturePolicy.AUDIO, CallCapturePolicy.VIDEO}));
    }
    @Test public void remoteFrameOrNavigatedTopCannotReusePermission() {
        for (String value : new String[]{"https://app.rorasocial.com", "https://localhost.evil", "http://localhost", "https://localhost:443", "https://user@localhost", "file:///local", "null", ""}) {
            assertFalse(value, CallCapturePolicy.permits(value, app, new String[]{CallCapturePolicy.AUDIO}));
            assertFalse(value, CallCapturePolicy.permits("https://localhost", value, new String[]{CallCapturePolicy.AUDIO}));
        }
    }
    @Test public void unknownResourcesNeverRideAlongWithCamera() {
        assertFalse(CallCapturePolicy.permits("https://localhost", app, new String[]{}));
        assertFalse(CallCapturePolicy.permits("https://localhost", app, new String[]{CallCapturePolicy.VIDEO, "android.webkit.resource.MIDI_SYSEX"}));
        assertFalse(CallCapturePolicy.permits("https://localhost", app, new String[]{"future-permission"}));
    }
}
