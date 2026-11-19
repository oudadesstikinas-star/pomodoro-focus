# Release checklist

Things only you can do, in order. Tick each box as you go.
Checked on 2026-11-16.

## 0. First: which folder does Android Studio build?

This folder (`netlify-deploy`) had no Gradle root files, and there are other
`app` folders next to it (`Claude outputs\app`, `pomodoro-netlify\app`).
All Android fixes were made **here**, in `netlify-deploy\app`.

- [ ] In Android Studio choose **File > Open** and open the `netlify-deploy` folder.
      Wait for Gradle sync to finish. From now on build only from here.
- [ ] If sync fails, send me the error text before changing anything.

## 1. Website

- [ ] Netlify > Site configuration > Environment variables: `GEMINI_API_KEY` is set.
- [ ] Google AI Studio / Cloud console: put a quota or budget limit on that key.
- [ ] Deploy this folder to Netlify.
- [ ] Open the live site and check: sign-in, timer, Settings > Legal links,
      Contact support, Break Quiz, Delete account (use a test account).
- [ ] Open `/app/google-services.json` on the live site. It must say Page not found.

## 2. Test the Android app on a real phone (debug build)

Uninstall any old build first.

- [ ] Google sign-in works
- [ ] Timer finishes and the alarm rings with the screen off
- [ ] Strict Mode > Block Apps: the disclosure appears, blocked app returns to Home
- [ ] Strict Mode > Lock Phone: asks for Accessibility (not Device admin) and locks
- [ ] Strict Mode > Flip Phone: locks when face down
- [ ] Break Quiz returns questions (needs step 1 done)
- [ ] Settings > Legal: Privacy, Terms, Photo credits open; Back returns to the app
- [ ] Settings > Legal > Contact support opens your mail app
- [ ] Battery step of the permission setup opens the battery list

## 3. Create the release key (once, then guard it)

- [ ] Android Studio > Build > Generate Signed App Bundle or APK > **Android App Bundle**
      > Create new. Save it as `C:\Users\<you>\.pomodoro-focus\pomodoro-release.jks`
      (NOT inside this folder). Alias: `pomodoro`.
- [ ] Back up the `.jks` file and both passwords somewhere safe (cloud drive + USB).
      If you lose them you cannot update the app outside Play App Signing recovery.
- [ ] Optional, lets Gradle sign by itself: create
      `C:\Users\<you>\.pomodoro-focus\keystore.properties` with
      ```
      storeFile=C:/Users/<you>/.pomodoro-focus/pomodoro-release.jks
      storePassword=YOUR_STORE_PASSWORD
      keyAlias=pomodoro
      keyPassword=YOUR_KEY_PASSWORD
      ```

## 4. Tell Firebase about the release key (or Google sign-in fails)

Firebase console > Project settings > Your apps > `com.pomodorofocus.timer`.
Today it has one SHA-1 (`7c:99:52:...a5:18`), which is your debug key.

- [ ] Add the SHA-1 **and** SHA-256 of your release key
      (`keytool -list -v -keystore pomodoro-release.jks -alias pomodoro`).
- [ ] After the first upload to Play: Play Console > Test and release > App integrity
      > App signing. Copy the **App signing key** SHA-1 and SHA-256 and add those too.
      This is the key users' phones actually see.
- [ ] Download the new `google-services.json` and replace `app/google-services.json`.

## 5. Build and upload

- [ ] Build > Generate Signed App Bundle > release. Result: `app-release.aab`.
- [ ] Install a release build on your phone and repeat the tests in step 2.
- [ ] Play Console: create the app, upload the `.aab` to **Closed testing**.
      New personal developer accounts must run a closed test with testers for
      14 days before production. Play Console shows the exact number required.

## 6. Play Console forms

Ready-to-paste answers are in `PLAY-STORE-ANSWERS.md`.

- [ ] Privacy policy URL
- [ ] Data safety
- [ ] App access (give reviewers a test Google account or explain sign-in)
- [ ] Content rating, target audience (13+ / not for children), ads: No
- [ ] Permissions declarations: Accessibility, Foreground service, Full-screen intent, Exact alarm
- [ ] Store listing: 512 px icon (`icon-512.png`), 1024x500 feature graphic,
      at least 2 phone screenshots, short and full description

## Known limits (not blockers)

- Friend-cheer push while the app is closed needs the Blaze plan (`functions/README.md`).
- Release build has code shrinking off. The app is small, so this only costs size.
- `namespace` is still `com.example.myapplication`. Users never see it; the
  real app id is `com.pomodorofocus.timer`.
- Android 7 and 8 are not supported (minSdk 28).
