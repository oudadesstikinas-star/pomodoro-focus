# Deploying Pomodoro Focus

This folder holds two things:

| Part | Files |
|---|---|
| **Website** (Netlify) | `index.html`, `sw.js`, `manifest.webmanifest`, `privacy.html`, `terms.html`, `photo-credits.*`, `404.html`, `robots.txt`, `sitemap.xml`, `_headers`, `netlify.toml`, `netlify/functions/quiz.mjs`, `wallpapers/`, `vendor/`, icons, audio, video |
| **Android app** | `app/`, `gradle/`, `settings.gradle.kts`, `build.gradle.kts`, `gradle.properties` |

`app/src/main/assets/index.html` is the **Android edition** of the app. It is not a
copy of the website's `index.html`: it has its own wallpapers, native Google
sign-in and Strict Mode code. Never overwrite one with the other. A fix that
both need has to be made in both files.

## Website

Site: https://extraordinary-monstera-bad34c.netlify.app

1. Netlify > Site configuration > Environment variables:
   - `GEMINI_API_KEY` (required for Break Quiz)
   - `GEMINI_MODEL`, `ALLOWED_ORIGINS` (optional, see the top of `netlify/functions/quiz.mjs`)
2. Every time `index.html` or any cached file changes, change `CACHE_NAME` on
   line 1 of `sw.js`. Without that, people who already opened the site keep the
   old version.
3. Deploy this folder (`netlify deploy --prod`, or drag the folder into Netlify).
4. After deploying, open these and check each one:
   - `/` loads and Google sign-in works
   - `/privacy.html` and `/terms.html` open
   - `/app/google-services.json` and `/tests/sync-outbox.cjs` show **Page not found**
   - Break Quiz returns questions

### Why netlify.toml has so many redirects

The publish folder is this whole folder, so the Android source, tests and build
files sit next to the website. Each `[[redirects]]` block answers one of those
folders with a 404. There is no catch-all on purpose: a rule like `/*` would
also hide the site itself. If you add a new non-website folder here, add a
block for it.

Never put a keystore, `.env` file or password in this folder.

### If the site address changes (custom domain)

Change the address in all of these:
- `index.html`: canonical and `og:` tags near the top
- `app/src/main/assets/index.html`: `RECALL_ENDPOINT` and the `connect-src` line of the Content-Security-Policy
- `robots.txt`, `sitemap.xml`
- Firebase console > Authentication > Settings > Authorized domains (add the new one)
- Play Console: privacy policy URL

## Android app

See `RELEASE-CHECKLIST.md` for signing and the Play Console steps.

- Version: `app/build.gradle.kts` (`versionCode`, `versionName`) and `APP_VERSION` / `BUILD_TAG` in `app/src/main/assets/index.html`. Raise `versionCode` for every upload to Play.
- Break Quiz in the app calls the website's `/api/quiz`, so the website must be deployed first.

## Firebase

- Project `pomodoro-focus-dd6b1`. Firestore security rules live in the Firebase
  console (Firestore > Rules); they are not deployed from this folder.
- `functions/` (friend-cheer push notifications) is prepared but not deployed,
  because it needs the paid Blaze plan. See `functions/README.md`.

## Tests

`for %f in (tests\*.cjs) do node %f` (Windows) runs the logic tests with Node 22.
The `*-browser.cjs` tests also need `npm i ws` and Chrome installed.
