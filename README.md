# Pomodoro Focus

A study timer that is also a little social: study records, streaks, friends,
strict focus modes, and a quiz made from your own notes during the break.

**Live site:** https://extraordinary-monstera-bad34c.netlify.app

Built as a progressive web app and an Android app that share the same UI code.

## Features

- **Timer** — Pomodoro sessions, breaks, and a stopwatch
- **Records** — daily study time, goals, streaks, charts
- **Tasks** — to-do list with planned durations, tied to sessions
- **Friends** — see each other's study time, send cheers, comment on profiles
- **Strict Mode** — block chosen apps, lock the phone, or flip it face down (Android)
- **Break Quiz** — upload notes or a PDF, get multiple-choice questions during breaks
- **Personalisation** — wallpapers, themes, ambient sound loops, breathing breaks
- **Sync** — Google sign-in keeps phone and computer in step
- Works offline, installable, with privacy controls over what friends can see

## Two editions, one project

| | Website | Android app |
|---|---|---|
| Entry file | `index.html` | `app/src/main/assets/index.html` |
| Served from | Netlify | inside the APK, via `WebViewAssetLoader` |
| Sign-in | Firebase web popup | native Google sign-in through a JS bridge |

**These two `index.html` files are not copies of each other.** They have
different wallpapers, different sign-in code, and the Android one talks to the
native layer. A change that both need has to be made in both files.

## Project layout

```
index.html              the website app (single file)
sw.js                   service worker: offline cache
manifest.webmanifest    PWA install metadata
privacy.html terms.html photo-credits.html
netlify.toml _headers   hosting config, security headers, redirects
netlify/functions/      quiz.mjs — Break Quiz backend (hides the AI key)
wallpapers/ dark_ambient_loops/ vendor/   static assets

app/                    Android app (Java + WebView)
  src/main/assets/      the Android edition of the web app
  src/main/java/...     MainActivity, FocusService, FocusAccessibility, ...

functions/              Firebase Cloud Function for friend-cheer push (not deployed)
tests/                  Node test scripts for the app logic
```

Longer notes live in `DEPLOY.md`, `RELEASE-CHECKLIST.md` and `PLAY-STORE-ANSWERS.md`.

## Running it

**Website** — it is a static site, so any local server works:

```bash
npx serve .
```

Break Quiz needs the Netlify function, so use `netlify dev` if you want to test
that part locally.

**Android** — open this folder in Android Studio and run the `app` module.
Requires JDK 17+ and an Android 9 (API 28) device or emulator.

## Configuration

Nothing secret lives in this repo.

| Where | What | Notes |
|---|---|---|
| Netlify env vars | `GEMINI_API_KEY` | required for Break Quiz |
| Netlify env vars | `GEMINI_MODEL`, `ALLOWED_ORIGINS` | optional |
| `~/.pomodoro-focus/keystore.properties` | Android release signing | outside the repo, never committed |

The Firebase config in `index.html` and `app/google-services.json` holds public
client identifiers, not secrets. Access is controlled by Firestore security
rules and Android app signing.

## Tech

Vanilla JavaScript (no framework), Firebase Authentication and Cloud Firestore,
Netlify Functions, the Gemini API for quiz generation, pdf.js for reading PDFs
in the browser, and Android WebView with a native bridge for the app.

## Credits

Background photos come from Unsplash and Pixabay under their respective
licences, with every photographer credited in
[`photo-credits.html`](photo-credits.html). Ambient loops were generated with
`gen_music.py`.

## Licence

No licence has been chosen yet, so by default all rights are reserved: the code
can be read, but not reused. If you want people to be able to use it, add a
`LICENSE` file (MIT is the usual choice for a project like this).
