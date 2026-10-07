package com.rorasocial.trial;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;
import android.os.PersistableBundle;
import android.service.notification.StatusBarNotification;
import android.util.AtomicFile;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.drawable.IconCompat;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import org.json.JSONObject;

/**
 * Conversation notifications, notification contract v2
 * (docs/mobile/phase8b-notification-contract-v2.md, r5; owner-approved 2026-10-02).
 *
 * One notification per conversation, tagged with the push's opaque group key
 * `g` and refreshed by every push for it: the first message of a run may alert
 * (`s` 1), the rest update it quietly. Names and pictures are never in a push.
 *
 * The shape follows the contract's §7.1 (Firebase gives onMessageReceived a
 * short window): a push is posted at once, without the network, under the
 * conversation's last known identity (its name and picture from the last
 * details answer, kept in app-private storage) or else the generic Rora
 * wording from the push's own count. Then an expedited job
 * (ConversationEnrichJob) reads the display-details route with this
 * installation's credential within a 4 s budget and updates it in place,
 * quietly; a quiet update for a conversation already known needs no request.
 * A notification is never lost over a picture. Work that is known stale
 * (another account's tag, an event Rora no longer shows, a revoked credential)
 * is dropped. Nothing is posted for the conversation open on screen while the
 * app is in front. A tap carries the same data a v1 tap does to the Capacitor
 * push plugin, so the tap journal, the cold tap and the account check are
 * unchanged.
 */
final class ConversationNotifications {
    static final String CHANNEL_ID = "rora_notifications";
    private static final int NOTIFICATION_ID = 2;
    private static final int BUDGET_MS = 4000;
    private static final int AVATAR_MAX_BYTES = 2 * 1024 * 1024;
    private static final Pattern DIGITS = Pattern.compile("^\\d{1,19}$");
    private static final Pattern TAG = Pattern.compile("^[a-f0-9]{16,64}$");
    private static final Pattern GROUP = Pattern.compile("^[a-f0-9]{32}$");
    private static final String[] DATA_KEYS = { "v", "e", "a", "c", "g", "n", "s", "b" };
    // The newest event posted per conversation in this process: an older push,
    // or an older answer that arrives later, never overrides a newer one.
    private static final Map<String, Long> newestPosted = new ConcurrentHashMap<>();
    // When each conversation was last cleared here (read on this phone): an
    // answer to a request sent before that is not posted.
    private static final Map<String, Long> clearedAt = new ConcurrentHashMap<>();
    // The conversation open on screen (set by JS), and whether the app is in front.
    private static volatile String activeGroupKey;
    private static volatile boolean foreground;
    private static volatile Bitmap bundledIcon;
    // Bumped by clearAll (logout, account change, a revoked credential). Work
    // that began under an older generation posts nothing and caches nothing,
    // so a late answer cannot put the previous account back on screen or on
    // disk; posting and clearing take the same lock, so neither can slip
    // between the other's check and its effect.
    private static final Object POSTING = new Object();
    private static long generation;

    private ConversationNotifications() {}

    static boolean isConversationPush(Map<String, String> data) {
        return data != null && "2".equals(data.get("v"));
    }

    /** One v2 push, on the messaging service's worker thread. */
    static void deliver(Context context, String messageId, Map<String, String> data) {
        final long gen = generation();
        String e = data.get("e"), a = data.get("a"), g = data.get("g"), n = data.get("n");
        if (!matches(DIGITS, e) || !matches(TAG, a) || !matches(GROUP, g) || !matches(DIGITS, n)) return;
        JSONObject binding = NotificationCredentialStore.load(context);
        // Signed out, or a push for another account still queued on the phone.
        if (binding == null || !a.equals(binding.optString("attachmentTag"))) return;
        // The person is looking at this conversation: nothing to post.
        if (onScreen(g)) return;
        long event = Long.parseLong(e);
        if (!claim(g, event)) return;
        boolean alert = "1".equals(data.get("s"));
        long startedAt = System.currentTimeMillis();
        if (alert) {
            // After a read the next message starts a new run, which alerts.
            clearedAt.remove(g);
        } else if (clearedAt.containsKey(g)) {
            // Read here since this conversation's last run began: a quiet push
            // may be older news delivered late (normal priority waits for Doze).
            // Posted only if Rora still counts it unread.
            ConversationEnrichJob.schedule(context, messageId, data, startedAt, true);
            return;
        }
        Identity known = Identity.load(context, g);
        // 1. At once, from the push alone.
        StatusBarNotification existing = shown(context, g);
        boolean quiet = alert ? false : existing == null || wasQuiet(existing);
        post(context, messageId, data, Content.of(context, known, parseCount(n)), alert, quiet, gen, startedAt);
        // 2. Then from Rora, in an expedited job, unless this is a quiet update
        // for a conversation it already knows.
        if (!alert && known != null) return;
        ConversationEnrichJob.schedule(context, messageId, data, startedAt, false);
    }

    /** The job's half: Rora's answer for a push posted at `postedAt`. */
    static void enrich(Context context, PersistableBundle job) {
        final long gen = generation();
        Map<String, String> data = new HashMap<>();
        for (String key : DATA_KEYS) {
            String value = job.getString(key);
            if (value != null) data.put(key, value);
        }
        String e = data.get("e"), a = data.get("a"), g = data.get("g");
        if (!matches(DIGITS, e) || !matches(TAG, a) || !matches(GROUP, g)) return;
        JSONObject binding = NotificationCredentialStore.load(context);
        if (binding == null || !a.equals(binding.optString("attachmentTag"))) return;
        long event = Long.parseLong(e);
        Long newest = newestPosted.get(g);
        if (newest != null && newest > event) return;
        Identity known = Identity.load(context, g);
        Details details = Details.fetch(binding, e, System.currentTimeMillis() + BUDGET_MS);
        settle(context, binding, data, details, job.getString("messageId"), event, job.getLong("postedAt"), known, gen, job.getBoolean("verify", false));
    }

    /**
     * Re-reads every conversation notification on show, when the app comes to
     * the front: read or withdrawn ones go, the rest update quietly.
     */
    static void reconcile(Context context) {
        final long gen = generation();
        final JSONObject binding = NotificationCredentialStore.load(context);
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        // Each shown conversation is asked at once, within one shared budget, so
        // a slow answer for one never holds the others back.
        List<Thread> asks = new ArrayList<>();
        for (StatusBarNotification shown : manager.getActiveNotifications()) {
            String g = shown.getTag();
            if (shown.getId() != NOTIFICATION_ID || !matches(GROUP, g)) continue;
            Bundle extras = shown.getNotification().extras;
            String e = extras.getString("rora.e"), a = extras.getString("rora.a");
            if (binding == null || a == null || !a.equals(binding.optString("attachmentTag"))) { cancel(context, g); continue; }
            if (!matches(DIGITS, e) || asks.size() >= 8) continue;
            Map<String, String> data = new HashMap<>();
            data.put("v", "2"); data.put("e", e); data.put("a", a); data.put("c", "directMessages"); data.put("g", g);
            data.put("n", extras.getString("rora.n", "1")); data.put("s", "0");
            Thread ask = new Thread(() -> {
                long startedAt = System.currentTimeMillis();
                Identity known = Identity.load(context, g);
                Details details = Details.fetch(binding, e, startedAt + BUDGET_MS);
                settle(context, binding, data, details, "rora-v2-" + e, Long.parseLong(e), startedAt, known, gen, false);
            }, "rora-notifications");
            asks.add(ask);
            ask.start();
        }
        long until = System.currentTimeMillis() + BUDGET_MS + 1000;
        for (Thread ask : asks) {
            try {
                ask.join(Math.max(1, until - System.currentTimeMillis()));
            } catch (InterruptedException stop) {
                Thread.currentThread().interrupt();
                return;
            }
        }
    }

    /**
     * Contract r5 §7: whether this installation's binding still holds, asked
     * after the web session ends. One GET of the binding route with the stored
     * credential, within the 4 s budget: "active"; "expired" (refreshed at the
     * next registration); "revoked", cleared here before answering, so the
     * cleanup never depends on the WebView staying alive; "none" with nothing
     * stored; "unknown" for anything else (offline, slow, 429, 5xx, an
     * unrecognised answer, no binding route stored), which changes nothing.
     */
    static String bindingStatus(Context context) {
        final long gen = generation();
        JSONObject binding = NotificationCredentialStore.load(context);
        if (binding == null) return "none";
        String path = binding.optString("bindingPath");
        if (!RoraDevicePlugin.BINDING_PATH.equals(path)) return "unknown";
        String credential = binding.optString("credential");
        try {
            Response answer = get(binding.optString("apiOrigin") + path, credential, System.currentTimeMillis() + BUDGET_MS);
            if (answer.status == 200) {
                JSONObject json = new JSONObject(new String(answer.body, StandardCharsets.UTF_8));
                return "active".equals(json.optString("status")) ? "active" : "unknown";
            }
            if (answer.status != 401) return "unknown";
            String code = codeOf(answer.body);
            if ("credential_expired".equals(code)) return "expired";
            if (!"credential_revoked".equals(code)) return "unknown";
            // Only while it is still the stored binding: an answer about an
            // older one leaves a newer account alone.
            if (generation() == gen && NotificationCredentialStore.clearIf(context, credential)) {
                clearAll(context);
                return "revoked";
            }
            return NotificationCredentialStore.load(context) == null ? "revoked" : "unknown";
        } catch (Exception unavailable) {
            return "unknown";
        }
    }

    /** Logout or account change: nothing of the previous account stays on screen or on disk. */
    static void clearAll(Context context) {
        synchronized (POSTING) {
            generation++;
            activeGroupKey = null;
            newestPosted.clear();
            clearedAt.clear();
            NotificationManagerCompat.from(context).cancelAll();
        }
        Identity.clearAll(context);
    }

    private static long generation() {
        synchronized (POSTING) {
            return generation;
        }
    }

    /** The conversation was read here: its notification goes, and answers already on their way stay unposted. */
    static void clearConversation(Context context, String g) {
        synchronized (POSTING) {
            clearedAt.put(g, System.currentTimeMillis());
            cancel(context, g);
        }
    }

    /** A protocol 1 registration: cached names and pictures go; shown notifications stay. */
    static void forgetIdentities(Context context) {
        synchronized (POSTING) {
            generation++;
        }
        Identity.clearAll(context);
    }

    static void setActiveConversation(String g) {
        activeGroupKey = g;
    }

    static void setForeground(boolean inFront) {
        foreground = inFront;
    }

    private static boolean onScreen(String g) {
        return foreground && g.equals(activeGroupKey);
    }

    /** False when a newer push for this conversation was already posted. */
    private static boolean claim(String g, long event) {
        synchronized (newestPosted) {
            Long newest = newestPosted.get(g);
            if (newest != null && newest > event) return false;
            newestPosted.put(g, event);
            return true;
        }
    }

    /** What Rora answered for a push already posted: update it in place, remove it, or leave it. */
    private static void settle(Context context, JSONObject binding, Map<String, String> data, Details details,
                               String messageId, long event, long startedAt, Identity known, long gen, boolean verify) {
        String g = data.get("g");
        if (details.outcome == Outcome.REVOKED) {
            // The binding was replaced (logout elsewhere, revoke-all, deletion):
            // nothing of it stays, this conversation or any other. Only while it
            // is still the stored binding: an answer for an older one leaves a
            // newer account alone.
            if (generation() == gen && NotificationCredentialStore.clearIf(context, binding.optString("credential"))) clearAll(context);
            return;
        }
        // Could not ask (offline, slow, refused for now): what is shown stays.
        if (details.outcome == Outcome.GENERIC) return;
        // Still the same account, and still the newest push for this
        // conversation: an older event's answer, even "read", is older news.
        JSONObject current = NotificationCredentialStore.load(context);
        if (current == null || !binding.optString("attachmentTag").equals(current.optString("attachmentTag"))) return;
        Long newest = newestPosted.get(g);
        if (newest != null && newest > event) return;
        if (details.outcome == Outcome.DROP || details.outcome == Outcome.READ) { cancel(context, g); return; }
        Identity identity = Identity.save(context, g, details, known, gen);
        // Read here, or opened on screen, while the answer was on its way.
        Long cleared = clearedAt.get(g);
        if ((cleared != null && cleared >= startedAt) || onScreen(g)) return;
        // Tapped or swiped away meanwhile: not brought back. A verified quiet
        // push had posted nothing yet, so it posts now, quietly.
        StatusBarNotification existing = shown(context, g);
        if (existing == null && !verify) return;
        post(context, messageId, data, Content.of(context, details, identity), false, existing == null || wasQuiet(existing), gen, startedAt);
    }

    /**
     * Posts or updates the conversation's notification. `alert` lets it sound
     * (the first message of a run); otherwise it never does. `quiet` marks a
     * notification that began without sound, so its later updates keep the
     * same silent state and group instead of moving it.
     */
    private static void post(Context context, String messageId, Map<String, String> data, Content content, boolean alert, boolean quiet, long gen, long startedAt) {
        ensureChannel(context);
        String g = data.get("g");
        PendingIntent tap = tapIntent(context, messageId, data);
        // What a lock screen that hides sensitive content shows instead.
        Notification lockVersion = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_rora)
            .setContentTitle(content.lockTitle)
            .setContentText(content.lockBody)
            .build();
        Bundle extras = new Bundle();
        extras.putString("rora.e", data.get("e"));
        extras.putString("rora.a", data.get("a"));
        extras.putString("rora.n", String.valueOf(content.count));
        extras.putBoolean("rora.quiet", quiet);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_rora)
            .setContentTitle(content.title)
            .setContentText(content.body)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPublicVersion(lockVersion)
            .setNumber(content.count)
            .setAutoCancel(true)
            .setContentIntent(tap)
            .setOnlyAlertOnce(!alert)
            .setSilent(quiet)
            .addExtras(extras);
        if (content.messaging) {
            Person.Builder sender = new Person.Builder().setName(content.title).setKey("rora:" + g);
            if (content.picture != null) sender.setIcon(IconCompat.createWithBitmap(content.picture));
            builder.setStyle(new NotificationCompat.MessagingStyle(new Person.Builder().setName("You").build())
                .addMessage(content.body, System.currentTimeMillis(), sender.build()));
        }
        if (content.picture != null) builder.setLargeIcon(content.picture);
        Notification built = builder.build();
        synchronized (POSTING) {
            // Cleared (logout, another account, revoked) since this push began,
            // or this conversation read here since.
            if (gen != generation) return;
            Long readHere = clearedAt.get(g);
            if (readHere != null && readHere >= startedAt) return;
            try {
                NotificationManagerCompat.from(context).notify(g, NOTIFICATION_ID, built);
            } catch (SecurityException notAllowed) {
                // Notifications are off for Rora: the OS has the last word.
            }
        }
    }

    private static PendingIntent tapIntent(Context context, String messageId, Map<String, String> data) {
        // One intent per conversation (the action carries its key), refreshed by
        // each push, so a tap always opens that conversation's newest event.
        Intent intent = new Intent(context, MainActivity.class)
            .setAction("com.rorasocial.push.CONVERSATION." + data.get("g"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        // The Capacitor push plugin reads a tap from google.message_id plus the
        // push's own data, exactly as for a notification Android drew itself.
        intent.putExtra("google.message_id", messageId != null ? messageId : "rora-v2-" + data.get("e"));
        for (String key : DATA_KEYS) if (data.get(key) != null) intent.putExtra(key, data.get(key));
        return PendingIntent.getActivity(context, data.get("g").hashCode(), intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL_ID) != null) return;
        // The same channel the app creates when it registers (pushReconciler.js).
        NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Rora notifications", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Messages, friend requests, Verse activity and account notices.");
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        channel.enableVibration(true);
        manager.createNotificationChannel(channel);
    }

    private static StatusBarNotification shown(Context context, String g) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return null;
        for (StatusBarNotification active : manager.getActiveNotifications()) {
            if (active.getId() == NOTIFICATION_ID && g.equals(active.getTag())) return active;
        }
        return null;
    }

    private static boolean wasQuiet(StatusBarNotification existing) {
        return existing.getNotification().extras.getBoolean("rora.quiet", false);
    }

    private static void cancel(Context context, String g) {
        NotificationManagerCompat.from(context).cancel(g, NOTIFICATION_ID);
    }

    /** The launcher icon's look: the Rora mark on a black circle. */
    private static Bitmap bundledIcon(Context context) {
        Bitmap icon = bundledIcon;
        if (icon != null) return icon;
        try {
            int size = 192;
            icon = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(icon);
            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
            paint.setColor(Color.BLACK);
            canvas.drawCircle(size / 2f, size / 2f, size / 2f, paint);
            Drawable mark = ContextCompat.getDrawable(context, R.mipmap.ic_launcher_foreground);
            if (mark != null) {
                mark.setBounds(0, 0, size, size);
                mark.draw(canvas);
            }
            bundledIcon = icon;
            return icon;
        } catch (Exception unavailable) {
            return null;
        }
    }

    // The contract's grammar (Appendix A): 1, 2-9, then 9+.
    static String genericBody(int count) {
        return "You have " + countWords(count);
    }

    private static String dmBody(int count) {
        return "sent you " + countWords(count);
    }

    private static String groupBody(int count) {
        return countWords(count);
    }

    private static String countWords(int count) {
        if (count <= 1) return "1 new message";
        if (count <= 9) return count + " new messages";
        return "9+ new messages";
    }

    private static int parseCount(String n) {
        try { return (int) Math.max(1, Math.min(Long.parseLong(n), Integer.MAX_VALUE)); } catch (Exception bad) { return 1; }
    }

    private static boolean matches(Pattern pattern, String value) {
        return value != null && pattern.matcher(value).matches();
    }

    /** What one post shows. The lock-screen version never names anyone. */
    private static final class Content {
        String title;
        String body;
        String lockTitle = "Rora";
        String lockBody;
        int count;
        boolean messaging;
        Bitmap picture;

        /** From the push alone: the conversation's last known identity, or the generic wording. */
        static Content of(Context context, Identity known, int count) {
            Content content = new Content();
            content.count = count;
            content.lockBody = genericBody(count);
            if (known == null) {
                content.title = "Rora";
                content.body = genericBody(count);
                return content;
            }
            content.title = known.title;
            content.messaging = "dm".equals(known.kind);
            content.body = content.messaging ? dmBody(count) : groupBody(count);
            // The sender's picture, or the bundled Rora icon when there is none to show. A group has none.
            if (content.messaging) content.picture = known.avatar != null ? known.avatar : bundledIcon(context);
            return content;
        }

        /** From Rora's answer: its wording, its current count. */
        static Content of(Context context, Details details, Identity identity) {
            Content content = new Content();
            content.count = details.unread;
            content.title = details.title;
            content.body = details.body;
            content.lockTitle = details.lockTitle.isEmpty() ? "Rora" : details.lockTitle;
            content.lockBody = details.lockBody.isEmpty() ? genericBody(details.unread) : details.lockBody;
            content.messaging = "dm".equals(details.kind);
            if (content.messaging) content.picture = identity.avatar != null ? identity.avatar : bundledIcon(context);
            return content;
        }
    }

    /**
     * A conversation's last known name and picture, so the next push for it can
     * be posted at once without the network. App-private and never backed up;
     * cleared with everything else on logout and account change.
     */
    private static final class Identity {
        private static final Object LOCK = new Object();
        private static final int KEPT = 64;
        final String kind;
        final String title;
        final Bitmap avatar;

        private Identity(String kind, String title, Bitmap avatar) {
            this.kind = kind;
            this.title = title;
            this.avatar = avatar;
        }

        private static File folder(Context context) {
            return new File(context.getNoBackupFilesDir(), "rora_push_identity");
        }

        static Identity load(Context context, String g) {
            synchronized (LOCK) {
                try {
                    File meta = new File(folder(context), g + ".json");
                    if (!meta.isFile()) return null;
                    JSONObject json = new JSONObject(new String(new AtomicFile(meta).readFully(), StandardCharsets.UTF_8));
                    String kind = json.optString("kind"), title = json.optString("title");
                    if (title.isEmpty() || !("dm".equals(kind) || "group".equals(kind))) return null;
                    File picture = new File(folder(context), g + ".png");
                    Bitmap avatar = "dm".equals(kind) && picture.isFile() ? BitmapFactory.decodeFile(picture.getPath()) : null;
                    return new Identity(kind, title, avatar);
                } catch (Exception unreadable) {
                    return null;
                }
            }
        }

        /** Records Rora's answer. A picture that could not arrive keeps the one already known. */
        static Identity save(Context context, String g, Details details, Identity known, long gen) {
            boolean dm = "dm".equals(details.kind);
            Bitmap avatar = !dm || details.picture == Picture.NONE ? null
                : details.picture == Picture.SHOWN ? details.avatar
                : known != null ? known.avatar : null;
            Identity identity = new Identity(dm ? "dm" : "group", details.title, avatar);
            synchronized (LOCK) {
                // Cleared since this answer was asked for: it is not kept.
                if (generation() != gen) return identity;
                try {
                    File folder = folder(context);
                    if (!folder.isDirectory() && !folder.mkdirs()) return identity;
                    JSONObject json = new JSONObject().put("kind", identity.kind).put("title", identity.title);
                    write(new File(folder, g + ".json"), json.toString().getBytes(StandardCharsets.UTF_8));
                    File picture = new File(folder, g + ".png");
                    if (avatar == null) {
                        remove(picture);
                    } else if (details.picture == Picture.SHOWN) {
                        ByteArrayOutputStream png = new ByteArrayOutputStream();
                        avatar.compress(Bitmap.CompressFormat.PNG, 100, png);
                        write(picture, png.toByteArray());
                    }
                    prune(folder);
                } catch (Exception notKept) {
                    // Posted all the same; the next push asks again.
                }
            }
            return identity;
        }

        static void clearAll(Context context) {
            synchronized (LOCK) {
                File[] files = folder(context).listFiles();
                if (files == null) return;
                for (File file : files) remove(file);
            }
        }

        private static void write(File file, byte[] bytes) throws IOException {
            AtomicFile atomic = new AtomicFile(file);
            FileOutputStream out = atomic.startWrite();
            try {
                out.write(bytes);
                atomic.finishWrite(out);
            } catch (IOException failed) {
                atomic.failWrite(out);
                throw failed;
            }
        }

        /** Keeps the most recently answered conversations only. */
        private static void prune(File folder) {
            File[] metas = folder.listFiles((dir, name) -> name.endsWith(".json"));
            if (metas == null || metas.length <= KEPT) return;
            Arrays.sort(metas, (x, y) -> Long.compare(x.lastModified(), y.lastModified()));
            for (int i = 0; i < metas.length - KEPT; i++) {
                String g = metas[i].getName().substring(0, metas[i].getName().length() - ".json".length());
                remove(metas[i]);
                remove(new File(folder, g + ".png"));
            }
        }

        private static void remove(File file) {
            // One that cannot go now is overwritten, pruned or cleared later.
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    private enum Outcome { SHOW, GENERIC, READ, DROP, REVOKED }

    // What the avatar route said: a picture, none to show (204, or a group), or no answer in time.
    private enum Picture { SHOWN, NONE, UNKNOWN }

    private static final class Details {
        Outcome outcome = Outcome.GENERIC;
        String kind = "dm";
        String title = "";
        String body = "";
        String lockTitle = "";
        String lockBody = "";
        int unread = 1;
        Picture picture = Picture.UNKNOWN;
        Bitmap avatar;

        static Details fetch(JSONObject binding, String event, long deadline) {
            Details details = new Details();
            String origin = binding.optString("apiOrigin");
            String credential = binding.optString("credential");
            try {
                Response answer = get(origin + binding.optString("detailsPath") + "?e=" + event, credential, deadline);
                if (answer.status == 404) { details.outcome = Outcome.DROP; return details; }
                if (answer.status == 401) {
                    details.outcome = "credential_revoked".equals(codeOf(answer.body)) ? Outcome.REVOKED : Outcome.GENERIC;
                    return details;
                }
                if (answer.status != 200) return details;
                JSONObject json = new JSONObject(new String(answer.body, StandardCharsets.UTF_8));
                int unread = json.optInt("unread", -1);
                if (unread == 0) { details.outcome = Outcome.READ; return details; }
                JSONObject text = json.optJSONObject("text");
                JSONObject lock = json.optJSONObject("lock");
                if (unread < 1 || text == null || lock == null) return details;
                details.kind = "group".equals(json.optString("kind")) ? "group" : "dm";
                details.title = text.optString("title");
                details.body = text.optString("body");
                details.lockTitle = lock.optString("title");
                details.lockBody = lock.optString("body");
                details.unread = unread;
                if (details.title.isEmpty() || details.body.isEmpty()) return details;
                details.outcome = Outcome.SHOW;
                if (!json.optBoolean("avatar") || "group".equals(details.kind)) {
                    details.picture = Picture.NONE;
                } else if (System.currentTimeMillis() < deadline) {
                    try {
                        Response picture = get(origin + binding.optString("avatarPath") + "?e=" + event, credential, deadline);
                        if (picture.status == 204) details.picture = Picture.NONE;
                        else if (picture.status == 200 && picture.body.length > 0) {
                            details.avatar = circle(picture.body);
                            if (details.avatar != null) details.picture = Picture.SHOWN;
                        }
                    } catch (Exception noPicture) {
                        // Shown without a new picture rather than late.
                    }
                }
                return details;
            } catch (Exception unavailable) {
                // Offline, a timeout or an unreadable answer: what is shown stays.
                return details;
            }
        }
    }

    private static final class Response {
        int status;
        byte[] body = new byte[0];
    }

    private static Response get(String url, String credential, long deadline) throws Exception {
        int remaining = (int) Math.max(1, deadline - System.currentTimeMillis());
        // The credential is the only authority sent: no WebView cookie goes
        // out, and none that comes back is kept (DisplayCookieGuard).
        DisplayCookieGuard.install();
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        try {
            connection.setConnectTimeout(remaining);
            connection.setReadTimeout(remaining);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setRequestProperty("Authorization", "Bearer " + credential);
            Response response = new Response();
            response.status = connection.getResponseCode();
            InputStream in = response.status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            if (in != null) response.body = readBounded(in, deadline);
            return response;
        } finally {
            connection.disconnect();
        }
    }

    private static byte[] readBounded(InputStream in, long deadline) throws Exception {
        try (InputStream stream = in; ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[16 * 1024];
            int read;
            while ((read = stream.read(buffer)) != -1) {
                out.write(buffer, 0, read);
                if (out.size() > AVATAR_MAX_BYTES) throw new IllegalStateException("too large");
                if (System.currentTimeMillis() > deadline) throw new IllegalStateException("over budget");
            }
            return out.toByteArray();
        }
    }

    private static String codeOf(byte[] body) {
        try { return new JSONObject(new String(body, StandardCharsets.UTF_8)).optString("code"); } catch (Exception none) { return ""; }
    }

    private static Bitmap circle(byte[] bytes) {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inSampleSize = Math.max(1, Math.min(bounds.outWidth, bounds.outHeight) / 256);
        Bitmap source = BitmapFactory.decodeByteArray(bytes, 0, bytes.length, options);
        if (source == null) return null;
        int size = Math.min(source.getWidth(), source.getHeight());
        Bitmap output = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        BitmapShader shader = new BitmapShader(source, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        android.graphics.Matrix shift = new android.graphics.Matrix();
        shift.setTranslate(-(source.getWidth() - size) / 2f, -(source.getHeight() - size) / 2f);
        shader.setLocalMatrix(shift);
        paint.setShader(shader);
        new Canvas(output).drawCircle(size / 2f, size / 2f, size / 2f, paint);
        return output;
    }
}
