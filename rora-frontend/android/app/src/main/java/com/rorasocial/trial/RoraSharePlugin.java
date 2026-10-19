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
    private String link(PluginCall call) {
        Uri document = Uri.parse(bridge.getWebView().getUrl() == null ? "" : bridge.getWebView().getUrl());
        if (!"https".equals(document.getScheme()) || !"localhost".equals(document.getHost()) || document.getPort() != -1) {
            call.reject("Trusted app document required", "UNTRUSTED_DOCUMENT"); return null;
        }
        String value = call.getString("url", "");
        try {
            URI uri = new URI(value);
            if (value.getBytes(StandardCharsets.UTF_8).length > 2048 || !"https".equals(uri.getScheme())
                || !("rorasocial.com".equals(uri.getHost()) || "app.rorasocial.com".equals(uri.getHost()))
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
            String[] packages; String website;
            switch (call.getString("target", "")) {
                case "instagram": packages = new String[]{"com.instagram.android"}; website = "https://www.instagram.com/"; break;
                case "tiktok": packages = new String[]{"com.zhiliaoapp.musically", "com.ss.android.ugc.trill"}; website = "https://www.tiktok.com/"; break;
                case "x": packages = new String[]{"com.twitter.android"}; website = "https://x.com/intent/post?text=" + Uri.encode(url); break;
                case "discord": packages = new String[]{"com.discord"}; website = "https://discord.com/app"; break;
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
                if (!"x".equals(call.getString("target", ""))) { call.reject("App unavailable", "APP_UNAVAILABLE"); return; }
                getActivity().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(website)));
                JSObject result = new JSObject(); result.put("opened", true); result.put("destination", "web"); call.resolve(result);
            } catch (Exception error) { call.reject("App could not open", "OPEN_FAILED"); }
        });
    }
}
