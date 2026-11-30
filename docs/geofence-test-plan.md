# Geofence spike test plan (M0)

Goal: confirm, on both the iOS Simulator and the Android emulator, that alerts for watched pins come from geofencing on the phone, show as local notifications, and follow the Q6-B re-alert rule. This holds in the foreground, in the background, and (where the OS allows) after the app is closed. See DESIGN.md §8.

## Setup

```bash
pnpm install
pnpm ios            # or: pnpm android
```

In the app (**Geofence spike (M0)** screen):

1. **Request permissions.** Allow location *While Using*, then **Always** (iOS) or **Allow all the time** (Android), then notifications.
2. **Load 3 demo pins.**
3. Turn on **Re-alert cooldown: 1 min** for quick runs. Leave it off to test the real 30-minute rule.
4. Tap **Start**.

Move the device along a route:

```bash
node scripts/geofence/walk.mjs ios start      # jump to the route start first
node scripts/geofence/walk.mjs ios short      # about 8 min at 10 m/s
```

Swap `ios` for `android` to run on the emulator. For Android, set up `adb reverse tcp:8081 tcp:8081` so the emulator can reach Metro; `expo run:android` does this automatically.

> **Android note:** on current emulator images (API 36), `adb emu geo fix` replies `OK` but doesn't move the device. `walk.mjs` therefore uses the platform's test location providers (`adb shell cmd location providers set-test-provider-location …`).
>
> **Reading the event log without the UI:** the log is stored in AsyncStorage. On iOS it's under the app's data container (`xcrun simctl get_app_container booted com.wayside.app data`); on Android it's in the `RKStorage` SQLite database (`adb exec-out run-as com.wayside.app cat databases/RKStorage`).

## Cases

| # | Case | Steps | Expected |
|---|---|---|---|
| T1 | Foreground entry | App open, run `short` | One alert each for Coffee spot, Street mural and Viewpoint on the way north. The log shows `enter` → `alert`. |
| T2 | Background entry | Start `short`, then press Home | Notifications still arrive. Afterwards, the log shows the events with their timestamps. |
| T3 | Cooldown (Q6-B) | 1-min cooldown on, run `reenter` | First entry alerts. Re-entry about 70 s later alerts. With the cooldown at 30 min, the re-entry is `suppressed (cooldown)`. |
| T4 | Return trip | `short` with the 30-min cooldown | On the way back south: Viewpoint (exited moments earlier) is suppressed. Every pin that was exited less than 30 min earlier is suppressed. |
| T5 | Start while inside | `walk.mjs ios inside` (puts you inside Coffee spot), then **Re-select fences** | `registered-inside` is logged and there's **no** alert (FR-ALR-3, S6). |
| T6 | More than 20 regions (iOS) | **Demo + 30 decoys**, Start, run `long` | Monitored: 19 pins plus a refresh fence. The log shows `Left refresh fence` → `refresh … monitoring 19/33` with a new centre, and decoys further north alert. (S3: note the position source in the log.) |
| T7 | App killed (iOS) | Swipe the app away from the app switcher, run `short` | iOS should relaunch the app in the background and the alert should arrive (S1). |
| T8 | App killed (Android) | Swipe away, run `short`. Repeat with **keep-alive service** on. | Without keep-alive: expected **no** alerts (documented Android limitation). With keep-alive: alerts arrive (S1 fallback). |
| T9 | Master switch | Turn off **All nearby alerts**, run `short` | `suppressed (disabled)`. No notifications. |
| T10 | Notification tap | Tap an alert | The log shows `Notification tapped (pinId)`. |
| T11 | Reboot (Android) | Cold-boot the emulator without opening the app, run `short` | Record what happens (S2). |
| T12 | Reaction time (Android) | Compare the `geo fix` crossing time with the `enter` log time | Record the delay (S5). |

## Results

### Run 1: 2026-11-30

Devices: iPhone 17 Pro Simulator (iOS 26.5, Xcode 27.2), and a Pixel 10 Pro emulator (Android 16, API 36.1, Google Play image). Expo SDK 58, React Native 0.88, development builds, routes at 25 m/s (40 m/s for `long`).

| Platform | Case | Result | Evidence and notes |
|---|---|---|---|
| iOS | T1/T2 Background entry | ✅ Pass | With the app in the background: Street mural alerted at 18:38:34 and Viewpoint at 18:39:03. Both notifications are in Notification Center. |
| iOS | **Bug found: initial-state EXIT** | 🐞 → ✅ Fixed | When monitoring starts, iOS reports **EXIT** for every region the user is outside of. The rule recorded these as real exits, which started the cooldown, so the first real entry was suppressed (Coffee spot at 18:37:56, `cooldown`). Fix: `reduceFenceEvent` ignores an EXIT unless the pin was `inside`, with a new unit test. Verified at 18:42:50: the first entry alerted even with the 30-min cooldown. Android shows the same initial EXITs, and the fix covers it too. |
| iOS | T3/T4 Cooldown on return | ✅ Pass | 1-min cooldown: Viewpoint re-entered 41 s after leaving → `suppressed (cooldown)`. 30-min cooldown: every re-entry on the return trip was suppressed. |
| iOS | T7 App killed | ✅ Pass (S1) | Killed with `simctl terminate` at 18:42:20 (no process left). iOS relaunched the app in the background (new PID) and alerted Coffee spot 18:42:50, Street mural 18:43:28 and Viewpoint 18:43:57. Not yet tried: a user swipe-away from the app switcher. |
| iOS | T6 33 watches, more than the 20-region limit | ✅ Selection / 🐞 → fix | Selection matched §8.3 exactly: 19/33 pins plus a refresh fence of 20,248 m. Leaving the refresh fence in the background (18:59:14) re-selected the pins using the **last-known** position, which answers S3. **Bug:** each fence exit triggered ~7 overlapping refreshes. Fix: `refreshFences` now runs only one at a time and drops duplicates (same spot within 15 s). Re-test is in Run 2. |
| iOS | Permission flow | ⚠️ Finding | iOS shows the "Change to Always Allow" prompt **after** `requestBackgroundPermissionsAsync` has already returned `denied`. The app must read permissions again when it becomes active. The spike now does this, and M4 must too (§8.5). |
| Android | Test harness | ⚠️ Finding | `adb emu geo fix` doesn't move the device on API 36, so the first two Android runs got no location at all. Switched to the test location providers. |
| Android | T2 Background entry, keep-alive **off** | ✅ Pass | Alerts at 18:56:59 (Coffee spot), 18:57:42 (Street mural) and 18:58:15 (Viewpoint). All three re-entries on the return trip were suppressed by the 30-min cooldown. |
| Android | T12 Reaction time | ✅ ~4 s (S5) | Coffee spot's edge is crossed about 27.6 s into the route (≈18:56:55); ENTER was logged at 18:56:59. |
| Android | T8 Process killed (`am kill`) | ⚠️ Inconclusive with a dev build | Android **did restart the process** for the geofence event (19:03:23). But a development build loads its JS from Metro, which a headless start can't reach, so the JS handler never ran. Re-test with a **release build** in Run 2. |
| Android | Keep-alive service | ✅ Starts | Runs as a `location` foreground service. Its value is unproven, because plain background geofencing already works (above). Decide after the T8 release-build test. |

### Run 2: 2026-11-30 (after fixes)

| Platform | Case | Result | Evidence and notes |
|---|---|---|---|
| iOS | T6 re-test: one refresh at a time | ✅ Pass / 🐞 found | Each fence crossing now gives one refresh instead of ~7 (19:19:14). A second refresh 10 s later came from a position 400 m further on (40 m/s), beyond the 100 m dedupe distance, and still produced a valid selection. 29 alerts, no duplicates, no errors. **Bug:** Decoy 17 never alerted. It was the pin whose edge set the refresh fence's radius, so leaving the fence and entering it happened together, and the refresh recorded it as "already inside". Fixed (DESIGN.md §8.6 S9). Re-test in Run 3. |
| Android | T8 Process killed, **release** build | ✅ Pass (S1) | `am kill` at 19:13:11 left no process. At 19:13:53 Android started a new process for the geofence broadcast, the JS handler ran headless, and all three notifications were posted ("You're near 'Coffee spot'", "Street mural", "Viewpoint"). **Development builds can't show this**, because the JS loads from Metro. |
| Android | T8b Force-stopped (`am force-stop`) | ✅ As expected | No process start, no task jobs, no notifications. Android doesn't deliver broadcasts to a force-stopped app and removes its geofences. Shown to users as a known limitation; fences are registered again on the next launch. |

### Run 3: refresh-swap and margin fixes

| Platform | Case | Result | Evidence and notes |
|---|---|---|---|
| iOS | T6 at 40 m/s, 33 watches | ✅ Decoy 17 fixed / ⚠️ 1 miss | Run 2 showed that iOS reports the refresh-fence EXIT about 17 s late, so the car had already passed Decoy 17. Fix S10: the refresh fence is now shrunk by max(300 m, 10%), giving 18,223 m instead of 20,248 m. **Decoy 17 alerted (19:43:35).** 28 alerts, no duplicates, no errors. **Decoy 18 was missed.** It *was* registered (19:43:25), but iOS never reported entering it. At 40 m/s the car is inside a 400 m pin for about 10 s, and the refresh fired 3 times in 23 s (19:43:02, :10, :25), re-registering every region each time. The 100 m dedupe distance doesn't catch repeats at that speed. |

### Run 4: after the rename to Wayside (M0 sign-off)

| Platform | Case | Result | Evidence and notes |
|---|---|---|---|
| iOS | Fresh install as `com.wayside.app` | ✅ Pass | The permission prompts show the Wayside wording. The "Always" prompt again arrived after the request had returned (S8), and the spike re-read permissions correctly. The splash screen shows the sand background and the footsteps mark. |
| iOS | T7 App killed, renamed `wayside.geofence` task, 30-min cooldown | ✅ Pass | Killed at 21:33:27 (no process left). iOS relaunched the app (PID 89796). First entries all alerted: Coffee spot 21:33:57, Street mural 21:34:36, Viewpoint 21:35:03. Notification Center shows 3 Wayside alerts with the new icon. |
| iOS | T4 Return leg | ✅ Pass | Viewpoint 21:36:34, Street mural 21:37:33 and Coffee spot 21:38:05 were all `suppressed (cooldown)`: each was re-entered less than 30 min after leaving. |
| Android | Rename and icon | ✅ Installed | `com.wayside.app` installed. The adaptive icon (sand background, footsteps foreground, monochrome layer) shows on the launcher. Android's alert behaviour was verified in Runs 1–2. The app ID and task rename haven't been re-tested on Android. |

### Open items found by the spike (carry into M4)

1. **Realistic speeds.** Re-run T6 at walking (1.4 m/s), cycling (5 m/s) and city driving (15 m/s) speeds, using real-street GPX tracks rather than a straight line. 40 m/s is a stress test, not the target.
2. **Refresh churn at speed.** Drop refresh-fence EXITs that arrive within ~30 s of the last refresh *regardless of distance* (the margin already covers that much travel), or base the dedupe distance on speed.
3. **Swipe-away on iOS** (user force-quit from the app switcher). So far only `simctl terminate` has been tested.
4. **Android reboot** (S2). Check whether geofences survive a cold boot without opening the app.
5. **Real phones.** The emulator and Simulator are optimistic about how quickly location updates arrive.
