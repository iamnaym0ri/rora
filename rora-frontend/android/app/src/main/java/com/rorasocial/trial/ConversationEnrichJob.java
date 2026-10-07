package com.rorasocial.trial;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.os.PersistableBundle;
import java.util.Map;

/**
 * The network half of a conversation notification (contract v2 r3 §7.1):
 * Rora's display details for a push that ConversationNotifications has
 * already posted. Firebase gives onMessageReceived a short window and
 * documents a brief exemption for an expedited job scheduled right after a
 * high-priority message, so the request runs here, not there.
 *
 * A plain JobScheduler job, expedited on Android 12 and later, which is
 * what WorkManager itself uses there; WorkManager would add boot and
 * foreground-service permissions this app does not hold. One job per
 * conversation: a newer push replaces the pending one. Not persisted.
 */
public class ConversationEnrichJob extends JobService {
    private static final int JOB_BASE = 0x52000000;
    private static final String[] KEYS = { "v", "e", "a", "c", "g", "n", "s", "b" };

    static void schedule(Context context, String messageId, Map<String, String> data, long postedAt, boolean verify) {
        JobScheduler scheduler = context.getSystemService(JobScheduler.class);
        if (scheduler == null) return;
        PersistableBundle extras = new PersistableBundle();
        if (messageId != null) extras.putString("messageId", messageId);
        for (String key : KEYS) if (data.get(key) != null) extras.putString(key, data.get(key));
        extras.putLong("postedAt", postedAt);
        // Nothing was posted from the push itself: post only what Rora confirms.
        extras.putBoolean("verify", verify);
        JobInfo.Builder job = new JobInfo.Builder(JOB_BASE | (data.get("g").hashCode() & 0x00ffffff),
            new ComponentName(context, ConversationEnrichJob.class))
            .setExtras(extras)
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) job.setExpedited(true);
        try {
            scheduler.schedule(job.build());
        } catch (RuntimeException refused) {
            // Over the job limit or the expedited quota: what is posted stays.
        }
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        PersistableBundle extras = params.getExtras();
        Context context = getApplicationContext();
        new Thread(() -> {
            try {
                ConversationNotifications.enrich(context, extras);
            } finally {
                jobFinished(params, false);
            }
        }, "rora-notifications").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        // Stopped by the system or replaced by a newer push: never retried.
        return false;
    }
}
