package com.jmg.hrportal;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.security.crypto.EncryptedSharedPreferences;
import androidx.security.crypto.MasterKey;

/**
 * Stores the portal session (token + user) encrypted, so the fingerprint screen can unlock it
 * without asking for the password again. Falls back to plain preferences if the keystore is
 * unavailable, so the app never crashes on launch.
 */
final class TokenVault {

    static final String KEY_SESSION = "session";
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
