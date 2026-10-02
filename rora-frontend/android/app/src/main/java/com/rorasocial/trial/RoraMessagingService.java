package com.rorasocial.trial;

import androidx.annotation.NonNull;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;

/**
 * The app's one owner of Firebase's MESSAGING_EVENT (the Capacitor push
 * plugin's own service is removed in the manifest; only one may own it).
 *
 * A conversation push (contract v2, data-only) is drawn here, since Android
 * hands data messages to the app and draws nothing itself. Every push, v2
 * included, still goes to the Capacitor plugin exactly as before: v1
 * notification messages keep their old path, token rotations still reach the
 * app's registration, and the JS listeners ignore v2.
 */
public class RoraMessagingService extends MessagingService {
    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        if (message.getNotification() == null && ConversationNotifications.isConversationPush(message.getData())) {
            ConversationNotifications.deliver(getApplicationContext(), message.getMessageId(), message.getData());
        }
        super.onMessageReceived(message);
    }
}
