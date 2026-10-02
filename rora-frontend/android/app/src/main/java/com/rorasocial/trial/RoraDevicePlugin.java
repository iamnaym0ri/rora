package com.rorasocial.trial;

import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Environment;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.regex.Pattern;
import org.json.JSONObject;

/** No caller-provided URL/path. Only app settings and the pinned camera's files. */
@CapacitorPlugin(name = "RoraDevice")
public class RoraDevicePlugin extends Plugin {
    private boolean trusted(PluginCall call) {
        Uri url = Uri.parse(bridge.getWebView().getUrl() == null ? "" : bridge.getWebView().getUrl());
        boolean ok = "https".equals(url.getScheme()) && "localhost".equals(url.getHost()) && url.getPort() == -1;
        if (!ok) call.reject("Trusted app document required");
        return ok;
    }
    @PluginMethod public void openSettings(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!trusted(call)) return;
            try {
                Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getContext().getPackageName()));
                getActivity().startActivity(intent);
                call.resolve();
            } catch (Exception error) { call.reject("Settings unavailable"); }
        });
    }
    /** The app's start screen (scripts/mobile/startScreen.mjs) has been drawn: the launch screen may give way (MainActivity). */
    @PluginMethod public void startScreenShown(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).onWebStartScreenShown();
            call.resolve();
        });
    }
    @PluginMethod public void cleanupCaptures(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!trusted(call)) return;
            boolean ok = removeCameraFiles(getContext().getCacheDir());
            ok = removeCameraFiles(getContext().getExternalFilesDir(Environment.DIRECTORY_PICTURES)) && ok;
            if (ok) call.resolve(); else call.reject("Capture cleanup incomplete");
        });
    }
    // ── Conversation notifications (contract v2, §7) ─────────────────────────
    // The production API origin; a debuggable build also accepts a loopback
    // fixture reached with `adb reverse`. The paths are the contract's, pinned,
    // so a page cannot point native requests anywhere else.
    private static final String API_ORIGIN = "https://api.rorasocial.com";
    private static final Pattern FIXTURE_ORIGIN = Pattern.compile("^http://127\\.0\\.0\\.1:\\d{2,5}$");
    private static final String DETAILS_PATH = "/rora/main/push/display";
    private static final String AVATAR_PATH = "/rora/main/push/display/avatar";
    private static final Pattern CREDENTIAL = Pattern.compile("^rpd1\\.[A-Za-z0-9._~+/=-]{8,4096}$");
    private static final Pattern ATTACHMENT_TAG = Pattern.compile("^[a-f0-9]{16,64}$");

    private boolean debuggable() {
        return (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    /** 2 only when the renderer is here and the Keystore round trip works on this phone. */
    @PluginMethod public void notificationCapabilities(PluginCall call) {
        JSObject result = new JSObject();
        result.put("notifications", NotificationCredentialStore.usable() ? 2 : 1);
        call.resolve(result);
    }

    @PluginMethod public void setNotificationCredential(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!trusted(call)) return;
            String credential = call.getString("credential", "");
            String origin = call.getString("apiOrigin", "");
            String tag = call.getString("attachmentTag", "");
            boolean originOk = API_ORIGIN.equals(origin) || (debuggable() && FIXTURE_ORIGIN.matcher(origin).matches());
            if (!CREDENTIAL.matcher(credential).matches() || !originOk || !ATTACHMENT_TAG.matcher(tag).matches()
                || !DETAILS_PATH.equals(call.getString("detailsPath")) || !AVATAR_PATH.equals(call.getString("avatarPath"))) {
                call.reject("Unrecognised notification credential");
                return;
            }
            try {
                JSONObject binding = new JSONObject();
                binding.put("credential", credential);
                binding.put("expiresAt", call.getString("expiresAt", ""));
                binding.put("apiOrigin", origin);
                binding.put("detailsPath", DETAILS_PATH);
                binding.put("avatarPath", AVATAR_PATH);
                binding.put("attachmentTag", tag);
                NotificationCredentialStore.save(getContext(), binding);
                call.resolve();
            } catch (Exception error) {
                call.reject("Notification credential could not be stored");
            }
        });
    }

    /** Logout and every account change: credential, tag and shown notifications go. */
    @PluginMethod public void clearNotificationState(PluginCall call) {
        NotificationCredentialStore.clear(getContext());
        ConversationNotifications.clearAll(getContext());
        call.resolve();
    }

    /** Android launchers count notifications themselves; the iPhone sets its icon badge. */
    @PluginMethod public void setBadgeCount(PluginCall call) {
        call.resolve();
    }

    /** Re-reads shown conversation notifications: read or withdrawn ones go, the rest update quietly. */
    @PluginMethod public void reconcileNotifications(PluginCall call) {
        Context context = getContext().getApplicationContext();
        new Thread(() -> ConversationNotifications.reconcile(context), "rora-notifications").start();
        call.resolve();
    }

    /** Debuggable builds only: a v2 push handed to the renderer as if FCM had delivered it (local fixtures). */
    @PluginMethod public void debugDeliverConversationPush(PluginCall call) {
        if (!debuggable()) { call.reject("Not available"); return; }
        JSObject data = call.getObject("data", new JSObject());
        Map<String, String> fields = new HashMap<>();
        Iterator<String> keys = data.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            fields.put(key, data.optString(key));
        }
        Context context = getContext().getApplicationContext();
        new Thread(() -> ConversationNotifications.deliver(context, "rora-fixture-" + fields.get("e"), fields), "rora-notifications").start();
        call.resolve();
    }

    private boolean removeCameraFiles(File folder) {
        if (folder == null) return true;
        File[] files = folder.listFiles();
        if (files == null) return true;
        boolean ok = true;
        for (File file : files) {
            // Camera 8.0.2's app-owned JPEG capture prefix; never gallery originals.
            if (file.isFile() && file.getName().matches("JPEG_[0-9_]+\\.jpg")) ok = file.delete() && ok;
        }
        return ok;
    }
}
