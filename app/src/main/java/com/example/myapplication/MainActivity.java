package com.example.myapplication;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.CancellationSignal;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.NoCredentialException;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewAssetLoader;

import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import org.json.JSONObject;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;

public class MainActivity extends AppCompatActivity {
    private static java.lang.ref.WeakReference<MainActivity> active = new java.lang.ref.WeakReference<>(null);
    static void dispatch(String script) {
        MainActivity activity = active.get();
        if (activity != null && activity.webView != null) activity.runOnUiThread(() ->
                activity.webView.evaluateJavascript(script, null));
    }
    private static final String CHANNEL_ID = "pomodoro_focus";
    private static final String TAG = "PomodoroFocus";
    private String googleServerClientId;
    private WebView webView;
    private CredentialManager credentialManager;
    private GoogleSignInClient legacyGoogleSignInClient;
    private boolean googleCredentialRequestInFlight;
    private boolean pendingInteractiveGoogleSignIn;
    private android.webkit.ValueCallback<android.net.Uri[]> fileSelection;
    private final ActivityResultLauncher<Intent> imagePicker = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(), result -> {
                if (fileSelection == null) return;
                android.net.Uri uri = result.getResultCode() == RESULT_OK && result.getData() != null
                        ? result.getData().getData() : null;
                fileSelection.onReceiveValue(uri == null ? null : new android.net.Uri[]{uri});
                fileSelection = null;
            });
    private boolean backNavigationPending;
    private boolean returningFromRestrictedSettings;
    private boolean setupInProgress;
    private int setupStep;
    private boolean setupNeedsFullScreen;
    private final ActivityResultLauncher<Intent> setupSettings = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(), result -> advancePermissionSetup());
    static boolean isAppForeground() {
        MainActivity a = active.get();
        return a != null && a.hasWindowFocus() && !a.isFinishing();
    }
    static void showForegroundReminder(Intent intent) {
        MainActivity a = active.get();
        if (a != null && a.hasWindowFocus() && !a.isFinishing()) a.runOnUiThread(() -> a.startActivity(intent));
    }
    private final ActivityResultLauncher<Intent> legacyGoogleSignIn =
            registerForActivityResult(
                    new ActivityResultContracts.StartActivityForResult(),
                    this::handleLegacyGoogleSignInResult);
    private final ActivityResultLauncher<String> notificationPermission =
            registerForActivityResult(new ActivityResultContracts.RequestPermission(), granted -> {
                FocusRuntime.prefs(this).edit().putBoolean("notificationAsked", true).apply();
                reportPermission(granted);
                FocusRuntime.restoreFutureAlarms(this);
                if (setupInProgress) { advancePermissionSetup(); return; }
                if (!granted) new androidx.appcompat.app.AlertDialog.Builder(this)
                        .setTitle("Notifications are not allowed")
                        .setMessage("Open Pomodoro Focus notification settings and turn on Allow notifications. Android may stop showing the permission prompt after it has been denied.")
                        .setNegativeButton("Later", null)
                        .setPositiveButton("App notification settings", (d, w) -> openNotificationSettings()).show();
            });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
        active = new java.lang.ref.WeakReference<>(this);
        FocusRuntime.channels(this);
        googleServerClientId = getString(R.string.default_web_client_id);
        createNotificationChannel();
        credentialManager = CredentialManager.create(this);
        GoogleSignInOptions signInOptions = new GoogleSignInOptions.Builder(
                GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestEmail()
                .requestIdToken(googleServerClientId)
                .build();
        legacyGoogleSignInClient = GoogleSignIn.getClient(this, signInOptions);
        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view,
                    android.webkit.ValueCallback<android.net.Uri[]> callback, FileChooserParams params) {
                if (fileSelection != null) fileSelection.onReceiveValue(null);
                fileSelection = callback;
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("image/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { imagePicker.launch(pick); }
                catch (android.content.ActivityNotFoundException e) {
                    fileSelection.onReceiveValue(null); fileSelection = null;
                    android.widget.Toast.makeText(MainActivity.this,"No image picker is available on this phone.",android.widget.Toast.LENGTH_LONG).show();
                }
                return true;
            }
        });
        // Give Firebase and browser storage a regular HTTPS origin while all
        // packaged HTML, images and audio continue to be served from the APK.
        WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        webView.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                deliverNotificationIntent();
                if (!FocusRuntime.prefs(MainActivity.this).getBoolean("permissionIntroV19", false)) {
                    FocusRuntime.prefs(MainActivity.this).edit().putBoolean("permissionIntroV19", true).apply();
                    showPermissionSetup();
                }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if ("mailto".equals(request.getUrl().getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_SENDTO, request.getUrl())); }
                    catch (android.content.ActivityNotFoundException e) {
                        android.widget.Toast.makeText(MainActivity.this, "No email app found. Write to oudadesstikinas@gmail.com", android.widget.Toast.LENGTH_LONG).show();
                    }
                    return true;
                }
                if ("appassets.androidplatform.net".equals(request.getUrl().getHost())
                        && "https".equals(request.getUrl().getScheme())) return false;
                if ("https".equals(request.getUrl().getScheme()) || "http".equals(request.getUrl().getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); }
                    catch (android.content.ActivityNotFoundException ignored) {}
                }
                return true;
            }
            @Override
            public WebResourceResponse shouldInterceptRequest(
                    WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }
        });
        webView.addJavascriptInterface(new AndroidAuthBridge(), "AndroidAuth");
        webView.addJavascriptInterface(new AndroidNotificationBridge(), "AndroidNotifications");
        webView.addJavascriptInterface(new AndroidFocusBridge(), "AndroidFocus");
        webView.addJavascriptInterface(new AndroidStrictBridge(), "AndroidStrict");
        webView.addJavascriptInterface(new AndroidReminderBridge(), "AndroidReminders");
        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { handleBackNavigation(); }
        });
        pendingNotificationInbox = "inbox".equals(getIntent().getStringExtra("notification_target"));
        webView.loadUrl("https://appassets.androidplatform.net/assets/index.html");
    }

    private boolean pendingNotificationInbox;
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);setIntent(intent);
        if ("inbox".equals(intent.getStringExtra("notification_target"))) {
            pendingNotificationInbox = true;deliverNotificationIntent();
        }
    }
    private void deliverNotificationIntent() {
        if (!pendingNotificationInbox || webView == null) return;
        webView.evaluateJavascript("(function(){if(typeof window.handleNativeOpenInbox==='function'){window.handleNativeOpenInbox();return true;}return false;})()",
                result -> { if ("true".equals(result)) pendingNotificationInbox = false; });
    }

    private void requestGoogleCredential(boolean restore) {
        if (restore) {
            restoreGoogleSessionSilently();
            return;
        }
        runOnUiThread(() -> {
            if (googleCredentialRequestInFlight) {
                if (!restore) pendingInteractiveGoogleSignIn = true;
                return;
            }

            googleCredentialRequestInFlight = true;
            GetSignInWithGoogleOption option =
                    new GetSignInWithGoogleOption.Builder(googleServerClientId).build();
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                    .addCredentialOption(option)
                    .build();

            credentialManager.getCredentialAsync(
                    this,
                    request,
                    new CancellationSignal(),
                    ContextCompat.getMainExecutor(this),
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override
                        public void onResult(GetCredentialResponse response) {
                            finishGoogleCredentialRequest(false);
                            deliverGoogleCredential(response.getCredential());
                        }

                        @Override
                        public void onError(GetCredentialException exception) {
                            String errorCode = exception instanceof GetCredentialCancellationException
                                    ? "TYPE_USER_CANCELED"
                                    : exception instanceof NoCredentialException
                                            ? "NoCredentialException"
                                            : exception.getClass().getSimpleName();
                            Log.e(TAG, (restore ? "Google sign-in restore" : "Google sign-in")
                                    + " failed: " + errorCode + ": "
                                    + exception.getMessage(), exception);
                            boolean startedPendingSignIn = finishGoogleCredentialRequest(restore);
                            if (startedPendingSignIn) return;
                            if (restore) {
                                reportNativeGoogleRestoreError(errorCode);
                            } else if (isAccountReauthenticationFailure(exception)) {
                                startLegacyGoogleSignInFallback();
                            } else {
                                reportNativeGoogleError(
                                        errorCode, exception.getMessage());
                            }
                        }
                    });
        });
    }

    private boolean isAccountReauthenticationFailure(GetCredentialException exception) {
        String message = exception.getMessage();
        return message != null
                && message.toLowerCase(Locale.ROOT).contains("account reauth failed");
    }

    private void restoreGoogleSessionSilently() {
        runOnUiThread(() -> {
            if (googleCredentialRequestInFlight) return;
            googleCredentialRequestInFlight = true;
            // Credential Manager's authorized-account request can still show a
            // chooser when multiple accounts exist. Background restore must not.
            legacyGoogleSignInClient.silentSignIn().addOnCompleteListener(this, task -> {
                if (!task.isSuccessful()) {
                    if (!finishGoogleCredentialRequest(true)) {
                        reportNativeGoogleRestoreError("silent-restore-unavailable");
                    }
                    return;
                }
                finishGoogleCredentialRequest(false);
                GoogleSignInAccount account = task.getResult();
                if (account == null || account.getIdToken() == null) {
                    reportNativeGoogleRestoreError("silent-restore-unavailable");
                    return;
                }
                if (webView != null) {
                    webView.evaluateJavascript("window.handleNativeGoogleSignIn("
                            + JSONObject.quote(account.getIdToken()) + ")", null);
                }
            });
        });
    }

    private void startLegacyGoogleSignInFallback() {
        if (legacyGoogleSignInClient == null) {
            reportNativeGoogleError("google-fallback-unavailable");
            return;
        }
        try {
            googleCredentialRequestInFlight = true;
            reportNativeGoogleProgress("Google account verification failed. Trying the alternate account picker...");
            legacyGoogleSignIn.launch(legacyGoogleSignInClient.getSignInIntent());
        } catch (RuntimeException exception) {
            finishGoogleCredentialRequest(false);
            Log.e(TAG, "Could not start the Google sign-in fallback", exception);
            reportNativeGoogleError("google-fallback-unavailable", exception.getMessage());
        }
    }

    private void handleLegacyGoogleSignInResult(
            androidx.activity.result.ActivityResult result) {
        finishGoogleCredentialRequest(false);
        // Google returns OAuth failures (including status 10) with RESULT_CANCELED.
        // Parse the returned intent before deciding that the user canceled.
        if (result.getData() == null) {
            reportNativeGoogleError(
                    "TYPE_USER_CANCELED", "Google account selection was canceled");
            return;
        }

        try {
            GoogleSignInAccount account = GoogleSignIn
                    .getSignedInAccountFromIntent(result.getData())
                    .getResult(ApiException.class);
            if (account == null || account.getIdToken() == null) {
                reportNativeGoogleError(
                        "google-id-token-missing",
                        "Google returned no ID token. Verify the Android and web OAuth clients.");
                return;
            }
            String token = JSONObject.quote(account.getIdToken());
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.handleNativeGoogleSignIn(" + token + ")", null);
            }
        } catch (ApiException exception) {
            Log.e(TAG, "Google sign-in fallback failed with status "
                    + exception.getStatusCode(), exception);
            reportNativeGoogleError(
                    "google-sign-in-status-" + exception.getStatusCode(),
                    exception.getStatusMessage());
        }
    }

    private boolean finishGoogleCredentialRequest(boolean allowPendingSignIn) {
        googleCredentialRequestInFlight = false;
        boolean startPending = allowPendingSignIn && pendingInteractiveGoogleSignIn;
        pendingInteractiveGoogleSignIn = false;
        if (startPending) requestGoogleCredential(false);
        return startPending;
    }

    private void deliverGoogleCredential(Credential credential) {
        if (!(credential instanceof CustomCredential)
                || !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(
                        credential.getType())) {
            reportNativeGoogleError("unexpected-credential-type");
            return;
        }

        GoogleIdTokenCredential googleCredential;
        try {
            googleCredential = GoogleIdTokenCredential.createFrom(credential.getData());
        } catch (RuntimeException exception) {
            Log.e(TAG, "Could not parse the Google ID credential", exception);
            reportNativeGoogleError("google-id-token-invalid", "Google returned an invalid ID credential.");
            return;
        }
        String token = JSONObject.quote(googleCredential.getIdToken());
        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.handleNativeGoogleSignIn(" + token + ")", null);
            }
        });
    }

    private void reportNativeGoogleError(String code) {
        reportNativeGoogleError(code, "");
    }

    private void reportNativeGoogleProgress(String message) {
        if (webView != null) {
            webView.evaluateJavascript("window.handleNativeGoogleProgress("
                    + JSONObject.quote(message) + ")", null);
        }
    }

    private void reportNativeGoogleError(String code, String detail) {
        String quotedCode = JSONObject.quote(code);
        String quotedDiagnostics = JSONObject.quote(
                "package=" + getPackageName()
                        + "; version=" + getAppVersionName()
                        + "; SHA-1=" + getAppSigningSha1()
                        + "; web client=" + googleServerClientId
                        + "; Android detail=" + sanitizeCredentialError(detail));
        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.handleNativeGoogleError("
                                + quotedCode + "," + quotedDiagnostics + ")", null);
            }
        });
    }

    private String sanitizeCredentialError(String detail) {
        if (detail == null || detail.trim().isEmpty()) return "unavailable";
        String safe = detail.replaceAll(
                        "(?i)[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}", "[account]")
                .replaceAll("\\s+", " ")
                .trim();
        return safe.substring(0, Math.min(safe.length(), 180));
    }

    private String getAppVersionName() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException exception) {
            Log.e(TAG, "Could not read the installed app version", exception);
            return "unknown";
        }
    }

    private String getAppSigningSha1() {
        try {
            PackageInfo packageInfo;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                packageInfo = getPackageManager().getPackageInfo(
                        getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
            } else {
                packageInfo = getPackageManager().getPackageInfo(
                        getPackageName(), PackageManager.GET_SIGNATURES);
            }
            Signature[] signatures;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    && packageInfo.signingInfo != null) {
                signatures = packageInfo.signingInfo.getApkContentsSigners();
            } else {
                signatures = packageInfo.signatures;
            }
            if (signatures == null || signatures.length == 0) return "unavailable";

            byte[] digest = MessageDigest.getInstance("SHA-1")
                    .digest(signatures[0].toByteArray());
            StringBuilder fingerprint = new StringBuilder(digest.length * 3 - 1);
            for (byte value : digest) {
                if (fingerprint.length() > 0) fingerprint.append(':');
                fingerprint.append(String.format(Locale.US, "%02X", value & 0xff));
            }
            return fingerprint.toString();
        } catch (PackageManager.NameNotFoundException | NoSuchAlgorithmException exception) {
            Log.e(TAG, "Could not read the installed app signing certificate", exception);
            return "unavailable";
        }
    }

    private void reportNativeGoogleRestoreError(String code) {
        String quotedCode = JSONObject.quote(code);
        runOnUiThread(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "window.handleNativeGoogleRestoreError("
                                + quotedCode + ")", null);
            }
        });
    }

    private void handleBackNavigation() {
        if (webView == null || backNavigationPending) return;
        String curUrl = webView.getUrl();
        if (curUrl != null && (curUrl.contains("/assets/photo-credits.html")
                || curUrl.contains("/assets/privacy.html") || curUrl.contains("/assets/terms.html"))) {
            if (webView.canGoBack()) webView.goBack();
            else webView.loadUrl("https://appassets.androidplatform.net/assets/index.html");
            return;
        }
        backNavigationPending = true;
        webView.evaluateJavascript(
                "(function(){try{return typeof window.handleAndroidBack==='function'?window.handleAndroidBack():true;}catch(e){return true;}})()",
                result -> {
                    backNavigationPending = false;
                    if (isFinishing() || isDestroyed() || !"false".equals(result)) return;
                    if (FocusRuntime.prefs(this).getLong("strictEnd", 0) > System.currentTimeMillis()
                            && "block_exit".equals(FocusRuntime.prefs(this).getString("strictMode", "off"))) return;
                    if (webView != null && webView.canGoBack()) webView.goBack();
                    else moveTaskToBack(true);
                });
    }

    private void createNotificationChannel() {
        CheerNotifications.channel(this);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "Pomodoro timer", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Focus and break session notifications");
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
    }

    private boolean notificationsAllowed() {
        return NotificationManagerCompat.from(this).areNotificationsEnabled()
                && (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(
                this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
    }

    private void reportPermission(boolean granted) {
        if (webView == null) return;
        String status = granted ? "granted" : "denied";
        webView.post(() -> webView.evaluateJavascript(
                "if(window.handleNativeNotificationPermission)window.handleNativeNotificationPermission('"
                        + status + "')", null));
    }

    private final class AndroidNotificationBridge {
        @JavascriptInterface public String cheerInstallationId() { return CheerNotifications.installationId(MainActivity.this); }
        @JavascriptInterface public void configureCheers(String uid) {
            final String owner = uid == null ? "" : uid;
            CheerNotifications.setOwner(MainActivity.this, owner);
            if (owner.isEmpty()) return;
            com.google.firebase.messaging.FirebaseMessaging.getInstance().getToken().addOnSuccessListener(token -> {
                if (!owner.equals(CheerNotifications.owner(MainActivity.this))) return;
                try {
                    JSONObject payload = new JSONObject().put("ownerId", owner)
                            .put("installationId", CheerNotifications.installationId(MainActivity.this)).put("token", token);
                    dispatch("if(window.handleNativePushToken)window.handleNativePushToken(" + payload + ")");
                } catch (Exception ignored) { }
            }).addOnFailureListener(error -> Log.w(TAG, "Could not register for friend cheers"));
        }
        @JavascriptInterface public void sendCheerNotification(String title, String body, String eventKey) {
            CheerNotifications.show(MainActivity.this, CheerNotifications.owner(MainActivity.this), eventKey, title, body);
        }
        @JavascriptInterface public void setCheerFocusState(String uid, long until) {
            CheerNotifications.setFocusUntil(MainActivity.this, uid == null ? "" : uid, until);
        }

        @JavascriptInterface
        public void requestPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !notificationsAllowed()) {
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.POST_NOTIFICATIONS)
                            != PackageManager.PERMISSION_GRANTED
                            && (!FocusRuntime.prefs(MainActivity.this).getBoolean("notificationAsked", false)
                                || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)))
                        notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS);
                    else openNotificationSettings();
                } else {
                    if (!notificationsAllowed()) openNotificationSettings();
                    reportPermission(notificationsAllowed());
                }
            });
        }

        @JavascriptInterface
        public void syncPermissionState() {
            reportPermission(notificationsAllowed());
        }

        @JavascriptInterface
        public void sendNotification(String title, String body, String targetUrl) {
            if (!notificationsAllowed()) return;
            Intent openApp = new Intent(MainActivity.this, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            if (targetUrl != null) openApp.putExtra("notification_target", targetUrl);
            PendingIntent pendingIntent = PendingIntent.getActivity(
                    MainActivity.this, 0, openApp,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            NotificationCompat.Builder notification = new NotificationCompat.Builder(
                    MainActivity.this, CHANNEL_ID)
                    .setSmallIcon(android.R.drawable.ic_dialog_info)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                    .setContentIntent(pendingIntent)
                    .setAutoCancel(true)
                    .setPriority(NotificationCompat.PRIORITY_HIGH);
            try {
                NotificationManagerCompat.from(MainActivity.this).notify(title.hashCode(), notification.build());
            } catch (SecurityException exception) {
                Log.w(TAG, "Notification permission was revoked", exception);
            }
        }
    }

    private void openNotificationSettings() {
        Intent intent;
        if (Build.VERSION.SDK_INT >= 26) intent = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName());
        else intent = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    android.net.Uri.parse("package:" + getPackageName()));
        openSettings(intent);
    }
    private void openSettings(Intent intent) {
        try { startActivity(intent); }
        catch (android.content.ActivityNotFoundException | SecurityException e) {
            Log.w(TAG, "Permission settings unavailable", e);
            try { startActivity(appInfoIntent()); }
            catch (android.content.ActivityNotFoundException | SecurityException fallback) {
                android.widget.Toast.makeText(this, "Open Settings > Apps > Pomodoro Focus to allow this permission.", android.widget.Toast.LENGTH_LONG).show();
            }
        }
    }
    private Intent appInfoIntent() {
        return new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                android.net.Uri.parse("package:" + getPackageName()));
    }
    private void openAccessibilitySettings() {
        openSettings(new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS));
        android.widget.Toast.makeText(this, "Installed apps > Pomodoro Focus > Allow", android.widget.Toast.LENGTH_LONG).show();
    }
    private void openRestrictedSettingsHelp() {
        new androidx.appcompat.app.AlertDialog.Builder(this).setTitle("Fix App was denied access")
                .setMessage("On Pomodoro Focus's App info screen, tap the three-dot menu, then Allow restricted settings and confirm with your PIN or fingerprint. Come back here, then enable Pomodoro Focus under Accessibility > Installed apps. Android requires you to do this yourself. If the option is missing, first try enabling Pomodoro Focus in Accessibility once to display the denial, then return to App info.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Open Pomodoro App info", (d, w) -> {
                    returningFromRestrictedSettings = true;
                    openSettings(appInfoIntent());
                }).show();
    }
    private void openBackgroundSettings() {
        new androidx.appcompat.app.AlertDialog.Builder(this).setTitle("Allow background focus")
                .setMessage("Allow Pomodoro Focus to run without battery optimization so strict mode and timers can continue with the screen off. In the list that opens, choose All apps, find Pomodoro Focus and select Don't optimize. On Samsung, also check App info > Battery and select Unrestricted if available.")
                .setNegativeButton("Cancel", null)
                .setNeutralButton("App info / Battery", (d, w) -> openSettings(appInfoIntent()))
                .setPositiveButton("Allow background activity", (d, w) -> {
                    if (getSystemService(android.os.PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())) openSettings(appInfoIntent());
                    else openSettings(new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
                }).show();
    }
    private void showPermissionSetup() {
        runOnUiThread(() -> {
            if (setupInProgress) return;
            new androidx.appcompat.app.AlertDialog.Builder(this)
                .setTitle("Allow reminders in the background")
                .setMessage("Android will ask for notifications, scheduled alarms and background activity. Granted permissions are skipped. Screen locking and app blocking ask for access the first time you enable them. Full-screen reminders also need Display over other apps to open immediately while you use another app.")
                .setNegativeButton("Later", null)
                .setPositiveButton("Continue", (d, w) -> {
                    setupInProgress = true; setupStep = 0; advancePermissionSetup();
                }).show();
        });
    }
    private void advancePermissionSetup() {
        if (!setupInProgress) return;
        while (setupStep < 5) {
            int step = setupStep++;
            Intent intent = null;
            if (step == 0 && !notificationsAllowed()) {
                if (Build.VERSION.SDK_INT >= 33 && (!FocusRuntime.prefs(this).getBoolean("notificationAsked", false)
                        || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))) {
                    notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS); return;
                }
                intent = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName());
            } else if (step == 1 && !FocusRuntime.exactAllowed(this) && Build.VERSION.SDK_INT >= 31) {
                intent = new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                        android.net.Uri.parse("package:" + getPackageName()));
            } else if (step == 2 && !getSystemService(android.os.PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())) {
                intent = new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            } else if (step == 3 && setupNeedsFullScreen && !FocusRuntime.fullScreenAllowed(this) && Build.VERSION.SDK_INT >= 34) {
                intent = new Intent(android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                        android.net.Uri.parse("package:" + getPackageName()));
            }
            if (step == 4 && setupNeedsFullScreen && !android.provider.Settings.canDrawOverlays(this)) {
                intent = new Intent(android.provider.Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        android.net.Uri.parse("package:" + getPackageName()));
            }
            if (intent != null) {
                try { setupSettings.launch(intent); return; }
                catch (android.content.ActivityNotFoundException | SecurityException e) {
                    Log.w(TAG, "Permission setup unavailable", e);
                }
            }
        }
        setupInProgress = false;
        FocusRuntime.restoreFutureAlarms(this);
        reportPermission(notificationsAllowed());
    }
    private void updateBackgroundService() {
        android.content.SharedPreferences prefs = FocusRuntime.prefs(this);
        if (prefs.getLong("timerEnd", 0) > System.currentTimeMillis()
                || prefs.getLong("strictEnd", 0) > System.currentTimeMillis()) {
            ContextCompat.startForegroundService(this, new Intent(this, FocusService.class).setAction("update"));
        }
    }
    @Override protected void onResume() {
        super.onResume();
        if (webView != null) webView.post(() -> {
            new AndroidStrictBridge().syncStatus();
            reportPermission(notificationsAllowed());
            deliverNotificationIntent();
            dispatch("if(window.syncNativeFocusState)window.syncNativeFocusState()");
            FocusRuntime.restoreFutureAlarms(this);
            if (returningFromRestrictedSettings) {
                returningFromRestrictedSettings = false;
                new AndroidStrictBridge().requestAccessibility();
            }
        });
    }
    @Override protected void onDestroy() {
        if (fileSelection != null) { fileSelection.onReceiveValue(null); fileSelection = null; }
        if (active.get() == this) active.clear();
        if (webView != null) { webView.destroy(); webView = null; }
        super.onDestroy();
    }
    private final class AndroidFocusBridge {
        @JavascriptInterface public boolean ready() { return notificationsAllowed() && FocusRuntime.exactAllowed(MainActivity.this); }
        @JavascriptInterface public void requestSetup() { showPermissionSetup(); }
        @JavascriptInterface public String getPermissions() {
            try {
                return new JSONObject(new AndroidStrictBridge().getStatus())
                        .put("notifications", notificationsAllowed())
                        .put("alarms", FocusRuntime.exactAllowed(MainActivity.this))
                        .put("background", getSystemService(android.os.PowerManager.class).isIgnoringBatteryOptimizations(getPackageName()))
                        .toString();
            } catch (org.json.JSONException e) { return "{}"; }
        }
        @JavascriptInterface public void openPermission(String permission) {
            runOnUiThread(() -> {
                switch (permission) {
                    case "notifications":
                        if (notificationsAllowed()) openNotificationSettings();
                        else new AndroidNotificationBridge().requestPermission();
                        break;
                    case "alarms":
                        if (Build.VERSION.SDK_INT >= 31) openSettings(new Intent(
                                android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                                android.net.Uri.parse("package:" + getPackageName())));
                        else openSettings(appInfoIntent());
                        break;
                    case "background": openBackgroundSettings(); break;
                    case "accessibility": new AndroidStrictBridge().requestAccessibility(); break;
                    case "restricted": openRestrictedSettingsHelp(); break;
                    case "appInfo": openSettings(appInfoIntent()); break;
                    default: break;
                }
            });
        }
        @JavascriptInterface public boolean schedule(String session, long when, String title, boolean loop) {
            if (!ready()) return false;
            boolean scheduled = FocusRuntime.schedule(MainActivity.this, FocusRuntime.TIMER, title, when, "alarm", loop, session);
            if (scheduled) {
                FocusRuntime.prefs(MainActivity.this).edit().putLong("timerEnd", when).remove("forcedStopAt").apply();
                runOnUiThread(MainActivity.this::updateBackgroundService);
            }
            return scheduled;
        }
        @JavascriptInterface public void cancelTimer() {
            FocusRuntime.cancel(MainActivity.this, FocusRuntime.TIMER);
            FocusRuntime.prefs(MainActivity.this).edit().remove("timerEnd").apply();
        }
        @JavascriptInterface public void finishTimer(String session) {
            try {
                JSONObject alarm = new JSONObject(FocusRuntime.prefs(MainActivity.this).getString("alarm:timer", "{}"));
                if (session != null && session.equals(alarm.optString("session"))) FocusRuntime.fire(MainActivity.this, FocusRuntime.TIMER);
            } catch (org.json.JSONException ignored) {}
        }
        @JavascriptInterface public void setSyncAuthority(String project, String uid, String token, String client, String action, String refresh, String apiKey) {
            FocusSyncAuthority.set(MainActivity.this, project, uid, token, client, action, refresh, apiKey);
        }
        @JavascriptInterface public void clearSyncAuthority() { FocusSyncAuthority.clear(MainActivity.this); }
        @JavascriptInterface public void stopAlarm() {
            FocusRuntime.prefs(MainActivity.this).edit().remove("timerPlaybackGeneration").remove("previewGeneration").apply();
            // Do not start a fresh service just to cancel an idle alarm.
            runOnUiThread(() -> startService(new Intent(MainActivity.this, FocusService.class).setAction("silence")));
        }
        @JavascriptInterface public void playPreview() {
            String generation = java.util.UUID.randomUUID().toString();
            FocusRuntime.prefs(MainActivity.this).edit().putString("previewGeneration", generation).apply();
            runOnUiThread(() -> ContextCompat.startForegroundService(MainActivity.this,
                    new Intent(MainActivity.this, FocusService.class).setAction("ring").putExtra("title", "Alarm preview")
                            .putExtra("preview", true).putExtra("generation", generation)));
        }
        @JavascriptInterface public void cacheAlarm(String base64) {
            try {
                byte[] bytes = android.util.Base64.decode(base64, android.util.Base64.DEFAULT);
                if (bytes.length < 44 || bytes.length > 4000000) return;
                java.io.File temp = new java.io.File(getFilesDir(), "focus-alarm.tmp");
                try (java.io.FileOutputStream out = new java.io.FileOutputStream(temp)) { out.write(bytes); }
                temp.renameTo(new java.io.File(getFilesDir(), "focus-alarm.wav"));
            } catch (Exception e) { Log.w(TAG, "Could not cache alarm sound", e); }
        }
        @JavascriptInterface public long forcedStopAt() { return FocusRuntime.prefs(MainActivity.this).getLong("forcedStopAt", 0); }
        @JavascriptInterface public void clearForcedStop() { FocusRuntime.prefs(MainActivity.this).edit().remove("forcedStopAt").apply(); }
    }
    private final class AndroidReminderBridge {
        @JavascriptInterface public boolean schedule(String id, String title, long when, String style) {
            boolean fullScreen = "fullscreen".equals(style) || "alarm".equals(style);
            boolean scheduled = FocusRuntime.schedule(MainActivity.this, "task:" + id, title, when,
                    fullScreen ? "fullscreen" : "notification", false, "");
            if (!new AndroidFocusBridge().ready() || (fullScreen && (!FocusRuntime.fullScreenAllowed(MainActivity.this) || !android.provider.Settings.canDrawOverlays(MainActivity.this)))) {
                runOnUiThread(() -> { setupNeedsFullScreen = fullScreen; showPermissionSetup(); });
            }
            return scheduled && notificationsAllowed();
        }
        @JavascriptInterface public void cancel(String id) { FocusRuntime.cancel(MainActivity.this, "task:" + id); }
    }
    private final class AndroidStrictBridge {
        @JavascriptInterface public String getStatus() {
            JSONObject status = new JSONObject();
            try {
                android.view.accessibility.AccessibilityManager am = getSystemService(android.view.accessibility.AccessibilityManager.class);
                String component = new android.content.ComponentName(MainActivity.this, FocusAccessibility.class).flattenToString();
                boolean enabled = false;
                for (android.accessibilityservice.AccessibilityServiceInfo info : am.getEnabledAccessibilityServiceList(
                        android.accessibilityservice.AccessibilityServiceInfo.FEEDBACK_ALL_MASK)) {
                    if (component.equals(info.getId())) enabled = true;
                }
                status.put("accessibility", enabled);
                status.put("accelerometer", getSystemService(android.hardware.SensorManager.class)
                        .getDefaultSensor(android.hardware.Sensor.TYPE_ACCELEROMETER) != null);
                status.put("active", FocusRuntime.prefs(MainActivity.this).getLong("strictEnd", 0) > System.currentTimeMillis());
            } catch (Exception e) { Log.w(TAG, "Could not read strict permissions", e); }
            return status.toString();
        }
        @JavascriptInterface public void syncStatus() { dispatch("if(window.handleStrictStatus)window.handleStrictStatus(" + JSONObject.quote(getStatus()) + ")"); }
        @JavascriptInterface public void requestAccessibility() {
            runOnUiThread(() -> new androidx.appcompat.app.AlertDialog.Builder(MainActivity.this)
                    .setTitle("Allow app blocking")
                    .setMessage("Pomodoro Focus uses the Accessibility Service for one thing: during a Strict Mode session that you start, it detects the NAME of the app that comes to the front and sends you back to the Home screen if that app is on your blocked list. In Lock Phone and Flip Phone modes it also uses Android's lock-screen action to turn the screen off.\n\nIt does NOT read your screen, text, passwords or messages. App names stay on your device and are never shared or sent anywhere.\n\nIf you agree, open Accessibility > Installed apps > Pomodoro Focus and turn it on. If Android says App was denied access, use Fix denied access below first.")
                    .setNegativeButton("Decline", null)
                    .setNeutralButton("Fix denied access", (d, w) -> openRestrictedSettingsHelp())
                    .setPositiveButton("Agree and open settings", (d, w) -> openAccessibilitySettings()).show());
        }
        @JavascriptInterface public String listApps() {
            org.json.JSONArray apps = new org.json.JSONArray();
            Intent launcher = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
            java.util.HashSet<String> seen = new java.util.HashSet<>();
            for (android.content.pm.ResolveInfo info : getPackageManager().queryIntentActivities(launcher, 0)) {
                String pkg = info.activityInfo.packageName;
                if (pkg.equals(getPackageName()) || pkg.equals("com.android.settings") || !seen.add(pkg)) continue;
                try { apps.put(new JSONObject().put("pkg", pkg).put("label", info.loadLabel(getPackageManager()).toString())); }
                catch (org.json.JSONException ignored) {}
            }
            return apps.toString();
        }
        @JavascriptInterface public void setBlockedApps(String apps) {
            try { new org.json.JSONArray(apps); FocusRuntime.prefs(MainActivity.this).edit().putString("blockedApps", apps).apply(); }
            catch (org.json.JSONException ignored) {}
        }
        @JavascriptInterface public void startStrict(String mode, long duration) {
            if (duration <= 0 || !java.util.Arrays.asList("lock_phone", "block_apps", "flip_phone", "block_exit").contains(mode)) return;
            FocusRuntime.prefs(MainActivity.this).edit().putString("strictMode", mode)
                    .putLong("strictEnd", System.currentTimeMillis() + duration).apply();
            runOnUiThread(() -> {
                updateBackgroundService();
                if ("block_exit".equals(mode)) {
                    try { startLockTask(); } catch (RuntimeException e) { Log.w(TAG, "Screen pinning unavailable", e); }
                }
            });
        }
        @JavascriptInterface public void stopStrict() {
            FocusRuntime.prefs(MainActivity.this).edit().putString("strictMode", "off").remove("strictEnd").apply();
            runOnUiThread(() -> { try { stopLockTask(); } catch (RuntimeException ignored) {} });
        }
        // Flip monitoring belongs to the foreground service, not to the web page.
        @JavascriptInterface public void startFlipWatcher() {}
        @JavascriptInterface public void stopFlipWatcher() {}
    }

    private final class AndroidAuthBridge {
        @JavascriptInterface
        public void startGoogleSignIn() {
            requestGoogleCredential(false);
        }

        @JavascriptInterface
        public void restoreGoogleSignIn() {
            requestGoogleCredential(true);
        }

        @JavascriptInterface
        public void signOutGoogle() {
            legacyGoogleSignInClient.signOut().addOnFailureListener(
                    exception -> Log.e(TAG, "Could not clear Google fallback session", exception));
            credentialManager.clearCredentialStateAsync(
                    new ClearCredentialStateRequest(),
                    new CancellationSignal(),
                    ContextCompat.getMainExecutor(MainActivity.this),
                    new CredentialManagerCallback<Void, ClearCredentialException>() {
                        @Override
                        public void onResult(Void result) {
                            Log.i(TAG, "Google credential state cleared");
                        }

                        @Override
                        public void onError(ClearCredentialException exception) {
                            Log.e(TAG, "Could not clear Google credential state", exception);
                        }
                    });
        }
    }
}
