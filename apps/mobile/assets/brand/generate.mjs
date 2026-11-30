#!/usr/bin/env node
/**
 * Renders every Wayside icon asset from wayside-mark.mjs.
 *
 *   node apps/mobile/assets/brand/generate.mjs
 *
 * Needs `sharp`. It isn't a project dependency: install it anywhere and point
 * NODE_PATH at it, or run `npx -p sharp node …`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { COLORS, markSvg } from './wayside-mark.mjs';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const here = dirname(fileURLToPath(import.meta.url));
const assets = join(here, '..');

const { sand, ink, coral, white } = COLORS;

const targets = [
  // iOS app icon: full bleed, no transparency (the OS applies the mask).
  { file: 'icon.png', svg: markSvg({ background: sand, foot: ink, spot: coral }), opaque: true },
  { file: 'icon-dark.png', svg: markSvg({ background: ink, foot: sand, spot: coral }), opaque: true },
  // Android adaptive icon: transparent foreground scaled into the safe zone, plus a monochrome layer for themed icons.
  { file: 'android-icon-foreground.png', svg: markSvg({ background: null, foot: ink, spot: coral, scale: 0.6 }) },
  { file: 'android-icon-monochrome.png', svg: markSvg({ background: null, foot: white, spot: white, scale: 0.6 }) },
  // Splash screen artwork (transparent; the splash background color comes from app.json).
  { file: 'splash-icon.png', svg: markSvg({ background: null, foot: ink, spot: coral }) },
  { file: 'splash-icon-dark.png', svg: markSvg({ background: null, foot: sand, spot: coral }) },
  // Android notification and foreground-service icon: white on transparent (Android ignores color).
  { file: 'notification-icon.png', svg: markSvg({ background: null, foot: white, spot: white, scale: 0.9, size: 96 }), size: 96 },
  // Web favicon.
  { file: 'favicon.png', svg: markSvg({ background: sand, foot: ink, spot: coral, size: 48 }), size: 48, opaque: true },
];

for (const { file, svg, size = 1024, opaque = false } of targets) {
  const out = join(assets, file);
  mkdirSync(dirname(out), { recursive: true });
  let image = sharp(Buffer.from(svg)).resize(size, size);
  // App Store icons must not contain an alpha channel.
  if (opaque) image = image.removeAlpha();
  const png = await image.png().toBuffer();
  writeFileSync(out, png);
  console.log(`wrote ${file} (${size}×${size})`);
}

// Keep the SVG master next to the PNGs, for the README and future edits.
writeFileSync(join(here, 'wayside-icon.svg'), markSvg({ background: sand, foot: ink, spot: coral }));
console.log('wrote brand/wayside-icon.svg');
