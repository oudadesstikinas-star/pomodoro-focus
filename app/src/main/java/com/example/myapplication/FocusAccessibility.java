package com.example.myapplication;

import android.accessibilityservice.AccessibilityService;
import android.view.accessibility.AccessibilityEvent;
import org.json.JSONArray;

public class FocusAccessibility extends AccessibilityService {
    private static volatile FocusAccessibility instance;
    /** Locks the screen through the accessibility service (Android 9+). False if the service is not running. */
    static boolean lockScreen() {
        FocusAccessibility service = instance;
        return service != null && service.performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN);
    }
    @Override protected void onServiceConnected() { instance = this; }
    @Override public boolean onUnbind(android.content.Intent intent) { instance = null; return super.onUnbind(intent); }
    @Override public void onDestroy() { instance = null; super.onDestroy(); }
    @Override public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event.getPackageName() == null) return;
        android.content.SharedPreferences prefs = FocusRuntime.prefs(this);
        if (!"block_apps".equals(prefs.getString("strictMode", "off"))
                || prefs.getLong("strictEnd", 0) <= System.currentTimeMillis()) return;
        String pkg = event.getPackageName().toString();
        // Never intercept the timer or the system permission / emergency screens.
        if (pkg.equals(getPackageName()) || pkg.equals("com.android.settings")
                || pkg.equals("com.android.systemui")) return;
        try {
            JSONArray blocked = new JSONArray(prefs.getString("blockedApps", "[]"));
            for (int i = 0; i < blocked.length(); i++) {
                if (pkg.equals(blocked.getString(i))) {
                    // Accessibility services can navigate Home without relying on a
                    // background activity launch, which newer Android versions reject.
                    performGlobalAction(GLOBAL_ACTION_HOME);
                    MainActivity.dispatch("if(window.handleStrictBlockedApp)window.handleStrictBlockedApp('This app')");
                    return;
                }
            }
        } catch (org.json.JSONException ignored) {}
    }
    @Override public void onInterrupt() {}
}
