package com.example.myapplication;

import android.app.*;
import android.content.*;
import android.hardware.*;
import android.media.*;
import android.os.*;
import androidx.core.app.NotificationCompat;

/** Keeps focus restrictions and alarm sound independent of WebView timers. */
public class FocusService extends Service implements SensorEventListener {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private SensorManager sensors;
    private PowerManager.WakeLock wakeLock;
    private boolean faceDown;
    private long flipGraceEnd;
    private long ringUntil;
    private String ringTitle;
    private boolean verifying;
    private long playbackRequest;
    private String alarmSession = "";
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            long now = System.currentTimeMillis();
            CheerNotifications.flush(FocusService.this);
            SharedPreferences prefs = FocusRuntime.prefs(FocusService.this);
            long timerEnd = prefs.getLong("timerEnd", 0);
            if (timerEnd > 0 && now >= timerEnd) FocusRuntime.fire(FocusService.this, FocusRuntime.TIMER);
            long strictEnd = prefs.getLong("strictEnd", 0);
            String mode = prefs.getString("strictMode", "off");
            if (strictEnd > now) {
                if ("lock_phone".equals(mode)) lockScreen();
                if ("flip_phone".equals(mode) && !faceDown && now >= flipGraceEnd) {
                    prefs.edit().putLong("forcedStopAt", now).remove("timerEnd").remove("strictEnd").putString("strictMode", "off").apply();
                    FocusRuntime.cancel(FocusService.this, FocusRuntime.TIMER);
                    CheerNotifications.setFocusUntil(FocusService.this, CheerNotifications.owner(FocusService.this), 0);
                    MainActivity.dispatch("if(window.handleStrictForceStop)window.handleStrictForceStop()");
                }
            } else if (strictEnd > 0) {
                prefs.edit().remove("strictEnd").putString("strictMode", "off").apply();
                MainActivity.dispatch("if(window.handleNativeStrictEnded)window.handleNativeStrictEnded()");
            }
            if (ringUntil > 0 && now >= ringUntil) silence();
            if (!"flip_phone".equals(prefs.getString("strictMode", "off"))) releaseSensors();
            boolean active = prefs.getLong("timerEnd", 0) > now || prefs.getLong("strictEnd", 0) > now;
            if (!active) releaseSensors();
            if (!active && player == null && !verifying) { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); return; }
            showNotification();
            handler.postDelayed(this, 1000);
        }
    };
    private final BroadcastReceiver outputDisconnected = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                // Stop before Android reroutes playing media from headphones to the speaker.
                silence();
                handler.post(tick);
            }
        }
    };
    @Override public void onCreate() {
        super.onCreate();
        FocusRuntime.channels(this);
        androidx.core.content.ContextCompat.registerReceiver(this, outputDisconnected,
                new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                androidx.core.content.ContextCompat.RECEIVER_NOT_EXPORTED);
    }
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? "update" : intent.getAction();
        if ("silence".equals(action)) {
            String finishedSession = alarmSession;
            silence();
            if (!finishedSession.isEmpty()) MainActivity.dispatch(
                    "if(window.handleNativeAlarmEnded)window.handleNativeAlarmEnded(" + org.json.JSONObject.quote(finishedSession) + ")");
        }
        else if ("stop".equals(action)) {
            FocusRuntime.cancel(this, FocusRuntime.TIMER);
            FocusRuntime.prefs(this).edit().remove("timerEnd").remove("strictEnd")
                    .putString("strictMode", "off").putLong("forcedStopAt", System.currentTimeMillis()).apply();
            CheerNotifications.setFocusUntil(this, CheerNotifications.owner(this), 0);
            silence();
            MainActivity.dispatch("if(window.handleStrictForceStop)window.handleStrictForceStop()");
        }
        showNotification(); // Must run before any audio or sensor setup.
        if ("ring".equals(action)) verifyAndPlay(intent);
        if ("flip_phone".equals(FocusRuntime.prefs(this).getString("strictMode", "off"))) registerSensors();
        handler.removeCallbacks(tick);
        handler.post(tick);
        return START_STICKY;
    }
    private void verifyAndPlay(Intent intent) {
        String generation = intent.getStringExtra("generation"), session = intent.getStringExtra("session");
        boolean preview = intent.getBooleanExtra("preview", false);
        if (!FocusRuntime.playbackCurrent(this, generation, session, preview)) return;
        if (preview) { play(intent.getStringExtra("title"), false, ""); return; }
        alarmSession = session == null ? "" : session;
        long request = ++playbackRequest;
        verifying = true;
        new Thread(() -> {
            boolean allowed = FocusSyncAuthority.verify(this, session, intent.getStringExtra("syncActionId"));
            handler.post(() -> {
                if (request != playbackRequest) return;
                verifying = false;
                if (allowed && FocusRuntime.playbackCurrent(this, generation, session, false))
                    play(intent.getStringExtra("title"), intent.getBooleanExtra("loop", false), session);
                handler.removeCallbacks(tick); handler.post(tick);
            });
        }, "focus-alarm-authority").start();
    }
    private void showNotification() {
        long end = FocusRuntime.prefs(this).getLong("timerEnd", 0);
        boolean ringing = player != null;
        PendingIntent stop = PendingIntent.getService(this, ringing ? 2 : 1,
                new Intent(this, FocusService.class).setAction(ringing ? "silence" : "stop"),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder n = FocusRuntime.notification(this, FocusRuntime.ONGOING,
                ringing ? ringTitle : "Focus session running", ringing ? "Tap Stop alarm to silence" : "Timer and strict mode stay active in the background")
                .setOngoing(true).setOnlyAlertOnce(true).setAutoCancel(false)
                .setSilent(true).setSound(null).setVibrate(new long[0])
                .addAction(android.R.drawable.ic_media_pause, ringing ? "Stop alarm" : "End session", stop);
        if (!ringing && end > 0) n.setWhen(end).setUsesChronometer(true).setChronometerCountDown(true);
        if (Build.VERSION.SDK_INT >= 34) startForeground(701, n.build(), android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(701, n.build());
    }
    private void play(String title, boolean loop, String session) {
        silence();
        alarmSession = session == null ? "" : session;
        ringTitle = title == null ? "Timer complete" : title;
        try {
            player = new MediaPlayer();
            // Normal media routing and the user's media volume, including a muted stream.
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            java.io.File tone = new java.io.File(getFilesDir(), "focus-alarm.wav");
            if (tone.exists()) player.setDataSource(tone.getAbsolutePath());
            else {
                try (android.content.res.AssetFileDescriptor fallback = getResources().openRawResourceFd(R.raw.focus_completion)) {
                    player.setDataSource(fallback.getFileDescriptor(), fallback.getStartOffset(), fallback.getLength());
                }
            }
            player.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            player.setLooping(loop);
            player.setOnCompletionListener(p -> {
                silence();
                if (session != null && !session.isEmpty()) MainActivity.dispatch(
                        "if(window.handleNativeAlarmEnded)window.handleNativeAlarmEnded(" + org.json.JSONObject.quote(session) + ")");
                handler.post(tick);
            });
            player.setOnErrorListener((p, what, extra) -> { silence(); return true; });
            try { player.prepare(); }
            catch (Exception cachedToneError) {
                // A partial/invalid selected tone must not turn completion into silence.
                player.reset();
                player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                try (android.content.res.AssetFileDescriptor fallback = getResources().openRawResourceFd(R.raw.focus_completion)) {
                    player.setDataSource(fallback.getFileDescriptor(), fallback.getStartOffset(), fallback.getLength());
                }
                player.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);player.setLooping(loop);player.prepare();
            }
            player.start();
            ringUntil = System.currentTimeMillis() + (loop ? 10 * 60 * 1000 : 30000);
            FocusRuntime.post(this, ringTitle);
        } catch (Exception e) { silence(); FocusRuntime.post(this, ringTitle); }
    }
    private void silence() {
        playbackRequest++;
        verifying = false;
        if (player != null) { player.release(); player = null; }
        ringUntil = 0;
        alarmSession = "";
    }
    private void lockScreen() {
        FocusAccessibility.lockScreen();
    }
    private void registerSensors() {
        if (sensors != null) return;
        flipGraceEnd = System.currentTimeMillis() + 10000;
        sensors = getSystemService(SensorManager.class);
        Sensor sensor = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        if (sensor != null) sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL);
        wakeLock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Pomodoro:flip");
        long duration = FocusRuntime.prefs(this).getLong("strictEnd", 0) - System.currentTimeMillis();
        wakeLock.acquire(Math.max(1000, duration + 1000));
    }
    private void releaseSensors() {
        if (sensors != null) { sensors.unregisterListener(this); sensors = null; }
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
    }
    @Override public void onSensorChanged(SensorEvent event) {
        boolean down = event.values[2] < -7;
        if (faceDown == down) return;
        faceDown = down;
        if (down) lockScreen();
        else flipGraceEnd = System.currentTimeMillis() + 10000;
        MainActivity.dispatch("if(window.handleStrictFlip)window.handleStrictFlip(" + down + ")");
    }
    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    @Override public IBinder onBind(Intent intent) { return null; }
    @Override public void onDestroy() {
        unregisterReceiver(outputDisconnected);
        handler.removeCallbacksAndMessages(null); releaseSensors(); silence(); super.onDestroy();
    }
}
