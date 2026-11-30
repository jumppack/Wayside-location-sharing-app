/**
 * Wayside brand mark (icon concept I11, "Footsteps to a spot"): footsteps
 * along the way, leading to a marked spot that's waiting for you.
 *
 * This file is the source of truth for every icon asset. Regenerate the PNGs with:
 *   node apps/mobile/assets/brand/generate.mjs
 */

export const COLORS = {
  sand: '#F2E3C6',
  ink: '#0E3B43',
  coral: '#D85A30',
  white: '#FFFFFF',
};

/** One footprint: a sole and a heel, drawn pointing "up" before rotation. */
const footprint = (x, y, fill) => `
  <g transform="translate(${x} ${y}) rotate(45)">
    <ellipse cx="0" cy="-20" rx="33" ry="50" fill="${fill}"/>
    <ellipse cx="0" cy="54" rx="23" ry="22" fill="${fill}"/>
  </g>`;

/**
 * The mark's artwork in a 1024×1024 coordinate space, with no background.
 * Four alternating steps run from bottom-left toward the spot at top-right.
 */
export function markArtwork({ foot, spot }) {
  // Steps 150 units apart along the walking direction (up and to the right),
  // each offset 34 units to the left or right of the centerline. The whole mark
  // is shifted so that it's optically centered in the square.
  const dir = [Math.SQRT1_2, -Math.SQRT1_2];
  const side = [Math.SQRT1_2, Math.SQRT1_2];
  const start = [232, 818];
  const at = (along, across) => [
    start[0] + dir[0] * along + side[0] * across,
    start[1] + dir[1] * along + side[1] * across,
  ];
  const steps = [0, 1, 2, 3].map((i) => at(i * 150, i % 2 === 0 ? -34 : 34));
  const [sx, sy] = at(720, 0);
  return `
    ${steps.map(([x, y]) => footprint(x.toFixed(1), y.toFixed(1), foot)).join('')}
    <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="118" fill="none" stroke="${spot}" stroke-width="30"/>
    <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="54" fill="${spot}"/>`;
}

/**
 * A full SVG document.
 * - `background`: a fill color, or null for transparent.
 * - `scale`: shrinks the artwork about the center, for safe zones such as
 *   Android's adaptive icon (content must fit in the central ~61%).
 */
export function markSvg({ background, foot, spot, scale = 1, size = 1024 }) {
  const t = (1 - scale) * 512;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
  ${background ? `<rect width="1024" height="1024" fill="${background}"/>` : ''}
  <g transform="translate(${t} ${t}) scale(${scale})">${markArtwork({ foot, spot })}</g>
</svg>`;
}
