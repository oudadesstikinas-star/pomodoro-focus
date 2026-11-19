package com.example.myapplication;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.*;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Silent alarm-style reminder, with a device-owned snooze. */
public class ReminderActivity extends Activity {
    private int snoozeMinutes = 5;
    private TextView clock, date, snooze;
    private LinearLayout layout;
    private final Runnable updateClock = new Runnable() {
        @Override public void run() {
            Date now = new Date();
            String pattern = android.text.format.DateFormat.is24HourFormat(ReminderActivity.this) ? "HH:mm" : "h:mm";
            clock.setText(new SimpleDateFormat(pattern, Locale.getDefault()).format(now));
            date.setText(new SimpleDateFormat("EEE, MMMM d", Locale.getDefault()).format(now));
            layout.postDelayed(this, 1000);
        }
    };
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (state != null) snoozeMinutes = state.getInt("snoozeMinutes", 5);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        getWindow().setStatusBarColor(Color.rgb(19,7,43));
        getWindow().setNavigationBarColor(Color.rgb(171,142,119));
        layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL); layout.setGravity(Gravity.CENTER_HORIZONTAL);
        layout.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{Color.rgb(16,4,39),Color.rgb(41,17,83),Color.rgb(144,94,89),Color.rgb(179,154,125)}));
        layout.setPadding(dp(24),dp(24),dp(24),dp(28));
        layout.setOnApplyWindowInsetsListener((v,insets) -> {
            v.setPadding(dp(24)+insets.getSystemWindowInsetLeft(),dp(24)+insets.getSystemWindowInsetTop(),
                    dp(24)+insets.getSystemWindowInsetRight(),dp(28)+insets.getSystemWindowInsetBottom());
            return insets;
        });
        space(.6f);
        clock = text("", Math.min(96, getResources().getDisplayMetrics().widthPixels/getResources().getDisplayMetrics().density*.24f));
        clock.setTypeface(Typeface.create("sans-serif-light",Typeface.NORMAL));
        clock.setIncludeFontPadding(false);
        layout.addView(clock, new LinearLayout.LayoutParams(-1,-2));
        date = text("",18); date.setPadding(0,dp(8),0,dp(12)); layout.addView(date);
        TextView heading = text("Task reminder",18); layout.addView(heading);
        TextView title = text(getIntent().getStringExtra("title"),22);
        title.setMaxLines(4);title.setPadding(dp(8),dp(14),dp(8),0);layout.addView(title);
        space(1.6f);
        TextView dismiss = text("\u00d7",46);
        dismiss.setContentDescription("Swipe to dismiss reminder");
        dismiss.setBackground(shape(0x33ffffff,dp(100),true));
        dismiss.setOnTouchListener(new View.OnTouchListener() {
            float startX, startY;
            @Override public boolean onTouch(View v, android.view.MotionEvent event) {
                switch (event.getActionMasked()) {
                    case android.view.MotionEvent.ACTION_DOWN:
                        startX=event.getRawX();startY=event.getRawY();v.setPressed(true);return true;
                    case android.view.MotionEvent.ACTION_MOVE:
                        // The control stays anchored; only the finger travels through it.
                        return true;
                    case android.view.MotionEvent.ACTION_UP:
                        v.setPressed(false);
                        if(Math.hypot(event.getRawX()-startX,event.getRawY()-startY)>=dp(48)) {dismissReminder();return true;}
                    case android.view.MotionEvent.ACTION_CANCEL:
                        v.setPressed(false);return true;
                }
                return true;
            }
        });
        dismiss.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override public void onInitializeAccessibilityNodeInfo(View host,android.view.accessibility.AccessibilityNodeInfo info) {
                super.onInitializeAccessibilityNodeInfo(host,info);
                info.addAction(android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction.ACTION_DISMISS);
            }
            @Override public boolean performAccessibilityAction(View host,int action,Bundle args) {
                if(action==android.view.accessibility.AccessibilityNodeInfo.ACTION_DISMISS) {dismissReminder();return true;}
                return super.performAccessibilityAction(host,action,args);
            }
        });
        layout.addView(dismiss,new LinearLayout.LayoutParams(dp(78),dp(78)));
        TextView hint=text("Swipe to dismiss",13);hint.setPadding(0,dp(12),0,0);layout.addView(hint);
        space(.7f);
        LinearLayout controls = new LinearLayout(this);controls.setGravity(Gravity.CENTER_VERTICAL);
        TextView minus = text("\u2212",30);minus.setContentDescription("Decrease snooze time");
        minus.setBackground(shape(0x33421c16,dp(50),false));
        minus.setOnClickListener(v -> {snoozeMinutes=Math.max(1,snoozeMinutes-1);updateSnooze();});
        controls.addView(minus,new LinearLayout.LayoutParams(dp(44),dp(44)));
        snooze = text("",17);snooze.setTypeface(null,Typeface.BOLD);
        snooze.setBackground(shape(0x554b351e,dp(50),false));snooze.setOnClickListener(v -> snoozeReminder());
        LinearLayout.LayoutParams center = new LinearLayout.LayoutParams(0,dp(56),1);
        center.setMargins(dp(14),0,dp(14),0);controls.addView(snooze,center);
        TextView plus = text("+",30);plus.setContentDescription("Increase snooze time");
        plus.setBackground(shape(0x33421c16,dp(50),false));
        plus.setOnClickListener(v -> {snoozeMinutes=Math.min(60,snoozeMinutes+1);updateSnooze();});
        controls.addView(plus,new LinearLayout.LayoutParams(dp(44),dp(44)));
        layout.addView(controls,new LinearLayout.LayoutParams(-1,-2));updateSnooze();
        setContentView(layout);layout.requestApplyInsets();updateClock.run();
        layout.postDelayed(() -> getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON),60000);
    }
    private TextView text(String label,float size) {
        TextView view = new TextView(this);view.setText(label);view.setTextSize(size);
        view.setTextColor(Color.WHITE);view.setGravity(Gravity.CENTER);return view;
    }
    private GradientDrawable shape(int color,int radius,boolean border) {
        GradientDrawable shape = new GradientDrawable();shape.setColor(color);shape.setCornerRadius(radius);
        if(border)shape.setStroke(dp(1),0xccffffff);return shape;
    }
    private void space(float weight) {layout.addView(new View(this),new LinearLayout.LayoutParams(1,0,weight));}
    private int dp(float value) {return Math.round(value*getResources().getDisplayMetrics().density);}
    private void updateSnooze() {snooze.setText("Snooze "+snoozeMinutes+" min"+(snoozeMinutes==1?"":"s"));}
    private void snoozeReminder() {
        String id=getIntent().getStringExtra("id");
        if(id==null)id="task:snooze:"+getIntent().getIntExtra("notificationId",0);
        boolean saved=FocusRuntime.schedule(this,id,getIntent().getStringExtra("title"),
                System.currentTimeMillis()+snoozeMinutes*60000L,"fullscreen",false,"");
        if(saved) {Toast.makeText(this,"Reminder snoozed for "+snoozeMinutes+" minutes",Toast.LENGTH_SHORT).show();dismissReminder();}
        else Toast.makeText(this,"Allow Alarms & reminders in Pomodoro's app settings to snooze.",Toast.LENGTH_LONG).show();
    }
    private void dismissReminder() {
        getSystemService(NotificationManager.class).cancel(getIntent().getIntExtra("notificationId",0));finish();
    }
    @Override protected void onSaveInstanceState(Bundle state) {super.onSaveInstanceState(state);state.putInt("snoozeMinutes",snoozeMinutes);}
    @Override protected void onDestroy() {if(layout!=null)layout.removeCallbacks(updateClock);super.onDestroy();}
}
