package com.jmg.hrportal;

import android.content.Context;
import android.webkit.WebResourceResponse;

import androidx.annotation.NonNull;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Serves the portal from app assets over https://appassets.androidplatform.net so localStorage,
 * fetch() and the Apps Script backend behave exactly like they do on GitHub Pages.
 *
 * The portal strips ".html" from its URLs (history.replaceState in js/core.js), so a request for
 * /site/hr is served from site/hr.html.
 */
final class SitePathHandler implements WebViewAssetLoader.PathHandler {

    private static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html");
        MIME.put("css", "text/css");
        MIME.put("js", "text/javascript");
        MIME.put("json", "application/json");
        MIME.put("png", "image/png");
        MIME.put("jpg", "image/jpeg");
        MIME.put("svg", "image/svg+xml");
        MIME.put("woff2", "font/woff2");
    }

    private final Context ctx;

    SitePathHandler(Context ctx) {
        this.ctx = ctx.getApplicationContext();
    }

    @Override
    public WebResourceResponse handle(@NonNull String path) {
        String clean = path.startsWith("/") ? path.substring(1) : path;
        if (clean.isEmpty()) clean = "site/index.html";
        InputStream in = open(clean);
        if (in == null && !clean.contains(".")) in = open(clean + ".html");
        if (in == null) in = open("site/index.html");
        if (in == null) return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
        return new WebResourceResponse(mimeOf(clean), "utf-8", in);
    }

    private InputStream open(String path) {
        try {
            return ctx.getAssets().open(path);
        } catch (IOException e) {
            return null;
        }
    }

    private static String mimeOf(String path) {
        int dot = path.lastIndexOf('.');
        String ext = dot < 0 ? "html" : path.substring(dot + 1).toLowerCase();
        String m = MIME.get(ext);
        return m == null ? "application/octet-stream" : m;
    }
}
