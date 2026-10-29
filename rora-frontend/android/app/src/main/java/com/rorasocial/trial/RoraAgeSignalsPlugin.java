package com.rorasocial.trial;

import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.agesignals.AgeSignalsAccessRequest;
import com.google.android.play.agesignals.AgeSignalsException;
import com.google.android.play.agesignals.AgeSignalsManager;
import com.google.android.play.agesignals.AgeSignalsManagerFactory;
import com.google.android.play.agesignals.AgeSignalsRequest;
import com.google.android.play.agesignals.AgeSignalsResult;
import java.util.Date;
import org.json.JSONObject;

/** Play 0.0.4 only. No logging, persistence, caller URLs, or fixture override. */
@CapacitorPlugin(name = "RoraAgeSignals")
public class RoraAgeSignalsPlugin extends Plugin {
    private PluginCall pending;

    private boolean trusted(PluginCall call) {
        Uri url = Uri.parse(bridge.getWebView().getUrl() == null ? "" : bridge.getWebView().getUrl());
        boolean ok = "https".equals(url.getScheme()) && "localhost".equals(url.getHost()) && url.getPort() == -1;
        if (!ok) call.reject("Trusted app document required");
        return ok;
    }

    @PluginMethod public void read(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!trusted(call)) return;
            if (pending != null) { call.reject("Age signal read in progress"); return; }
            pending = call;
            try {
                AgeSignalsManager manager = AgeSignalsManagerFactory.create(getContext());
                manager.requestAgeSignalsAccess(AgeSignalsAccessRequest.builder().setActivity(getActivity()).build())
                    .addOnSuccessListener(access -> {
                        if (pending != call) return;
                        String status = PlayAgeSignalMapping.accessStatus(access.ageSignalsStatus());
                        if (!"shared".equals(status)) { finish(call, status, null); return; }
                        try {
                            manager.checkAgeSignals(AgeSignalsRequest.builder().build())
                                .addOnSuccessListener(result -> finish(call, "shared", result))
                                .addOnFailureListener(error -> failed(call, error));
                        } catch (Exception error) { failed(call, error); }
                    }).addOnFailureListener(error -> failed(call, error));
            } catch (Exception error) { failed(call, error); }
        });
    }

    private void failed(PluginCall call, Exception error) {
        String status = error instanceof AgeSignalsException
            ? PlayAgeSignalMapping.errorStatus(((AgeSignalsException) error).getErrorCode()) : "error";
        finish(call, status, null);
    }

    private void finish(PluginCall call, String status, AgeSignalsResult result) {
        getActivity().runOnUiThread(() -> {
            if (pending != call) return;
            pending = null;
            if (!trusted(call)) return;
            try {
                JSObject signal = new JSObject();
                PlayAgeSignalMapping.wire(status, result, new Date()).forEach((key, value) -> signal.put(key, value == null ? JSONObject.NULL : value));
                JSObject envelope = new JSObject();
                envelope.put("signal", signal);
                call.resolve(envelope);
            } catch (Exception error) { call.reject("Age signal unavailable"); }
        });
    }

    @Override protected void handleOnDestroy() {
        if (pending != null) { pending.reject("Age signal read ended"); pending = null; }
    }
}
