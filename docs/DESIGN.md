# Wayside: Requirements & Design

| | |
|---|---|
| **Status** | v0.3. Requirements locked; M0 spike done (see §8.6 and `docs/geofence-test-plan.md`) |
| **Last updated** | 2026-11-30 |
| **App name** | **Wayside** (bundle and package ID `com.wayside.app`) |
| **Goal** | A portfolio project: a mobile app that runs entirely on one MacBook (iOS Simulator + Android emulator), built so it can later be scaled out horizontally |

Q11–Q16 were decided by engineering on the product owner's behalf. The reasons are in [§15](#15-resolved-design-decisions-q11q16).

---

## 1. Decision log

These are the answers from the requirements rounds, in Q-numbered order.

| ID | Decision |
|---|---|
| Q1 | Alerts go to people who chose to **watch** a pin. They must work when the app is closed. The **pin creator** sets the alert radius. Any user can stop alerts from a pin. |
| Q2 | Not deployed for now. There's a Play Store account for later, but **no Apple Developer account**. |
| Q3 | "Preferences" means a Settings screen. Users write free-form hashtags, and the app also has built-in tags. The home screen is a map and a list, with a toggle. Pins support reactions and comments. |
| Q4 | **Followers** model. No live location sharing: users only see pins. Posting **anonymously** is allowed. Ages **13+**. Not an App Store release. |
| Q5 | GIFs come from a picker library (GIPHY). Up to **5 photos per pin**. Everything we own runs locally. No offline mode. Users can **delete their account and data**. |
| Q6 | **Q6-B:** you get an alert each time you enter the radius again, as long as you were outside it for at least **30 minutes** first. There is no daily cap. |
| Q7 | **Q7-A:** every follow request has to be approved. Pin visibility is **Public / Followers / Only me**. |
| Q8 | Anonymity is chosen **per pin**. The name is hidden from everyone, including followers. Anonymous pins don't appear on the author's profile. Comments always show the commenter's name. |
| Q9 | Outside services are OK: Google Sign-In, Facebook Login, Google Maps Platform, GIPHY. Facebook Login is built last. |
| Q10 | **Q10-A:** social notifications appear in an in-app inbox that updates live while the app is open (no remote push). The iOS Simulator and the Android emulator are **equally** important targets. |
| Q11 | A pin can have up to **5 photos plus 1 GIF**. Photos can have alt text. GIFs don't autoplay when the OS "Reduce Motion" setting is on. |
| Q12 | Alert radius from **100 m to 3 km**, chosen from **6 fixed steps**. The default is **200 m**. |
| Q13 | A user can watch up to **500** pins. |
| Q14 | **5 fixed reactions.** A tap adds ❤️. A long press, or the screen-reader action, opens the full set. |
| Q15 | Added to Settings: a location and notification **permission status** row, **who can comment**, **GIF autoplay**, and alert **sound and vibration**. |
| Q16 | App name **Wayside**, ID `com.wayside.app`. Icon: concept I11 "footsteps to a spot". (Chosen by the product owner on 2026-11-30, replacing the first working name.) |

---

## 2. Product overview

Users drop **pins** on real-world places. A pin holds text, photos or a GIF, and hashtags. The author picks who can see it (public, followers, or only themselves) and can post it anonymously. If the author turns on **nearby alerts**, anyone who can see the pin can **watch** it. From then on, their phone shows a notification whenever they come within the radius the author set, even if the app is closed.

### 2.1 Goals
- **G1.** Find pins that match your interests, on a map or in a list.
- **G2.** Get reminded at the right place: when you're near a pin you care about.
- **G3.** Privacy by design. The server **never** gets your background location. Visibility and anonymity rules are enforced on the server.
- **G4.** One command starts the whole backend on a Mac, and the code is good enough to show in a portfolio.

### 2.2 Non-goals (for now)
- Live location sharing between users.
- Remote push notifications (APNs/FCM). Deploying to the cloud or publishing to an app store.
- Offline mode. Direct messages. An admin or moderation console. Web client.

---

## 3. Glossary

| Term | Meaning |
|---|---|
| **Pin** | A post fixed to a coordinate. It has text, media, hashtags, visibility, an anonymity flag and optional alert settings. |
| **Visibility** | `public` (any signed-in user), `followers` (the author's approved followers), or `private` (only the author). |
| **Watch** | A user saying "alert me when I'm near this pin". Only possible when the pin has nearby alerts turned on. |
| **Alert radius** | How close you have to be to the pin to get an alert, from 100 m to 3 km. The pin author sets it. |
| **Geofence** | A circular region that iOS or Android monitors **on the phone**. The OS wakes the app when the phone enters or leaves it. |
| **Refresh fence** | An extra geofence centred on the user. Leaving it tells the app to recompute which watched pins to monitor (see §8.3). |
| **Inbox** | The in-app list of social notifications: follow requests, comments, reactions. |

---

## 4. Users & roles

| Role | Description |
|---|---|
| Visitor | Not signed in. Can only see the sign-in and sign-up screens. |
| Member | A signed-in user aged 13+. Everything in this document applies to members. |
| Pin author | A member, for pins they created. Can edit or delete the pin and delete any comment on it. |
| Follower | A member whose follow request the author accepted. Can see the author's `followers` pins. |

Following works in one direction. If A follows B, A sees B's followers-only pins. B doesn't see A's unless B also follows A.

---

## 5. Functional requirements

Each requirement has an ID (FR-*area*-*n*) so code, tests and issues can refer to it.

### 5.1 Authentication (AUTH)
| ID | Requirement |
|---|---|
| FR-AUTH-1 | Sign up with email and password. The password must be at least 10 characters. A 6-digit verification code is sent by email. Locally, Mailpit catches the email instead of sending it. |
| FR-AUTH-2 | Sign in with Google. The app gets an ID token from Google and the backend verifies it. |
| FR-AUTH-3 | Sign in with Facebook. The app gets a token from Facebook and the backend verifies it with Meta. *Built last.* |
| FR-AUTH-4 | If a Google or Facebook sign-in uses a **verified** email that already has an account, link it to that account. Otherwise create a new account. |
| FR-AUTH-5 | Sign-up includes an age check. The user enters a date of birth. Under 13 is refused. We store only `ageVerifiedAt`, never the date of birth itself. |
| FR-AUTH-6 | On first sign-up, the user picks a unique **@username** and a display name. |
| FR-AUTH-7 | Forgot password: an emailed code lets the user set a new password. Resetting it signs out every device. |
| FR-AUTH-8 | The user stays signed in through refresh tokens. Signing out ends the session on that device. |

### 5.2 Profile & account (ACC)
| ID | Requirement |
|---|---|
| FR-ACC-1 | Edit display name, username, bio (up to 160 characters) and avatar. |
| FR-ACC-2 | A profile shows avatar, name, bio, follower and following counts, and the pins **this viewer is allowed to see**. Anonymous pins never appear on a profile. |
| FR-ACC-3 | Manage linked sign-in methods. Change password (email accounts). |
| FR-ACC-4 | **Delete account.** The user must sign in again first. Deletion is permanent and cannot be undone. It removes the user, their pins, media files, comments, reactions, follows, watches, blocks, notifications and sessions. Details in §10.4. |

### 5.3 Follow (FOL)
| ID | Requirement |
|---|---|
| FR-FOL-1 | Search for users by username or display name. |
| FR-FOL-2 | Send a follow request. Every request needs approval (Q7-A). The requester can cancel a pending request. |
| FR-FOL-3 | Accept or decline incoming requests. The requester gets an inbox notification when accepted. Declining is silent. |
| FR-FOL-4 | Unfollow someone, or remove one of your followers. |
| FR-FOL-5 | See your followers, who you follow, and pending requests (incoming and outgoing). |

### 5.4 Pins (PIN)
| ID | Requirement |
|---|---|
| FR-PIN-1 | Create a pin. Choose the place by dropping it at your current location, long-pressing the map, or searching for a place (Google Places). |
| FR-PIN-2 | Content: text up to 2,000 characters, **0–5 photos** (each with optional **alt text** up to 250 characters), **0–1 GIF** from GIPHY, and **0–10 hashtags**. A pin needs at least some text, a photo or a GIF. The author can reorder photos. The GIF always comes after the photos (Q11). |
| FR-PIN-2a | GIFs autoplay unless the OS **Reduce Motion** setting is on or the GIF autoplay setting is off. When they don't autoplay, a play button is shown. GIFs use GIPHY's title as their screen-reader label. |
| FR-PIN-3 | Visibility: `public`, `followers` or `private`. The default comes from Settings. |
| FR-PIN-4 | An "Post anonymously" toggle. Anonymous pins show the author as **"Anonymous"** to everyone except the author. The API never sends the author's ID to anyone else. |
| FR-PIN-5 | Nearby alerts: a toggle ("Let people get alerts near this pin") plus the **alert radius**. The radius is picked from **6 fixed steps**: 100 m, 200 m, 500 m, 1 km, 2 km and 3 km, shown in imperial as 330 ft, 650 ft, 0.3 mi, 0.6 mi, 1.2 mi and 1.9 mi. The default is 200 m. A preview circle on the map shows the radius. Fixed steps are easier to use with a screen reader and on a small touchscreen than a free slider, and every step is at least 100 m, which Android geofencing needs to be reliable (Q12). |
| FR-PIN-6 | The author can edit text, media, hashtags, visibility, anonymity and alert settings. The **location can't change** after creation, because people watching the pin rely on it. |
| FR-PIN-7 | The author can delete the pin. Its comments, reactions, watches and media go with it. |
| FR-PIN-8 | Hashtags are stored in lowercase, without the `#`, using only `[a-z0-9_]`, up to 30 characters each. While typing, suggestions come from about 12 **built-in tags** (e.g. `food`, `coffee`, `viewpoint`, `hike`, `art`, `history`, `nightlife`, `shopping`, `event`, `hidden_gem`, `photo_spot`, `pets`) and from popular user tags. |
| FR-PIN-9 | Photos lose their EXIF metadata, including GPS, before they're stored. |

### 5.5 Discovery: map & list (DIS)
| ID | Requirement |
|---|---|
| FR-DIS-1 | The home screen shows a **map** or a **list**, with a toggle. The last choice is remembered. |
| FR-DIS-2 | The map shows the visible pins in the current view. Pins close together are grouped into clusters. Tapping a pin opens a preview card, and tapping the card opens the pin. |
| FR-DIS-3 | The list shows pins near the map centre or your location. It can be sorted by **nearest** or **newest** and scrolls endlessly. |
| FR-DIS-4 | Filters: **source** (Everyone / Following / Mine), **tags** (any of the chosen tags), **posted within** (any time, 24 h, 7 d, 30 d) and **distance** (list view only). The defaults come from Settings, and a filter sheet on the home screen overrides them for the current session. |
| FR-DIS-5 | A user never sees a pin they aren't allowed to see. The server enforces this in one shared policy (§10.1). |
| FR-DIS-6 | Tapping a hashtag shows pins with that tag. |

### 5.6 Watching & nearby alerts (ALR)
| ID | Requirement |
|---|---|
| FR-ALR-1 | Any user who can see a pin with alerts turned on can **Watch** it, including the pin's author. **Unwatch** (stop alerts) works from the pin, from the "Watching" list, or from the alert notification itself. |
| FR-ALR-2 | Alerts reach the user even when the app is in the background or closed (Q1). The app asks for the "Always" or "Allow all the time" location permission only at the moment the user first watches a pin, after a screen explaining why. |
| FR-ALR-3 | **Re-alert rule (Q6-B):** entering a watched pin's radius triggers an alert, unless the user left that radius **less than 30 minutes ago**. Being inside the radius when monitoring begins doesn't trigger an alert. There is no daily cap. See §8.4. |
| FR-ALR-4 | An alert shows the pin's text or place name and how far away it is. Tapping it opens the pin. |
| FR-ALR-5 | Settings has an "all nearby alerts" switch and optional **quiet hours**. Alerts that would fire during quiet hours are dropped, not saved for later. |
| FR-ALR-6 | A "Watching" screen lists watched pins, their distance and a stop-alerts button. A user can watch up to **500** pins (Q13). At the limit, the Watch button explains why it's disabled and links to the Watching list. Sorting that list by "farthest" makes cleanup easy. |
| FR-ALR-7 | A watch ends automatically if the viewer can no longer see the pin, the author turns off alerts, or the pin is deleted. The app drops it at the next watch-list sync. |
| FR-ALR-8 | **The server never gets the user's location in the background.** It only sees a location the app sends while you're actively using it, such as a map search, and it doesn't store that location. |

### 5.7 Reactions & comments (SOC)
| ID | Requirement |
|---|---|
| FR-SOC-1 | React to a pin with one emoji from a fixed set: ❤️ 👍 😂 😮 🔥 (Q14). Each user has one reaction per pin. **A tap** adds ❤️, or removes your reaction if you already have one. **A long press** opens the picker to choose or change one. Screen readers get the same options as named custom actions ("Like", "Choose reaction"), so nothing depends on a gesture. The pin shows the top 3 emoji and the total count, and tapping the count shows who reacted. |
| FR-SOC-2 | Comment on a pin, up to 500 characters. Comments are a flat list, oldest first, with endless scrolling. |
| FR-SOC-3 | A commenter can delete their own comments. A pin author can delete any comment on their pin. |
| FR-SOC-4 | When the author of an anonymous pin comments on it, the comment shows **"Author"** instead of their name, so their identity stays hidden (Q8). |
| FR-SOC-5 | Anyone who can see a pin can react to it. Commenting also depends on the author's **"Who can comment"** setting: *Anyone who can see the pin* (the default), *Followers only*, or *No one*. The setting applies to the author's existing pins as well as new ones. |

### 5.8 Inbox (NTF)
| ID | Requirement |
|---|---|
| FR-NTF-1 | Inbox entries are created for: follow request received, follow request accepted, comment on your pin, and reaction on your pin. |
| FR-NTF-2 | While the app is open, new entries arrive live over a WebSocket and the tab badge updates. When the app is closed, nothing is sent (Q10-A). The inbox loads when the app is next opened. |
| FR-NTF-3 | Mark one entry or all entries as read. Entries are deleted after 90 days. |
| FR-NTF-4 | Settings has an on/off switch for each entry type. |
| FR-NTF-5 | Reactions on the same pin within one hour are grouped into one entry ("Sam and 3 others reacted"). |

### 5.9 Settings (SET)
Settings are stored on the server, so they follow the user to any device. The settings that alerts depend on are also stored on the phone, because the background task can't reach the network reliably.

| Section | Setting | Default |
|---|---|---|
| Home | Default view | Map |
| Home | Default source filter | Everyone |
| Home | Default tag filter | None |
| Home | Default "posted within" | Any time |
| Home | List distance | 5 mi |
| Home | List sort | Nearest |
| New pins | Default visibility | Followers |
| New pins | Nearby alerts on by default | On |
| New pins | Default alert radius | 200 m (650 ft) |
| New pins | Watch my own new pins automatically | On |
| Nearby alerts | **Permission status**: shows whether background location and notifications are allowed, with a "Fix in system settings" button | — |
| Nearby alerts | All nearby alerts | On |
| Nearby alerts | Quiet hours | Off (e.g. 22:00–07:00 when turned on) |
| Nearby alerts | Alert sound, Alert vibration | On, On |
| Nearby alerts | Watching list (shortcut) | — |
| Inbox | Switches per entry type (follow requests, follow accepted, comments, reactions) | All on |
| Privacy | Who can comment on my pins | Anyone who can see the pin |
| Privacy | Blocked users | (list) |
| Display | Units | Imperial |
| Display | Appearance | System |
| Display | GIF autoplay | Follow system (off when Reduce Motion is on) · Always · Never |
| Account | Email, password, linked logins, sign out, **Delete account** | — |

### 5.10 Safety (SAF)
| ID | Requirement |
|---|---|
| FR-SAF-1 | **Block** a user. This removes follows in both directions, and from then on neither user can see the other's pins, comments or profile, or follow, comment on or react to the other's content. It also applies to anonymous pins, because the server knows who wrote them. |
| FR-SAF-2 | **Report** a pin, comment or user, with a reason. Reports are only stored. There's no admin screen in this version. |

---

## 6. Non-functional requirements

| ID | Area | Requirement |
|---|---|---|
| NFR-1 | Privacy | The server never receives background location (FR-ALR-8). Photos lose their EXIF data. For anonymous pins, the author's identity is never sent to anyone else. Private media is only reachable through short-lived signed URLs. |
| NFR-2 | Battery | Watching pins uses only the OS's built-in geofencing, which runs on low-power hardware. There's no continuous GPS tracking in the background. |
| NFR-3 | Speed (local) | p95 API latency under 150 ms for map and list queries with 50k seeded pins on the M5 Pro. The map shows its first pins within 1 s of opening the app. |
| NFR-4 | Security | Passwords hashed with argon2id. Access tokens last 15 minutes. Refresh tokens rotate and are revoked if reused. All input is validated. Login and signup are rate-limited. No secrets in the repo: there's a `.env.example`, and the real `.env` is gitignored. |
| NFR-5 | Reliability | Geofences are registered again on every app launch and every watch-list change. The rule that decides whether to alert is a pure function with unit tests. |
| NFR-6 | Accessibility | Screen-reader labels on all interactive elements. Supports Dynamic Type and font scaling. Light and dark themes. |
| NFR-7 | Code quality | TypeScript strict mode everywhere. Request and response schemas are shared between app and API. CI-ready lint, test and type-check scripts. |
| NFR-8 | Ready to scale | The API stores no per-instance state. Sessions and rate limits live in Redis, and WebSocket messages can be fanned out between instances through Redis. File storage uses the S3 API. Moving to the cloud means changing configuration, not rewriting code (§13). |

---

## 7. Architecture

### 7.1 System context

```mermaid
flowchart LR
  subgraph Phone["iOS Simulator / Android Emulator"]
    App["Expo React Native app"]
    OS["OS geofencing + local notifications"]
    App <--> OS
  end

  subgraph Mac["Docker on MacBook"]
    API["NestJS API<br/>REST + Socket.IO"]
    Worker["BullMQ worker<br/>(same codebase)"]
    Mongo[("MongoDB<br/>replica set")]
    Redis[("Redis")]
    Storage[("SeaweedFS<br/>S3-compatible")]
    Mail["Mailpit"]
  end

  subgraph Ext["Free-tier external services"]
    G["Google Sign-In"]
    FB["Facebook Login"]
    GM["Google Maps SDK<br/>Places / Geocoding"]
    GIPHY["GIPHY API"]
  end

  App -- "HTTPS REST / WS" --> API
  App -- "presigned PUT/GET" --> Storage
  App -- "map tiles" --> GM
  App -- "OAuth" --> G
  App -- "OAuth" --> FB
  API --> Mongo
  API --> Redis
  API --> Storage
  API --> Mail
  API -- "verify tokens" --> G
  API -- "verify tokens" --> FB
  API -- "proxy search" --> GM
  API -- "proxy search" --> GIPHY
  Worker --> Mongo
  Worker --> Redis
  Worker --> Storage
```

The backend is **one NestJS codebase built from modules**. It runs as two processes: the HTTP and WebSocket API, and a background worker. Both start from `docker compose` or `pnpm dev`. Separate services would add complexity without benefit at this size, and module boundaries keep it possible to split later.

### 7.2 Tech stack

| Layer | Choice | Why |
|---|---|---|
| Monorepo | pnpm workspaces + Turborepo | Shared types and schemas between app and API, and one command to lint and test everything. |
| Mobile | Expo (latest stable SDK at scaffold time) with **dev builds** built locally (`expo run:ios` / `run:android`) | Background location needs native code, which Expo Go can't run. Local builds need no Apple account. |
| Styling | NativeWind (Tailwind for React Native) | Matches the Tailwind skill set. |
| Navigation | Expo Router | File-based routes and deep links (needed for opening a pin from an alert). |
| Server state | TanStack Query | Caching, endless scrolling, optimistic reactions. |
| Client state | Zustand | Lightweight state for filters and the session. |
| Maps | `react-native-maps` with `PROVIDER_GOOGLE` on both platforms, clustering via `supercluster` | The same map look on iOS and Android, as you requested. |
| Location | `expo-location` (geofencing) + `expo-task-manager` | Region monitoring that keeps working after the app is closed. |
| Notifications | `expo-notifications`, **local notifications only** | Works without APNs or FCM (Q2, Q10). |
| Media | `expo-image-picker`, `expo-image-manipulator`, `expo-image` | Pick photos, compress them and strip EXIF on the phone, then display them with caching. |
| Secure storage | `expo-secure-store` | Stores the refresh token in the Keychain or Keystore. |
| Auth SDKs | `@react-native-google-signin/google-signin`, `react-native-fbsdk-next` | Native Google and Facebook sign-in that returns tokens the backend can verify. |
| API | NestJS + TypeScript, `nestjs-zod`, `@nestjs/swagger` | Zod schemas shared with the app, and OpenAPI docs generated automatically. |
| Database | MongoDB 8, Mongoose | Geospatial `2dsphere` indexes. A single-node **replica set**, because transactions need one. |
| Cache / queues | Redis + BullMQ, `@nestjs/throttler` with Redis storage | Background jobs (media processing, account deletion), rate limits, and the Socket.IO adapter for scaling later. |
| Realtime | Socket.IO (`@nestjs/websockets`) | Live inbox updates. |
| Object storage | SeaweedFS (Apache-2.0), used through the AWS S3 SDK | The S3 API, so it can be swapped for AWS S3 later. MinIO was the original choice, but its community edition no longer publishes or maintains images (ADR in §16). |
| Image processing | `sharp` | Thumbnails and a second EXIF strip on the server. |
| Email | Nodemailer → Mailpit | Captures emails locally, with a web viewer at `:8025`. |
| Testing | Jest, Supertest, `mongodb-memory-server`, React Native Testing Library, Maestro (end-to-end) | |

### 7.3 Repository layout

```
location_sharing_app/
├─ apps/
│  ├─ mobile/                 # Expo app (Expo Router)
│  │  ├─ app/                 # routes: (auth), (tabs)/map, list, create, inbox, profile, settings
│  │  ├─ src/features/        # auth, pins, discovery, watches, social, inbox, settings
│  │  ├─ src/geofence/        # background task, fence selection, alert rule (pure functions)
│  │  └─ src/lib/             # api client, query client, socket, storage
│  └─ api/                    # NestJS
│     └─ src/modules/         # auth, users, follows, blocks, pins, media, tags,
│                             # watches, comments, reactions, notifications,
│                             # settings, places, gifs, reports, account-deletion
├─ packages/
│  └─ shared/                 # zod schemas, DTO types, constants (radius limits, tag rules)
├─ infra/
│  ├─ docker-compose.yml
│  └─ (all configuration inlined in docker-compose.yml)
├─ scripts/seed/              # fake users and pins around a configurable city
└─ docs/                      # this file, ADRs, geofence test routes (GPX)
```

---

## 8. Nearby alerts: detailed design

This is the hardest and most important part of the app, so it is designed carefully here.

### 8.1 Why geofencing runs on the phone

| | On-device geofencing ✅ | Server-side location tracking ❌ |
|---|---|---|
| Who knows your location | Only your phone | The server, all the time |
| Delivery when app closed | The OS wakes the app, which shows a local notification | Needs remote push (APNs), which needs a paid Apple account |
| Battery | Low: the OS uses cell, Wi-Fi and motion signals | High: GPS uploads all the time |
| Runs fully locally | Yes | Push can't be fully local |
| Limits | iOS **20** regions per app, Android **100** | None |

On-device geofencing is the only design that meets all of Q1, Q2, Q9 and Q10. It runs into the region limit, which §8.3 deals with.

### 8.2 Components

```mermaid
flowchart TB
  subgraph App["Mobile app"]
    Sync["WatchSync<br/>GET /me/watches<br/>(ETag)"]
    Store[("Local store<br/>watches + fence state<br/>+ alert settings")]
    Select["FenceSelector<br/>pure function"]
    Task["GEOFENCE_TASK<br/>TaskManager background task"]
    Rule["shouldAlert()<br/>pure function"]
    Notif["expo-notifications<br/>local notification"]
  end
  OS["OS region monitoring"]

  Sync --> Store
  Store --> Select
  Select -- "startGeofencingAsync(regions)" --> OS
  OS -- "enter / exit event<br/>(app may be closed)" --> Task
  Task --> Store
  Task --> Rule
  Rule -- "yes" --> Notif
  Task -- "refresh fence exited" --> Select
```

- **WatchSync** downloads the user's **whole** watch list from `GET /me/watches`: pin ID, coordinates, radius, label and `updatedAt`, up to 500 items, which is about 50 KB. It uses an ETag, so an unchanged list costs a `304`. It runs when the app starts, when it comes to the foreground, after watch or unwatch, and when the inbox signals changes. With the whole list stored on the phone, **the background task never needs the network.**
- The **local store** (MMKV or SQLite) holds the watches, the state of each fence (`inside`, `lastExitAt`) and copies of the master alert switch and quiet hours.

### 8.3 Picking which pins to monitor (the 20-region limit)

The OS can only monitor `K` regions: K = 20 on iOS and 100 on Android (we use 99 to be safe).

1. Let `c` be the current position. For each watch `p`, compute the distance to the edge of its radius: `edge(p) = dist(c, p) − radius(p)`.
2. If the number of watches is less than `K`, monitor all of them. No refresh fence is needed.
3. Otherwise, pick the `K − 1` watches with the smallest `edge`. These are the set `S`.
4. Add a **refresh fence** centred on `c` with radius `r = clamp(e − max(300 m, 0.1·e), 200 m, 50 km)`, where `e` is the smallest `edge(p)` among the watches not in `S`. You can't reach any unmonitored pin without first leaving the refresh fence. The margin covers the OS's delay in reporting exits (S10).
5. When the phone **leaves the refresh fence**, the background task gets the last known position, runs steps 1–4 again and re-registers the regions. This is done on the phone with no network.

The selection is a **pure function**, `selectFences(position, watches, K)`, and is fully unit-tested.

### 8.4 Re-alert rule (Q6-B)

The phone keeps this state for each watched pin: `{ inside: boolean, lastExitAt?: number }`.

```mermaid
stateDiagram-v2
  [*] --> Outside: watch added (outside)
  [*] --> InsideSilent: watch added / registered while inside
  Outside --> Inside: ENTER and (no lastExitAt or now − lastExitAt ≥ 30 min) → ALERT
  Outside --> Inside: ENTER and now − lastExitAt < 30 min → no alert (jitter)
  Inside --> Outside: EXIT → lastExitAt = now
  InsideSilent --> Outside: EXIT → lastExitAt = now
```

```ts
// packages/shared or apps/mobile/src/geofence/rule.ts
shouldAlert({ event, now, state, settings }): boolean
//  false if event !== 'enter'
//  false if !settings.alertsEnabled or inQuietHours(now, settings)
//  false if state.lastExitAt && now - state.lastExitAt < 30 * 60_000
//  true otherwise
```

- Entering again quickly (for example, GPS drifting across the edge, or stepping out briefly) **doesn't** alert. Coming back 2 hours later **does**. There's no daily cap.
- If you're already inside a pin's radius when you start watching it, or when the app starts, the app checks your position on the phone and marks the pin `inside` **without** alerting.
- **Exception, the refresh fence (S9):** if a refresh caused by leaving the refresh fence adds a pin you're already inside, that's treated as an **arrival** (ENTER, subject to the cooldown), because the OS couldn't report it while the pin wasn't monitored.
- An EXIT only counts if the pin was `inside`. When regions are registered, both OSes report EXIT for every region you're outside of. Those aren't departures and don't start the cooldown (S6).

### 8.5 Permissions flow

1. **Foreground location** is requested the first time the map opens. It's needed for "near me" and for dropping a pin.
2. **Background location** is requested the first time you tap **Watch**, after an explanation screen. On iOS this is "Always". On Android 10+ it's a separate "Allow all the time" step in system settings.
3. **Notification permission** (iOS, and Android 13+) is requested at the same time.
4. If any of these is refused, the watch is still saved, a banner says "Alerts are off – enable in Settings", and a button opens the system settings.

### 8.6 Platform caveats and spikes (M0 results: see `docs/geofence-test-plan.md`)

| # | Question to verify | Fallback |
|---|---|---|
| S1 | Does a geofence event restart the app after it has been **killed**? | **iOS: yes, verified** (Run 1, T7). After `simctl terminate`, iOS relaunched the app in the background and all three alerts arrived. **Android:** the OS restarts a killed process (`am kill`) for the geofence broadcast. A dev build can't run its JS headless because it loads the JS from Metro, so this is being re-tested with a release build (Run 2). A *force-stopped* app gets nothing; that's Android's documented behavior. The keep-alive foreground service works but isn't needed for normal background use. Keep it as an opt-in fallback until the release-build result is in. |
| S2 | Does Android keep geofences after a **reboot** or a force-stop? | Force-stop: **no**. Android removes the app's geofences, so they must be registered again on the next launch (already done). Reboot: still open. Add a `BOOT_COMPLETED` config plugin if needed. |
| S3 | Can the background task get a position in time when the refresh fence is exited? | **Yes, verified on iOS** (T6). `getLastKnownPositionAsync` returned a fresh enough position in the background, and the new selection was registered within the event's time window. |
| S4 | Does `expo-notifications` add a push entitlement that stops a free Apple account from installing on a real iPhone? | **Resolved.** The config plugin's `enableRemoteNotifications: false` removes the APNs entitlement. Local notifications still work. |
| S5 | How long does Android geofencing take to react? | **About 4 s on the emulator** (Run 1, T12), with the app in the background and no keep-alive. Still to measure on a real phone. |
| S6 | Both OSes report the **initial state** of each region when it's registered. | **Bug found and fixed.** Both iOS and Android send EXIT for every region the user is outside of. The rule had recorded these as exits, which started the 30-min cooldown and **suppressed the user's first real entry**. `reduceFenceEvent` now only counts an EXIT after an inside state. Covered by a unit test and verified on iOS. |
| S7 | Duplicate events | **Bug found and fixed.** iOS delivered the refresh-fence EXIT about 7 times in a row, which started overlapping refreshes. `refreshFences` now runs only one at a time and drops repeats from the same spot within 15 s. Duplicate ENTERs were already ignored (`already-inside`). |
| S8 | Permission timing (iOS) | **Finding.** The "Change to Always Allow" prompt appears **after** `requestBackgroundPermissionsAsync` has already returned `denied`. The app must read permissions again when it becomes active (`AppState`) instead of trusting the request's return value. This changes the §8.5 flow for M4. |
| S9 | A pin swapped in by a refresh when the user is already inside it | **Bug found and fixed.** The refresh fence's radius is the distance to the nearest *unmonitored* pin's edge, so leaving the fence and entering that pin happen at the same moment. The refresh then registered the pin with the user already inside, and the "already inside, no alert" rule (FR-ALR-3) swallowed the arrival (Decoy 17 in T6). Fix: during a refresh caused by the fence, pins that were just added and that the user is inside count as an **ENTER** (alert subject to the cooldown). "Already inside, no alert" now applies only when the user starts watching a pin or the app starts. |
| S10 | Delayed exit reports at speed | **Finding and fix.** iOS reported leaving the refresh fence about 17 s after the boundary was crossed (it only reports once the device is clearly past the boundary and has stayed there a while). At 40 m/s the simulated car passed right through the next pin before the refresh ran. Fix: the refresh fence is now **smaller than the nearest unmonitored edge by max(300 m, 10%)** (`REFRESH_FENCE_MARGIN_*` in `packages/shared`). Together with S9, this covers both walking speed (refresh happens while the user is already inside) and driving speed (refresh happens before the user arrives). |

**Testing on a Mac:**
- iOS Simulator: Features → Location → *Custom Location / City Run*, or Xcode GPX files.
- Android emulator: Extended Controls → Location → *Routes* (GPX/KML playback).

Instead of GPX files, `scripts/geofence/walk.mjs` drives both: `xcrun simctl location … start` on iOS, and the platform's test location providers on Android (`adb emu geo fix` no longer moves current emulator images). Its routes (`short`, `long`, `reenter`) walk into, out of and back into the spike's demo pins. See `docs/geofence-test-plan.md`.

---

## 9. Data model (MongoDB)

All `_id` values are ObjectIds. Timestamps are `Date` in UTC. Locations are GeoJSON `Point` with coordinates in **`[lng, lat]`** order.

### 9.1 Collections

**users**
```ts
{
  _id, username /* unique, lowercase */, displayName, bio?, avatarMediaId?,
  email? /* unique sparse, lowercase */, emailVerifiedAt?, passwordHash?,
  providers: [{ provider: 'google' | 'facebook', providerUserId, linkedAt }],
  ageVerifiedAt,
  settings: { home: {...}, newPin: {...}, alerts: {...}, inbox: {...}, display: {...} },
  counts: { followers, following, pins },
  status: 'active' | 'deleting',
  createdAt, updatedAt
}
// idx: {username:1} unique, {email:1} unique sparse,
//      {'providers.provider':1,'providers.providerUserId':1} unique sparse,
//      text index on {username, displayName} for search
```

**sessions** (refresh tokens)
```ts
{ _id, userId, familyId, tokenHash, deviceLabel, createdAt, lastUsedAt, expiresAt, revokedAt? }
// idx: {tokenHash:1} unique, {userId:1}, {expiresAt:1} TTL
```

**emailCodes**
```ts
{ _id, userId, purpose: 'verify' | 'reset', codeHash, attempts, expiresAt }
// idx: {userId:1,purpose:1}, {expiresAt:1} TTL (15 min)
```

**follows**
```ts
{ _id, followerId, followeeId, status: 'pending' | 'accepted', createdAt, acceptedAt? }
// idx: {followerId:1,followeeId:1} unique, {followeeId:1,status:1,createdAt:-1}, {followerId:1,status:1}
```

**blocks**
```ts
{ _id, blockerId, blockedId, createdAt }
// idx: {blockerId:1,blockedId:1} unique, {blockedId:1}
```

**pins**
```ts
{
  _id, authorId, location: { type: 'Point', coordinates: [lng, lat] },
  place?: { name, address, googlePlaceId? },
  text?, hashtags: string[],
  media: Array<
    | { kind: 'photo', mediaId, width, height, altText? }
    | { kind: 'gif', provider: 'giphy', providerId, url, previewUrl, width, height }
  >,
  visibility: 'public' | 'followers' | 'private',
  isAnonymous: boolean,
  alerts: { enabled: boolean, radiusM: 100 | 200 | 500 | 1000 | 2000 | 3000 },
  counts: { comments, watches, reactions: { heart, thumbs, laugh, wow, fire } },
  createdAt, updatedAt
}
// idx: {location:'2dsphere', visibility:1, createdAt:-1}
//      {authorId:1, createdAt:-1}
//      {hashtags:1, createdAt:-1}
```

**media**
```ts
{ _id, ownerId, objectKey, thumbKey?, mime, bytes, width?, height?,
  status: 'pending' | 'ready' | 'failed', pinId?, createdAt }
// idx: {ownerId:1}, {status:1,createdAt:1} (orphan cleanup job)
```

**watches** (the pin's location and radius are copied here so syncing is fast)
```ts
{ _id, userId, pinId, location, radiusM, label, createdAt, updatedAt }
// idx: {userId:1,pinId:1} unique, {pinId:1}, {userId:1,updatedAt:-1}
```

**comments**
```ts
{ _id, pinId, authorId, text, createdAt }
// idx: {pinId:1,createdAt:1}, {authorId:1}
```

**reactions**
```ts
{ _id, pinId, userId, type: 'heart'|'thumbs'|'laugh'|'wow'|'fire', createdAt }
// idx: {pinId:1,userId:1} unique, {userId:1}
```

**notifications**
```ts
{ _id, recipientId, type: 'follow_request'|'follow_accepted'|'comment'|'reaction',
  actorIds: ObjectId[] /* grouped reactions */, pinId?, commentId?,
  readAt?, createdAt, updatedAt }
// idx: {recipientId:1,createdAt:-1}, {createdAt:1} TTL 90d
```

**tags**
```ts
{ _id /* the tag name */, builtIn: boolean, usageCount }
// idx: {usageCount:-1}; prefix search on _id
```

**reports**
```ts
{ _id, reporterId, targetType: 'pin'|'comment'|'user', targetId, reason, note?, status: 'open', createdAt }
```

### 9.2 Key queries

**Map view** (pins inside the visible map area):
```js
pins.find({
  location: { $geoWithin: { $geometry: viewportPolygon } },
  ...visibilityFilter(viewer),           // §10.1
  ...(tags.length && { hashtags: { $in: tags } }),
  ...(since && { createdAt: { $gte: since } }),
}).sort({ createdAt: -1 }).limit(500)
```
**List view, nearest first:**
```js
[{ $geoNear: { near, distanceField: 'distanceM', maxDistance, query: {...filters} } },
 { $skip }, { $limit: 20 }]   // capped at 200 results for the prototype
```
**List view, newest first:** uses `$geoWithin: { $centerSphere }` sorted by `createdAt`, with a cursor on `(createdAt, _id)` for paging.

Counts (comments, reactions, followers, watches) are updated with `$inc` in the same transaction as the write that changes them.

---

## 10. Backend design

### 10.1 Access policy (one place for every visibility rule)

```ts
canView(pin, viewer) =
     pin.authorId == viewer.id
  || (!blockedEitherWay(pin.authorId, viewer.id) && (
        pin.visibility == 'public'
     || (pin.visibility == 'followers' && viewer.followsAccepted(pin.authorId))))
```

The query version, used by the map and list endpoints, is:

```js
{ $or: [
  { authorId: me },
  { visibility: 'public', authorId: { $nin: blockedIds } },
  { visibility: 'followers', authorId: { $in: followingIds } }   // already excludes blocked
]}
```

`followingIds` and `blockedIds` are cached in Redis per user for 60 s and cleared whenever a follow or block changes.

Every endpoint that touches a pin or what belongs to it goes through `PinAccessGuard`: comments, reactions, watches, media URLs and alerts.

`canComment(pin, viewer) = canView(pin, viewer) && commentPolicyAllows(author.settings.privacy.whoCanComment, viewer)`. The pin's author can always comment on their own pin.

**Serialization rule for anonymous pins:** when `pin.isAnonymous && viewer != author`, the response leaves out `authorId`, `author` and anything else that could link back to the author. This happens in a single `PinSerializer` and has its own tests.

### 10.2 Authentication flow

```mermaid
sequenceDiagram
  participant A as App
  participant P as Google / Facebook
  participant API as NestJS
  participant DB as MongoDB
  A->>P: native sign-in
  P-->>A: ID token (Google) / access or limited-login token (FB)
  A->>API: POST /auth/{google|facebook} { token }
  API->>P: verify signature, audience, expiry (Google JWKS / FB Graph debug_token or JWKS)
  API->>DB: find by provider ID → else by verified email (link) → else create
  API-->>A: { accessToken (15m JWT), refreshToken (30d, rotating), user, needsOnboarding }
  A->>A: store refresh token in SecureStore
  Note over A,API: On 401, POST /auth/refresh rotates the token. Reusing an old one revokes the whole family.
```

### 10.2a Auth details (as built in M1)

- **Passwords:** argon2id (19 MiB, t=2, p=1). An unknown email still runs a dummy verification, so response timing doesn't reveal which emails have accounts.
- **Email codes:** 6 random digits, stored only as a SHA-256 hash. They expire after 15 minutes and are single-use. A code allows at most 5 attempts, and a new one can be requested after 60 s.
- **Access tokens:** HS256 JWTs (`iss: wayside-api`, `aud: wayside-app`, 15 min) with `sub` = user ID and `sid` = the session family.
- **Refresh tokens:** 256-bit random values, stored only as a hash, valid for 30 days. Every refresh rotates the token. Presenting a token that was already rotated or signed out revokes the **whole family** (`REFRESH_TOKEN_REUSED`). A password reset revokes every session.
  - Access tokens aren't checked against the session store, so one keeps working for up to 15 minutes after its session is revoked. That's the usual trade-off for stateless access tokens.
- **Rate limits** are kept in Redis, so they hold across instances:

  | Action | Limit |
  |---|---|
  | Sign-up | 10 per IP per 10 min |
  | Login | 30 per IP per min, and 10 per email per 15 min |
  | Code resend, forgot password | 5 per email per hour |
  | Code verification | 20 per email per 10 min |

- **No account enumeration:** "forgot password" and "resend code" always return 204, whether or not the email has an account.
- **Linking social accounts** (pure function `decideSocialAccount`, unit-tested):
  - An already-linked provider account signs in.
  - A *provider-verified* email that matches an existing account links to it.
  - If that existing account never verified its email, the provider sign-in **takes it over**: the password is removed and its sessions are revoked. This defends against pre-hijacking, where someone registers an unverified account with a victim's email in advance.
  - Facebook emails are treated as unverified, so they never link.
- **Age check:**
  - Email sign-ups pass it at sign-up.
  - Social sign-ups pass it during onboarding. If they're under 13, the new account is deleted immediately.
  - Only `ageVerifiedAt` is stored, never the date of birth.
- **Errors** use the envelope `{ error: { code, message, details? } }`, with stable codes (`AUTH_ERROR_CODES` in `packages/shared`) and field errors under `details.fields`.
- **On the phone:** the refresh token is kept in the Keychain or Keystore (`expo-secure-store`, this-device-only). The access token is kept in memory only. Concurrent 401s share a single refresh, so a token is never replayed by accident.

### 10.3 Media upload

1. `POST /media/uploads { mime, bytes }` returns `{ mediaId, uploadUrl }`. The upload URL is a presigned S3 PUT that expires after 5 minutes. Allowed: jpeg, png, heic or webp, up to 10 MB.
2. The app compresses the photo (longest side at most 2048 px, JPEG quality 0.8, EXIF removed) and uploads it with PUT directly to object storage.
3. `POST /pins { mediaIds: [...] }` checks that the files exist and belong to the user, then queues a `media.process` job. The job uses sharp to strip EXIF again and create a 400 px thumbnail, then sets the media to `ready`.
4. Pin responses include signed GET URLs for each photo, valid for 1 hour. The app caches images by `mediaId`, so a new URL doesn't download the image again.
5. A cleanup job runs every hour and deletes `pending` media older than 24 h.

**GIFs** are never copied to our storage. We save only GIPHY's ID and URLs, show "Powered by GIPHY" in the picker, and request `rating=pg-13` because users can be as young as 13.

### 10.4 Account deletion

1. `DELETE /me` requires a sign-in within the last 5 minutes.
2. The API sets `status: 'deleting'`, revokes all sessions and closes the user's WebSockets. From that moment the user's content is hidden from every query.
3. It queues an `account.delete` job that runs in batches and can safely retry:
   - Deletes the user's pins and the media files in object storage.
   - Deletes other people's watches on those pins (their phones drop them at the next sync).
   - Deletes the user's comments and reactions and lowers the counts on the affected pins.
   - Deletes follows in both directions and updates follower counts.
   - Deletes blocks, watches, notifications (sent and received), sessions and email codes.
   - Lowers tag usage counts.
   - Finally deletes the user document itself.
4. The account is fully removed within a few minutes. The app shows a confirmation and returns to the welcome screen.

### 10.5 API surface (v1, REST, prefix `/v1`)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/signup` · `POST /auth/verify-email` · `POST /auth/verify-email/resend` · `POST /auth/login` · `POST /auth/google` · `POST /auth/facebook` · `POST /auth/refresh` · `POST /auth/logout` · `POST /auth/password/forgot` · `POST /auth/password/reset` |
| Me | `GET /me` · `POST /me/onboarding` (username, display name, and the age check for social sign-ups) · `PATCH /me` · `PATCH /me/settings` · `DELETE /me` · `GET /me/pins` · `GET /me/watches` (ETag) |
| Users | `GET /users/username-available?username=` · `GET /users/search?q=` · `GET /users/:username` · `GET /users/:id/pins` |
| Follows | `POST /users/:id/follow` · `DELETE /users/:id/follow` · `GET /me/follow-requests?direction=in\|out` · `POST /follow-requests/:id/accept` · `POST /follow-requests/:id/decline` · `DELETE /me/followers/:id` · `GET /users/:id/followers` · `GET /users/:id/following` |
| Blocks/Reports | `POST /users/:id/block` · `DELETE /users/:id/block` · `GET /me/blocks` · `POST /reports` |
| Pins | `GET /pins?bbox=&tags=&source=&since=` (map) · `GET /pins/nearby?lat=&lng=&radius=&sort=&cursor=` (list) · `GET /pins/:id` · `POST /pins` · `PATCH /pins/:id` · `DELETE /pins/:id` |
| Watches | `PUT /pins/:id/watch` · `DELETE /pins/:id/watch` |
| Social | `PUT /pins/:id/reaction` · `DELETE /pins/:id/reaction` · `GET /pins/:id/comments?cursor=` · `POST /pins/:id/comments` · `DELETE /comments/:id` |
| Inbox | `GET /notifications?cursor=` · `POST /notifications/read` (ids or all) · `GET /notifications/unread-count` |
| Media | `POST /media/uploads` |
| Tags | `GET /tags/suggest?prefix=` |
| Proxies | `GET /places/autocomplete?q=&session=` · `GET /places/:placeId` · `GET /geocode/reverse?lat=&lng=` · `GET /gifs/search?q=` · `GET /gifs/trending` |
| Realtime | Socket.IO namespace `/ws`, authenticated with a JWT in the handshake. Each user gets a room `user:{id}`. Events: `notification:new`, `notification:count`, `watches:changed`. |

The full contract is generated as OpenAPI at `/docs` (Swagger UI). Error format: `{ error: { code, message, details? } }`. Lists page with an opaque `cursor`.

---

## 11. Mobile app design

### 11.1 Navigation

```
(auth)    welcome · sign-in · sign-up · verify-email · forgot-password · onboarding (username, age)
(tabs)    Home [Map | List toggle]  ·  Create (+)  ·  Inbox (badge)  ·  Profile
stack     pin/[id] · pin/[id]/edit · user/[username] · tag/[name] · watching · followers · following
          follow-requests · settings/* · location-permission-explainer
deep link app://pin/[id]   ← opened when an alert notification is tapped
```

### 11.2 Main screens
- **Home / Map:** a full-screen Google map with clustered pins. At the top: a filter chip row (source, tags, time). Buttons for "Search this area" and "re-centre", a floating Map/List toggle, and a preview card when a pin is tapped.
- **Home / List:** pin cards showing thumbnail, text, tags, distance, reactions and a watch indicator. Sort by nearest or newest. Endless scrolling.
- **Create pin:** 1) choose the location (current position, drag the map, or search) → 2) content (text, up to 5 photos, GIF picker, hashtag input with suggestions) → 3) audience (visibility, anonymous, nearby alerts with a radius slider shown as a circle on a small map) → Post.
- **Pin detail:** media carousel (photos with alt text, then the GIF), text, tags, author (or "Anonymous"), distance, a **Watch / Stop alerts** button (only when the author enabled alerts), a reaction button (tap for ❤️, long press for the picker) and comments. If the author has turned comments off, the comment box is replaced by an explanation.
- **Inbox:** grouped entries, with swipe or tap to mark them read. Follow requests have Accept and Decline buttons inline.
- **Settings:** the sections listed in §5.9.

### 11.3 App-side modules
- `lib/api`: a typed client built from the `packages/shared` zod schemas. Adds the token automatically and refreshes it once on a 401.
- `geofence/`: `task.ts` (top-level `TaskManager.defineTask`), `selectFences.ts`, `rule.ts`, `store.ts` and `sync.ts`. Everything except `task.ts` is pure and unit-tested.
- `realtime/`: a Socket.IO client that connects while the app is in the foreground and disconnects in the background.

---

## 12. Local development environment

### 12.1 Prerequisites (macOS, Apple Silicon)
- Node LTS, pnpm, Watchman
- Docker Desktop (or OrbStack)
- Xcode with the iOS Simulator, and CocoaPods
- Android Studio with an arm64 emulator image (Google APIs)
- A free Google Cloud project with keys for the Maps SDK (iOS and Android), Places API (New) and Geocoding API, with **budget alerts and quotas set**. A Google OAuth client for iOS, Android and web.
- A Meta developer app in development mode. Only accounts added as testers can sign in, which is fine for a portfolio.
- A GIPHY API key

### 12.2 `docker compose` services

| Service | Image | Port(s) | Notes |
|---|---|---|---|
| mongo | `mongo:8` | 27017 | Started as a single-node replica set `rs0`, with an init script that sets it up. |
| redis | `redis:7` | 6379 | |
| storage | `chrislusf/seaweedfs` | 8333 (S3), 9333 (master UI) | The API creates the private `wayside-media` bucket on startup. |
| mailpit | `axllent/mailpit` | 1025 (SMTP), 8025 (UI) | |
| api | built from `apps/api` | 3000 | Optional. For development we usually run `pnpm --filter api dev` on the Mac for hot reload. |
| worker | built from `apps/api` | — | The same image as `api`, started with the `worker` command. |
| mongo-express | optional | 8081 | A web UI for browsing the database. |

### 12.3 Networking from simulators

| Client | Reaches the Mac at |
|---|---|
| iOS Simulator | `localhost` |
| Android emulator | `adb reverse tcp:3000 tcp:3000` and `tcp:8333 tcp:8333`, so `localhost` works there too (otherwise `10.0.2.2`) |
| Real phone (optional) | The Mac's LAN IP, set with `EXPO_PUBLIC_API_URL` and `S3_PUBLIC_ENDPOINT` |

Presigned S3 URLs are signed for the **public** storage address (`S3_PUBLIC_ENDPOINT`), not the address used inside Docker. Otherwise uploads from the phone fail.

### 12.4 Developer workflow
```bash
pnpm install
pnpm infra:up            # docker compose up -d
pnpm seed                # ~50 users, ~5k pins around SEED_CITY (configurable)
pnpm dev                 # api + worker + Metro bundler
pnpm ios                 # expo run:ios (Simulator)
pnpm android             # expo run:android (emulator)
pnpm test && pnpm lint && pnpm typecheck
```

### 12.5 Testing strategy

| Level | What | Tools |
|---|---|---|
| Unit | `shouldAlert`, `selectFences`, hashtag cleanup, `canView`, `PinSerializer` (anonymous rules), token rotation | Jest |
| API integration | Every endpoint against a real Mongo, with checks for visibility, blocks and anonymity | Jest + Supertest + mongodb-memory-server (replica set mode) |
| Mobile components | Forms, filters, pin card | React Native Testing Library |
| End-to-end | Sign up → create pin → second user follows → watch → simulated walk-in → alert | Maestro on the Simulator and emulator, plus GPX routes |
| Manual | The geofence spikes S1–S5 | Checklist in `docs/geofence-test-plan.md` |

---

## 13. Path to scaling out (later)

| Concern | Prototype | Later |
|---|---|---|
| API | 1 process | N stateless instances behind a load balancer. Socket.IO messages shared through `@socket.io/redis-adapter`. |
| Workers | 1 process | A worker pool, scaled by BullMQ queue length. |
| MongoDB | Single-node replica set | Atlas or a self-hosted replica set. Shard `pins` on a geohash prefix if needed. |
| Storage | SeaweedFS | S3 + CloudFront, with signed cookies or URLs. |
| Notifications | Local only | Add APNs and FCM remote push for inbox events when an Apple account exists. Geofencing stays on the phone. |
| Visibility queries | `$in followingIds` | Precomputed audience lists or a feed fan-out if users follow very large numbers of accounts. |
| Observability | Console logs | pino in JSON format, OpenTelemetry traces, Prometheus metrics. |

---

## 14. Milestones

| # | Milestone | Done when |
|---|---|---|
| **M0** ✅ | Scaffold the monorepo, Docker infra and CI scripts. **Geofence spike** (S1–S5) in a throwaway screen. *Done 2026-11-30; see `docs/geofence-test-plan.md` Runs 1–4.* | Simulator and emulator both show a local notification when a GPX route walks into a hard-coded fence while the app is closed. |
| M1 🟡 | Auth: email first, then Google, then Facebook. Onboarding and age check. | All sign-in methods work. Refresh rotation is tested. *Email sign-in, sessions, password reset and onboarding are done and verified in the iOS Simulator. Google and Facebook are done on the API side (tested with local keys). In the app they wait for real client IDs: see `docs/social-sign-in-setup.md`.* |
| M2 | Profiles, user search, follow requests, blocks. | Q7-A flow works end to end. |
| M3 | Creating pins (photos, GIF, tags, place search). Map and list with filters and clustering. Pin detail. | Visibility and anonymity tests pass. Seed data shows on the map. |
| M4 | Watches, WatchSync, fence selection, the alert rule and Settings. | Maestro and GPX test of the Q6-B rule passes on both platforms. |
| M5 | Reactions, comments, inbox with live WebSocket updates. | Inbox updates live, and reactions are grouped. |
| M6 | Account deletion, reports, accessibility pass. | Deletion job verified: nothing about the user is left in Mongo or object storage. |
| M7 | Polish: seed script, README with GIFs/video, architecture diagrams, ADRs. | Ready to show in the repo. |

---

## 15. Resolved design decisions (Q11–Q16)

The product owner asked engineering to decide these, weighing functionality, accessibility and ease of use.

| ID | Decision | Reasoning |
|---|---|---|
| **Q11** | Up to **5 photos + 1 GIF**. Optional alt text on photos. GIFs autoplay only when Reduce Motion is off. | Keeps the "5 photos" limit you set, and a GIF is still allowed alongside the photos. Alt text makes photos usable with a screen reader. Turning off autoplay with Reduce Motion follows the OS accessibility setting and WCAG 2.2.2 (pause, stop, hide). |
| **Q12** | **100 m – 3 km** in 6 fixed steps. Default 200 m. | Under about 100 m, Android geofencing isn't reliable and GPS drift causes false alerts. Over 3 km, the alert stops meaning "you're near the place". Fixed steps are easier to hit on a touchscreen and announce cleanly with VoiceOver and TalkBack, unlike a free slider. 200 m is about a 2–3 minute walk: close enough to be useful, wide enough to fire reliably. |
| **Q13** | **500** watched pins. | Far more than anyone needs in practice. The full list is small to sync (about 50 KB), and choosing which 19 or 99 to monitor (§8.3) stays instant even when it runs in the background. |
| **Q14** | **5 fixed reactions**, one tap for ❤️, long press or screen-reader action for the others. | The common case is a single tap, and the full set is still there when wanted. The screen-reader custom actions make sure nothing depends on a gesture. The data model stays the same either way. |
| **Q15** | Settings additions: **permission status**, **who can comment**, **GIF autoplay**, **alert sound and vibration**. A setting for posting anonymously by default was deliberately **not** added. | Background location is the permission users most often turn off without realising, so a visible status row plus a "fix it" button saves support. Comment control matters for public and anonymous pins. A default of anonymous would make it easy to post anonymously by accident. |
| **Q16** | **Wayside**. ID `com.wayside.app`. Chosen by the product owner. | The name tells the product's story: what waits for you *along the way*, left by people who passed before. It's plain English, two syllables, and a web search found no location app called Wayside (Waymark, Breadcrumb and Loci all are taken by apps doing something close). The icon (concept I11, "footsteps to a spot") shows steps along the way that lead to a marked spot waiting for you. Its source is `apps/mobile/assets/brand/`. A search with no results doesn't mean the name is free: check trademarks, domains and store names before publishing, and change the ID to a reverse domain you own. |

---

## 16. Architecture decision records

| # | Date | Decision | Context |
|---|---|---|---|
| ADR-1 | 2026-11-30 | Use **SeaweedFS** instead of MinIO for local S3-compatible storage. | MinIO's community edition stopped publishing Docker images and its repository has been archived, so the last images have known vulnerabilities and get no fixes. SeaweedFS is Apache-2.0, actively maintained and works with the AWS S3 SDK. The API only uses the S3 SDK, so switching to AWS S3 later is a configuration change. |
| ADR-2 | 2026-11-30 | The API is **ESM**, built on NestJS 12, and tested with Vitest. | NestJS 12 ships only as ES modules. `packages/shared` builds to CommonJS for the API and exposes its TypeScript source to Metro through the `react-native` export condition. |
| ADR-3 | 2026-11-30 | The Docker Compose config inlines the SeaweedFS identity file instead of bind-mounting it. | The repo lives under `~/Desktop`, and macOS privacy protection makes Docker Desktop hang while it waits for folder access. Inline configs avoid needing any access to the host's files. |
| ADR-5 | 2026-11-30 | The working name "Nearmark" was renamed to **Wayside** everywhere (bundle and package IDs, `@wayside/*` packages, Docker project, bucket, task names). | Product owner's choice (see Q16). Old Docker volumes `nearmark_*` were left in place and can be removed with `docker volume rm`. |
| ADR-4 | 2026-11-30 | The local storage in the M0 spike is AsyncStorage. | Simple and works inside headless background tasks. It will be re-evaluated (MMKV or SQLite) in M4, when the real watch sync lands. |

