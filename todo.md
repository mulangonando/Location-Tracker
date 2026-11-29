# SalesTrack — Implementation Task List

## Architectural Decision Summary

After reviewing all three documents (SRS, Python server, React Native code), here is the chosen stack for the **fastest path to a phone-testable app**:

| Layer | Choice | Reason |
|---|---|---|
| **Mobile** | **Expo (Managed Workflow)** | Anyone scans a QR code with Expo Go — no build, no App Store, instant phone testing |
| **Backend** | **Python FastAPI** | Matches existing Python direction but async-ready, auto Swagger docs, faster than Flask |
| **Database** | **SQLite → PostgreSQL** | SQLite for dev (zero setup), SQLAlchemy ORM so swap is one config line |
| **Auth** | **JWT (Bearer tokens)** | Stored in Expo SecureStore (Keychain/Keystore); short-lived, secure |
| **Location** | **expo-location + expo-task-manager** | Handles iOS + Android permissions + background tracking in Expo managed workflow |
| **Config** | **Server-driven (SystemConfig table)** | Polling interval, sync interval all set server-side as per SRS FR-2.2, FR-5.1 |

> **Why Expo over bare React Native?** Expo Managed lets a tester open Expo Go on any iPhone/Android, scan QR, and the app is live in seconds — no Xcode, no Android Studio needed.

---

## Phase 1 — Project Scaffolding & Foundations ✅

| # | Task | Description | Done |
|---|---|---|---|
| 1.1 | **Init Expo project** | `npx create-expo-app salestrack --template blank-typescript` in a new `mobile/` folder | [x] |
| 1.2 | **Init FastAPI server** | Create `server/` folder with `main.py`, `requirements.txt`, virtual env | [x] |
| 1.3 | **Create monorepo structure** | Root folder with `mobile/`, `server/`, `shared/` (type definitions) | [x] |
| 1.4 | **Install mobile dependencies** | `expo-location`, `expo-task-manager`, `expo-secure-store`, `expo-router`, `axios`, `@react-native-async-storage/async-storage` | [x] |
| 1.5 | **Install server dependencies** | `fastapi`, `uvicorn`, `sqlalchemy`, `python-jose[cryptography]`, `passlib[bcrypt]`, `aiosqlite`, `pydantic[email]` | [x] |
| 1.6 | **Create `.env` files** | `server/.env` (JWT_SECRET, DB_URL) and `mobile/.env` (API_BASE_URL) | [x] |

### ▶ How to Run — Phase 1

> These steps confirm the project is correctly installed. You do not need to touch any code.

**Step 1 — Start the server**

Open a Terminal window and run:

```
"/Users/I757135/Desktop/Personal/Projects/Location Tracker/server/start-backend.sh"
```

You should see a message ending in:
```
Backend is up
```
Leave this terminal window open. The server is now running (Python API on port 8001, Node proxy on port 8000).

**Step 2 — Confirm the server is alive**

Open your web browser and go to: **http://localhost:8000/health**

You should see: `{"status":"ok"}`

That means the server is running and the database was created automatically.

**Step 3 — View the API documentation**

In your browser go to: **http://localhost:8000/docs**

This opens an interactive page showing every endpoint the server has. You can test them from here without needing any other tool.

**What was set up in this phase:**
- The folder structure for the entire project (`mobile/`, `server/`)
- All required software packages installed
- The server starts up, creates the database file (`server/salestrack.db`) automatically, and seeds a default admin account

---

## Phase 2 — Database Schema & Server Models

| # | Task | Description | Done |
|---|---|---|---|
| 2.1 | **SQLAlchemy models** | `server/models.py` — `User`, `LocationHistory`, `SessionHistory`, `SystemConfig` tables | [x] |
| 2.2 | **Database init** | `server/database.py` — async SQLite engine, tables created on startup | [x] |
| 2.3 | **Seed default config** | On first run: `location_interval_minutes=5`, `sync_interval_minutes=10` | [x] |
| 2.4 | **Seed admin user** | First-run seeds `admin@salestrack.com` / `admin123` (bcrypt hashed) | [x] |
| 2.5 | **Pydantic schemas** | `server/schemas.py` — request/response models for auth, location, config | [x] |

### ▶ How to Run — Phase 2

> The database is created automatically when the server starts. No manual steps are needed.

**Step 1 — Start the server** (if not already running)

Open Terminal and run:
```
"/Users/I757135/Desktop/Personal/Projects/Location Tracker/server/start-backend.sh"
```
Wait for "Backend is up". Leave the terminal open.

**Step 2 — Confirm the database file was created**

Open **Finder** and navigate to:
`Desktop → Personal → Projects → Location Tracker → server`

You will see a file called **`salestrack.db`** — this is the entire database (all users, locations, settings in one file). It is created automatically on first startup.

**Step 3 — Confirm the default admin account and settings were seeded**

Open your browser and go to: **http://localhost:8000/docs**

1. Click **`POST /auth/login`** → **"Try it out"**
2. Replace the sample text with:
   ```json
   { "email": "admin@salestrack.com", "password": "admin123" }
   ```
3. Click **"Execute"**

You should get a **200 response** with a long `access_token` string. This confirms:
- The database tables were created ✅
- The admin account was seeded ✅
- Passwords are stored hashed (bcrypt) — `admin123` is never stored as plain text ✅

**Step 4 — Confirm the tracking config was seeded**

1. Copy the `access_token` value from the step above
2. Click the **"Authorize"** padlock at the top of the page, paste the token, click Authorize
3. Click **`GET /location/config`** → "Try it out" → "Execute"

You should see:
```json
{ "location_interval_minutes": 5, "sync_interval_minutes": 10 }
```
This confirms the default tracking settings are in the database ✅

**What was set up in this phase:**

| Table | What it stores |
|---|---|
| `users` | Sales rep and admin accounts (password stored as bcrypt hash) |
| `location_history` | Every GPS point recorded by any rep |
| `session_history` | Login and logout events per user |
| `system_config` | Server-driven settings (tracking interval, sync interval) |

---

## Phase 3 — Backend: Authentication API

| # | Task | Description | Done |
|---|---|---|---|
| 3.1 | **POST /auth/login** | Accept `{email, password}`, verify bcrypt hash, return JWT | [x] |
| 3.2 | **JWT middleware** | `get_current_user` dependency — decodes Bearer token on all protected routes | [x] |
| 3.3 | **POST /auth/logout** | Records logout event in `SessionHistory` | [x] |
| 3.4 | **GET /auth/me** | Returns current user profile — used by app on startup | [x] |
| 3.5 | **Session logging** | Every login and logout is recorded with a timestamp | [x] |

### ▶ How to Run — Phase 3

> Test the login system directly from the browser, no app needed yet.

**Step 1 — Open Swagger docs**

Go to: **http://localhost:8000/docs**

**Step 2 — Test the login endpoint**

1. Click on **`POST /auth/login`** to expand it
2. Click the **"Try it out"** button
3. In the box that appears, replace the example text with:
   ```json
   {
     "email": "admin@salestrack.com",
     "password": "admin123"
   }
   ```
4. Click **"Execute"**

You should get a **200 response** with an `access_token` — a long string of letters and numbers. Copy it.

**Step 3 — Test a protected route**

1. Scroll to the top of the `/docs` page and click the **"Authorize"** button (padlock icon)
2. Paste your token in the box that says "Value" and click "Authorize"
3. Now scroll to **`GET /auth/me`**, click it, click "Try it out", then "Execute"
4. You should see your admin account details returned

**Step 4 — Test logout**

1. Still in Swagger with the token authorised
2. Click **`POST /auth/logout`** → "Try it out" → "Execute"
3. You should get a **204 response** (no content — this is correct, it just means "done")
4. Every login and logout is recorded silently in the database with a timestamp

**What this proves:**
- The login system works and issues secure tokens ✅
- Protected routes correctly reject anyone without a valid token ✅
- Login and logout events are recorded in the database ✅

---

## Phase 4 — Backend: Location Tracking API

| # | Task | Description | Done |
|---|---|---|---|
| 4.1 | **POST /location/batch** | Accepts an array of GPS points from the phone, saves to database | [x] |
| 4.2 | **GET /location/config** | Returns the tracking intervals from `SystemConfig` | [x] |
| 4.3 | **GET /location/history/{user_id}** | Admin: paginated location history per rep | [x] |
| 4.4 | **Idempotency on batch insert** | Duplicate points (same `client_uuid`) are silently ignored — no data lost on retry | [x] |

### ▶ How to Run — Phase 4

> Test all location endpoints from the browser. Server must be running and you must be authorised (logged in via Swagger — see Phase 3 Steps 1–3).

**Test 1 — Get tracking config**

1. Click **`GET /location/config`** → Try it out → Execute
2. Expect: `{ "location_interval_minutes": 5, "sync_interval_minutes": 10 }` ✅

**Test 2 — Send a batch of GPS points**

1. Click **`POST /location/batch`** → Try it out
2. Paste this body:
   ```json
   {
     "points": [
       {
         "client_uuid": "test-point-001",
         "latitude": -26.2041,
         "longitude": 28.0473,
         "accuracy": 10.5,
         "speed": null,
         "captured_at": "2026-01-01T08:00:00Z"
       }
     ]
   }
   ```
3. Execute → expect: `{ "saved_ids": ["test-point-001"], "skipped": 0 }` ✅

**Test 3 — Idempotency (duplicate point ignored)**

1. Click Execute again on the **exact same request** (no changes)
2. Expect: `{ "saved_ids": [], "skipped": 1 }` ✅
3. This proves the same GPS point can never be double-counted — safe to retry on poor network

**Test 4 — Location history for a user**

1. First get your admin `user_id`: click **`GET /auth/me`** → Execute → copy the `id` value
2. Click **`GET /location/history/{user_id}`** → Try it out
3. Paste the `id` into the `user_id` field
4. Execute → expect a paginated response with `total`, `skip`, `limit`, and a `points` array containing the test point you just inserted ✅

**Test 5 — Pagination**

1. Same endpoint, set `limit=1` and `skip=0` → Execute → returns 1 point
2. Set `skip=1` → Execute → returns 0 points (only 1 point exists)
3. This confirms paging works for large location histories ✅



## Phase 5 — Mobile: Navigation & App Shell

| # | Task | Description | Done |
|---|---|---|---|
| 5.1 | **Navigation setup** | Expo Router with `(auth)` group (Login) and `(app)` group (Consent, Home) | [x] |
| 5.2 | **Auth state context** | `AuthContext` — stores JWT in SecureStore, exposes `login()`, `logout()`, `user` | [x] |
| 5.3 | **Root navigator guard** | On app load: checks stored token → validates with server → routes to correct screen | [x] |
| 5.4 | **Loading state** | Activity spinner shown while auth state is being checked on startup | [x] |
| 5.5 | **Offline network banner** | NetInfo-based offline indicator | [x] |

### ▶ How to Run — Phase 5

> The server must be running (`start-backend.sh`). Open the app in Expo Go on your phone.

**What you'll see on first open (loading state — task 5.4):**
1. A brief blue spinner on a light-blue background appears for ~1 second
2. The app is silently checking whether a saved login session exists on the device
3. If no session → taken to Login screen automatically
4. If already logged in → taken to Home screen automatically (session remembered across restarts)

**How to test the offline banner (task 5.5):**
1. With the app open, turn on **Airplane Mode** on your phone
2. A red banner appears at the top of every screen: *"No internet connection — data will sync when back online"*
3. Turn Airplane Mode off → banner disappears automatically

**What to confirm:**
- [ ] Spinner appears briefly on app launch before any screen loads
- [ ] Closing the app and reopening takes you straight to Home (not Login) without another login prompt
- [ ] Airplane Mode shows the red offline banner; restoring network hides it



## Phase 6 — Mobile: Login Screen

| # | Task | Description | Done |
|---|---|---|---|
| 6.1 | **Login screen UI** | Email + password fields, "Sign In" button, branded header | [x] |
| 6.2 | **Form validation** | Required fields checked, email format validated, inline error messages | [x] |
| 6.3 | **Call POST /auth/login** | Credentials sent to server, JWT stored securely on device | [x] |
| 6.4 | **Error handling** | Wrong password shows "Invalid email or password"; no network shows "Could not connect to server" | [x] |
| 6.5 | **Mobile UX** | Button disabled and spinner shown during login; keyboard handled correctly | [x] |

### ▶ How to Run — Phase 6

> **Prerequisite:** The server must be running (`start-backend.sh`). Open the app in Expo Go. If you're already logged in, tap **Logout** (top-right of Home) to reach the login screen.

**What the login screen looks like:**
- Blue "SalesTrack" heading with "Field Sales & Location Tracking" subtitle
- Email and password fields in a white card
- A blue "Sign In" button

**Test it step by step:**

1. **Empty fields** — leave both blank and tap Sign In → red *"Email is required"* and *"Password is required"* appear inline under each field
2. **Bad email format** — type `notanemail` → tap Sign In → red *"Enter a valid email"* under the email field
3. **Wrong password** — enter `admin@salestrack.com` with password `wrongpass` → tap Sign In → the button shows a spinner briefly, then a red *"Login Failed — Invalid email or password"* popup
4. **Server off / no network** — (optional) stop the server and try to log in → *"Could not connect to server. Check your network."* popup
5. **Correct login** — enter `admin@salestrack.com` / `admin123` → button greys out with a spinner, then you move to the next screen (Consent or Home)

**What to confirm:**
- [ ] Inline red errors appear for empty/invalid fields
- [ ] Button is disabled and shows a spinner during login (cannot double-tap)
- [ ] Wrong password shows the correct message
- [ ] Correct login proceeds to the next screen

**Test accounts:**
- Admin: `admin@salestrack.com` / `admin123`
- *Sales reps are created by the admin via the API — see Phase 10*

---

## Phase 7 — Mobile: Consent & Permission Screen *(CRITICAL — Privacy)*

| # | Task | Description | Done |
|---|---|---|---|
| 7.1 | **Consent screen UI** | Scrollable Terms & Conditions with clear explanation of what is tracked and why | [x] |
| 7.2 | **Consent gate** | Consent stored per user — shown only once per install, never again after accepting | [x] |
| 7.3 | **Foreground permission** | Requests "While Using the App" location permission first | [x] |
| 7.4 | **Background permission** | Requests "Always Allow" location permission — required for background tracking | [x] |
| 7.5 | **Permission denial handling** | If denied: non-dismissable alert explains why it's required, with "Open Settings" button. *(Code done; manual test deferred to the dev build — see "Deferred Tests" at the end.)* | [ ] |
| 7.6 | **Fetch config from server** | Tracking intervals fetched and cached after consent is given | [x] |

### ▶ How to Run — Phase 7

> This screen appears automatically after the **first** login of any user on a device. Because the admin account has already consented, the easiest way to see it fresh is to log in as a **brand-new sales rep**.

**Step 1 — Create a test sales rep** (so you get a fresh, un-consented account)

1. On your computer go to **http://localhost:8000/docs**, log in and authorise as admin
2. `POST /admin/users` → Try it out → body:
   ```json
   {
     "full_name": "Test Rep",
     "email": "rep@salestrack.com",
     "password": "rep12345",
     "role": "sales_rep"
   }
   ```
3. Execute → a `201` confirms the account was created

**Step 2 — Log in as that rep on the phone**

1. If you're logged in as admin, tap **Logout**
2. Log in with `rep@salestrack.com` / `rep12345`
3. Because this user has never consented, the **Consent screen** appears

**Step 3 — Walk through the consent screen**

1. Blue header reads "Location Consent"
2. Scroll through the cards: *why* location is collected, *what* is collected, *how* it's used, and the rep's rights
3. Tap **"I Understand & Accept"**
4. A system dialog appears: **"Allow while using the app"** → tap Allow
   *(In Expo Go only the foreground dialog appears — the "Always Allow" background prompt is skipped, which is expected. A real build also asks for "Always".)*
5. After accepting → taken to the **Home** screen

**Step 4 — Confirm it's remembered (consent gate)**

1. Tap **Logout**, then log back in as `rep@salestrack.com`
2. You go **straight to Home** — the consent screen does not appear again ✅

**Step 5 — Confirm config was fetched (task 7.6)**

- The tracking intervals are fetched from the server and cached on the device right after you accept. Nothing to tap — this just means the app now knows how often to record (5 min) and sync (10 min) using the server's settings rather than guessing.

**Step 6 — (Optional) Test permission denial**

1. To see the denial handling, create another fresh rep, log in, and tap **"I Understand & Accept"** but choose **"Don't Allow"** on the system dialog
2. A pop-up explains the app can't work without location, with an **"Open Settings"** button

> **Important for privacy compliance:** No location is ever recorded before consent is given and foreground permission is granted.

**What to confirm:**
- [ ] Fresh rep login shows the consent screen
- [ ] Accepting → location permission prompt → Home
- [ ] Logging out and back in as the same rep skips consent (goes straight to Home)
- [ ] Denying permission shows the explanation + Open Settings

---

## Phase 8 — Mobile: Background Location Tracking

| # | Task | Description | Done |
|---|---|---|---|
| 8.1 | **Define background task** | `SALESTRACK_LOCATION_TASK` registered with Expo Task Manager | [x] |
| 8.2 | **Start background tracking** | Begins recording GPS every 5 minutes (configurable) after consent | [x] |
| 8.3 | **Local queue (offline cache)** | Every GPS point is saved to the phone first, then uploaded | [x] |
| 8.4 | **Sync worker** | Every 10 minutes, queued points are sent to the server | [x] |
| 8.5 | **Stop tracking on logout** | Background tracking stops the moment the user logs out | [x] |
| 8.6 | **Live location display** | Current coordinates shown on Home screen with reverse geocoded address | [x] |

### ▶ How to Run — Phase 8

> **What's testable in Expo Go vs the dev build.** In Expo Go, tracking runs in **foreground mode** — it records while the app is open on screen. True background tracking (app closed, with the persistent notification) only works in a development build and is deferred to test **T.2**. Everything below is testable in Expo Go now.

**Prerequisite:** logged in as the test rep (`rep@salestrack.com`) who has consented and granted location.

**Step 1 — Live location shows immediately (task 8.6)**
- On the Home screen you should see your **current coordinates** and, just below, a **street address** (reverse-geocoded). This confirms live location display works.

**Step 2 — Tracking status (task 8.2)**
- The status card shows a green dot and **"Tracking active (only while app is open)"** — this is the correct Expo Go (foreground) state.

**Step 3 — Points record and queue (tasks 8.2 + 8.3)**
- Keep the app open. The app records a GPS point on the server's interval (every 5 min by default). The **"Pending points"** counter reflects points waiting to upload.
- *Tip for faster testing:* you don't have to wait — the sync behaviour can be checked immediately with the Sync Now button (next step).

**Step 4 — Sync worker + manual sync (task 8.4)**
- Tap **"Sync Now"** → any pending points upload, the counter drops toward **0**, and **"Last sync"** updates to the current time.
- On your computer, `GET /admin/locations/live` in Swagger should show this rep's latest coordinates.

**Step 5 — Offline cache (task 8.3)**
- Turn on **Airplane Mode** with the app open → the red offline banner appears, and points keep queueing locally ("Pending points" climbs).
- Turn Airplane Mode off → tap **Sync Now** → pending drops to 0 and the points appear on the server. *(Nothing is lost offline.)*

**Step 6 — Stop on logout (task 8.5)**
- Tap **Logout** → tracking stops (a final sync runs first). Logging back in restarts it.

**What to confirm:**
- [ ] Coordinates + address shown on Home
- [ ] Status reads "Tracking active (only while app is open)"
- [ ] Sync Now uploads and updates "Last sync"; points appear in `/admin/locations/live`
- [ ] Airplane Mode queues points locally; restoring network + Sync Now uploads them
- [ ] Logout stops tracking

> **Deferred to dev build (T.2):** app-closed background recording + the persistent "SalesTrack — Location tracking is active" notification.

---

## Phase 9 — Mobile: Home Screen

| # | Task | Description | Done |
|---|---|---|---|
| 9.1 | **Home screen layout** | Shows user name, tracking status (green/red dot), current coordinates, last sync time, queue count | [x] |
| 9.2 | **Manual sync button** | "Sync Now" — immediately uploads all pending location data | [x] |
| 9.3 | **Mini map view** | Embedded map showing current location pin | [x] *(placeholder in Expo Go — real map deferred to T.4)* |
| 9.4 | **Logout button** | Top-right header: stops tracking, clears session, returns to Login | [x] |
| 9.5 | **Tracking indicator** | Green dot = tracking active, red dot = inactive | [x] |

### ▶ How to Run — Phase 9

> The Home screen is what the sales rep sees every time they open the app after initial setup.

**What's on the screen:**

| Element | What it means |
|---|---|
| Name greeting (e.g. "Hello, John") | Confirms who is logged in |
| Green dot + "Tracking active (only while app is open)" | GPS is being recorded (foreground mode in Expo Go) |
| Red dot + "Tracking inactive" | Something went wrong — location permission may have been revoked |
| Latitude / Longitude numbers | Current GPS position |
| Address below the coordinates | Human-readable street name (e.g. "Main Street, Johannesburg") |
| **Map** below the address | Mini map with a pin at your location *(see note on Expo Go below)* |
| "Pending points: 3" | 3 GPS readings are queued to upload |
| "Last sync: 10:42:15" | Last time data was successfully sent to the server |
| **Sync Now** button | Tap to upload immediately instead of waiting |
| **Logout** (top right) | Ends the session and stops all tracking |

**About the mini map (task 9.3):**
- We built it with **expo-maps** (native Apple/Google maps).
- Native maps **cannot run in Expo Go**, so in Expo Go you'll see a dashed **"Map preview — appears in the installed app"** placeholder where the map goes. That's expected, not a bug.
- The real map with your location pin renders once we move to a **development build** — tracked as deferred test **T.4**.

**What to confirm now (in Expo Go):**
- [ ] Greeting shows your name
- [ ] Status dot + text correct
- [ ] Coordinates + address shown
- [ ] Map placeholder card appears below the address (real map comes in the dev build)
- [ ] "Pending points" and "Last sync" update after Sync Now
- [ ] Logout works

---

## Phase 10 — Backend: Admin Endpoints

| # | Task | Description | Done |
|---|---|---|---|
| 10.1 | **GET /admin/users** | Lists all sales reps (admin only) | [x] |
| 10.2 | **POST /admin/users** | Creates a new sales rep account | [x] |
| 10.3 | **GET /admin/locations/live** | Returns the most recent GPS point for every active rep | [x] |
| 10.4 | **PATCH /admin/config** | Update tracking/sync intervals from the server | [x] |
| 10.5 | **FastAPI auto-docs** | `/docs` and `/redoc` available for interactive API testing | [x] |

### ▶ How to Run — Phase 10

> All admin actions are done via the browser at **http://localhost:8000/docs**. Log in as admin first (Phase 3).

**How to create a new sales rep account:**

1. Go to **http://localhost:8000/docs**
2. Authorise with the admin token (Phase 3 instructions)
3. Click **`POST /admin/users`** → "Try it out"
4. Fill in the body:
   ```json
   {
     "full_name": "Jane Smith",
     "email": "jane.smith@company.com",
     "password": "Password123",
     "role": "sales_rep"
   }
   ```
5. Click "Execute" — the account is created instantly
6. Jane can now log in on her phone with those credentials

**How to see where all reps are right now:**

1. Click **`GET /admin/locations/live`** → "Try it out" → "Execute"
2. You get a list of every rep with their most recent GPS coordinates and the time it was recorded

**How to see all rep accounts:**

1. Click **`GET /admin/users`** → "Try it out" → "Execute"
2. Shows full name, email, role, and whether the account is active

---

## Phase 11 — Testing on a Real Phone

| # | Task | Description | Done |
|---|---|---|---|
| 11.1 | **Run FastAPI server** | Start server on local network, accessible to the test phone — via Node proxy (see SETUP-AND-WORKAROUNDS.md) | [x] |
| 11.2 | **Set `API_BASE_URL`** | Update `mobile/.env` with your machine's local IP address | [x] |
| 11.3 | **Run Expo dev server** | `npx expo start` → QR code displayed in terminal | [x] |
| 11.4 | **Install Expo Go** | Tester downloads **Expo Go** from App Store / Google Play | [x] |
| 11.5 | **Scan QR → test full flow** | Login → Consent → Permissions → Home → location verified on server ✅ | [x] |
| 11.6 | **Test offline caching** | Airplane mode → move around → restore network → verify all points uploaded | [x] |

### ▶ How to Run — Phase 11

> **This is the complete guide to getting the app onto a real phone for the first time.**

> **⚠️ Gotchas we hit (read first):**
> - **Always use the full path** in `cd` commands below (they start with `/Users/...`). A relative path like `cd "Desktop/..."` only works from your home folder and will fail with "no such file or directory" otherwise.
> - **macOS firewall:** the backend runs through a Node proxy (`start-backend.sh`) specifically because this Mac is managed (MDM) and the Python firewall rule is locked to "Block". Do **not** try to run uvicorn directly on port 8000 — the phone will never reach it. If you see "Could not connect to server", confirm `start-backend.sh` is still running and your `.env` IP hasn't changed.
> - **Expo Go limitation:** background tracking (app closed/minimised) does **not** run in Expo Go. Location is only recorded **while the app is open**. Full background tracking needs a development build (see note at the end of this section).

---

#### Before you start — your IP is already configured

Your phone and computer must be on the **same WiFi network**.

Your machine's current IP (`192.168.178.27`) is already set in `mobile/.env`. If your network changes, re-check it with:
```
ipconfig getifaddr en0
```
and update the `EXPO_PUBLIC_API_BASE_URL` line in `mobile/.env` to match.

---

#### Step 1 — Confirm the mobile `.env` file

The file at `mobile/.env` should contain your machine's IP:
```
EXPO_PUBLIC_API_BASE_URL=http://192.168.178.27:8000
```
*(This is already set. Only change it if your network IP changed.)*

---

#### Step 2 — Start the server

Open Terminal and run the one-line backend launcher (starts both the Python API and the Node proxy together):
```
"/Users/I757135/Desktop/Personal/Projects/Location Tracker/server/start-backend.sh"
```
You'll see "Backend is up" when it's ready. Leave this terminal open.

> **Why `start-backend.sh` and not plain uvicorn?** On this Mac the firewall blocks Python from accepting incoming connections (it's managed/MDM-locked and can't be changed). The script starts Python on localhost-only port 8001, and a Node reverse proxy on port 8000 which the phone can reach. The mobile app always talks to port 8000 and is unaware of the split. See `SETUP-AND-WORKAROUNDS.md` for the full explanation.

---

#### Step 3 — Start the mobile app

Open a **second** Terminal window, run:
```
cd "/Users/I757135/Desktop/Personal/Projects/Location Tracker/mobile"
npx expo start --clear
```

A QR code will appear in the terminal.

---

#### Step 4 — Open on your phone

**On iPhone:**
1. Open the built-in **Camera** app
2. Point it at the QR code on your screen
3. Tap the notification that appears at the top — it will ask you to open in **Expo Go**
4. If you don't have Expo Go: search "Expo Go" in the App Store and install it first

**On Android:**
1. Open the **Expo Go** app (install from Google Play if needed)
2. Tap "Scan QR code" and scan the code on your screen

> **If a macOS dialog pops up** asking whether "Python" may accept incoming network connections → click **Allow**. Without this, login will fail with "Could not connect to server".

---

#### Step 5 — Test the full flow

The app will load on your phone. Walk through this checklist:

- [ ] Login screen appears
- [ ] Enter `admin@salestrack.com` / `admin123` → tap Sign In
- [ ] Consent screen appears — scroll down and tap "I Understand & Accept"
- [ ] Permission dialog(s) appear — tap Allow (select "While Using the App" is enough in Expo Go)
- [ ] Home screen appears with your current coordinates and street address
- [ ] Status shows **"Tracking active (only while app is open)"** — this is correct for Expo Go
- [ ] On your computer go to `http://localhost:8000/docs` → `GET /admin/locations/live` → confirm your location appears

---

#### Step 6 — Test offline caching *(keep the app open — Expo Go only tracks while open)*

- [ ] With the app open on the Home screen, turn on **Airplane Mode**
- [ ] Wait a few minutes with the app visible — GPS points are recorded locally even with no internet
- [ ] Watch "Pending points" climb
- [ ] Turn off Airplane Mode
- [ ] Tap **"Sync Now"**
- [ ] Confirm "Pending points" drops to 0
- [ ] Check `/admin/locations/live` on the server — new points should appear

---

> **Want background tracking (app closed)?** That requires a development build instead of Expo Go. Re-run this phase choosing the "Dev build" path: `npx expo run:android` / `npx expo run:ios` (needs Android Studio / Xcode), or `eas build --profile development` (cloud, needs a free Expo account).

---

## Phase 12 — Pause Tracking (rep privacy + admin transparency)

> **Goal:** A sales rep can **pause** tracking temporarily (e.g. a lunch break) without logging out. Logout still kills tracking completely; Pause temporarily stops it and auto-resumes. Every pause/resume is logged on the server so the admin can see a rep is *deliberately* paused (not crashed/offline).

| # | Task | Description | Done |
|---|---|---|---|
| 12.1 | **Server: pause event model** | `PauseEvent` table — `user_id`, `action` (pause/resume), `reason`, `paused_until`, `event_timestamp` | [x] |
| 12.2 | **Server: POST /location/pause** | Logs a pause event; accepts optional `duration_minutes` and `reason`; returns `paused_until` | [x] |
| 12.3 | **Server: POST /location/resume** | Logs a resume event; clears the paused state | [x] |
| 12.4 | **Server: admin sees pause status** | `GET /admin/locations/live` includes `is_paused` + `paused_until` + `reason` per rep | [x] |
| 12.5 | **Mobile: pause/resume in hook** | `useLocationTracking` gains `pauseTracking(minutes?, reason?)` and `resumeTracking()`; stops/starts the watcher and persists pause state to AsyncStorage | [x] |
| 12.6 | **Mobile: auto-resume** | When a timed pause elapses, tracking resumes automatically (checked on app open + on a timer) | [x] |
| 12.7 | **Mobile: Pause UI on Home** | Pause button with presets (30 min / 1 hour / Until I resume), a yellow "Paused — resumes at HH:MM" badge, and a Resume button | [x] |

> **Expo Go limitation (same as Phase 11):** a timed pause can only guarantee it resumes *exactly* on time in a real background build. In Expo Go the timer pauses when the app is closed, so a timed pause resumes the next time the app is opened rather than precisely at the chosen minute. Not a blocker for testing — just expected behaviour until the dev build.

### ▶ How to Run — Phase 12

> The Pause button sits inside the Tracking Status card on the Home screen.

**To test Pause Tracking:**

1. Log in and reach the Home screen — confirm the green dot and "Tracking active" status
2. Tap **"Pause Tracking"**
3. An options sheet appears — choose:
   - **30 minutes** — tracking stops; a yellow badge shows "Paused — resumes at HH:MM"
   - **1 hour** — same, with a 1-hour countdown
   - **Until I resume** — tracking stops until you tap Resume (no time limit)
4. The dot turns **orange**; the badge appears; "Pause Tracking" is replaced by **"Resume Tracking"**
5. Tap **"Resume Tracking"** — dot turns green again, badge disappears, tracking restarts

**To test timed auto-resume (foreground):**

1. Tap "Pause Tracking" → choose "30 minutes"
2. Keep the app open — at the 30-minute mark the dot will turn green automatically
3. *(In Expo Go the timer only counts while the app is open — true background auto-resume is deferred test T.3)*

**To test server-side visibility:**

1. Open **http://localhost:8000/docs**, authorise as admin
2. Call `GET /admin/locations/live` — while the rep is paused, the response will include `"is_paused": true` and `"paused_until"` for that rep
3. Call `POST /location/pause` and `POST /location/resume` directly if you want to test the API independently

---

## Deferred Tests (require a development build, not Expo Go)

> These features are **built** but can only be fully verified on a real development build (not Expo Go). Run this checklist once we move to `eas build --profile development` / `expo run`.

| # | Test | Why it needs a dev build |
|---|---|---|
| T.1 | **7.5 — Permission denial** | Revoke location for the app → tap "I Understand & Accept" → confirm the "Location Permission Required" alert with "Open Settings" appears. Deferred by choice while on Expo Go. |
| T.2 | **8.x — True background tracking** | With the app **closed/minimised**, confirm GPS points keep recording and the persistent "SalesTrack — Location tracking is active" notification shows. Expo Go cannot do this. |
| T.3 | **12.6 — Timed pause auto-resume** | Pause for e.g. 2 minutes, close the app, confirm tracking resumes **exactly** when the timer elapses (not just on next app open). |
| T.4 | **9.3 — Mini map renders** | Confirm the Home-screen map shows your location pin. iOS (Apple Maps) needs no key; **Android (Google Maps) requires a Google Maps API key** added to the `expo-maps` config in `app.json` before the map will display. |

---

## Phase 13 — Admin Web Dashboard

| # | Task | Description | Done |
|---|---|---|---|
| 13.1 | **Login page** | Password-protected — admin must sign in before seeing anything | [x] |
| 13.2 | **Live locations page** | Table of all reps with coordinates, last seen, time at location, pause status — auto-refreshes every 30 s | [x] |
| 13.3 | **Rep management page** | List all reps, create new rep, deactivate / reactivate per row | [x] |
| 13.4 | **Config page** | Form to update location and sync intervals; changes take effect on next app open | [x] |
| 13.5 | **Backend: PATCH /admin/users/{id}** | Partial-update endpoint for full_name, is_active, role — prevents admin self-deactivation | [x] |

### ▶ How to Run — Phase 13

> The dashboard is a separate web app in `dashboard/`. It talks to the same FastAPI backend as the mobile app.

**First time only — install dependencies:**
```zsh
cd "/Users/I757135/Desktop/Personal/Projects/Location Tracker/dashboard"
npm install
```

**Start the dashboard (every time):**
```zsh
cd "/Users/I757135/Desktop/Personal/Projects/Location Tracker/dashboard"
npm run dev
```
Then open **http://localhost:5173** in a browser.

**The backend must also be running** (same as always):
```zsh
/Users/I757135/Desktop/Personal/Projects/Location\ Tracker/server/start-backend.sh
```

**Login:** use your admin credentials — `admin@salestrack.com` / `admin123`

**What to verify:**

| Page | URL | What to check |
|---|---|---|
| Login | `/login` | Login with admin credentials → lands on Live Locations |
| Live Locations | `/live` | Table shows reps with coordinates, "Time at Location" ticks up, Status badge (Active / Paused) |
| Rep Management | `/reps` | List of all reps; tap "+ Add Rep" → fill form → new rep appears; "Deactivate" greys out the row |
| Config | `/config` | Current intervals shown; change a value → "Save Settings" → success toast |
| Logout | sidebar | Clears session, returns to login screen |

---

## Phase 14 — Admin Dashboard: Reports & Visualization

> **Goal:** Give the admin a dedicated analytics page — KPI tiles, charts of GPS activity, and data export to CSV / Excel. Sales-activity charts (contacts, samples, sales) are stubbed here and light up once Phase 15 (Activity Logging) ships.

| # | Task | Description | Done |
|---|---|---|---|
| 14.1 | **Backend: date-range filter** | `GET /location/history/{user_id}` gains optional `from_date` / `to_date` query params | [x] |
| 14.2 | **Reports page + nav** | New `/reports` route and sidebar link in the dashboard | [x] |
| 14.3 | **KPI tiles** | Total Reps, Active Today, Points Today, Points This Week | [x] |
| 14.4 | **Chart: points per rep** | Horizontal bar chart, all-time GPS points per rep (recharts) | [x] |
| 14.5 | **Chart: activity over time** | Line chart, daily points with 7/14/30-day range + per-rep selector | [x] |
| 14.6 | **Chart: activity by hour** | Bar chart, GPS points by hour of day (last 7 days, all reps) | [x] |
| 14.7 | **Export CSV / Excel** | Rep + date-range filter; paginates >500 points; downloads via SheetJS (xlsx) | [x] |
| 14.8 | **Sales-activity placeholder** | Greyed-out tiles previewing Phase 15 metrics (contacts, registrations, samples, sales) | [x] |

### ▶ How to Run — Phase 14

> The backend and dashboard must both be running (see Phase 13). Log in as admin, click **Reports** in the sidebar.

- **KPI tiles** across the top — verify counts against `GET /admin/locations/live` and `/docs`
- **Points per Rep** — one bar per rep, sorted high → low
- **Activity Over Time** — pick a rep or "All Reps", toggle 7d / 14d / 30d; zero days are filled in
- **Activity by Hour** — shows the peak field hours across the team
- **Export** — choose a rep (or All), optional date range, then **Export CSV** or **Export Excel**; opens with columns Rep Name, Email, Lat, Lon, Accuracy, Speed, Captured At, Received At

---

## Deferred (Post-MVP)

| # | Feature | SRS Reference |
|---|---|---|
| D.1 | Biometric login (Face ID / Fingerprint) | FR-1.3 |
| D.2 | Dynamic sales activity logging form | FR-3.1 – FR-3.5 |
| D.3 | Customer SMS via Twilio | FR-4.1 – FR-4.3 |
| D.4 | Admin web dashboard (React) — **done, see Phase 13** | FR-6.1 – FR-6.4 |
| D.5 | Reporting & CSV export — **done, see Phase 14** | FR-7.1 – FR-7.4 |
| D.6 | PostGIS spatial queries | Design Doc recommendation |
| D.7 | LocationHistory table partitioning | Design Doc recommendation |
| D.8 | `UserDevices` table for multi-device | Design Doc recommendation |
| D.9 | Periodic consent re-confirmation | Store a consent date and re-prompt after it expires (e.g. annually) for compliance. Currently consent is once-per-user-per-device with no expiry. |

---

## Implementation Order Rationale

```
Phase 1 (Scaffold) → Phase 2 (DB) → Phase 3 (Auth API) → Phase 6 (Login UI)
         ↓
Phase 4 (Location API) → Phase 7 (Consent Screen) → Phase 8 (Background Tracking)
         ↓
Phase 5 (Nav/Shell) → Phase 9 (Home Screen) → Phase 11 (Phone Test)
```

Each phase produces a shippable slice. After Phase 3+6 you can log in on the phone. After Phase 7+8 you can track location. Phase 11 validates everything on real hardware.
