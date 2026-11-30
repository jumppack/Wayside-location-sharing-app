#!/usr/bin/env node
/**
 * Renders the design mockups in mockups.html to PNG with headless Chrome.
 *
 *   node docs/mockups/src/render.mjs
 *
 * Set CHROME to the browser binary if it isn't in the default macOS location.
 */
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..');
const page = pathToFileURL(join(here, 'mockups.html')).href;
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const screens = [
  ['map', 390, 844],
  ['list', 390, 844],
  ['detail', 390, 844],
  ['create', 390, 844],
  ['alert', 390, 844],
  ['inbox', 390, 844],
  ['settings', 390, 844],
  ['hero', 1600, 900],
];

for (const [id, w, h] of screens) {
  const file = join(out, `${id}.png`);
  execFileSync(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    `--window-size=${w},${h}`,
    '--force-device-scale-factor=2',
    '--virtual-time-budget=1000',
    `--screenshot=${file}`,
    `${page}?screen=${id}`,
  ], { stdio: 'ignore' });
  console.log(`rendered ${id}.png (${w}×${h} @2x)`);
}
