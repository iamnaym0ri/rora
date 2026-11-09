package com.rorasocial.trial;

import android.app.Activity;
import android.content.Context;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import java.util.List;

/** Call audio routing. It stays up while a call continues in the background (CallService); no automatic resume. */
final class CallAudioRouter {
    private final AudioManager audio;
    private final Activity activity;
    private final Handler handler;
    private final Runnable interrupted;
    private boolean active, listening, sco;
    private boolean previousSpeaker;
    private int previousVolumeStream;
    private final AudioDeviceCallback devices = new AudioDeviceCallback() {
        @Override public void onAudioDevicesAdded(AudioDeviceInfo[] added) { updateRoute(); }
        @Override public void onAudioDevicesRemoved(AudioDeviceInfo[] removed) { updateRoute(); }
    };

    CallAudioRouter(Activity activity, Handler handler, Runnable interrupted) {
        this.activity = activity;
        audio = (AudioManager) activity.getSystemService(Context.AUDIO_SERVICE);
        this.handler = handler;
        this.interrupted = interrupted;

    }

    String start() {
        if (audio == null) throw new IllegalStateException("Audio unavailable");
        if (!active) {
            // Chromium owns communication mode and audio focus for WebRTC/WebAudio.
            // A second native focus request can suspend that same WebView.
            previousSpeaker = audio.isSpeakerphoneOn();
            previousVolumeStream = activity.getVolumeControlStream();
            active = true;
            try {
                audio.registerAudioDeviceCallback(devices, handler);
                listening = true;
            } catch (RuntimeException error) { stop(); throw error; }
        }
        try { return route(); } catch (RuntimeException error) { stop(); throw error; }
    }

    private void updateRoute() {
        if (!active) return;
        try { route(); } catch (RuntimeException error) { stop(); interrupted.run(); }
    }

    private static boolean personal(AudioDeviceInfo device) {
        int type = device.getType();
        return type == AudioDeviceInfo.TYPE_WIRED_HEADSET || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES
            || type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP
            || type == AudioDeviceInfo.TYPE_USB_HEADSET || type == AudioDeviceInfo.TYPE_USB_DEVICE
            || type == AudioDeviceInfo.TYPE_USB_ACCESSORY || type == AudioDeviceInfo.TYPE_HEARING_AID
            || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && type == AudioDeviceInfo.TYPE_BLE_HEADSET);
    }

    private String route() {
        // Follow the mode the WebView actually owns. WebAudio may still use
        // media mode; forcing the voice slider then would adjust the wrong
        // stream. Never change mode, focus, or the user's volume value here.
        activity.setVolumeControlStream(audio.getMode() == AudioManager.MODE_IN_COMMUNICATION
            ? AudioManager.STREAM_VOICE_CALL : AudioManager.STREAM_MUSIC);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            List<AudioDeviceInfo> available = audio.getAvailableCommunicationDevices();
            AudioDeviceInfo current = audio.getCommunicationDevice(), target = null, speaker = null;
            for (AudioDeviceInfo device : available) {
                if (personal(device) && (target == null || (current != null && current.getId() == device.getId()))) target = device;
                if (device.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) speaker = device;
            }
            if (target != null) {
                if (!audio.setCommunicationDevice(target)) { audio.clearCommunicationDevice(); throw new IllegalStateException("Headset unavailable"); }
                return "personal";
            }
            // An output-only Bluetooth device may not be selectable for duplex audio.
            // Release our previous speaker selection and let the system route it.
            for (AudioDeviceInfo device : audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
                if (personal(device)) { audio.clearCommunicationDevice(); return "system"; }
            }
            if (speaker != null && audio.setCommunicationDevice(speaker)) return "speaker";
            audio.clearCommunicationDevice();
            throw new IllegalStateException("Speaker unavailable");
        }
        boolean headset = false, bluetooth = false;
        for (AudioDeviceInfo device : audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            headset |= personal(device);
            bluetooth |= device.getType() == AudioDeviceInfo.TYPE_BLUETOOTH_SCO;
        }
        audio.setSpeakerphoneOn(!headset);
        if (bluetooth && !sco && audio.isBluetoothScoAvailableOffCall()) { audio.startBluetoothSco(); sco = true; }
        if (!bluetooth && sco) { audio.stopBluetoothSco(); sco = false; }
        return headset ? "personal" : "speaker";
    }

    void stop() {
        if (audio == null) return;
        boolean owned = active;
        active = false;
        if (listening) { try { audio.unregisterAudioDeviceCallback(devices); } catch (RuntimeException ignored) { } listening = false; }
        if (owned) {
            try { activity.setVolumeControlStream(previousVolumeStream); } catch (RuntimeException ignored) { }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) audio.clearCommunicationDevice();
                else audio.setSpeakerphoneOn(previousSpeaker);
            } catch (RuntimeException ignored) { }
            if (sco) { try { audio.stopBluetoothSco(); } catch (RuntimeException ignored) { } sco = false; }
        }
    }
}
