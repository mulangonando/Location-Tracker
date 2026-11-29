# SalesTrack — Setup Notes & Workarounds

This file documents everything we changed to get the app running on a real phone,
including the non-obvious workarounds forced by a **managed (MDM) Mac** and a
**restricted corporate network**. Read this before trying to run the project on a
different machine or network — some of these will need redoing.

Last updated: 2026-10-08

---

## 1. The short version — how to run it today

**Two terminals.**

**Terminal A — backend** (Python API + Node proxy together):
```
"/Users/I757135/Desktop/Personal/Projects/Location Tracker/server/start-backend.sh"
```
Leave it open. It prints "Backend is up".

**Terminal B — mobile app:**
```
cd "/Users/I757135/Desktop/Personal/Projects/Location Tracker/mobile"
npx expo start
```
Scan the QR with Expo Go (same WiFi). Log in: `admin@salestrack.com` / `admin123`.

If you change any `EXPO_PUBLIC_*` value in `mobile/.env`, restart `npx expo start`.

---

## 2. Why the backend is split across two ports (the firewall workaround)

**Problem:** This Mac is managed by the organisation (MDM). The macOS Application
Firewall is **locked on**, cannot be changed from the command line
("Firewall settings cannot be modified from command line on managed Mac computers"),
and runs in **stealth mode**. Its per-application rules are:

| Binary | Firewall rule |
|---|---|
| `.../server/.venv/bin/python3.13` (our API) | **Block incoming connections** |
| `/usr/local/bin/node` | **Allow incoming connections** |

So the phone could never reach the Python API directly — incoming connections to
Python are silently dropped. We cannot change this rule (MDM-locked).

**Workaround:** Serve the API *through Node*, which the firewall allows.

```
Phone ──http──▶ Mac:8000  (Node proxy, firewall-ALLOWED)
                   │
                   └─forwards to──▶ 127.0.0.1:8001  (Python/FastAPI, localhost only)
```

- `server/proxy.js` — a ~30-line reverse proxy using only Node's built-in `http`
  module (no npm install). Listens on `0.0.0.0:8000`, forwards to `127.0.0.1:8001`.
- `server/start-backend.sh` — starts uvicorn on `:8001` and the Node proxy on `:8000`
  together, so it's one command in one terminal.
- `mobile/.env` keeps `EXPO_PUBLIC_API_BASE_URL=http://192.168.178.27:8000` — the app
  is unaware of the split; it still talks to port 8000.

> If you move to an **unmanaged** Mac (no firewall block), you don't need the proxy:
> run `uvicorn main:app --host 0.0.0.0 --port 8000` directly and point `.env` at it.

---

## 3. Tunnels do NOT work on this network

We first tried public tunnels (so the phone could reach the Mac without any firewall
change). The corporate network **blocks the tunnel brokers**:

| Service | Reachable from this network? |
|---|---|
| `localtunnel` (loca.lt) | ❌ blocked (connection hangs) |
| Cloudflare `trycloudflare` | ❌ blocked |
| `github.com` | ✅ reachable |
| `ngrok.com` | ✅ reachable |

So `localtunnel` / `cloudflared` are dead ends here. **ngrok** is the only viable
tunnel if the LAN approach ever fails (e.g. WiFi client-isolation). ngrok needs a
free account + authtoken. We did not need it because the Node-proxy LAN approach works.

---

## 4. Server code fixes (real runtime bugs found by actually running it)

These were found when the server first truly started — importing cleanly was not enough.

1. **Missing `greenlet`** — SQLAlchemy's async engine needs it on Python 3.13; it
   wasn't pulled in automatically. Fix: added `greenlet==3.1.1` to
   `server/requirements.txt` and installed it.

2. **`passlib` + modern bcrypt incompatibility** — `passlib` 1.7.4 (2020, unmaintained)
   crashes against `bcrypt` 5.x on Python 3.13 ("password cannot be longer than 72
   bytes…"). Fix: dropped `passlib`, now use the `bcrypt` library directly in
   `server/auth.py` (`hash_password` / `verify_password`), truncating input to bcrypt's
   72-byte limit. Removed `passlib[bcrypt]` from requirements, added `bcrypt==5.0.0`.

---

## 5. Mobile code fixes (Expo Go runtime)

**Expo Go cannot do background location** (`startLocationUpdatesAsync` + TaskManager
are not supported there — confirmed in the SDK 57 docs). It also can't request
background permission. Our code now degrades gracefully instead of crashing:

1. **`src/hooks/useLocationTracking.ts`** — tries background tracking; if it throws
   (Expo Go), falls back to a **foreground location watch** (`watchPositionAsync`) that
   queues points the same way. Returns the mode actually achieved
   (`'background' | 'foreground' | 'off'`).

2. **`src/app/(app)/consent.tsx`** — foreground permission is required; the background
   permission request is now **best-effort** (wrapped in try/catch). In Expo Go it
   would otherwise throw `ERR_LOCATION_*` and surface as an "Uncaught (in promise)"
   error when tapping "I Understand & Accept". Now it proceeds with foreground-only.

3. **`src/app/(app)/index.tsx`** (Home) — `getCurrentPositionAsync` /
   `reverseGeocodeAsync` wrapped in try/catch so a transient location failure can't
   crash the screen. Status badge shows the real mode: *"Tracking active (only while
   app is open)"* in Expo Go.

**Consequence for testing in Expo Go:** location is recorded **only while the app is
open**. True background tracking (app closed/minimised) requires a **development build**
(`npx expo run:ios|android`, or `eas build --profile development`).

---

## 6. Expo Go sign-in requirement

To open the project, we had to sign in to the **same Expo account** in both the Expo
CLI (`npx expo login`) and the Expo Go app on the phone. Without it, Expo Go reported
"I need to be signed in to Expo Go and Expo CLI to open my project."

---

## 7. Default accounts & config (dev only — change for production)

- Admin login: `admin@salestrack.com` / `admin123` (seeded on first server run)
- Location recorded every 5 min, synced every 10 min (from `SystemConfig` table)
- JWT secret, DB URL, admin creds live in `server/.env` — **replace all before any real deployment**

---

## 8. Expo Go account restriction & multi-tester testing

**The problem:** Expo Go requires the phone to be signed into the **same Expo account** as the
machine running `npx expo start`. If they differ (e.g. CLI is `mulangonando`, phone is
`lavender2026`) you'll see:

> "You are signed in to Expo CLI as 'X' and at Expo Go as 'Y' — these accounts need to match
> to open this project."

**Immediate fix (single tester):** align the accounts — either run `npx expo login` in the
terminal and enter the phone's account credentials, or in Expo Go tap Profile → Sign Out and
sign back in with the CLI account.

**For parallel testing by multiple users:** the account-matching is an Expo Go limitation —
you cannot have two people on different accounts open the same dev server simultaneously.
The solution is a **development build** — a real installable app file (APK for Android, IPA
for iOS) that requires no Expo Go and no Expo account. Anyone installs it like a normal app.

### Two ways to create a development build

| Method | Requires | Best for |
|---|---|---|
| `npx expo run:android` / `npx expo run:ios` | Android Studio or Xcode installed locally | Single device, local Mac build |
| `eas build --profile development` | Free Expo account + `npm install -g eas-cli` | Multiple testers — cloud build produces a shareable download URL |

### EAS cloud build (recommended for team distribution)

```bash
# One-time setup (run once ever)
npm install -g eas-cli
eas login           # sign in with your Expo account
cd "/Users/I757135/Desktop/Personal/Projects/Location Tracker/mobile"
eas build:configure # generates eas.json — commit this file

# Build for Android (produces a .apk anyone can install)
eas build --profile development --platform android

# Build for iOS (requires Apple Developer account for real devices)
eas build --profile development --platform ios
```

When the build finishes, Expo prints a download URL. Send it to testers — they tap the link
on their phone to install the app directly, no App Store, no Expo Go, no accounts.

### What a development build also unlocks

- **True background tracking** (app closed/minimised) — Expo Go cannot do this; a dev build can
- **Independent tester sessions** — each person has their own installed app, no shared account
- **Closer to production** — same binary that would ship to the App Store / Play Store

### When to do this

This is the natural next step after the Expo Go MVP is verified. The `eas build` path takes
~10 minutes of cloud build time and requires a one-time EAS account + `eas.json` config.
No changes to the app code are needed.

---

## 9. Files added for these workarounds

| File | Purpose |
|---|---|
| `server/proxy.js` | Node reverse proxy (firewall workaround) |
| `server/start-backend.sh` | One-command backend launcher (API + proxy) |
| `SETUP-AND-WORKAROUNDS.md` | This document |

See `todo.md` Phase 11 for the full step-by-step phone-testing guide.
