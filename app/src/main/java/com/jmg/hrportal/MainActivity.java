package com.jmg.hrportal;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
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

import java.util.concurrent.Executor;

/**
 * JMG HR portal as an Android app.
 *
 *  - The portal itself is served from the APK assets (no internet needed for the interface).
 *  - Back walks inside the portal, closes an open drawer / dialog, and only leaves the app when
 *    there is nowhere left to go, and then it asks first (press twice).
 *  - The session is kept encrypted; on the next launch the fingerprint prompt appears immediately,
 *    with no button to press, and unlocks straight into the portal.
 */
public class MainActivity extends AppCompatActivity {

    private static final String START_URL = "https://appassets.androidplatform.net/assets/site/index.html";
    private static final String HOST = "appassets.androidplatform.net";
    private static final int AUTHENTICATORS =
            BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
    private static final long BACK_WINDOW_MS = 2000L;

    private WebView web;
    private SharedPreferences vault;
    private Executor executor;
    private boolean unlocked;        // the fingerprint gate is passed (or was not needed)
    private boolean injected;        // the saved session has been written into the page
    private long lastBackPress;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        vault = TokenVault.open(this);
        executor = ContextCompat.getMainExecutor(this);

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
                if (!injected && injectSavedSession()) return;   // stay hidden until the session is in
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

    private void unlockThenLoad() {
        final String saved = vault.getString(TokenVault.KEY_SESSION, null);
        int can = BiometricManager.from(this).canAuthenticate(AUTHENTICATORS);
        if (saved == null || can != BiometricManager.BIOMETRIC_SUCCESS) {
            unlocked = true;                    // first run, or no fingerprint set up on the phone
            web.loadUrl(START_URL);
            return;
        }
        BiometricPrompt prompt = new BiometricPrompt(this, executor, new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                unlocked = true;
                web.loadUrl(START_URL);          // the session is written into the page in onPageFinished
            }

            @Override
            public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                unlocked = true;                 // cancelled / locked out: fall back to the normal login screen
                web.loadUrl(START_URL);
            }
        });
        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(getString(R.string.bio_title))
                .setSubtitle(getString(R.string.bio_subtitle))
                .setAllowedAuthenticators(AUTHENTICATORS)
                .setConfirmationRequired(false)  // one touch, no extra "confirm" step
                .build();
        prompt.authenticate(info);
    }

    /** Writes the saved session into the portal's localStorage and opens the right start page. */
    private boolean injectSavedSession() {
        injected = true;
        String saved = unlocked ? vault.getString(TokenVault.KEY_SESSION, null) : null;
        if (saved == null) return false;
        String js = "(function(){try{var s=" + saved + ";"
                + "localStorage.setItem('jmg_session', JSON.stringify({token:s.token,user:s.user,exp:Date.now()+6*3600e3}));"
                + "var r=s.user&&s.user.role;location.replace(r==='HR'?'hr':r==='Manager'?'manager':'employee');}catch(e){}})()";
        web.evaluateJavascript(js, null);
        return true;
    }

    /** Reads the session the portal just created (login) or removed (logout) and keeps it in the vault. */
    private void captureSession() {
        web.evaluateJavascript("(function(){try{return localStorage.getItem('jmg_session');}catch(e){return null;}})()", value -> {
            if (value == null || "null".equals(value) || value.isEmpty()) {
                vault.edit().remove(TokenVault.KEY_SESSION).apply();
                return;
            }
            String raw = value;
            if (raw.startsWith("\"") && raw.endsWith("\"")) {           // evaluateJavascript returns a JSON string
                raw = raw.substring(1, raw.length() - 1).replace("\\\"", "\"").replace("\\\\", "\\");
            }
            if (!raw.contains("token")) return;
            if (!raw.equals(vault.getString(TokenVault.KEY_SESSION, null))) {
                vault.edit().putString(TokenVault.KEY_SESSION, raw).apply();
            }
        });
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
        super.onDestroy();
    }
}
