#!/usr/bin/env node
/**
 * Moves the iOS Simulator's or Android emulator's location along a test route
 * (iOS: `simctl location`; Android: the platform's test location providers)
 * that passes through the spike's demo pins (apps/mobile/src/geofence/demoData.ts).
 *
 *   node scripts/geofence/walk.mjs ios short
 *   node scripts/geofence/walk.mjs android short --speed 15
 *   node scripts/geofence/walk.mjs ios long          # crosses the refresh fence and the decoys
 *   node scripts/geofence/walk.mjs ios reenter       # tests the 30-minute (or 1-minute) cooldown
 *   node scripts/geofence/walk.mjs ios start         # just jump to the route start
 *   node scripts/geofence/walk.mjs ios inside        # jump to the middle of "Coffee spot"
 *
 * Routes:
 *   short    37.3200 → 37.3560 → 37.3200: enters and exits each demo pin twice.
 *   long     37.3200 → 37.6500: passes the demo pins, then the decoys, and leaves the refresh fence.
 *   reenter  In and out of "Coffee spot" twice, about 70 s apart.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const LON = -122.0322;
const START = [37.32, LON];

const ROUTES = {
  short: [START, [37.356, LON], START],
  long: [START, [37.65, LON]],
  reenter: [START, [37.3285, LON], START, [37.3285, LON]],
  start: [START],
  inside: [[37.328, LON]],
};

const [platform, routeName = 'short', ...rest] = process.argv.slice(2);
const speedArg = rest.indexOf('--speed');
const speed = speedArg >= 0 ? Number(rest[speedArg + 1]) : routeName === 'long' ? 40 : 10; // m/s
const route = ROUTES[routeName];

if (!['ios', 'android'].includes(platform) || !route || !(speed > 0)) {
  console.error('Usage: walk.mjs <ios|android> <short|long|reenter|start|inside> [--speed m/s]');
  process.exit(1);
}

const toRad = (d) => (d * Math.PI) / 180;
const metersBetween = ([la1, lo1], [la2, lo2]) => {
  const h =
    Math.sin(toRad(la2 - la1) / 2) ** 2 +
    Math.cos(toRad(la1)) * Math.cos(toRad(la2)) * Math.sin(toRad(lo2 - lo1) / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.sqrt(h));
};

const totalM = route.slice(1).reduce((sum, p, i) => sum + metersBetween(route[i], p), 0);
console.log(
  `Route "${routeName}" on ${platform}: ${(totalM / 1000).toFixed(1)} km at ${speed} m/s ≈ ${Math.ceil(totalM / speed / 60)} min`,
);

if (platform === 'ios') {
  const args = ['simctl', 'location', 'booted'];
  if (route.length === 1) {
    execFileSync('xcrun', [...args, 'set', route[0].join(',')], { stdio: 'inherit' });
  } else {
    execFileSync(
      'xcrun',
      [...args, 'start', `--speed=${speed}`, '--distance=20', ...route.map((p) => p.join(','))],
      { stdio: 'inherit' },
    );
    console.log('Simulator is moving along the route now (it runs on its own). Stop it with:');
    console.log('  xcrun simctl location booted clear');
  }
} else {
  // Android emulator. Use the platform's test location providers. On recent
  // emulator images, `adb emu geo fix` replies "OK" but no longer moves the
  // device (found in the M0 spike), so it isn't used.
  const adb = (...args) => {
    const r = spawnSync('adb', ['shell', ...args], { encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stderr || `adb shell ${args.join(' ')} failed (is the emulator running?)`);
    return r.stdout;
  };
  const PROVIDERS = ['gps', 'network', 'fused'];
  adb('appops', 'set', 'com.android.shell', 'android:mock_location', 'allow');
  for (const p of PROVIDERS) {
    spawnSync('adb', ['shell', 'cmd', 'location', 'providers', 'add-test-provider', p]); // ignore "already exists"
    adb('cmd', 'location', 'providers', 'set-test-provider-enabled', p, 'true');
  }
  const fix = ([lat, lon]) => {
    for (const p of PROVIDERS) {
      adb('cmd', 'location', 'providers', 'set-test-provider-location', p, '--location', `${lat},${lon}`, '--accuracy', '5');
    }
  };
  fix(route[0]);
  for (let i = 1; i < route.length; i++) {
    const [a, b] = [route[i - 1], route[i]];
    const steps = Math.max(1, Math.round(metersBetween(a, b) / speed));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      fix([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      if (s % 30 === 0) process.stdout.write(`  leg ${i}/${route.length - 1}: ${Math.round(t * 100)}%\n`);
      await sleep(1000);
    }
  }
  console.log('Route finished.');
}
