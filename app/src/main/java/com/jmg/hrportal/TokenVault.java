package com.jmg.hrportal;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;

/**
 * Stores the phone's binding to one employee encrypted, so the fingerprint screen can open the
 * portal without asking for the password. Falls back to plain preferences if the keystore is
 * unavailable, so the app never crashes on launch.
 *
 * KEY_DEVICE holds {deviceId, deviceToken, userId}. The token is only good for asking the server
 * for a session; it is not a session itself, and the server keeps only its hash.
 */
final class TokenVault {

    static final String KEY_DEVICE = "device";
    private static final String FILE = "jmg_vault";

    private TokenVault() { }

    static SharedPreferences open(Context c) {
        try {
            MasterKey key = new MasterKey.Builder(c)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build();
            return EncryptedSharedPreferences.create(
                    c, FILE, key,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM);
        } catch (Exception e) {
            return c.getSharedPreferences(FILE + "_plain", Context.MODE_PRIVATE);
        }
    }
}
