package com.example.myapplication;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import org.json.JSONObject;
import java.util.Map;

/** Data messages reach this service even when the WebView is not running. */
public final class CheerMessagingService extends FirebaseMessagingService {
    @Override public void onMessageReceived(RemoteMessage message) {
        Map<String, String> data = message.getData();
        if (!"cheer".equals(data.get("type"))) return;
        CheerNotifications.show(this, data.getOrDefault("ownerId", ""), data.getOrDefault("eventKey", ""),
                data.get("title"), data.getOrDefault("body", "Your friend is cheering you on"));
    }
    @Override public void onNewToken(String token) {
        CheerNotifications.prefs(this).edit().putString("pendingToken", token).apply();
        String uid = CheerNotifications.owner(this);
        if (uid.isEmpty()) return;
        try {
            JSONObject payload = new JSONObject().put("ownerId", uid)
                    .put("installationId", CheerNotifications.installationId(this)).put("token", token);
            MainActivity.dispatch("if(window.handleNativePushToken)window.handleNativePushToken(" + payload + ")");
        } catch (Exception ignored) { }
    }
}
