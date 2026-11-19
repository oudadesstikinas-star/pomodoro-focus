const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
for(const file of ['index.html','app/src/main/assets/index.html']){
 const html=fs.readFileSync(file,'utf8');
 const section=(a,b)=>{const start=html.indexOf(a),end=html.indexOf(b,start);assert.ok(start>=0&&end>start,a);return html.slice(start,end);};
 let today='2026-10-09',workMinutes='25';
 const ctx={Date,Math,Number,String,Set,Map,Array,JSON,_records:[],_todos:[],xpFlags:{},STREAK_RESET_AFTER_DAYS:3,getToday:()=>today,document:{getElementById:()=>({value:workMinutes})}};
 Object.assign(ctx,{cloudRequestsAllowed:()=>true,cloudRetryDelay:ms=>ms,cloudObserveFailure:()=>false});Object.assign(ctx,{markCloudPending:()=>'',cloudPendingToken:()=>'',acknowledgeCloudSnapshot(){},queueCloudSaveRetry(){},activityPresenceBeat(){},markActivityOffline:async()=>{},activityPresenceSignature:()=>[],mergeActivityPresence:(a,b)=>b||a||{clients:{}},noteActivityPublished(){},isLiveStudyFollower:()=>false,friendIsOnline:()=>false,publicActivityPresence:()=>({clients:{}}),normalizeActivityPresence:raw=>raw||{clients:{}}});vm.createContext(ctx);
 vm.runInContext(section('function isValidDateKey(', 'function normalizeRecordCollection('),ctx);
 vm.runInContext(section('function getWeekKey(', 'function getWeeklyAverageSecs('),ctx);
 vm.runInContext(section('function getYesterdayKey(', 'function isProfileSectioned('),ctx);
 vm.runInContext(section('function getTotalFocusSecs(', 'const FS_DAY_TARGET_SECS='),ctx);
 vm.runInContext(section('function getTotalStudySecsAllTime(', 'function getWeeklyProgressPercent('),ctx);
 vm.runInContext(section('function getCurrentMonthTotalSecs(', 'function getCurrentWeekAverageSecs('),ctx);
 vm.runInContext(section('const FS_DAY_TARGET_SECS=', 'const FS_CARD_ICONS='),ctx);
 vm.runInContext(section('function fsTrendBuckets(', 'function fsSmoothPath('),ctx);
 ctx.getBreakRecordSecsByDate=key=>ctx._records.find(r=>r.date===key)?.breakSecs||0;
 const run=code=>vm.runInContext(code,ctx);
 ctx._records=[{date:'2026-10-09',secs:3600,sessions:1,breakSecs:720},{date:'2026-10-08',secs:7200,sessions:0},{date:'2026-10-05',secs:1800,sessions:2},{date:'2026-10-04',secs:900,sessions:1},{date:'2026-10-10',secs:86400,sessions:999},{date:'2026-09-30',secs:600,sessions:0}];
 ctx._todos=[{done:true,doneAt:'2026-10-09',date:'2026-09-30'},{done:true,date:'2026-10-05'},{done:false,date:'2026-10-09'},{done:true,doneAt:'2026-10-10'}];
 const baseline=JSON.stringify({records:ctx._records,todos:ctx._todos});
 let week=ctx.getStatsWindows();assert.equal(week.cfg.startKey,'2026-10-05');assert.equal(week.cfg.days,5);assert.equal(week.now.secs,12600);assert.equal(week.now.tasks,2);assert.equal(week.now.sessions,3);assert.equal(week.prev.keys[0],'2026-09-28');assert.equal(week.prev.keys.at(-1),'2026-10-02');
 assert.equal(ctx.fsTrendBuckets(ctx.getRecordSecsByDate,'week','2026-09-30',0).buckets.reduce((sum,b)=>sum+b.secs,0),week.now.secs,'Overview, streak and trend share calendar week totals');
 assert.equal(ctx.getWeekStreakData().filter(d=>!d.future).reduce((sum,d)=>sum+ctx.getRecordSecsByDate(d.key),0),week.now.secs);
 assert.equal(ctx.getCurrentWeekTotalSecs(),week.now.secs,'Public profile and dashboard weekly totals agree');assert.equal(ctx.getTotalStudySecsAllTime(),ctx.getTotalFocusSecs(),'XP and public total focus use one calculation');
 assert.equal(ctx.getRecordSessionsByDate('2026-10-08'),0,'Unfinished time does not fabricate a session');assert.equal(ctx.getPomodoroCount(),4);
 const xp=ctx.getXpProgress();workMinutes='5';assert.equal(ctx.getPomodoroCount(),4,'Changing duration cannot retroactively change completions');assert.equal(ctx.getXpProgress().total,xp.total);assert.equal(xp.total,235);
 run("statsRange='today'");assert.equal(ctx.getStatsWindows().now.tasks,1);assert.equal(ctx.getStatsWindows().now.secs,3600);
 run("statsRange='month'");const month=ctx.getStatsWindows();assert.equal(month.cfg.startKey,'2026-10-01');assert.equal(month.now.secs,13500);assert.equal(month.prev.keys[0],'2026-09-01');assert.equal(month.prev.keys.at(-1),'2026-09-09');assert.equal(ctx.fsTrendBuckets(ctx.getRecordSecsByDate,'month','2026-09-30',0).buckets.reduce((sum,b)=>sum+b.secs,0),month.now.secs);
 assert.equal(ctx.getCurrentMonthTotalSecs(),month.now.secs,'Public profile and dashboard month totals agree');
 for(const [range,days] of [['q',90],['half',180]]){run(`statsRange='${range}'`);assert.equal(ctx.getStatsWindows().cfg.days,days);}
 assert.equal(JSON.stringify({records:ctx._records,todos:ctx._todos}),baseline,'Reading analytics never mutates user records');
 const score=ctx.getFocusScore();assert.equal(score.total,score.parts.reduce((n,p)=>n+p.got,0));assert.ok(score.total>=0&&score.total<=100);
 // The existing grace policy bridges up to two inactive days, then resets.
 ctx._records=Array.from({length:7},(_,i)=>({date:ctx.fsShiftKey('2026-09-20',-i),secs:60,sessions:1}));
 today='2026-09-22';assert.equal(ctx.getStreakStatus().mode,'grace');assert.equal(ctx.getStreakStatus().current,7);assert.equal(ctx.getBestStreak(),7);
 today='2026-09-23';assert.equal(ctx.getStreakStatus().current,0);assert.equal(ctx.getAchievements().find(a=>a.name==='7 Day Streak').got,true,'Previously earned streak achievement remains unlocked');
 ctx._records=[{date:'2026-09-20',secs:60},{date:'2026-09-17',secs:60},{date:'2026-09-13',secs:60}];today='2026-09-20';assert.equal(ctx.getCurrentStreak(),2);assert.equal(ctx.getBestStreak(),2);
 // A full history over three years must not be silently truncated to 36 months.
 today='2026-10-09';ctx._records=[{date:'2020-01-01',secs:1800,sessions:1},{date:today,secs:3600,sessions:2}];
 const all=ctx.fsTrendBuckets(ctx.getRecordSecsByDate,'all','2020-01-01',0);assert.equal(all.buckets.length,7);assert.equal(all.buckets.reduce((n,b)=>n+b.secs,0),ctx.getTotalFocusSecs());assert.match(all.label,/by year/);
 today='2026-10-12';run("statsRange='week'");assert.equal(ctx.getStatsWindows().cfg.days,1);assert.equal(ctx.getStatsWindows().cfg.startKey,today,'Week resets on Monday');
 today='2024-03-31';run("statsRange='month'");assert.equal(ctx.getStatsWindows().prev.days,29);assert.equal(ctx.getStatsWindows().prev.keys[0],'2024-02-01');assert.equal(ctx.getStatsWindows().prev.keys.at(-1),'2024-02-29');
 assert.equal(ctx.fsDayDistance('2026-03-07','2026-03-09'),2,'Calendar distance is stable across DST');
 console.log(file+': Profile data checks passed.');
}
