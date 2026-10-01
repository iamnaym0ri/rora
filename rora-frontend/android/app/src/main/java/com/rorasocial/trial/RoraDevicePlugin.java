package com.rorasocial.trial;

import android.content.Intent;
import android.net.Uri;
import android.os.Environment;
import android.provider.Settings;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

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
