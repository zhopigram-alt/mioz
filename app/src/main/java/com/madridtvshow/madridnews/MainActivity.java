package com.madridtvshow.madridnews;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;


import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.RandomAccessFile;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private WebView web;
    private SharedPreferences prefs;
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private static final String MODEL_NAME = "Hy-MT3-1.8B-Q4_K_M.gguf";
    private static final String MODEL_URL = "https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF/resolve/main/" + MODEL_NAME;
    private static final long MODEL_MIN_BYTES = 1_300_000_000L;
    private volatile boolean cancelDownload = false;
    private volatile boolean downloading = false;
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
        Hy.stop();
        cancelDownload = true;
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

    private File modelFile() {
        File dir = getExternalFilesDir(null);
        if (dir == null) dir = getFilesDir();
        return new File(dir, MODEL_NAME);
    }

    private void progress(long done, long total) {
        emit(0, "dl", "{\"done\":" + done + ",\"total\":" + total + "}");
    }

    /** Resumable download that follows redirects by hand so the Range header survives */
    private void fetchModel() throws Exception {
        File target = modelFile();
        File part = new File(target.getPath() + ".part");
        if (target.exists() && target.length() >= MODEL_MIN_BYTES) { progress(target.length(), target.length()); return; }
        long have = part.exists() ? part.length() : 0;
        if (target.getParentFile().getUsableSpace() < 1_600_000_000L - have) throw new Exception("جای خالی گوشی کافی نیست، حدود 1.6 گیگابایت لازمه");

        String url = MODEL_URL;
        HttpURLConnection c = null;
        for (int hop = 0; hop < 6; hop++) {
            if (!url.startsWith("https://")) throw new Exception("آدرس دانلود امن نیست");
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
            int status = c.getResponseCode();
            if (status >= 300 && status < 400) {
                url = new URL(new URL(url), c.getHeaderField("Location")).toString();
                c.disconnect();
                c = null;
                continue;
            }
            break;
        }
        if (c == null) throw new Exception("تغییر مسیرهای دانلود زیاد بود");
        try {
            int status = c.getResponseCode();
            if (status == 416) { part.delete(); throw new Exception("فایل نیمه‌کاره خراب بود، دوباره دانلود رو بزن"); }
            if (status != 200 && status != 206) throw new Exception("سرور دانلود جواب نداد (" + status + ")");
            if (status == 200) have = 0;   // server ignored Range
            long total;
            String range = c.getHeaderField("Content-Range");
            if (status == 206 && range != null && range.contains("/")) total = Long.parseLong(range.substring(range.indexOf('/') + 1).trim());
            else total = c.getContentLengthLong() + have;
            if (total < MODEL_MIN_BYTES) throw new Exception("اندازه فایل دریافتی درست نیست");

            try (InputStream in = c.getInputStream(); RandomAccessFile out = new RandomAccessFile(part, "rw")) {
                out.setLength(have);
                out.seek(have);
                byte[] buf = new byte[1 << 16];
                long last = 0;
                int n;
                while ((n = in.read(buf)) > 0) {
                    if (cancelDownload) { emit(0, "dlcancel", ""); return; }
                    out.write(buf, 0, n);
                    have += n;
                    long now = System.currentTimeMillis();
                    if (now - last > 400) { progress(have, total); last = now; }
                }
            }
            if (have != total) throw new Exception("دانلود ناقص موند، دوباره بزن تا ادامه پیدا کنه");
            byte[] magic = new byte[4];
            try (RandomAccessFile r = new RandomAccessFile(part, "r")) { r.readFully(magic); }
            if (!new String(magic, StandardCharsets.US_ASCII).equals("GGUF")) { part.delete(); throw new Exception("فایل دریافتی مدل نیست، دوباره دانلود کن"); }
            if (!part.renameTo(target)) throw new Exception("ذخیره فایل مدل انجام نشد");
            progress(total, total);
        } finally {
            c.disconnect();
        }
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
        public void bars(final String color, final boolean lightBackground) {
            runOnUiThread(() -> {
                try {
                    int c = Color.parseColor(color);
                    getWindow().setStatusBarColor(c);
                    getWindow().setNavigationBarColor(c);
                    web.setBackgroundColor(c);
                    int f = web.getRootView().getSystemUiVisibility();
                    f = lightBackground ? f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    if (android.os.Build.VERSION.SDK_INT >= 26) {
                        f = lightBackground ? f | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : f & ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    }
                    web.getRootView().setSystemUiVisibility(f);
                } catch (Exception ignored) { }
            });
        }

        /** JSON: {ready, bytes, downloading, ramGb, freeGb} */
        @JavascriptInterface
        public String modelInfo() {
            File f = modelFile();
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            ((ActivityManager) getSystemService(ACTIVITY_SERVICE)).getMemoryInfo(mi);
            File part = new File(f.getPath() + ".part");
            long have = f.exists() ? f.length() : part.exists() ? part.length() : 0;
            try {
                return new JSONObject().put("ready", f.exists() && f.length() >= MODEL_MIN_BYTES)
                        .put("bytes", have).put("downloading", downloading)
                        .put("ramGb", mi.totalMem / 1e9).put("freeGb", f.getParentFile().getUsableSpace() / 1e9).toString();
            } catch (JSONException e) { return "{}"; }
        }

        @JavascriptInterface
        public void downloadModel() {
            if (downloading) return;
            downloading = true;
            cancelDownload = false;
            pool.execute(() -> {
                try { fetchModel(); }
                catch (Exception e) { emit(0, "dlerror", String.valueOf(e.getMessage())); }
                finally { downloading = false; }
            });
        }

        @JavascriptInterface
        public void cancelDownload() { cancelDownload = true; }

        @JavascriptInterface
        public void deleteModel() {
            Hy.stop();
            Hy.unload();
            modelFile().delete();
            new File(modelFile().getPath() + ".part").delete();
        }

        @JavascriptInterface
        public void stopOffline() { Hy.stop(); }

        /** Offline translation. Events: loading, chunk, done (data = result code), error */
        @JavascriptInterface
        public void offline(final int job, final String prompt) {
            currentJob = job;
            pool.execute(() -> {
                try {
                    File f = modelFile();
                    if (!f.exists() || f.length() < MODEL_MIN_BYTES) {
                        emit(job, "error", "مدل آفلاین هنوز دانلود نشده، از تنظیمات دانلودش کن");
                        return;
                    }
                    Hy.start(getApplicationInfo().nativeLibraryDir);
                    if (!Hy.isLoaded()) {
                        emit(job, "loading", "");
                        int r = Hy.load(f.getPath());
                        if (r != 0) {
                            emit(job, "error", r == 1
                                    ? "فایل مدل خراب یا ناقصه، حذفش کن و دوباره دانلود کن"
                                    : "حافظه (RAM) گوشی برای اجرای این مدل کافی نیست");
                            return;
                        }
                    }
                    int code = Hy.translate(prompt, 1024, bytes -> emit(job, "chunk", new String(bytes, StandardCharsets.UTF_8)));
                    String[] why = {"", "ترجمه این بخش نصفه موند", "", "مدل لود نشده", "این بخش برای مدل خیلی طولانیه، متن رو کوتاه‌تر کن", "قالب مدل شناخته نشد", "اجرای مدل با خطا مواجه شد"};
                    if (code == 0 || code == 2) emit(job, code == 0 ? "done" : "cancel", "");
                    else emit(job, "error", why[Math.min(code, 6)]);
                } catch (UnsatisfiedLinkError e) {
                    emit(job, "error", "موتور آفلاین روی این گوشی بارگذاری نشد: " + e.getMessage());
                } catch (Exception e) {
                    emit(job, "error", String.valueOf(e.getMessage()));
                }
            });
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
