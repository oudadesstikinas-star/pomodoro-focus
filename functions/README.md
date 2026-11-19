# Android friend cheer push backend

This is the prepared backend for the Android 1.27 notification receiver. It is
not deployed. The existing Firebase project is `pomodoro-focus-dd6b1`, with its
Firestore database in `asia-northeast3`. Read-only inspection on 2026-10-17 found
`billingEnabled: false`. No live records, rules or billing settings were changed.
The user has requested that billing remain disabled. Do not deploy this backend
or activate billing unless that instruction is explicitly changed.

Cloud Functions deployment requires the [Firebase Blaze plan](https://firebase.google.com/docs/functions/get-started).
The project owner must enable billing and authorize the deployment before the
closed-app notification feature can become live. The APK's in-app delivery path
can post system notifications while the WebView is connected in the meantime.

## Activate after billing approval

1. Enable Blaze for this project in the Firebase console. This adds potential
   Google Cloud charges; configuring a budget alert is recommended.
2. Use Node.js 22, then from this directory run `npm ci` and `npm test`.
3. From the project root, deploy only this codebase:

   ```powershell
   firebase deploy --project pomodoro-focus-dd6b1 --config firebase.push.json --only functions:friend-cheers
   ```

The separate config avoids deploying unrelated local rules, indexes or hosting.
The existing live rules already allow each user to manage their own nested
device documents. Keep those private; do not publish device tokens in profiles.

Install the new APK and sign in once to register its FCM token at
`users/{uid}/devices/{installationId}`. Allow Android notifications and leave the
Friend cheers channel enabled. Token registration requires internet. Native
token refresh is retained for registration when the app next connects.

## Verify on two physical phones

With separate friend accounts and the updated APK installed, send a cheer while
the receiving app is open, backgrounded, and then removed from recents. Check
the Android status bar each time; tap the notification to open the app inbox.
Send the same cheer again and check that it alerts once for that new send.
Sign out of the recipient account and verify subsequent pushes for that account
are ignored. Android force-stop intentionally blocks FCM until the app reopens.

The function observes new comments and updated reaction timestamps. It respects
blocks and disabled comments, reads the sender's current profile for identity,
and sends high-priority data messages only to the recipient's registered Android
devices. The native receiver checks the signed-in account and deduplicates the
event key, including partial-send retries. Invalid tokens are removed only if
they have not been replaced. No historical cheer backfill is sent on deployment.

## Local tests

`npm test` runs payload validation and the real exported trigger with mocked
Firestore/messaging adapters. Tests send no real messages and require no service
account key. Physical-phone FCM delivery remains unverified until activation.
