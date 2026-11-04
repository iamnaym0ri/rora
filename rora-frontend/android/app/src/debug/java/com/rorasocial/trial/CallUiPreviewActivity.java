package com.rorasocial.trial;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.CapConfig;

/** Debug source set only. Isolated origin: no access to the owner's web session. */
public final class CallUiPreviewActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        config = new CapConfig.Builder(this)
            .setHostname("call-preview.invalid")
            .setStartPath("/call-ui-preview.html")
            .create();
        super.onCreate(savedInstanceState);
    }
}
