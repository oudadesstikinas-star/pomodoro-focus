# Play Console answers (copy and adjust)

Drafts based on what the code does today. Read each one and correct anything
that is no longer true before you submit. Google checks these against the app.

## Links

- Privacy policy: https://extraordinary-monstera-bad34c.netlify.app/privacy.html
- Account deletion URL: https://extraordinary-monstera-bad34c.netlify.app/privacy.html#delete-account
- Support email: oudadesstikinas@gmail.com

## Store listing

**Short description (80 chars max)**
Focus timer with study records, friends, streaks and strict mode.

**Full description**
Pomodoro Focus is a cozy study timer that helps you start, stay and finish.

- Pomodoro timer and stopwatch with focus and break sessions
- Study records, daily goals and streaks
- Tasks with planned time
- Friends: see each other's study time and send cheers
- Strict Mode: block chosen apps, lock the phone, or flip it face down while you focus
- Break Quiz: quick questions from your own study notes
- Wallpapers, themes, ambient sounds and breathing breaks
- Sync between your phone and the website with your Google account

Strict Mode is optional. App blocking uses Android's Accessibility Service only
to detect which app is opened during a session you start; it never reads your screen.

## Data safety

Does the app collect or share user data? **Yes (collects). Shared with third parties: No.**
Encrypted in transit: **Yes**. Users can request deletion: **Yes** (in-app and by email).

| Data type | Collected | Purpose | Optional? |
|---|---|---|---|
| Name | Yes | App functionality, account management | Required |
| Email address | Yes | Account management | Required |
| User IDs | Yes | App functionality, account management | Required |
| Photos (profile picture) | Yes | App functionality | Optional |
| Other user-generated content (tasks, notes, comments, study records) | Yes | App functionality | Required for sync |
| Other in-app messages (comments / cheers) | Yes | App functionality | Optional |
| App interactions (study sessions shared with friends) | Yes | App functionality | Optional |
| Device or other IDs (push notification token) | Yes | App functionality | Required on Android |
| Files and docs (Break Quiz excerpt of your notes) | Yes, processed, not stored by us | App functionality | Optional |

Not collected: location, contacts, financial info, health, browsing history,
installed apps (blocked-app names stay on the device), advertising ID.
No ads, no analytics SDK.

## Accessibility API declaration

**Is it an accessibility tool?** No.

**Why does the app use the Accessibility API?**
Pomodoro Focus is a study timer with an optional Strict Mode. When the user
starts a Strict Mode session, the accessibility service is used for two things:
(1) Block Apps: it receives window-change events to learn the package name of
the app in the foreground and, if the user put that app on their own block
list, performs the Home action. (2) Lock Phone / Flip Phone: it performs the
lock-screen action so the screen turns off during focus. The service does not
retrieve window content (canRetrieveWindowContent is false), does not read
text, and no data from it leaves the device. Outside a running Strict Mode
session it does nothing. Before the user is sent to Android settings, the app
shows a disclosure dialog with Agree and Decline.

Video: record Strict Mode > Block Apps from the disclosure dialog to a blocked
app being sent Home.

## Foreground service (special use)

**Description**
User-started Pomodoro timer, focus restrictions and audible completion alarms.
The user starts a focus session; the service keeps the countdown, the Strict
Mode checks and the end-of-session alarm running while the screen is off, and
shows an ongoing notification the whole time. It stops when the session ends
or the user ends it from the notification.

**Why not another type?** It is a timer/alarm with focus enforcement. It is not
media playback, data sync or any other listed type, and it cannot be deferred
or done with WorkManager because the alarm must ring at the exact end time.

Video: start a focus session, lock the phone, show the notification and the alarm.

## Full-screen intent

The app is a timer/alarm. The full-screen intent is used only for the alarm
shown when a focus session or break the user started has finished, or for a
reminder the user set, so it is visible on the lock screen like an alarm clock.

## Exact alarms (SCHEDULE_EXACT_ALARM)

Core function: the end-of-session alarm and user-set reminders must fire at the
exact time the user chose. The app asks the user to grant the permission in
Android settings; without it the alarm is not scheduled and the app says so.

## Display over other apps

Used only to show the user's own reminder / session-finished screen above the
current app when the user chose the full-screen reminder style.

## App access

All features need Google sign-in. Provide reviewers a test Google account
(email + password) in the App access section, or they cannot get past sign-in.

## Content rating / audience

No violence, gambling or sexual content. Users can post short comments on each
other's profiles (user-generated content): block and report exist in the app.
Target age: 13 and over (privacy policy says 14+). Ads: No.
