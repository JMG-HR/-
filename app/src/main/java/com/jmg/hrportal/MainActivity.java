package com.jmg.hrportal;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * JMG HR portal as an Android app.
 *
 *  - The portal itself is served from the APK assets (no internet needed for the interface).
 *  - Back walks inside the portal, closes an open drawer / dialog, and only leaves the app when
 *    there is nowhere left to go, and then it asks first (press twice).
 *  - The phone is bound to the employee once, with a password sign-in. From then on the fingerprint
 *    prompt appears immediately on launch and the app trades that binding for a normal six-hour
 *    session. Refusing the fingerprint (or failing it) drops to the normal sign-in screen.
 */
public class MainActivity extends AppCompatActivity {

    private static final String START_URL = "https://appassets.androidplatform.net/assets/site/index.html";
    private static final String HOST = "appassets.androidplatform.net";
    private static final int AUTHENTICATORS =
            BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.BIOMETRIC_WEAK;
    private static final long BACK_WINDOW_MS = 2000L;

    private WebView web;
    private SharedPreferences vault;
    private Executor executor;
    private ExecutorService io;
    private String pendingSession;   // a session from the fingerprint exchange, written into the page once it loads
    private boolean needLogin;       // the gate was refused: clear whatever session the page still holds first
    private String cachedApiUrl;
    private long lastBackPress;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        vault = TokenVault.open(this);
        executor = ContextCompat.getMainExecutor(this);
        io = Executors.newSingleThreadExecutor();

        web = new WebView(this);
        web.setVisibility(View.INVISIBLE);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setUseWideViewPort(true);          // honour <meta name="viewport"> so the site lays out for the phone
        s.setLoadWithOverviewMode(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);

        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", new SitePathHandler(this))
                .build();

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return loader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (HOST.equals(uri.getHost())) return false;         // the portal itself
                try {                                                 // maps, mail, anything outside
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException ignored) { }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (needLogin) {                                      // the fingerprint was refused or failed
                    needLogin = false;
                    web.evaluateJavascript("(function(){try{localStorage.removeItem('jmg_session');location.replace('index.html');}catch(e){}})()", null);
                    return;
                }
                if (pendingSession != null) {                          // the fingerprint produced a fresh session
                    String session = pendingSession;
                    pendingSession = null;
                    web.evaluateJavascript(injectJs(session), null);
                    return;
                }
                web.setVisibility(View.VISIBLE);
                captureSession();
            }
        });

        web.addJavascriptInterface(new DownloadBridge(), "JMGDownload");
        web.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (url != null && url.startsWith("blob:")) {
                saveBlob(url, mimeType);
            } else if (url != null) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (ActivityNotFoundException ignored) { }
            }
        });

        registerBackHandling();
        unlockThenLoad();
    }

    /* ------------------------------------------------------------------ fingerprint */

    private boolean biometricsReady() {
        return BiometricManager.from(this).canAuthenticate(AUTHENTICATORS) == BiometricManager.BIOMETRIC_SUCCESS;
    }

    /**
     * Open with the fingerprint when this phone is already bound to an employee, and with the normal
     * sign-in screen when it is not (first run, or no finger enrolled on the phone).
     */
    private void unlockThenLoad() {
        final String bound = vault.getString(TokenVault.KEY_DEVICE, null);
        if (bound == null) {
            web.loadUrl(START_URL);                 // nothing bound yet: the portal's own sign-in screen
            return;
        }
        if (!biometricsReady()) {                   // no finger on this phone any more: password it is
            needLogin = true;
            web.loadUrl(START_URL);
            return;
        }
        BiometricPrompt prompt = new BiometricPrompt(this, executor, new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                exchange(bound);
            }

            @Override
            public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                needLogin = true;                   // cancelled / locked out: the password screen
                web.loadUrl(START_URL);
            }
        });
        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(getString(R.string.bio_title))
                .setSubtitle(getString(R.string.bio_subtitle))
                .setAllowedAuthenticators(AUTHENTICATORS)   // a finger, not the phone PIN: a PIN is not a password
                .setNegativeButtonText(getString(R.string.bio_cancel))   // required whenever the phone PIN is not allowed
                .setConfirmationRequired(false)             // one touch, no extra "confirm" step
                .build();
        prompt.authenticate(info);
    }

    /** Trades the bound device token for a normal session, off the main thread. */
    private void exchange(final String boundJson) {
        io.execute(() -> {
            String session = null;
            try {
                JSONObject b = new JSONObject(boundJson);
                JSONObject p = new JSONObject();
                p.put("deviceId", b.optString("deviceId"));
                p.put("deviceToken", b.optString("deviceToken"));
                JSONObject data = api("deviceLogin", p, null);
                if (data != null && data.optString("token", "").length() > 0) session = data.toString();
            } catch (Exception ignored) { }
            final String result = session;
            runOnUiThread(() -> {
                if (result == null) {                 // revoked, frozen, password changed, or no network
                    vault.edit().remove(TokenVault.KEY_DEVICE).apply();
                    needLogin = true;
                } else {
                    pendingSession = result;
                }
                web.loadUrl(START_URL);
            });
        });
    }

    /** Writes a session into the portal's localStorage and opens the right start page. */
    private String injectJs(String sessionJson) {
        return "(function(){try{var s=" + sessionJson + ";"
                + "localStorage.setItem('jmg_session', JSON.stringify({token:s.token,user:s.user,exp:Date.now()+6*3600e3}));"
                + "var r=s.user&&s.user.role;location.replace(r==='HR'?'hr':r==='Manager'?'manager':'employee');}catch(e){}})()";
    }

    /**
     * Reads the session the portal just created (a password sign-in) and binds this phone to that
     * employee, so the next launch can open with the fingerprint.
     */
    private void captureSession() {
        web.evaluateJavascript("(function(){try{return localStorage.getItem('jmg_session');}catch(e){return null;}})()", value -> {
            String raw = unquote(value);
            if (raw == null || !raw.contains("token")) return;
            try {
                JSONObject s = new JSONObject(raw);
                String token = s.optString("token", "");
                JSONObject user = s.optJSONObject("user");
                String userId = user == null ? "" : user.optString("id", "");
                if (token.isEmpty() || userId.isEmpty()) return;
                String bound = vault.getString(TokenVault.KEY_DEVICE, null);
                if (bound != null) {                              // already bound to this same employee
                    try { if (userId.equals(new JSONObject(bound).optString("userId"))) return; } catch (Exception ignored) { }
                }
                bindDevice(token, userId, bound);
            } catch (Exception ignored) { }
        });
    }

    private void bindDevice(final String sessionToken, final String userId, final String existing) {
        io.execute(() -> {
            try {
                JSONObject p = new JSONObject();
                String deviceId = "";
                if (existing != null) {
                    try { deviceId = new JSONObject(existing).optString("deviceId"); } catch (Exception ignored) { }
                }
                if (!deviceId.isEmpty()) p.put("deviceId", deviceId);
                p.put("label", (Build.MANUFACTURER + " " + Build.MODEL).trim());
                JSONObject data = api("deviceBind", p, sessionToken);
                if (data == null) return;
                JSONObject rec = new JSONObject();
                rec.put("deviceId", data.optString("deviceId"));
                rec.put("deviceToken", data.optString("deviceToken"));
                rec.put("userId", userId);
                vault.edit().putString(TokenVault.KEY_DEVICE, rec.toString()).apply();
            } catch (Exception ignored) { }
        });
    }

    private static String unquote(String value) {
        if (value == null || "null".equals(value)) return null;
        String raw = value;
        if (raw.startsWith("\"") && raw.endsWith("\"")) {           // evaluateJavascript returns a JSON string
            raw = raw.substring(1, raw.length() - 1).replace("\\\"", "\"").replace("\\\\", "\\");
        }
        return raw;
    }

    /* ------------------------------------------------------------------ the API */

    /** POSTs {action, payload, token} to the same Apps Script the site uses and returns its data object. */
    private JSONObject api(String action, JSONObject payload, String sessionToken) {
        HttpURLConnection c = null;
        try {
            JSONObject body = new JSONObject();
            body.put("action", action);
            body.put("payload", payload == null ? new JSONObject() : payload);
            body.put("token", sessionToken == null ? "" : sessionToken);
            c = (HttpURLConnection) new URL(apiUrl()).openConnection();
            c.setRequestMethod("POST");
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "text/plain;charset=utf-8");
            OutputStream os = c.getOutputStream();
            os.write(body.toString().getBytes(StandardCharsets.UTF_8));
            os.flush();
            os.close();
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            if (in == null) return null;
            BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
            r.close();
            JSONObject j = new JSONObject(sb.toString());
            return j.optBoolean("ok") ? j.optJSONObject("data") : null;
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** The API address is read from the site's own config.js, so there is one place to change it. */
    private String apiUrl() {
        if (cachedApiUrl != null) return cachedApiUrl;
        try (InputStream in = getAssets().open("site/js/config.js")) {
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            String text = new String(bo.toByteArray(), StandardCharsets.UTF_8);
            Matcher m = Pattern.compile("API_URL\\s*:\\s*[\"']([^\"']+)[\"']").matcher(text);
            if (m.find()) cachedApiUrl = m.group(1);
        } catch (Exception ignored) { }
        return cachedApiUrl;
    }

    /* ------------------------------------------------------------------ back button */

    private void registerBackHandling() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                // 1) close a drawer or a dialog the page has open
                web.evaluateJavascript(
                        "(function(){var b=document.getElementById('backdrop');"
                                + "if(b&&b.classList.contains('show')){b.click();return 'handled';}"
                                + "var o=document.querySelector('.overlay');"
                                + "if(o){var x=o.querySelector('.modal-h .btn-icon')||o.querySelector('.btn-icon');"
                                + "if(x){x.click();return 'handled';}}return 'none';})()",
                        result -> {
                            boolean handledInPage = result != null && result.contains("handled");
                            if (handledInPage) return;
                            // 2) walk back through the portal's own history
                            if (web.canGoBack()) { web.goBack(); return; }
                            // 3) at the first page: ask before leaving
                            long now = System.currentTimeMillis();
                            if (now - lastBackPress < BACK_WINDOW_MS) { finish(); return; }
                            lastBackPress = now;
                            Toast.makeText(MainActivity.this, R.string.press_back_again, Toast.LENGTH_SHORT).show();
                        });
            }
        });
    }

    /* ------------------------------------------------------------------ downloads */

    private void saveBlob(String blobUrl, String mime) {
        String js = "(function(){fetch('" + blobUrl + "').then(function(r){return r.blob();}).then(function(b){"
                + "var f=new FileReader();f.onloadend=function(){"
                + "JMGDownload.save((b.name||'jmg-export'),'" + mime + "',f.result.split(',')[1]);};"
                + "f.readAsDataURL(b);});})()";
        web.evaluateJavascript(js, null);
    }

    private class DownloadBridge {
        @JavascriptInterface
        public void save(String name, String mime, String base64) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, R.string.download_blob, Toast.LENGTH_LONG).show());
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        if (io != null) { io.shutdownNow(); io = null; }
        super.onDestroy();
    }
}
