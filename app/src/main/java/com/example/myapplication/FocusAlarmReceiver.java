package com.example.myapplication;

import android.content.*;
import org.json.JSONObject;

public class FocusAlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        if ("focus.ALARM".equals(intent.getAction())) {
            FocusRuntime.fire(context, intent.getStringExtra("id"), intent.getStringExtra("generation"));
            return;
        }
        FocusRuntime.restoreFutureAlarms(context);
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction()))
            FocusRuntime.prefs(context).edit().remove("strictEnd").putString("strictMode", "off").apply();
    }
}
