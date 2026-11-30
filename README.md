# Wayside

**Pin places, share them with your followers, and get an alert when you're near one.**

Wayside is a portfolio project: a React Native (Expo) app with a NestJS backend that runs entirely on one Mac. Users drop pins that hold text, photos and GIFs. Each pin is public, followers-only or private, and can be posted anonymously. Anyone who can see a pin can **watch** it, and their phone then shows an alert whenever they come within the radius the author set, even when the app is closed.

The key design choice: **alerts come from geofencing on the phone.** The OS monitors the watched pins and the app shows a *local* notification. The server never receives anyone's background location, and no push service is needed. See [docs/DESIGN.md §8](docs/DESIGN.md#8-nearby-alerts-detailed-design).

> **Status: M0 complete** (scaffold and geofence spike, verified on the iOS Simulator and Android emulator). Next is M1 (sign-in). See the [milestones](docs/DESIGN.md#14-milestones) and the [spike results](docs/geofence-test-plan.md#results).

## Repository layout

| Path | What |
|---|---|
| [`apps/mobile`](apps/mobile) | Expo SDK 58 app (React Native 0.88, Expo Router). For now this is the M0 geofence spike screen. |
| [`apps/api`](apps/api) | NestJS 12 API (ESM). Includes `/v1/health` and Swagger at `/docs`. |
| [`packages/shared`](packages/shared) | Zod schemas, constants and pure domain logic: the re-alert rule and fence selection, with unit tests. |
| [`infra`](infra/docker-compose.yml) | Local MongoDB (replica set), Redis, SeaweedFS (S3-compatible storage), Mailpit |
| [`scripts/geofence`](scripts/geofence/walk.mjs) | Moves the simulator's or emulator's location along test routes |
| [`docs`](docs) | [Requirements and design](docs/DESIGN.md), [geofence test plan](docs/geofence-test-plan.md) |

## Prerequisites (macOS on Apple Silicon)

- Node 24+ and pnpm 12 (`corepack enable`)
- Docker Desktop
- Xcode with an iOS Simulator, and CocoaPods (`brew install cocoapods`)
- Android Studio with an emulator (optional for iOS-only work)

No Apple Developer account is needed: development builds run on the Simulator, and alerts are local notifications.

## Quick start

```bash
pnpm install
pnpm infra:up                         # MongoDB, Redis, SeaweedFS, Mailpit
cp apps/api/.env.example apps/api/.env
pnpm --filter @wayside/shared build
pnpm dev:api                          # http://localhost:3000/v1/health · /docs
pnpm ios                              # builds and opens the app on the iOS Simulator
pnpm android                          # or on the Android emulator
```

Then follow the [geofence test plan](docs/geofence-test-plan.md). To move the device location along a route:

```bash
pnpm geofence:walk ios short
```

## Local services

| Service | URL |
|---|---|
| API | http://localhost:3000/v1 |
| API docs (Swagger) | http://localhost:3000/docs |
| Mailpit (caught emails) | http://localhost:8025 |
| SeaweedFS S3 / master UI | http://localhost:8333 · http://localhost:9333 |
| MongoDB | `mongodb://localhost:27017/?replicaSet=rs0&directConnection=true` |

## Checks

```bash
pnpm check                                  # typecheck, lint and unit tests in every package
pnpm --filter @wayside/api test:e2e        # API against the real Docker services
```
