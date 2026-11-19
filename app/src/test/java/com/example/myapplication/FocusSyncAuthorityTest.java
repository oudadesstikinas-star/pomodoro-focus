package com.example.myapplication;

import org.junit.Test;
import static org.junit.Assert.*;

public class FocusSyncAuthorityTest {
    private boolean active(String leader, String session, String status, String action) {
        return FocusSyncAuthority.permitsState("session-1", "action-1", "phone", leader, true,
                session, status, action, "", "", "");
    }
    @Test public void currentOwnerMaySoundTheRunningSession() {
        assertTrue(active("phone", "session-1", "running", "action-1"));
    }
    @Test public void pausedStoppedOrReplacedSessionCannotSound() {
        assertFalse(active("phone", "session-1", "paused", "action-1"));
        assertFalse(active("phone", "session-2", "running", "action-1"));
        assertFalse(FocusSyncAuthority.permitsState("session-1", "action-1", "phone", "phone", false,
                "", "", "", "", "", ""));
    }
    @Test public void ownershipTransferAndResumeInvalidateOldAlarm() {
        assertFalse(active("website", "session-1", "running", "action-1"));
        assertFalse(active("phone", "session-1", "running", "action-2"));
    }
    @Test public void onlyMatchingOwnerCompletionMaySound() {
        assertTrue(FocusSyncAuthority.permitsState("session-1", "action-1", "phone", "phone", false,
                "", "", "action-2", "session-1", "action-1", "phone"));
        assertFalse(FocusSyncAuthority.permitsState("session-1", "action-1", "phone", "phone", false,
                "", "", "action-2", "session-1", "action-1", "website"));
        assertFalse(FocusSyncAuthority.permitsState("session-1", "action-1", "phone", "phone", false,
                "", "", "action-2", "session-1", "action-0", "phone"));
    }
    @Test public void missingIdentityCannotAuthorizeAnAlarm() {
        assertFalse(active("", "session-1", "running", "action-1"));
        assertFalse(active("phone", "", "running", "action-1"));
        assertFalse(active("phone", "session-1", "running", ""));
    }
    @Test public void networkFailureUsesOnlyTheUnchangedLocalOwnerAction() {
        assertTrue(FocusSyncAuthority.permitsLocalFallback(true, "user", "phone", "action-1", "action-1"));
        assertFalse(FocusSyncAuthority.permitsLocalFallback(false, "user", "phone", "action-1", "action-1"));
        assertFalse(FocusSyncAuthority.permitsLocalFallback(true, "", "phone", "action-1", "action-1"));
        assertFalse(FocusSyncAuthority.permitsLocalFallback(true, "user", "phone", "action-1", "action-2"));
    }
    private boolean goal(String leader, String status, String base, boolean paused, long checkpoint, long credited) {
        return FocusSyncAuthority.permitsTaskGoal("session-1", "action-1", "phone", leader,
                "session-1", status, base, paused, checkpoint, credited, 3000);
    }
    @Test public void taskCheckpointKeepsItsScheduledOwnerAlarmAuthorized() {
        assertTrue(goal("phone", "paused", "action-1", true, 300, 300));
        assertFalse(goal("website", "paused", "action-1", true, 300, 300));
        assertFalse(goal("phone", "running", "action-1", true, 300, 300));
        assertFalse(goal("phone", "paused", "action-2", true, 300, 300));
        assertFalse(goal("phone", "paused", "action-1", false, 300, 300));
        assertFalse(goal("phone", "paused", "action-1", true, 300, 299));
        assertFalse(goal("phone", "paused", "action-1", true, 3000, 3000));
    }
}
