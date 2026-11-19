package com.example.myapplication;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import org.json.JSONObject;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** A shared timer may sound only while the cloud still authorizes this device. */
final class FocusSyncAuthority {
    static SharedPreferences credentials(Context c) {
        return c.getSharedPreferences("focus_sync_credentials", Context.MODE_PRIVATE);
    }
    static void set(Context c, String project, String uid, String token, String client, String action, String refresh, String apiKey) {
        SharedPreferences p = credentials(c);
        SharedPreferences.Editor edit = p.edit().putString("project", project).putString("uid", uid)
                .putString("client", client).putString("action", action).putBoolean("enabled", true)
                .putString("refresh", refresh).putString("apiKey", apiKey);
        if (token != null && !token.isEmpty()) edit.putString("token", token);
        else if (!uid.equals(p.getString("uid", ""))) edit.remove("token");
        edit.commit();
    }
    static void clear(Context c) { credentials(c).edit().clear().commit(); }
    static String action(Context c) {
        SharedPreferences p = credentials(c);
        return p.getBoolean("enabled", false) ? p.getString("action", "") : "";
    }
    static boolean verify(Context c, String session, String action) {
        return verify(c, session, action, true);
    }
    private static boolean verify(Context c, String session, String action, boolean allowRefresh) {
        if (action == null || action.isEmpty()) return true; // Explicit local/offline timer.
        SharedPreferences p = credentials(c);
        String token = p.getString("token", ""), project = p.getString("project", ""), uid = p.getString("uid", "");
        if (!p.getBoolean("enabled", false) || project.isEmpty() || uid.isEmpty()) return false;
        if (token.isEmpty()) {
            if (allowRefresh && refresh(c, uid, project)) return verify(c, session, action, false);
            return locallyCurrent(c, action);
        }
        HttpURLConnection connection = null;
        try {
            URL endpoint = new URL("https://firestore.googleapis.com/v1/projects/" + Uri.encode(project)
                    + "/databases/(default)/documents/users/" + Uri.encode(uid) + "/live/session");
            connection = (HttpURLConnection) endpoint.openConnection();
            connection.setConnectTimeout(3000); connection.setReadTimeout(3000);
            connection.setInstanceFollowRedirects(false);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            int response = connection.getResponseCode();
            if (response == 401 && allowRefresh && refresh(c, uid, project)) return verify(c, session, action, false);
            if (response != 200) return locallyCurrent(c, action);
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096]; int size;
                while ((size = input.read(buffer)) != -1) {
                    bytes.write(buffer, 0, size);
                    if (bytes.size() > 256000) return false;
                }
                return permits(new JSONObject(bytes.toString("UTF-8")), session, action, p.getString("client", ""));
            }
        } catch (Exception ignored) {
            // Transport/auth availability must not mute an alarm this device
            // still owns locally. A real cloud pause/ownership change above
            // still returns false, and playback generation is checked twice.
            return locallyCurrent(c, action);
        } finally { if (connection != null) connection.disconnect(); }
    }
    static boolean permitsLocalFallback(boolean enabled, String uid, String client, String action, String currentAction) {
        return enabled && !uid.isEmpty() && !client.isEmpty() && !action.isEmpty() && action.equals(currentAction);
    }
    private static boolean locallyCurrent(Context c, String action) {
        SharedPreferences p = credentials(c);
        return permitsLocalFallback(p.getBoolean("enabled", false), p.getString("uid", ""),
                p.getString("client", ""), action, p.getString("action", ""));
    }
    private static boolean refresh(Context c, String uid, String project) {
        SharedPreferences p = credentials(c);
        String refresh = p.getString("refresh", ""), key = p.getString("apiKey", "");
        if (refresh.isEmpty() || key.isEmpty()) return false;
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL("https://securetoken.googleapis.com/v1/token?key=" + Uri.encode(key)).openConnection();
            connection.setConnectTimeout(3000); connection.setReadTimeout(3000); connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("POST"); connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            byte[] body = ("grant_type=refresh_token&refresh_token=" + java.net.URLEncoder.encode(refresh, "UTF-8")).getBytes("UTF-8");
            connection.setFixedLengthStreamingMode(body.length);
            try (java.io.OutputStream out = connection.getOutputStream()) { out.write(body); }
            if (connection.getResponseCode() != 200) return false;
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[4096]; int size;
                while ((size = input.read(buffer)) != -1) {
                    bytes.write(buffer, 0, size); if (bytes.size() > 64000) return false;
                }
                JSONObject result = new JSONObject(bytes.toString("UTF-8"));
                if (!uid.equals(result.optString("user_id")) || !project.equals(result.optString("project_id")) || result.optString("id_token").isEmpty()) return false;
                if (!p.getBoolean("enabled", false) || !uid.equals(p.getString("uid", ""))) return false;
                p.edit().putString("token", result.getString("id_token"))
                        .putString("refresh", result.optString("refresh_token", refresh)).commit();
                return true;
            }
        } catch (Exception ignored) { return false; }
        finally { if (connection != null) connection.disconnect(); }
    }
    static JSONObject map(JSONObject fields, String key) {
        JSONObject value = fields == null ? null : fields.optJSONObject(key);
        JSONObject map = value == null ? null : value.optJSONObject("mapValue");
        return map == null ? null : map.optJSONObject("fields");
    }
    static String string(JSONObject fields, String key) {
        JSONObject value = fields == null ? null : fields.optJSONObject(key);
        return value == null ? "" : value.optString("stringValue", "");
    }
    static boolean permits(JSONObject document, String session, String action, String client) {
        JSONObject state = map(document.optJSONObject("fields"), "syncState");
        if (state == null) return false;
        JSONObject active = map(state, "session");
        JSONObject completion = map(state, "completion");
        JSONObject finished = map(completion, "session");
        JSONObject goal = active == null ? null : active.optJSONObject("taskGoalPaused");
        if (permitsTaskGoal(session, action, client, string(state, "leaderId"),
                string(active, "sessionId"), string(active, "status"), string(active, "taskGoalBaseActionId"),
                goal != null && goal.optBoolean("booleanValue", false), number(active, "taskCheckpointAt"),
                number(active, "creditedSecs"), number(active, "plannedSecs"))) return true;
        return permitsState(session, action, client, string(state, "leaderId"), active != null,
                string(active, "sessionId"), string(active, "status"), string(state, "actionId"),
                string(finished, "sessionId"), string(completion, "baseActionId"), string(completion, "completedBy"));
    }
    static long number(JSONObject fields, String key) {
        JSONObject value = fields == null ? null : fields.optJSONObject(key);
        if (value == null) return 0;
        return value.has("integerValue") ? value.optLong("integerValue", 0) : (long) value.optDouble("doubleValue", 0);
    }
    static boolean permitsTaskGoal(String session, String action, String client, String leader,
                                   String activeSession, String status, String baseAction, boolean goalPaused,
                                   long checkpoint, long credited, long planned) {
        return !session.isEmpty() && !action.isEmpty() && !client.isEmpty() && client.equals(leader)
                && session.equals(activeSession) && "paused".equals(status) && goalPaused
                && action.equals(baseAction) && checkpoint > 0 && checkpoint < planned && credited == checkpoint;
    }
    static boolean permitsState(String session, String action, String client, String leader, boolean hasActive,
                                String activeSession, String status, String activeAction,
                                String completedSession, String baseAction, String completedBy) {
        if (session.isEmpty() || action.isEmpty() || client.isEmpty() || !client.equals(leader)) return false;
        if (hasActive) return session.equals(activeSession) && "running".equals(status) && action.equals(activeAction);
        return session.equals(completedSession) && action.equals(baseAction) && client.equals(completedBy);
    }
    private FocusSyncAuthority() {}
}
