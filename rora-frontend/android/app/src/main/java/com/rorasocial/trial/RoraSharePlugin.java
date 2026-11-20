package com.rorasocial.trial;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.URI;
import java.nio.charset.StandardCharsets;

/** Fixed destinations only; a remote document cannot invoke app handoff. */
@CapacitorPlugin(name = "RoraShare")
public class RoraSharePlugin extends Plugin {
    // Rora's own link hosts; release 2.2.19k adds the short-link hosts. Keep in step with sharePolicy.js
    // (SHARE_URL_HOSTS) and RoraSharePolicy.swift.
    private static final java.util.Set<String> HOSTS = new java.util.HashSet<>(java.util.Arrays.asList(
        "rorasocial.com", "app.rorasocial.com", "post.rorasocial.com", "invite.rorasocial.com", "profile.rorasocial.com"));
    private String link(PluginCall call) {
        Uri document = Uri.parse(bridge.getWebView().getUrl() == null ? "" : bridge.getWebView().getUrl());
        if (!"https".equals(document.getScheme()) || !"localhost".equals(document.getHost()) || document.getPort() != -1) {
            call.reject("Trusted app document required", "UNTRUSTED_DOCUMENT"); return null;
        }
        String value = call.getString("url", "");
        try {
            URI uri = new URI(value);
            if (value.getBytes(StandardCharsets.UTF_8).length > 2048 || !"https".equals(uri.getScheme())
                || !HOSTS.contains(uri.getHost())
                || uri.getPort() != -1 || uri.getUserInfo() != null || uri.getFragment() != null) throw new Exception();
            return value;
        } catch (Exception error) { call.reject("Invalid Rora link", "INVALID_LINK"); return null; }
    }
    @PluginMethod public void copyLink(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String url = link(call); if (url == null) return;
            try {
                ClipboardManager clipboard = (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
                clipboard.setPrimaryClip(ClipData.newPlainText("Rora link", url));
                JSObject result = new JSObject(); result.put("copied", true); call.resolve(result);
            } catch (Exception error) { call.reject("Copy unavailable", "COPY_FAILED"); }
        });
    }
    @PluginMethod public void openApp(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String url = link(call); if (url == null) return;
            String[] packages;
            switch (call.getString("target", "")) {
                case "instagram": packages = new String[]{"com.instagram.android"}; break;
                case "tiktok": packages = new String[]{"com.zhiliaoapp.musically", "com.ss.android.ugc.trill"}; break;
                case "x": packages = new String[]{"com.twitter.android"}; break;
                case "discord": packages = new String[]{"com.discord"}; break;
                default: call.reject("Invalid share target", "INVALID_TARGET"); return;
            }
            try {
                for (String name : packages) {
                    Intent intent = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, url).setPackage(name);
                    if (!call.getBoolean("launchOnly", false) && intent.resolveActivity(getContext().getPackageManager()) != null) {
                        try {
                            getActivity().startActivity(intent);
                            JSObject result = new JSObject(); result.put("opened", true); result.put("destination", "app"); result.put("method", "send"); call.resolve(result); return;
                        } catch (android.content.ActivityNotFoundException | SecurityException unavailable) { /* Try copy then launcher. */ }
                    }
                    Intent launch = getContext().getPackageManager().getLaunchIntentForPackage(name);
                    if (launch != null) {
                        JSObject result = new JSObject();
                        if (!call.getBoolean("launchOnly", false)) { result.put("needsCopy", true); call.resolve(result); return; }
                        getActivity().startActivity(launch);
                        result.put("opened", true); result.put("destination", "app"); result.put("method", "clipboard"); call.resolve(result); return;
                    }
                }
                call.reject("App unavailable", "APP_UNAVAILABLE");
            } catch (Exception error) { call.reject("App could not open", "OPEN_FAILED"); }
        });
    }
}
