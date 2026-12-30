package it.carfag80.vintago;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.webkit.GeolocationPermissions;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.JavascriptInterface;
import android.webkit.WebViewClient;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class MainActivity extends Activity {
    private static final int FILE_CHOOSER = 1001;
    private static final int PERMISSIONS = 1002;
    private static final int LOCATION_PERMISSION = 1003;
    private static final int CREATE_EXPORT = 1004;
    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private Intent pendingFileIntent;
    private boolean pendingGallery;
    private boolean mediaLocationRetryAttempted;
    private String pendingGeolocationOrigin;
    private GeolocationPermissions.Callback pendingGeolocationCallback;
    private String pendingExportContent;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        webView = new WebView(this);
        // Android 15/targetSdk 35 is edge-to-edge: without explicit insets
        // the WebView draws under the status bar and the clock/battery
        // overlap the Vintago header. Keep the system bars visible and pad
        // the content by the real safe-area insets on every Android version.
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFFB95C3E);
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            int left;
            int top;
            int right;
            int bottom;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets bars = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                left = bars.left;
                top = bars.top;
                right = bars.right;
                bottom = bars.bottom;
            } else {
                left = insets.getSystemWindowInsetLeft();
                top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight();
                bottom = insets.getSystemWindowInsetBottom();
            }
            view.setPadding(left, top, right, bottom);
            return insets;
        });
        setContentView(root);
        root.requestApplyInsets();
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSafeBrowsingEnabled(true);
        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // The native root already pads the WebView by the real
                // Android system-bar insets. WebView can still report
                // env(safe-area-inset-bottom), which made the fixed tab
                // bar reserve the navigation-bar height a second time
                // and left a tall blank blurred footer above it.
                view.evaluateJavascript(
                        "document.documentElement.style.setProperty("
                                + "'--vintago-safe-area-bottom','0px')",
                        null);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("vintago.local".equals(uri.getHost())) return false;
                if ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) { }
                    return true;
                }
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!"vintago.local".equals(uri.getHost())) return null;
                String path = uri.getPath();
                if (path == null || "/".equals(path)) path = "/index.html";
                String asset = "www" + path;
                try {
                    InputStream in = getAssets().open(asset);
                    String ext = MimeTypeMap.getFileExtensionFromUrl(path);
                    String mime = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                    if (mime == null) mime = path.endsWith(".js") ? "application/javascript" : "application/octet-stream";
                    return new WebResourceResponse(mime, "UTF-8", in);
                } catch (IOException e) {
                    try {
                        return new WebResourceResponse("text/html", "UTF-8", getAssets().open("www/index.html"));
                    } catch (IOException ignored) { return null; }
                }
            }
        });
        webView.addJavascriptInterface(new ExportBridge(), "VintagoAndroid");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage msg) {
                Log.d("VintagoWeb", msg.messageLevel() + " " + msg.message() + " (" + msg.sourceId() + ":" + msg.lineNumber() + ")");
                return true;
            }
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                        || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false);
                } else {
                    pendingGeolocationOrigin = origin;
                    pendingGeolocationCallback = callback;
                    new AlertDialog.Builder(MainActivity.this)
                            .setTitle("Posizione del dispositivo")
                            .setMessage("Vintago chiede la posizione precisa del dispositivo solo per impostare casa dalla posizione attuale. Non serve per leggere il luogo gi\u00e0 contenuto nelle foto.")
                            .setPositiveButton("Continua", (dialog, which) -> requestPermissions(
                                    new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION},
                                    LOCATION_PERMISSION))
                            .setNegativeButton("Annulla", (dialog, which) -> {
                                callback.invoke(origin, false, false);
                                pendingGeolocationOrigin = null;
                                pendingGeolocationCallback = null;
                            })
                            .setOnCancelListener(dialog -> {
                                callback.invoke(origin, false, false);
                                pendingGeolocationOrigin = null;
                                pendingGeolocationCallback = null;
                            })
                            .show();
                }
            }
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                boolean gallery = PickerPolicy.isGallery(params.getAcceptTypes());
                pendingGallery = gallery;
                pendingFileIntent = gallery ? galleryIntent() : archiveIntent();
                mediaLocationRetryAttempted = false;
                // Sequential on purpose: the picker must not race the Android
                // permission dialog. ACCESS_MEDIA_LOCATION has to be granted
                // before originals are opened, otherwise Android may hand
                // Vintago copies with GPS EXIF already redacted.
                requestPhotoPermissionsThenOpenPicker();
                return true;
            }
        });
        if (state == null) webView.loadUrl("https://vintago.local/");
        else webView.restoreState(state);
    }

    private Intent archiveIntent() {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        return intent;
    }

    private Intent galleryIntent() {
        Intent intent;
        if (Build.VERSION.SDK_INT >= 33) {
            // Native Android Photo Picker: photos only, multi-select. It is
            // deliberately not ACTION_OPEN_DOCUMENT, which opens Files /
            // Recent / Drive and made Gallery look like Archive.
            intent = new Intent(MediaStore.ACTION_PICK_IMAGES);
            intent.setType("image/*");
            intent.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, 100);
        } else {
            intent = new Intent(Intent.ACTION_PICK,
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
            intent.setType("image/*");
            intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        }
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return intent;
    }

    private Intent galleryFallbackIntent() {
        Intent intent = new Intent(Intent.ACTION_PICK,
                MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
        intent.setType("image/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        return intent;
    }

    private String mediaPermission() {
        return Build.VERSION.SDK_INT >= 33
                ? Manifest.permission.READ_MEDIA_IMAGES
                : Manifest.permission.READ_EXTERNAL_STORAGE;
    }

    private String mediaLocationPermission() {
        return Build.VERSION.SDK_INT >= 29
                ? Manifest.permission.ACCESS_MEDIA_LOCATION
                : null;
    }

    private Set<String> grantedPermissions() {
        Set<String> granted = new HashSet<>();
        String[] known = {
                Manifest.permission.READ_MEDIA_IMAGES,
                Manifest.permission.READ_EXTERNAL_STORAGE,
                Manifest.permission.ACCESS_MEDIA_LOCATION,
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
        };
        for (String permission : known) {
            if (checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) {
                granted.add(permission);
            }
        }
        return granted;
    }

    private void requestPhotoPermissionsThenOpenPicker() {
        List<String> wanted = new ArrayList<>();
        wanted.add(mediaPermission());
        if (mediaLocationPermission() != null) wanted.add(mediaLocationPermission());
        List<String> missing = PermissionPolicy.missing(wanted, grantedPermissions());
        Log.i("VintagoPermissions", "photo=" + grantedPermissions().contains(mediaPermission())
                + " mediaLocation=" + (mediaLocationPermission() == null
                        || grantedPermissions().contains(mediaLocationPermission()))
                + " deviceLocation=" + (grantedPermissions().contains(Manifest.permission.ACCESS_FINE_LOCATION)
                        || grantedPermissions().contains(Manifest.permission.ACCESS_COARSE_LOCATION)));
        if (missing.isEmpty()) {
            openPendingFilePicker();
            return;
        }
        new AlertDialog.Builder(this)
                .setTitle("Foto e luogo delle foto")
                .setMessage("Per ricostruire il viaggio, Vintago chiede l'accesso alle foto e alla posizione contenuta nelle foto (GPS EXIF). La posizione del dispositivo non viene chiesta per importare le foto.")
                .setPositiveButton("Continua", (dialog, which) ->
                        requestPermissions(missing.toArray(new String[0]), PERMISSIONS))
                .setNegativeButton("Annulla", (dialog, which) -> cancelPendingFilePicker())
                .setOnCancelListener(dialog -> cancelPendingFilePicker())
                .show();
    }

    private void openPendingFilePicker() {
        if (pendingFileIntent == null || fileCallback == null) return;
        Intent intent = pendingFileIntent;
        pendingFileIntent = null;
        try {
            startActivityForResult(intent, FILE_CHOOSER);
        } catch (Exception e) {
            if (pendingGallery) {
                try {
                    startActivityForResult(galleryFallbackIntent(), FILE_CHOOSER);
                    return;
                } catch (Exception ignored) { }
            }
            Log.e("VintagoPermissions", "File picker unavailable", e);
            cancelPendingFilePicker();
        }
    }

    private void cancelPendingFilePicker() {
        pendingFileIntent = null;
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = null;
    }

    // No byte copy and no app cache: the WebView receives the original
    // content Uri directly. For MediaStore items setRequireOriginal asks
    // Android for the unredacted file (EXIF GPS included) when the
    // ACCESS_MEDIA_LOCATION permission has been granted.
    private Uri readableOriginal(Uri candidate, Uri fallback) {
        if (candidate == null) return fallback;
        try (InputStream in = getContentResolver().openInputStream(candidate)) {
            if (in != null && in.read() >= 0) {
                try {
                    grantUriPermission(getPackageName(), candidate,
                            Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } catch (Exception ignored) { }
                return candidate;
            }
        } catch (Exception e) {
            Log.w("VintagoPermissions", "Original photo stream unreadable, using picker Uri", e);
        }
        return fallback;
    }

    private Uri originalUri(Uri uri) {
        if (uri == null) return uri;
        try {
            grantUriPermission(getPackageName(), uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception ignored) { }
        if (Build.VERSION.SDK_INT < 29) return uri;
        try {
            if (OriginalUriPolicy.isMediaStoreAuthority(uri.getAuthority())) {
                return readableOriginal(MediaStore.setRequireOriginal(uri), uri);
            }
            if (OriginalUriPolicy.isPhotoPickerAuthority(uri.getAuthority())) {
                // Photo Picker Uris look like .../photopicker/media/11290.
                // WebView may expose that as 11290.jpg but fail to read the
                // first bytes, so resolve the same id to the MediaStore
                // original (GPS EXIF included) before handing it over.
                String mediaId = OriginalUriPolicy.mediaIdFromPickerPath(uri.getPath());
                if (mediaId != null) {
                    Uri media = Uri.withAppendedPath(
                            MediaStore.Images.Media.EXTERNAL_CONTENT_URI, mediaId);
                    return readableOriginal(MediaStore.setRequireOriginal(media), uri);
                }
            }
            if ("com.android.providers.media.documents".equals(uri.getAuthority())) {
                String mediaId = OriginalUriPolicy.mediaIdFromDocumentId(DocumentsContract.getDocumentId(uri));
                if (mediaId != null) {
                    Uri media = Uri.withAppendedPath(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, mediaId);
                    return readableOriginal(MediaStore.setRequireOriginal(media), uri);
                }
            }
        } catch (Exception ignored) { }
        return uri;
    }

    public class ExportBridge {
        @JavascriptInterface public boolean saveTextFile(String filename, String mimeType, String content) {
            if (content == null) return false;
            pendingExportContent = content;
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(mimeType == null ? "application/octet-stream" : mimeType);
            intent.putExtra(Intent.EXTRA_TITLE,
                    filename == null || filename.trim().isEmpty() ? "vintago-export.json" : filename);
            try {
                runOnUiThread(() -> startActivityForResult(intent, CREATE_EXPORT));
                return true;
            } catch (Exception e) {
                pendingExportContent = null;
                return false;
            }
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == CREATE_EXPORT) {
            String content = pendingExportContent;
            pendingExportContent = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null || content == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt")) {
                if (out == null) throw new IOException("export stream unavailable");
                out.write(content.getBytes(StandardCharsets.UTF_8));
                Toast.makeText(this, "Copia completa salvata.", Toast.LENGTH_LONG).show();
            } catch (Exception e) {
                Log.e("VintagoExport", "Export failed", e);
                Toast.makeText(this, "Non riesco a salvare la copia completa.", Toast.LENGTH_LONG).show();
            }
            return;
        }
        if (requestCode != FILE_CHOOSER || fileCallback == null) return;
        List<Uri> result = new ArrayList<>();
        if (resultCode == RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null) {
                for (int i = 0; i < clip.getItemCount(); i++) result.add(originalUri(clip.getItemAt(i).getUri()));
            } else if (data.getData() != null) {
                result.add(originalUri(data.getData()));
            }
        }
        fileCallback.onReceiveValue(result.isEmpty() ? null : result.toArray(new Uri[0]));
        fileCallback = null;
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == PERMISSIONS && pendingFileIntent != null) {
            Set<String> granted = grantedPermissions();
            if (PermissionPolicy.needsMediaLocationRetry(
                    mediaPermission(), mediaLocationPermission(), granted, mediaLocationRetryAttempted)) {
                mediaLocationRetryAttempted = true;
                requestPermissions(new String[]{mediaLocationPermission()}, PERMISSIONS);
            } else {
                // Even if the user denied a permission, let them pick photos
                // and indicate places manually instead of trapping the import.
                openPendingFilePicker();
            }
            return;
        }
        if (requestCode == LOCATION_PERMISSION && pendingGeolocationCallback != null) {
            boolean granted = false;
            for (int result : grantResults) if (result == PackageManager.PERMISSION_GRANTED) granted = true;
            pendingGeolocationCallback.invoke(pendingGeolocationOrigin, granted, false);
            pendingGeolocationOrigin = null;
            pendingGeolocationCallback = null;
        }
    }

    @Override protected void onDestroy() {
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (webView != null) webView.saveState(out);
    }

    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
}
