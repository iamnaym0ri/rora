package com.rorasocial.trial;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/**
 * The display credential of notification contract v2 (§3, §4), kept for the
 * messaging service, which runs without the WebView and cannot read its
 * cookies. The credential only reads display details for this installation's
 * own events, and dies with the installation's revision (logout, account
 * switch, revoke-all); it is still a bearer, so it is stored encrypted with an
 * Android Keystore key that never leaves the device, never in WebView storage
 * or logs. clear() runs on every logout and account change.
 */
final class NotificationCredentialStore {
    private static final String PREFS = "rora_push_display";
    private static final String BLOB = "blob";
    private static final String KEY_ALIAS = "rora_push_display_v1";

    private NotificationCredentialStore() {}

    /** The stored binding: credential, expiresAt, apiOrigin, detailsPath, avatarPath, attachmentTag. */
    static synchronized JSONObject load(Context context) {
        String blob = prefs(context).getString(BLOB, null);
        if (blob == null) return null;
        try {
            byte[] packed = Base64.decode(blob, Base64.NO_WRAP);
            byte[] iv = new byte[12];
            System.arraycopy(packed, 0, iv, 0, 12);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv));
            byte[] plain = cipher.doFinal(packed, 12, packed.length - 12);
            return new JSONObject(new String(plain, StandardCharsets.UTF_8));
        } catch (Exception unreadable) {
            // A key reset or a corrupted entry: forget it; the next foreground issues a new one.
            clear(context);
            return null;
        }
    }

    static synchronized void save(Context context, JSONObject binding) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = cipher.getIV();
        byte[] sealed = cipher.doFinal(binding.toString().getBytes(StandardCharsets.UTF_8));
        byte[] packed = new byte[iv.length + sealed.length];
        System.arraycopy(iv, 0, packed, 0, iv.length);
        System.arraycopy(sealed, 0, packed, iv.length, sealed.length);
        if (!prefs(context).edit().putString(BLOB, Base64.encodeToString(packed, Base64.NO_WRAP)).commit()) {
            throw new IllegalStateException("credential not saved");
        }
    }

    /**
     * Clears the stored binding only if it still holds the given credential: a
     * refusal answered for an older binding must not remove a newer one.
     */
    static synchronized boolean clearIf(Context context, String credential) {
        JSONObject current = load(context);
        if (current == null || credential == null || !credential.equals(current.optString("credential"))) return false;
        clear(context);
        return true;
    }

    static synchronized void clear(Context context) {
        prefs(context).edit().remove(BLOB).commit();
    }

    /** Whether the Keystore round trip works on this device: the precondition for advertising notifications 2. */
    static boolean usable() {
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key());
            byte[] iv = cipher.getIV();
            byte[] sealed = cipher.doFinal(new byte[] { 1, 2, 3 });
            Cipher check = Cipher.getInstance("AES/GCM/NoPadding");
            check.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, iv));
            return check.doFinal(sealed).length == 3;
        } catch (Exception unavailable) {
            return false;
        }
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(KEY_ALIAS)) return ((KeyStore.SecretKeyEntry) store.getEntry(KEY_ALIAS, null)).getSecretKey();
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return generator.generateKey();
    }
}
