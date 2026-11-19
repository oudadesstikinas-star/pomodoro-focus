package com.example.myapplication;

import org.junit.Test;
import static org.junit.Assert.*;

public class CheerNotificationsTest {
    @Test public void onlyAnUnfinishedFocusTimerBlocksSocialNotifications() {
        assertTrue(CheerNotifications.focusBlocks(2000, 1000));
        assertFalse(CheerNotifications.focusBlocks(2000, 2000));
        assertFalse(CheerNotifications.focusBlocks(2000, 3000));
        assertFalse(CheerNotifications.focusBlocks(0, 1000));
    }
    @Test public void onlyTheCurrentAccountCanReceiveItsCheer() {
        assertTrue(CheerNotifications.accepts("me", "me", "comment:123"));
        assertFalse(CheerNotifications.accepts("other", "me", "comment:123"));
        assertFalse(CheerNotifications.accepts("", "me", "comment:123"));
        assertFalse(CheerNotifications.accepts("me", "me", ""));
    }
}
