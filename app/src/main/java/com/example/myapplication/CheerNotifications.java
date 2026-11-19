package com.example.myapplication;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.LinkedHashSet;

/** A separate, account-scoped channel for both foreground and FCM cheers. */
final class CheerNotifications {
    static final String CHANNEL = "friend_cheers_v1";
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("cheer_notifications", Context.MODE_PRIVATE); }
    static void channel(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Friend cheers", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Cheers and comments from your study friends");
            c.getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
    }
    static synchronized String installationId(Context c) {
        String id = prefs(c).getString("installation", "");
        if (id.isEmpty()) {
            id = java.util.UUID.randomUUID().toString();
            prefs(c).edit().putString("installation", id).commit();
        }
        return id;
    }
    static String owner(Context c) { return prefs(c).getString("owner", ""); }
    static synchronized void setOwner(Context c, String uid) {
        String next = uid == null ? "" : uid;
        if (!next.equals(owner(c))) {
            NotificationManager manager = c.getSystemService(NotificationManager.class);
            for (android.service.notification.StatusBarNotification active : manager.getActiveNotifications())
                if (active.getTag() != null && active.getTag().startsWith("cheer:")) manager.cancel(active.getTag(), active.getId());
            prefs(c).edit().remove("focusUntil").remove("pending").commit();
        }
        prefs(c).edit().putString("owner", next).commit();
    }
    static boolean accepts(String activeOwner, String messageOwner, String event) {
        return !activeOwner.isEmpty() && activeOwner.equals(messageOwner) && event != null && !event.isEmpty() && event.length() <= 300;
    }
    static boolean focusBlocks(long focusUntil, long now) { return focusUntil > now; }
    static synchronized void setFocusUntil(Context c, String uid, long until) {
        if (!owner(c).equals(uid)) return;
        long next = Math.max(0, until);
        if (prefs(c).getLong("focusUntil", 0) != next)
            prefs(c).edit().putLong("focusUntil", next).commit();
        flush(c);
    }
    private static JSONArray pending(Context c) {
        try { return new JSONArray(prefs(c).getString("pending", "[]")); }
        catch (Exception ignored) { return new JSONArray(); }
    }
    private static void hold(Context c, String uid, String event, String title, String body) {
        JSONArray queue = pending(c), kept = new JSONArray();
        // A live snapshot and FCM may carry the same cheer; retain only one.
        for (int i = Math.max(0, queue.length() - 199); i < queue.length(); i++) {
            JSONObject item = queue.optJSONObject(i);
            if (item != null && !event.equals(item.optString("event"))) kept.put(item);
        }
        try {
            kept.put(new JSONObject().put("uid", uid).put("event", event).put("title", title).put("body", body));
            prefs(c).edit().putString("pending", kept.toString()).commit();
        } catch (Exception ignored) { }
    }
    static synchronized void flush(Context c) {
        if (focusBlocks(prefs(c).getLong("focusUntil", 0), System.currentTimeMillis())) return;
        JSONArray queue = pending(c), kept = new JSONArray();
        if (queue.length() == 0) return;
        for (int i = 0; i < queue.length(); i++) {
            JSONObject item = queue.optJSONObject(i);
            if (item == null || !accepts(owner(c), item.optString("uid"), item.optString("event"))) continue;
            if (!post(c, item.optString("uid"), item.optString("event"), item.optString("title"), item.optString("body"))) kept.put(item);
        }
        prefs(c).edit().putString("pending", kept.toString()).commit();
    }
    static synchronized void show(Context c, String uid, String event, String title, String body) {
        if (!accepts(owner(c), uid, event)) return;
        if (focusBlocks(prefs(c).getLong("focusUntil", 0), System.currentTimeMillis())) {
            hold(c, uid, event, title, body);
            return;
        }
        flush(c);
        post(c, uid, event, title, body);
    }
    private static boolean post(Context c, String uid, String event, String title, String body) {
        if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) return false;
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        try {
            JSONArray values = new JSONArray(prefs(c).getString("seen:" + uid, "[]"));
            for (int i = 0; i < values.length(); i++) seen.add(values.getString(i));
        } catch (Exception ignored) { }
        if (seen.contains(event)) return true;
        channel(c);
        Intent open = new Intent(c, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("notification_target", "inbox");
        PendingIntent target = PendingIntent.getActivity(c, 6001, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder notification = new NotificationCompat.Builder(c, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(title == null ? "A friend cheered you on" : title)
                .setContentText(body).setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setContentIntent(target).setAutoCancel(true).setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH).setCategory(NotificationCompat.CATEGORY_SOCIAL);
        try {
            NotificationManagerCompat.from(c).notify("cheer:" + event, 0, notification.build());
            seen.add(event);while (seen.size() > 200) seen.remove(seen.iterator().next());
            prefs(c).edit().putString("seen:" + uid, new JSONArray(seen).toString()).apply();
            return true;
        } catch (SecurityException ignored) { }
        return false;
    }
    private CheerNotifications() { }
}
