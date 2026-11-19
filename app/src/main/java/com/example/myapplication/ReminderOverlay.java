package com.example.myapplication;

import android.app.NotificationManager;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** A user-authorized reminder surface above other apps, without requiring a notification tap. */
final class ReminderOverlay {
    private static LinearLayout active;
    private static Runnable cleanup;
    static void show(Context source, String id, String title, int notificationId) {
        Context c=source.getApplicationContext();
        new Handler(Looper.getMainLooper()).post(() -> {
            if(cleanup!=null)cleanup.run();
            WindowManager manager=(WindowManager)c.getSystemService(Context.WINDOW_SERVICE);
            LinearLayout root=new LinearLayout(c);active=root;
            root.setOrientation(LinearLayout.VERTICAL);root.setGravity(Gravity.CENTER_HORIZONTAL);
            root.setPadding(dp(c,24),dp(c,40),dp(c,24),dp(c,32));
            root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                    new int[]{Color.rgb(16,4,39),Color.rgb(41,17,83),Color.rgb(144,94,89),Color.rgb(179,154,125)}));
            root.addView(new View(c),new LinearLayout.LayoutParams(1,0,.6f));
            TextView clock=text(c,"",Math.min(96,c.getResources().getDisplayMetrics().widthPixels/c.getResources().getDisplayMetrics().density*.24f));
            clock.setTypeface(Typeface.create("sans-serif-light",Typeface.NORMAL));root.addView(clock);
            TextView date=text(c,"",18);date.setPadding(0,dp(c,8),0,dp(c,12));root.addView(date);
            root.addView(text(c,"Task reminder",18));
            TextView label=text(c,title,22);label.setMaxLines(4);label.setPadding(0,dp(c,14),0,0);root.addView(label);
            root.addView(new View(c),new LinearLayout.LayoutParams(1,0,1.6f));
            Handler handler=new Handler(Looper.getMainLooper());
            Runnable tick=new Runnable(){public void run(){
                if(active!=root)return;
                Date now=new Date();String pattern=android.text.format.DateFormat.is24HourFormat(c)?"HH:mm":"h:mm";
                clock.setText(new SimpleDateFormat(pattern,Locale.getDefault()).format(now));
                date.setText(new SimpleDateFormat("EEE, MMMM d",Locale.getDefault()).format(now));handler.postDelayed(this,1000);
            }};
            Runnable close=()->{if(active!=root)return;active=null;handler.removeCallbacks(tick);
                try{manager.removeView(root);}catch(RuntimeException ignored){}
                c.getSystemService(NotificationManager.class).cancel(notificationId);cleanup=null;
            };
            cleanup=close;
            TextView dismiss=text(c,"\u00d7",46);dismiss.setBackground(shape(c,0x33ffffff,true));
            dismiss.setContentDescription("Swipe to dismiss reminder");
            dismiss.setOnTouchListener(new View.OnTouchListener(){float x,y;public boolean onTouch(View v,MotionEvent e){
                if(e.getActionMasked()==MotionEvent.ACTION_DOWN){x=e.getRawX();y=e.getRawY();v.setPressed(true);return true;}
                if(e.getActionMasked()==MotionEvent.ACTION_UP){v.setPressed(false);if(Math.hypot(e.getRawX()-x,e.getRawY()-y)>=dp(c,48))close.run();}
                if(e.getActionMasked()==MotionEvent.ACTION_CANCEL)v.setPressed(false);return true;
            }});
            dismiss.setAccessibilityDelegate(new View.AccessibilityDelegate(){
                @Override public void onInitializeAccessibilityNodeInfo(View host,android.view.accessibility.AccessibilityNodeInfo info){super.onInitializeAccessibilityNodeInfo(host,info);info.addAction(android.view.accessibility.AccessibilityNodeInfo.AccessibilityAction.ACTION_DISMISS);}
                @Override public boolean performAccessibilityAction(View host,int action,android.os.Bundle args){if(action==android.view.accessibility.AccessibilityNodeInfo.ACTION_DISMISS){close.run();return true;}return super.performAccessibilityAction(host,action,args);}
            });
            root.addView(dismiss,new LinearLayout.LayoutParams(dp(c,78),dp(c,78)));
            TextView hint=text(c,"Swipe to dismiss",13);hint.setPadding(0,dp(c,12),0,0);root.addView(hint);
            root.addView(new View(c),new LinearLayout.LayoutParams(1,0,.7f));
            int[] minutes={5};LinearLayout controls=new LinearLayout(c);controls.setGravity(Gravity.CENTER_VERTICAL);
            TextView minus=text(c,"\u2212",30),snooze=text(c,"Snooze 5 mins",18),plus=text(c,"+",30);
            minus.setBackground(shape(c,0x33421c16,false));plus.setBackground(shape(c,0x33421c16,false));snooze.setBackground(shape(c,0x44542e17,false));
            minus.setContentDescription("Decrease snooze time");plus.setContentDescription("Increase snooze time");
            minus.setOnClickListener(v->{minutes[0]=Math.max(1,minutes[0]-1);snooze.setText("Snooze "+minutes[0]+" mins");});
            plus.setOnClickListener(v->{minutes[0]=Math.min(60,minutes[0]+1);snooze.setText("Snooze "+minutes[0]+" mins");});
            snooze.setOnClickListener(v->{if(FocusRuntime.schedule(c,id,title,System.currentTimeMillis()+minutes[0]*60000L,"fullscreen",false,""))close.run();});
            controls.addView(minus,new LinearLayout.LayoutParams(dp(c,44),dp(c,44)));
            LinearLayout.LayoutParams middle=new LinearLayout.LayoutParams(0,dp(c,52),1);middle.setMargins(dp(c,12),0,dp(c,12),0);controls.addView(snooze,middle);
            controls.addView(plus,new LinearLayout.LayoutParams(dp(c,44),dp(c,44)));root.addView(controls,new LinearLayout.LayoutParams(-1,-2));
            WindowManager.LayoutParams params=new WindowManager.LayoutParams(-1,-1,android.os.Build.VERSION.SDK_INT>=26?WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY:WindowManager.LayoutParams.TYPE_PHONE,
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN|WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,android.graphics.PixelFormat.TRANSLUCENT);
            try{manager.addView(root,params);tick.run();}catch(RuntimeException error){active=null;cleanup=null;MainActivity.showForegroundReminder(new android.content.Intent(c,ReminderActivity.class).putExtra("id",id).putExtra("title",title).putExtra("notificationId",notificationId));}
        });
    }
    private static int dp(Context c,float v){return Math.round(v*c.getResources().getDisplayMetrics().density);}
    private static TextView text(Context c,String value,float size){TextView v=new TextView(c);v.setText(value);v.setTextSize(size);v.setTextColor(Color.WHITE);v.setGravity(Gravity.CENTER);return v;}
    private static GradientDrawable shape(Context c,int color,boolean stroke){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(dp(c,100));if(stroke)d.setStroke(dp(c,1),0xccffffff);return d;}
}
