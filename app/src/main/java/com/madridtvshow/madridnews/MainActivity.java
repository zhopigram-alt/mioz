package com.madridtvshow.madridnews;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.google.mlkit.common.model.DownloadConditions;
import com.google.mlkit.common.model.RemoteModelManager;
import com.google.mlkit.nl.languageid.LanguageIdentification;
import com.google.mlkit.nl.translate.TranslateLanguage;
import com.google.mlkit.nl.translate.TranslateRemoteModel;
import com.google.mlkit.nl.translate.Translation;
import com.google.mlkit.nl.translate.Translator;
import com.google.mlkit.nl.translate.TranslatorOptions;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private WebView web;
    private SharedPreferences prefs;
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private final Map<String, Translator> translators = new HashMap<>();
    private volatile int currentJob = 0;
    private String sharedText = "";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("madridnews", MODE_PRIVATE);
        readShare(getIntent());
        web = new WebView(this);
        web.setBackgroundColor(0xFF07142E);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "Android");
        // Only the bundled page may run inside this WebView
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true;
            }
        });
        setContentView(web);
        web.loadUrl("file:///android_asset/www/index.html");
    }

    private void readShare(Intent i) {
        if (i != null && Intent.ACTION_SEND.equals(i.getAction())) {
            CharSequence t = i.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (t != null) sharedText = t.toString();
        }
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        readShare(i);
        js("window.onShared && onShared()");
    }

    @Override
    protected void onResume() {
        super.onResume();
        js("window.onShared && onShared()");
    }

    @Override
    protected void onDestroy() {
        currentJob++;
        for (Translator t : translators.values()) t.close();
        pool.shutdownNow();
        super.onDestroy();
    }

    private void js(final String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    /** Sends an event to the page: onNative(jobId, type, data) */
    private void emit(int job, String type, String data) {
        js("onNative(" + job + "," + JSONObject.quote(type) + "," + JSONObject.quote(data == null ? "" : data) + ")");
    }

    private Translator translator(String from) {
        Translator t = translators.get(from);
        if (t == null) {
            t = Translation.getClient(new TranslatorOptions.Builder()
                    .setSourceLanguage(from)
                    .setTargetLanguage(TranslateLanguage.PERSIAN)
                    .build());
            translators.put(from, t);
        }
        return t;
    }

    private class Bridge {
        @JavascriptInterface
        public String load(String key) { return prefs.getString(key, ""); }

        @JavascriptInterface
        public void save(String key, String value) { prefs.edit().putString(key, value).apply(); }

        @JavascriptInterface
        public String takeShared() {
            String t = sharedText;
            sharedText = "";
            return t;
        }

        @JavascriptInterface
        public String paste() {
            ClipboardManager c = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            ClipData d = c.getPrimaryClip();
            if (d == null || d.getItemCount() == 0) return "";
            CharSequence t = d.getItemAt(0).coerceToText(MainActivity.this);
            return t == null ? "" : t.toString();
        }

        @JavascriptInterface
        public void copy(String text) {
            ClipboardManager c = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            c.setPrimaryClip(ClipData.newPlainText("Madridnews", text));
        }

        @JavascriptInterface
        public void share(String text) {
            Intent i = new Intent(Intent.ACTION_SEND);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TEXT, text);
            startActivity(Intent.createChooser(i, "ارسال"));
        }

        @JavascriptInterface
        public void cancel() { currentJob++; }

        /** Streaming request to an OpenAI-compatible chat completions endpoint */
        @JavascriptInterface
        public void online(final int job, final String url, final String key, final String body) {
            currentJob = job;
            pool.execute(() -> {
                HttpURLConnection c = null;
                try {
                    if (!url.startsWith("https://")) throw new Exception("آدرس سرویس باید با https شروع بشه");
                    c = (HttpURLConnection) new URL(url).openConnection();
                    c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(60000);
                    c.setRequestMethod("POST");
                    c.setDoOutput(true);
                    c.setRequestProperty("Content-Type", "application/json");
                    c.setRequestProperty("Authorization", "Bearer " + key);
                    try (OutputStream o = c.getOutputStream()) {
                        o.write(body.getBytes(StandardCharsets.UTF_8));
                    }
                    int status = c.getResponseCode();
                    if (status != 200) {
                        emit(job, "error", "خطای سرویس " + status + "\n" + readAll(c.getErrorStream()));
                        return;
                    }
                    boolean finished = false;
                    try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), StandardCharsets.UTF_8))) {
                        String line;
                        while (job == currentJob && (line = r.readLine()) != null) {
                            if (!line.startsWith("data:")) continue;
                            String data = line.substring(5).trim();
                            if (data.equals("[DONE]")) { finished = true; break; }
                            JSONArray choices = new JSONObject(data).optJSONArray("choices");
                            if (choices == null || choices.length() == 0) continue;
                            JSONObject choice = choices.getJSONObject(0);
                            JSONObject delta = choice.optJSONObject("delta");
                            if (delta != null && !delta.isNull("content")) emit(job, "chunk", delta.getString("content"));
                            String reason = choice.isNull("finish_reason") ? "" : choice.optString("finish_reason");
                            if (reason.equals("stop")) finished = true;
                            else if (!reason.isEmpty()) {
                                emit(job, "error", "ترجمه ناقص موند: " + reason);
                                return;
                            }
                        }
                    }
                    if (job != currentJob) return;
                    if (finished) emit(job, "done", "");
                    else emit(job, "error", "ارتباط قطع شد و ترجمه ناقص موند");
                } catch (JSONException e) {
                    emit(job, "error", "پاسخ سرویس قابل خوندن نبود");
                } catch (Exception e) {
                    emit(job, "error", String.valueOf(e.getMessage()));
                } finally {
                    if (c != null) c.disconnect();
                }
            });
        }

        @JavascriptInterface
        public void detect(final int job, final String text) {
            LanguageIdentification.getClient().identifyLanguage(text)
                    .addOnSuccessListener(code -> emit(job, "lang", code))
                    .addOnFailureListener(e -> emit(job, "error", "تشخیص زبان انجام نشد"));
        }

        @JavascriptInterface
        public void download(final int job, final String from) {
            runOnUiThread(() -> translator(from)
                    .downloadModelIfNeeded(new DownloadConditions.Builder().build())
                    .addOnSuccessListener(v -> emit(job, "downloaded", from))
                    .addOnFailureListener(e -> emit(job, "error", "دانلود بسته زبان انجام نشد: " + e.getMessage())));
        }

        /** Reports which language models are already on the device */
        @JavascriptInterface
        public void models(final int job) {
            RemoteModelManager.getInstance().getDownloadedModels(TranslateRemoteModel.class)
                    .addOnSuccessListener(set -> {
                        JSONArray a = new JSONArray();
                        for (TranslateRemoteModel m : set) a.put(m.getLanguage());
                        emit(job, "models", a.toString());
                    });
        }

        /** Translates a JSON array of strings fully on-device */
        @JavascriptInterface
        public void offline(final int job, final String from, final String jsonArray) {
            runOnUiThread(() -> {
                try {
                    next(job, translator(from), new JSONArray(jsonArray), new JSONArray(), 0);
                } catch (Exception e) {
                    emit(job, "error", String.valueOf(e.getMessage()));
                }
            });
        }

        private void next(int job, Translator t, JSONArray in, JSONArray out, int i) {
            if (i >= in.length()) {
                emit(job, "offline", out.toString());
                return;
            }
            t.translate(in.optString(i))
                    .addOnSuccessListener(r -> { out.put(r); next(job, t, in, out, i + 1); })
                    .addOnFailureListener(e -> emit(job, "error", "بسته آفلاین این زبان رو از تنظیمات دانلود کن"));
        }

        private String readAll(InputStream in) {
            if (in == null) return "";
            StringBuilder b = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
                String line;
                while ((line = r.readLine()) != null && b.length() < 500) b.append(line).append('\n');
            } catch (Exception ignored) { }
            return b.length() > 500 ? b.substring(0, 500) : b.toString();
        }
    }
}
