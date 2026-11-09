package com.rorasocial.trial;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;

/**
 * Keeps an ongoing Rora call running while Rora is in the background (owner,
 * 9 Nov 2026). It holds the microphone only: the camera pauses in the
 * background (lib/callBackground.js). It starts with the call's audio, while
 * Rora is on screen, and stops when the call's audio stops, when Rora's screen
 * is destroyed, or when Rora is swiped away from Recents. No call signalling,
 * media or account data passes through it; it only shows the ongoing-call
 * notification that brings Rora back to the call.
 */
public class CallService extends Service {
    static final String CHANNEL = "rora_ongoing_call";
    private static final int NOTIFICATION_ID = 7301;

    static void start(Context context) {
        // Android refuses a microphone service without the microphone grant.
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return;
        try { ContextCompat.startForegroundService(context, new Intent(context, CallService.class)); }
        catch (RuntimeException refused) { /* The call still runs while Rora is on screen. */ }
    }

    static void stop(Context context) {
        try { context.stopService(new Intent(context, CallService.class)); }
        catch (RuntimeException ignored) { /* Already stopped. */ }
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager != null && manager.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Ongoing calls", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Shown while a Rora call continues outside the app");
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent content = open == null ? null
            : PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification notification = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_rora)
            .setContentTitle("Rora call")
            .setContentText("Tap to return to the call")
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setOngoing(true)
            .setSilent(true)
            .setContentIntent(content)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification,
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0);
        } catch (RuntimeException refused) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override public void onTaskRemoved(Intent rootIntent) { stopSelf(); }

    @Override public IBinder onBind(Intent intent) { return null; }
}
