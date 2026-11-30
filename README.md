<p align="center">
  <img src="docs/mockups/hero.png" alt="Wayside: leave something by the way, get a nudge when you pass by again" width="100%">
</p>

# Wayside

**Pin a place, leave something there for the people who follow you, and get a nudge when you pass by again.**

Every street has small things worth knowing: the café with the best espresso, a mural hidden behind a bakery, the bench with the view at sunset. You find them once and then forget them, or never hear about the ones your friends found.

Wayside lets you leave those things **by the wayside**: a pin with a note, photos or a GIF. Watch a pin, and your phone taps you on the shoulder when you're close to it again, even if the app is closed. The reminder comes from your own phone, so **nobody tracks where you go**, not even Wayside.

> **Project status:** this is a portfolio project in active development. The design is complete and the hardest part, the nearby alerts, is built and tested on the iOS Simulator and Android emulator (milestone M0). The screens below are **design mockups** of the planned app, not screenshots of a finished product. [Real screenshots](#what-works-today) of what runs today are further down.

---

## The app, in mockups

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/mockups/map.png" alt="Home map with pins, clusters and a watched pin" width="240"><br><b>Explore the map</b><br><sub>Pins near you, filtered by people, tags and time. Watched pins show their alert radius.</sub></td>
    <td align="center" width="33%"><img src="docs/mockups/list.png" alt="Nearby list of pins" width="240"><br><b>Or browse a list</b><br><sub>Sorted by nearest or newest, with what you're watching marked.</sub></td>
    <td align="center" width="33%"><img src="docs/mockups/detail.png" alt="Pin detail with photos, note, watch status, reactions and comments" width="240"><br><b>Open a pin</b><br><sub>Photos, the note, tags, reactions and comments. Watch it with one tap.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/mockups/create.png" alt="Create pin: audience and nearby alert radius" width="240"><br><b>Leave a pin</b><br><sub>Choose who sees it (public, followers, only you), post anonymously, and set the alert radius.</sub></td>
    <td align="center"><img src="docs/mockups/alert.png" alt="Lock screen showing a Wayside nearby alert" width="240"><br><b>Get a nudge nearby</b><br><sub>A local notification when you walk into a watched pin's radius, even with the app closed.</sub></td>
    <td align="center"><img src="docs/mockups/inbox.png" alt="Inbox with follow requests, reactions and comments" width="240"><br><b>Keep up</b><br><sub>Follow requests, comments and reactions in a live inbox.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/mockups/settings.png" alt="Settings: nearby alerts, new pin defaults, privacy, display" width="240"><br><b>Make it yours</b><br><sub>Quiet hours, default radius and visibility, who can comment, units.</sub></td>
    <td colspan="2" valign="middle">
      <b>What you can do in Wayside</b>
      <ul>
        <li>Sign in with email, Google or Facebook (ages 13+)</li>
        <li>Drop pins with text, up to 5 photos (with alt text) and a GIF</li>
        <li>Tag them with your own #hashtags or built-in ones</li>
        <li>Share them publicly, with followers, or keep them to yourself, and post anonymously if you like</li>
        <li>Follow people (each request needs approval), react and comment</li>
        <li><b>Watch</b> any pin and get an alert when you're within its radius (100 m to 3 km)</li>
        <li>Block, report and fully delete your account and data</li>
      </ul>
    </td>
  </tr>
</table>

<sub>Mockups are built from the real brand colors and the screen specs in <a href="docs/DESIGN.md#11-mobile-app-design">DESIGN.md §11</a>. Their source is <a href="docs/mockups/src/mockups.html"><code>docs/mockups/src/mockups.html</code></a>; re-render them with <code>node docs/mockups/src/render.mjs</code>. People and places in them are made up.</sub>

---

## How nearby alerts work (and why they're private)

Most location apps send your position to a server all the time. Wayside does the opposite: **the server never receives your location in the background.**

```mermaid
sequenceDiagram
  participant You as Your phone
  participant OS as iOS / Android
  participant API as Wayside API
  You->>API: Which pins am I watching? (synced while the app is open)
  API-->>You: Pin locations and radii
  You->>OS: Watch these places for me (geofences)
  Note over You,OS: App closed. You walk around.
  OS->>You: You entered "Best espresso…" (wakes the app in the background)
  You->>You: Re-alert rule: alert unless you left less than 30 min ago
  You-->>You: Local notification 📍
  Note over API: Never sees where you went
```

- **Geofencing on the phone.** The OS watches the pins at low power and wakes the app on entry. The app shows a *local* notification, so no push service and no Apple Developer account are needed.
- **iOS only allows 20 watched regions.** Wayside monitors the 19 pins whose edge is nearest, plus a "refresh fence" around you. Leaving it re-selects the set, with a safety margin for the OS's delayed exit reports.
- **No spam at the edge.** Entering again within 30 minutes of leaving doesn't alert again. GPS jitter and quick step-outs are ignored, and there's no daily cap.

Full details are in [DESIGN.md §8](docs/DESIGN.md#8-nearby-alerts-detailed-design).

---

## What works today

Milestone **M0** proves the riskiest part of the app: background nearby alerts, on both platforms, with the app in the background or closed. These are **real screenshots** from the iOS Simulator:

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/ios-nearby-alert.png" alt="Real Wayside nearby alerts on the iOS lock screen" width="260"><br><sub>Real alerts, delivered after the app was <b>killed</b>. iOS relaunched it in the background for each pin.</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/ios-spike-event-log.png" alt="Real event log from the geofence spike screen" width="260"><br><sub>The event log from the same run: three alerts, then three re-entries correctly held back by the 30-minute cooldown.</sub></td>
  </tr>
</table>

| | iOS Simulator | Android emulator |
|---|---|---|
| Alert with the app in the background | ✅ | ✅ (~4 s reaction time) |
| Alert after the app was killed | ✅ relaunched by iOS | ✅ restarted by Android (release build) |
| Re-alert cooldown (30 min) | ✅ | ✅ |
| More than 20 watched pins (refresh fence) | ✅ | — (Android allows 100) |
| Force-stopped app | — | ❌ by design: Android stops all its alarms and broadcasts |

Testing found and fixed four real bugs before any feature was built on top. For example, the OS reports "you left" for every region when monitoring starts, which used to swallow the first real alert. The runs, findings and fixes are in the [geofence test plan](docs/geofence-test-plan.md#results).

---

## Tech stack

| Layer | Choice |
|---|---|
| Mobile | React Native 0.88 · Expo SDK 58 (dev builds) · Expo Router · NativeWind · TanStack Query |
| Maps and location | react-native-maps (Google) · expo-location geofencing · expo-task-manager · expo-notifications (local only) |
| API | NestJS 12 (ESM) · Zod schemas shared with the app · OpenAPI / Swagger |
| Data | MongoDB 8 (2dsphere geo indexes) · Redis + BullMQ · SeaweedFS (S3 API) for media |
| Realtime | Socket.IO for the live inbox |
| Dev and test | pnpm + Turborepo · Docker Compose · Vitest · Supertest · GitHub Actions |

Everything runs locally on one Mac. The external services are free developer tiers: Google and Facebook sign-in, Google Maps, and GIPHY. The design keeps the API stateless and uses the S3 API for storage, so it can scale out horizontally later ([§13](docs/DESIGN.md#13-path-to-scaling-out-later)).

```mermaid
flowchart LR
  App["📱 Wayside app<br/>(Expo)"] -- REST / WebSocket --> API["NestJS API"]
  App -- presigned upload --> S3[("SeaweedFS<br/>S3 API")]
  App <-- geofences --> OS["iOS / Android"]
  API --> Mongo[("MongoDB")]
  API --> Redis[("Redis")]
  API --> S3
```

---

## Roadmap

| Milestone | What | Status |
|---|---|---|
| M0 | Monorepo, local infrastructure, background geofencing spike | ✅ Done |
| M1 | Sign-in: email (with verification), Google, Facebook | ⏭️ Next |
| M2 | Profiles, search, follow requests, blocking | Planned |
| M3 | Create pins (photos, GIFs, tags, places), map and list, pin detail | Planned |
| M4 | Watching, synced watch lists, nearby alerts, settings | Planned |
| M5 | Reactions, comments, live inbox | Planned |
| M6 | Account deletion, reporting, accessibility pass | Planned |
| M7 | Polish, seed data, demo video | Planned |

The requirements and every design decision, with IDs and reasons, are in **[docs/DESIGN.md](docs/DESIGN.md)**.

---

## Run it locally

### Prerequisites (macOS on Apple Silicon)

- Node 24+ and pnpm 12 (`corepack enable`)
- Docker Desktop
- Xcode with an iOS Simulator, and CocoaPods (`brew install cocoapods`)
- Android Studio with an emulator (optional for iOS-only work)

No Apple Developer account is needed: development builds run on the Simulator, and alerts are local notifications.

### Quick start

```bash
pnpm install
pnpm infra:up                         # MongoDB, Redis, SeaweedFS, Mailpit
cp apps/api/.env.example apps/api/.env
pnpm --filter @wayside/shared build
pnpm dev:api                          # http://localhost:3000/v1/health · /docs
pnpm ios                              # builds and opens the app on the iOS Simulator
pnpm android                          # or on the Android emulator
```

Then follow the [geofence test plan](docs/geofence-test-plan.md). To move the simulated device along a test route:

```bash
pnpm geofence:walk ios short
```

### Local services

| Service | URL |
|---|---|
| API | http://localhost:3000/v1 |
| API docs (Swagger) | http://localhost:3000/docs |
| Mailpit (caught emails) | http://localhost:8025 |
| SeaweedFS S3 / master UI | http://localhost:8333 · http://localhost:9333 |
| MongoDB | `mongodb://localhost:27017/?replicaSet=rs0&directConnection=true` |

### Checks

```bash
pnpm check                                  # typecheck, lint and unit tests in every package
pnpm --filter @wayside/api test:e2e         # API against the real Docker services
```

### Repository layout

| Path | What |
|---|---|
| [`apps/mobile`](apps/mobile) | Expo app. For now this is the M0 geofence spike screen, the background task, and the [brand assets](apps/mobile/assets/brand). |
| [`apps/api`](apps/api) | NestJS API with `/v1/health` and Swagger at `/docs` |
| [`packages/shared`](packages/shared) | Zod schemas, constants and the pure geofence logic (re-alert rule, fence selection), with unit tests |
| [`infra`](infra/docker-compose.yml) | Local MongoDB (replica set), Redis, SeaweedFS, Mailpit |
| [`scripts/geofence`](scripts/geofence/walk.mjs) | Drives the Simulator or emulator location along test routes |
| [`docs`](docs) | [Design](docs/DESIGN.md), [geofence test plan](docs/geofence-test-plan.md), [mockups](docs/mockups) |
