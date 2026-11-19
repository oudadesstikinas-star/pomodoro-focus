package com.example.myapplication;

import android.content.Context;
import androidx.test.platform.app.InstrumentationRegistry;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class FocusAlarmLifecycleTest {
    @Test public void staleGenerationCannotClaimReplacementTimer() throws Exception {
        Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        String id = "test:generation";
        try {
            JSONObject alarm = new JSONObject().put("when", System.currentTimeMillis()-1000)
                    .put("session", "replacement").put("generation", "new-generation");
            FocusRuntime.prefs(c).edit().putString("alarm:"+id, alarm.toString()).commit();
            assertNull(FocusRuntime.claim(c,id,"old-generation"));
            assertNotNull(FocusRuntime.claim(c,id,"new-generation"));
            assertNull(FocusRuntime.claim(c,id,"new-generation"));
        } finally { FocusRuntime.prefs(c).edit().remove("alarm:"+id).apply(); }
    }
    @Test public void cancellationInvalidatesQueuedPlayback() {
        Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        FocusRuntime.prefs(c).edit().putString("timerPlaybackGeneration", "queued")
                .putString("timerPlaybackSession", "session").commit();
        assertTrue(FocusRuntime.playbackCurrent(c,"queued","session",false));
        FocusRuntime.cancel(c,FocusRuntime.TIMER);
        assertFalse(FocusRuntime.playbackCurrent(c,"queued","session",false));
    }
    @Test public void timerCompletionNoticeIsSilentEvenOnPlaybackFailure() {
        if (android.os.Build.VERSION.SDK_INT < 26) return;
        Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        FocusRuntime.channels(c);
        android.app.NotificationManager manager = c.getSystemService(android.app.NotificationManager.class);
        android.app.NotificationChannel channel = manager.getNotificationChannel(FocusRuntime.TIMER_COMPLETION);
        assertNotNull(channel);
        assertNull(channel.getSound());
        assertFalse(channel.shouldVibrate());
        android.app.Notification notification = FocusRuntime.notification(c, FocusRuntime.TIMER_COMPLETION,
                "Playback failed", "Open Pomodoro Focus").setSilent(true).setSound(null).setVibrate(new long[0]).build();
        assertNull(notification.sound);
        assertEquals(FocusRuntime.TIMER_COMPLETION, notification.getChannelId());
        assertEquals(0, notification.defaults & android.app.Notification.DEFAULT_SOUND);
    }
    @Test public void deadlineCannotBeClaimedEarlyOrTwice() throws Exception {
        Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        String id = "test:claim";
        try {
            JSONObject alarm = new JSONObject().put("when", System.currentTimeMillis()+60000).put("session", "test");
            FocusRuntime.prefs(c).edit().putString("alarm:"+id, alarm.toString()).commit();
            assertNull(FocusRuntime.claim(c,id));
            alarm.put("when",System.currentTimeMillis()-1000);
            FocusRuntime.prefs(c).edit().putString("alarm:"+id,alarm.toString()).commit();
            assertNotNull(FocusRuntime.claim(c,id));
            assertNull(FocusRuntime.claim(c,id));
        } finally { FocusRuntime.prefs(c).edit().remove("alarm:"+id).apply(); }
    }
    @Test public void canceledAlarmCannotRing() throws Exception {
        Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        String id="test:cancel";
        FocusRuntime.prefs(c).edit().putString("alarm:"+id,
                new JSONObject().put("when",System.currentTimeMillis()-1000).toString()).commit();
        FocusRuntime.cancel(c,id);
        assertNull(FocusRuntime.claim(c,id));
    }
    @Test public void reminderIsDurableEvenBeforeExactAccessIsGranted() throws Exception {
        Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        String id = "task:test-pending";
        try {
            long when = System.currentTimeMillis()+60000;
            FocusRuntime.schedule(c,id,"Pending task",when,"fullscreen",false,"");
            JSONObject saved = new JSONObject(FocusRuntime.prefs(c).getString("alarm:"+id,"{}"));
            assertEquals(when,saved.getLong("when"));
            assertEquals("fullscreen",saved.getString("style"));
        } finally { FocusRuntime.cancel(c,id); }
    }
    @Test public void fullScreenReminderChannelHasNoSoundOrVibration() {
        if (android.os.Build.VERSION.SDK_INT < 26) return;
        Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        FocusRuntime.channels(c);
        android.app.NotificationChannel channel = c.getSystemService(android.app.NotificationManager.class)
                .getNotificationChannel(FocusRuntime.SILENT_REMINDERS);
        assertNotNull(channel);
        assertNull(channel.getSound());
        assertFalse(channel.shouldVibrate());
    }
}
