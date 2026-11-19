package com.example.myapplication;

import android.app.*;
import android.content.*;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import org.json.*;

/** Durable, device-owned alarms; the WebView is never the wake-up mechanism. */
public final class FocusRuntime {
    static final String TIMER = "timer";
    static final String CHANNEL = "focus_alerts_v2";
    static final String ONGOING = "focus_background_v1";
    static final String SILENT_REMINDERS = "focus_silent_reminders_v1";
    static final String TIMER_COMPLETION = "focus_timer_completion_v1";
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("focus_runtime", Context.MODE_PRIVATE); }
    static boolean exactAllowed(Context c) {
        return Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager.class).canScheduleExactAlarms();
    }
    static PendingIntent alarmIntent(Context c, String id) {
        return alarmIntent(c, id, "");
    }
    static PendingIntent alarmIntent(Context c, String id, String generation) {
        Intent intent = new Intent(c, FocusAlarmReceiver.class).setAction("focus.ALARM")
                .setData(android.net.Uri.parse("focus://alarm/" + android.net.Uri.encode(id)))
                .putExtra("id", id).putExtra("generation", generation);
        return PendingIntent.getBroadcast(c, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static synchronized boolean schedule(Context c, String id, String title, long when, String style, boolean loop, String session) {
        if (when <= System.currentTimeMillis()) return false;
        try {
            String generation = java.util.UUID.randomUUID().toString();
            JSONObject record = new JSONObject().put("title", title).put("when", when)
                    .put("style", style).put("loop", loop).put("session", session).put("generation", generation)
                    .put("syncActionId", TIMER.equals(id) ? FocusSyncAuthority.action(c) : "");
            if (TIMER.equals(id)) prefs(c).edit().remove("timerPlaybackGeneration").apply();
            prefs(c).edit().putString("alarm:" + id, record.toString()).commit();
            // Keep pending reminders while Android is asking for exact-alarm access.
            if (!exactAllowed(c)) return false;
            AlarmManager manager = c.getSystemService(AlarmManager.class);
            if ("fullscreen".equals(style)) {
                PendingIntent display = PendingIntent.getActivity(c, id.hashCode(),
                        new Intent(c, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                manager.setAlarmClock(new AlarmManager.AlarmClockInfo(when, display), alarmIntent(c, id, generation));
            } else manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, alarmIntent(c, id, generation));
            return true;
        } catch (JSONException | SecurityException e) {
            return false;
        }
    }
    static synchronized void cancel(Context c, String id) {
        c.getSystemService(AlarmManager.class).cancel(alarmIntent(c, id));
        prefs(c).edit().remove("alarm:" + id).apply();
        if (TIMER.equals(id)) prefs(c).edit().remove("timerPlaybackGeneration").apply();
    }
    static synchronized JSONObject claim(Context c, String id) {
        return claim(c, id, "");
    }
    static synchronized JSONObject claim(Context c, String id, String generation) {
        String raw = prefs(c).getString("alarm:" + id, null);
        if (raw == null) return null;
        try {
            JSONObject record = new JSONObject(raw);
            if (!generation.isEmpty() && !generation.equals(record.optString("generation"))) return null;
            if (record.getLong("when") > System.currentTimeMillis()) return null;
            prefs(c).edit().remove("alarm:" + id)
                    .putString("lastAlarmSession", record.optString("session"))
                    .putLong("lastAlarmAt", System.currentTimeMillis()).commit();
            if (TIMER.equals(id)) prefs(c).edit().putString("timerPlaybackGeneration", record.optString("generation"))
                    .putString("timerPlaybackSession", record.optString("session")).commit();
            return record;
        } catch (JSONException e) { return null; }
    }
    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        NotificationChannel alert = new NotificationChannel(CHANNEL, "Alarms and task reminders", NotificationManager.IMPORTANCE_HIGH);
        alert.setDescription("Timer alarms and scheduled task reminders");
        alert.setSound(android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_NOTIFICATION),
                new android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION).build());
        alert.enableVibration(true);
        manager.createNotificationChannel(alert);
        NotificationChannel ongoing = new NotificationChannel(ONGOING, "Active focus session", NotificationManager.IMPORTANCE_LOW);
        ongoing.setSound(null, null);
        manager.createNotificationChannel(ongoing);
        NotificationChannel silent = new NotificationChannel(SILENT_REMINDERS, "Silent task reminders", NotificationManager.IMPORTANCE_HIGH);
        silent.setDescription("Task reminders on screen and in notifications, without sound or vibration");
        silent.setSound(null, null);
        silent.enableVibration(false);
        manager.createNotificationChannel(silent);
        // Android retains existing channel sounds, so completion needs its own silent channel.
        NotificationChannel completion = new NotificationChannel(TIMER_COMPLETION, "Timer completion", NotificationManager.IMPORTANCE_HIGH);
        completion.setDescription("Silent timer notice; the completion tone uses media audio and media volume");
        completion.setSound(null, null);
        completion.enableVibration(false);
        manager.createNotificationChannel(completion);
    }
    static NotificationCompat.Builder notification(Context c, String channel, String title, String body) {
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(c, channel).setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle(title).setContentText(body).setContentIntent(open).setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH);
    }
    static void fire(Context c, String id) {
        fire(c, id, "");
    }
    static void fire(Context c, String id, String generation) {
        // Retain pending task reminders if setup is still waiting for notification access.
        if (id != null && id.startsWith("task:")
                && !androidx.core.app.NotificationManagerCompat.from(c).areNotificationsEnabled()) return;
        JSONObject alarm = claim(c, id, generation == null ? "" : generation);
        if (alarm == null) return;
        if (TIMER.equals(id)) {
            prefs(c).edit().remove("timerEnd").remove("strictEnd").putString("strictMode", "off").apply();
            CheerNotifications.setFocusUntil(c, CheerNotifications.owner(c), 0);
            MainActivity.dispatch("if(window.handleNativeTimerFinished)window.handleNativeTimerFinished(" + JSONObject.quote(alarm.optString("session")) + ")");
            MainActivity.dispatch("if(window.handleNativeStrictEnded)window.handleNativeStrictEnded()");
        }
        String title = alarm.optString("title", "Timer complete");
        if (id != null && id.startsWith("task:")) {
            String style = alarm.optString("style");
            postTaskReminder(c, id, title, "fullscreen".equals(style) || "alarm".equals(style));
            return; // Task reminders must never enter the audible timer-alarm service.
        }
        if ("alarm".equals(alarm.optString("style"))) {
            Intent ring = new Intent(c, FocusService.class).setAction("ring")
                    .putExtra("title", title).putExtra("loop", alarm.optBoolean("loop"))
                    .putExtra("generation", alarm.optString("generation"))
                    .putExtra("session", alarm.optString("session"))
                    .putExtra("syncActionId", alarm.optString("syncActionId"));
            try { androidx.core.content.ContextCompat.startForegroundService(c, ring); }
            catch (RuntimeException e) { post(c, title); }
        } else post(c, title);
    }
    static boolean playbackCurrent(Context c, String generation, String session, boolean preview) {
        if (generation == null || generation.isEmpty()) return false;
        SharedPreferences p = prefs(c);
        return preview ? generation.equals(p.getString("previewGeneration", ""))
                : generation.equals(p.getString("timerPlaybackGeneration", ""))
                && session != null && session.equals(p.getString("timerPlaybackSession", ""));
    }
    static void post(Context c, String title) {
        channels(c);
        try { c.getSystemService(NotificationManager.class).notify(title.hashCode(),
                notification(c, TIMER_COMPLETION, title, "Open Pomodoro Focus")
                        .setSilent(true).setSound(null).setVibrate(new long[0]).build()); }
        catch (SecurityException ignored) {}
    }
    static boolean fullScreenAllowed(Context c) {
        return Build.VERSION.SDK_INT < 34 || c.getSystemService(NotificationManager.class).canUseFullScreenIntent();
    }
    static void postTaskReminder(Context c, String id, String title, boolean fullScreen) {
        channels(c);
        int notificationId = id.hashCode();
        Intent view = new Intent(c, ReminderActivity.class)
                .setData(android.net.Uri.parse("focus://reminder/" + android.net.Uri.encode(id)))
                .putExtra("title", title).putExtra("id", id).putExtra("notificationId", notificationId);
        boolean direct = MainActivity.isAppForeground()
                || android.provider.Settings.canDrawOverlays(c);
        android.os.Bundle options = null;
        if (Build.VERSION.SDK_INT >= 35) {
            ActivityOptions activityOptions = ActivityOptions.makeBasic();
            activityOptions.setPendingIntentCreatorBackgroundActivityStartMode(ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED);
            options = activityOptions.toBundle();
        }
        PendingIntent show = PendingIntent.getActivity(c, 0, view,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE, options);
        NotificationCompat.Builder n = notification(c, fullScreen ? SILENT_REMINDERS : CHANNEL, title, "Task reminder")
                .setCategory(fullScreen ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_REMINDER)
                .setPriority(NotificationCompat.PRIORITY_MAX).setVisibility(NotificationCompat.VISIBILITY_PUBLIC);
        if (fullScreen) {
            n.setSilent(true).setSound(null).setVibrate(new long[0]);
            n.setContentIntent(show);
            if (fullScreenAllowed(c)) n.setFullScreenIntent(show, true);
        }
        try { c.getSystemService(NotificationManager.class).notify(notificationId, n.build()); }
        catch (SecurityException ignored) {}
        if (fullScreen && !MainActivity.isAppForeground()
                && android.provider.Settings.canDrawOverlays(c)
                && !c.getSystemService(KeyguardManager.class).isKeyguardLocked()
                && c.getSystemService(android.os.PowerManager.class).isInteractive()) {
            ReminderOverlay.show(c, id, title, notificationId);
            return;
        }
        if (fullScreen && direct) {
            try { c.startActivity(view.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
            catch (RuntimeException e) { MainActivity.showForegroundReminder(view); }
        }
    }
    static void restoreFutureAlarms(Context c) {
        if (!exactAllowed(c)) return;
        for (java.util.Map.Entry<String, ?> entry : prefs(c).getAll().entrySet()) {
            if (!entry.getKey().startsWith("alarm:")) continue;
            try {
                JSONObject a = new JSONObject((String) entry.getValue());
                String id = entry.getKey().substring(6);
                if (a.getLong("when") > System.currentTimeMillis()) schedule(c, id, a.getString("title"), a.getLong("when"),
                        a.getString("style"), a.optBoolean("loop"), a.optString("session"));
                else if (id.startsWith("task:") && System.currentTimeMillis()-a.getLong("when") < 10*60*1000) fire(c,id);
                else cancel(c,id);
            } catch (Exception ignored) {}
        }
    }
    private FocusRuntime() {}
}
