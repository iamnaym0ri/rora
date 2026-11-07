package com.rorasocial.trial;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.net.ConnectivityManager;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import org.json.JSONObject;

/** No caller-provided URL/path. Only app settings and the pinned camera's files. */
@CapacitorPlugin(name = "RoraDevice")
public class RoraDevicePlugin extends Plugin {
    /** Read-only topology evidence. No SSID, address, credential or API probe. */
    @PluginMethod public void networkPathStatus(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!trusted(call)) return;
            try {
                ConnectivityManager manager = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
                if (manager == null) { call.reject("Network path unknown"); return; }
                JSObject result = new JSObject();
                // No active network AND no other OS-reported network. A
                // connected but unvalidated/captive path is uncertain, not offline.
                result.put("noNetworkPath", manager.getActiveNetwork() == null && manager.getAllNetworks().length == 0);
                call.resolve(result);
            } catch (Exception error) { call.reject("Network path unknown"); }
        });
    }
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
    /**
     * Call audio (owner, 6 Nov): while a call is connected the other person is
     * heard on the loudspeaker, not the earpiece the WebView's call mode picks,
     * unless a headset or Bluetooth device is connected. Inactive gives the
     * route back to the system.
     */
    @PluginMethod public void setCallAudio(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!trusted(call)) return;
            try {
                AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
                if (audio == null) { call.reject("Audio unavailable"); return; }
                boolean active = Boolean.TRUE.equals(call.getBoolean("active", false));
                String route = "system";
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    List<AudioDeviceInfo> devices = audio.getAvailableCommunicationDevices();
                    if (!active) audio.clearCommunicationDevice();
                    else if (!hasPersonalAudio(devices.toArray(new AudioDeviceInfo[0]))) {
                        for (AudioDeviceInfo device : devices) {
                            if (device.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER && audio.setCommunicationDevice(device)) { route = "speaker"; break; }
                        }
                    }
                } else {
                    boolean speaker = active && !hasPersonalAudio(audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS));
                    audio.setSpeakerphoneOn(speaker);
                    if (speaker) route = "speaker";
                }
                JSObject result = new JSObject();
                result.put("route", route);
                call.resolve(result);
            } catch (Exception error) { call.reject("Audio route unavailable"); }
        });
    }
    private static boolean hasPersonalAudio(AudioDeviceInfo[] devices) {
        for (AudioDeviceInfo device : devices) {
            int type = device.getType();
            if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
                || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
                || type == AudioDeviceInfo.TYPE_USB_HEADSET
                || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && type == AudioDeviceInfo.TYPE_BLE_HEADSET)) return true;
        }
        return false;
    }
    /**
     * Incoming call (owner, 6 Nov): while the incoming-call island is up the
     * phone rings and vibrates as it does for a call, by its own ringtone and
     * ringer mode (silent: nothing; vibrate: vibration only; Do Not Disturb:
     * nothing). Swiping the island away silences it; the call itself keeps
     * ringing for the caller. It also stops on its own after maxMs and when
     * Rora leaves the screen.
     */
    private final Handler ringHandler = new Handler(Looper.getMainLooper());
    private Ringtone ringTone;
    private Vibrator ringVibrator;
    private final Runnable ringTimeout = this::stopIncomingRing;
    @PluginMethod public void setIncomingRing(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!trusted(call)) return;
            stopIncomingRing();
            if (Boolean.TRUE.equals(call.getBoolean("active", false))) {
                Integer maxMs = call.getInt("maxMs", 35000);
                startIncomingRing(Math.max(1000, Math.min(60000, maxMs == null ? 35000 : maxMs)));
            }
            JSObject result = new JSObject();
            result.put("ringing", ringTone != null || ringVibrator != null);
            call.resolve(result);
        });
    }
    private void startIncomingRing(int maxMs) {
        Context context = getContext();
        NotificationManager notifications = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (notifications != null) {
            int filter = notifications.getCurrentInterruptionFilter();
            if (filter != NotificationManager.INTERRUPTION_FILTER_ALL && filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN) return;
        }
        AudioManager audio = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        int mode = audio == null ? AudioManager.RINGER_MODE_NORMAL : audio.getRingerMode();
        if (mode == AudioManager.RINGER_MODE_SILENT) return;
        AudioAttributes attributes = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        if (mode == AudioManager.RINGER_MODE_NORMAL) {
            try {
                Uri uri = RingtoneManager.getActualDefaultRingtoneUri(context, RingtoneManager.TYPE_RINGTONE);
                Ringtone tone = RingtoneManager.getRingtone(context, uri != null ? uri : Settings.System.DEFAULT_RINGTONE_URI);
                if (tone != null) {
                    tone.setAudioAttributes(attributes);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) tone.setLooping(true);
                    tone.play();
                    ringTone = tone;
                }
            } catch (Exception error) { ringTone = null; }
        }
        try {
            Vibrator vibrator = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
                ? ((VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE)).getDefaultVibrator()
                : (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                long[] pattern = {0, 900, 1100};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), attributes);
                else vibrator.vibrate(pattern, 0, attributes);
                ringVibrator = vibrator;
            }
        } catch (Exception error) { ringVibrator = null; }
        if (ringTone != null || ringVibrator != null) ringHandler.postDelayed(ringTimeout, maxMs);
    }
    private void stopIncomingRing() {
        ringHandler.removeCallbacks(ringTimeout);
        if (ringTone != null) { try { ringTone.stop(); } catch (Exception ignored) { } ringTone = null; }
        if (ringVibrator != null) { try { ringVibrator.cancel(); } catch (Exception ignored) { } ringVibrator = null; }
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
    static final String BINDING_PATH = "/rora/main/push/display/binding";
    // The binding check's own request budget is 4 s (ConversationNotifications);
    // the call answers "unknown" at this limit whatever the network does.
    private static final long BINDING_ANSWER_LIMIT_MS = 4_500;
    private static final Pattern CREDENTIAL = Pattern.compile("^rpd1\\.[A-Za-z0-9._~+/=-]{8,4096}$");
    private static final Pattern ATTACHMENT_TAG = Pattern.compile("^[a-f0-9]{16,64}$");
    private static final Pattern GROUP_KEY = Pattern.compile("^[a-f0-9]{32}$");

    private boolean debuggable() {
        return (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }

    /** 2 only when Rora's service is the one owner of push delivery and the Keystore round trip works. */
    @PluginMethod public void notificationCapabilities(PluginCall call) {
        JSObject result = new JSObject();
        result.put("notifications", rendererInstalled() && NotificationCredentialStore.usable() ? 2 : 1);
        call.resolve(result);
    }

    // Firebase delivers to the best match for MESSAGING_EVENT. That must be
    // RoraMessagingService, and the only other match Firebase's own built-in
    // default (priority -500); a second app-level owner, such as the push
    // plugin's service coming back, would leave the choice undefined.
    private boolean rendererInstalled() {
        Intent probe = new Intent("com.google.firebase.MESSAGING_EVENT").setPackage(getContext().getPackageName());
        PackageManager packages = getContext().getPackageManager();
        ResolveInfo chosen = packages.resolveService(probe, 0);
        if (chosen == null || !RoraMessagingService.class.getName().equals(chosen.serviceInfo.name)) return false;
        List<ResolveInfo> owners = packages.queryIntentServices(probe, 0);
        for (ResolveInfo owner : owners) {
            String name = owner.serviceInfo.name;
            if (!RoraMessagingService.class.getName().equals(name)
                && !"com.google.firebase.messaging.FirebaseMessagingService".equals(name)) return false;
        }
        return true;
    }

    // The notification calls below all run on the UI thread, so they apply in
    // the order JS made them: a logout's clear never lands before a store.
    @PluginMethod public void setNotificationCredential(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            // { credential: null }: a protocol 1 registration; everything stored goes.
            Object given = call.getData().opt("credential");
            if (given == null || given == JSONObject.NULL) {
                NotificationCredentialStore.clear(getContext());
                // Cached names and pictures go too; shown notifications stay.
                ConversationNotifications.forgetIdentities(getContext());
                call.resolve();
                return;
            }
            if (!trusted(call)) return;
            String credential = call.getString("credential", "");
            String origin = call.getString("apiOrigin", "");
            String tag = call.getString("attachmentTag", "");
            // r5's binding route: pinned when given; absent (an r4 page), none
            // is derived and the binding check answers "unknown".
            Object bindingPath = call.getData().opt("bindingPath");
            boolean bindingPathOk = bindingPath == null || bindingPath == JSONObject.NULL || BINDING_PATH.equals(bindingPath);
            boolean originOk = API_ORIGIN.equals(origin) || (debuggable() && FIXTURE_ORIGIN.matcher(origin).matches());
            if (!CREDENTIAL.matcher(credential).matches() || !originOk || !ATTACHMENT_TAG.matcher(tag).matches()
                || !DETAILS_PATH.equals(call.getString("detailsPath")) || !AVATAR_PATH.equals(call.getString("avatarPath")) || !bindingPathOk) {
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
                if (BINDING_PATH.equals(bindingPath)) binding.put("bindingPath", BINDING_PATH);
                binding.put("attachmentTag", tag);
                // Another binding's state never carries over to this one.
                JSONObject previous = NotificationCredentialStore.load(getContext());
                if (previous != null && !tag.equals(previous.optString("attachmentTag"))) ConversationNotifications.clearAll(getContext());
                NotificationCredentialStore.save(getContext(), binding);
                call.resolve();
            } catch (Exception error) {
                call.reject("Notification credential could not be stored");
            }
        });
    }

    /** Logout and every account change: credential, tag, open conversation and shown notifications go. */
    @PluginMethod public void clearNotificationState(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            NotificationCredentialStore.clear(getContext());
            ConversationNotifications.clearAll(getContext());
            call.resolve();
        });
    }

    /**
     * Contract r5: after the web session ends, whether this installation is
     * still enrolled: { status: active | expired | revoked | none | unknown }.
     * A revoked binding is cleared natively before the answer
     * (ConversationNotifications.bindingStatus). Answers within
     * BINDING_ANSWER_LIMIT_MS whatever the network does; a check still running
     * then finishes on its own, and its cleanup still applies.
     */
    @PluginMethod public void notificationBindingStatus(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!trusted(call)) return;
            Context context = getContext().getApplicationContext();
            FutureTask<String> check = new FutureTask<>(() -> ConversationNotifications.bindingStatus(context));
            new Thread(check, "rora-notifications").start();
            new Thread(() -> {
                String status;
                try {
                    status = check.get(BINDING_ANSWER_LIMIT_MS, TimeUnit.MILLISECONDS);
                } catch (Exception slowOrFailed) {
                    status = "unknown";
                }
                JSObject result = new JSObject();
                result.put("status", status);
                call.resolve(result);
            }, "rora-notifications").start();
        });
    }

    /** A conversation read here: its notification goes at once. */
    @PluginMethod public void clearConversationNotifications(PluginCall call) {
        String groupKey = call.getString("groupKey", "");
        if (groupKey == null || !GROUP_KEY.matcher(groupKey).matches()) { call.reject("Unrecognised conversation"); return; }
        getActivity().runOnUiThread(() -> {
            ConversationNotifications.clearConversation(getContext(), groupKey);
            call.resolve();
        });
    }

    /** The conversation on screen ({ groupKey: null } for none): nothing is posted for it while the app is in front. */
    @PluginMethod public void setActiveConversation(PluginCall call) {
        Object given = call.getData().opt("groupKey");
        String groupKey = given instanceof String ? (String) given : null;
        if (groupKey != null && !GROUP_KEY.matcher(groupKey).matches()) { call.reject("Unrecognised conversation"); return; }
        getActivity().runOnUiThread(() -> {
            ConversationNotifications.setActiveConversation(groupKey);
            call.resolve();
        });
    }

    @Override protected void handleOnResume() {
        ConversationNotifications.setForeground(true);
    }

    @Override protected void handleOnPause() {
        ConversationNotifications.setForeground(false);
        stopIncomingRing();
    }

    @Override protected void handleOnDestroy() {
        stopIncomingRing();
    }

    /**
     * Whether Android will show Rora's notifications at all, and whether they
     * were set up on this install before. The push plugin cannot tell "never
     * asked" from "turned off in Settings" and answers "prompt" for both (and
     * "granted" below Android 13). Rora creates its channel only once
     * notifications were allowed, so the channel marks a phone set up before.
     */
    @PluginMethod public void notificationsEnabled(PluginCall call) {
        JSObject result = new JSObject();
        result.put("enabled", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        boolean setUpBefore = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getContext().getSystemService(NotificationManager.class);
            setUpBefore = manager != null && manager.getNotificationChannel(ConversationNotifications.CHANNEL_ID) != null;
        }
        result.put("setUpBefore", setUpBefore);
        call.resolve(result);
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
