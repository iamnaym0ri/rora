package com.rorasocial.trial;

import android.Manifest;
import android.content.pm.PackageManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.PermissionRequest;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayList;
import java.util.List;

/** Keep Capacitor's picker/dialog handling, narrow its capture permission grant. */
final class RoraWebChromeClient extends BridgeWebChromeClient {
    private final Bridge rora;
    private final ActivityResultLauncher<String[]> permissions;
    private final SharedPreferences capturePermissions;
    private PermissionRequest pending;
    private String[] approvedResources;
    private boolean permissionDialog;

    RoraWebChromeClient(Bridge bridge) {
        super(bridge);
        rora = bridge;
        capturePermissions = bridge.getContext().getSharedPreferences("rora-call-capture", Context.MODE_PRIVATE);
        permissions = bridge.registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), result -> {
            permissionDialog = false;
            PermissionRequest request = pending;
            String[] resources = approvedResources;
            pending = null;
            approvedResources = null;
            if (request == null) return; // Cancelled/backgrounded; never grant a later request with this result.
            if (allowed(request, resources) && hasSystemPermissions(resources)) request.grant(resources);
            else request.deny();
        });
    }

    private boolean allowed(PermissionRequest request, String[] resources) {
        return !rora.getActivity().isFinishing() && !rora.getActivity().isDestroyed()
            && CallCapturePolicy.permits(request.getOrigin().toString(), rora.getWebView().getUrl(), resources);
    }

    private String[] systemPermissions(String[] resources) {
        List<String> names = new ArrayList<>();
        for (String resource : resources) {
            if (CallCapturePolicy.AUDIO.equals(resource)) names.add(Manifest.permission.RECORD_AUDIO);
            if (CallCapturePolicy.VIDEO.equals(resource)) names.add(Manifest.permission.CAMERA);
        }
        return names.toArray(new String[0]);
    }

    private boolean hasSystemPermissions(String[] resources) {
        for (String name : systemPermissions(resources)) {
            if (ContextCompat.checkSelfPermission(rora.getContext(), name) != PackageManager.PERMISSION_GRANTED) return false;
        }
        return true;
    }

    @Override public void onPermissionRequest(PermissionRequest request) {
        String[] resources = request.getResources().clone();
        if (permissionDialog || !allowed(request, resources)
            || !rora.getActivity().getLifecycle().getCurrentState().isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)) {
            request.deny();
            return;
        }
        String[] names = systemPermissions(resources);
        SharedPreferences.Editor history = capturePermissions.edit();
        for (String name : names) {
            boolean granted = ContextCompat.checkSelfPermission(rora.getContext(), name) == PackageManager.PERMISSION_GRANTED;
            if (!granted && !CallCapturePolicy.mayPrompt(false, capturePermissions.getBoolean(name, false))) {
                request.deny(); return;
            }
            history.putBoolean(name, true);
        }
        // Commit before opening the OS dialog. No secret, grant or user data
        // is stored here: only whether that system permission was requested.
        if (!history.commit()) { request.deny(); return; }
        if (hasSystemPermissions(resources)) { request.grant(resources); return; }
        pending = request;
        approvedResources = resources;
        permissionDialog = true;
        permissions.launch(names);
    }

    @Override public void onPermissionRequestCanceled(PermissionRequest request) {
        if (pending == request) { pending = null; approvedResources = null; }
    }

    void stop() {
        PermissionRequest request = pending;
        pending = null;
        approvedResources = null;
        if (request != null) request.deny();
    }
}
