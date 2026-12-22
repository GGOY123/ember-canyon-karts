// Ember Canyon Karts — shared constants, roster and item definitions.
// One job: every number the rest of the game tunes from lives here.

export const VIEW = { width: 1280, height: 720, horizon: 300, focal: 620 };
export const RACE = { laps: 3, karts: 8, countdown: 3.2 };
export const TRACK_HALF_WIDTH = 11; // world units from centre line to edge
export const CAMERA = { back: 12, height: 6.4, lookAhead: 34, drawAhead: 260 };

export const PHYSICS = {
  topSpeed: 62, // world units / second on tarmac
  accel: 30,
  brake: 46,
  reverseTop: 12,
  drag: 0.32, // fraction of speed shed per second with no throttle
  steerRate: 1.55, // lateral units per second at full lock, scaled by speed
  driftSteerBonus: 1.5,
  driftChargeTime: 0.85, // seconds of held drift per boost tier
  driftBoostSpeed: 84,
  driftBoostTime: [0, 0.65, 1.15],
  padBoostSpeed: 88,
  padBoostTime: 0.9,
  itemBoostSpeed: 86,
  itemBoostTime: 1.5,
  offTrackTop: 30,
  offTrackDrag: 1.15,
  wallLat: 1.62, // lateral limit in half-widths; the canyon wall
  spinTime: 1.15, // a hit spins you exactly this long, once
  spinInvuln: 2.2, // grace after a spin so one hit never chains
  shieldTime: 9,
};

// Eight racers, distinct by colour at a glance. The player is Ember.
export const RACERS = [
  { name: 'YOU', driver: 'Ember', body: '#e63b2e', dark: '#8f1d14', suit: '#ffd23e', helmet: '#fff3d6' },
  { name: 'PIP', driver: 'Pip', body: '#2e9be6', dark: '#16608f', suit: '#eaf6ff', helmet: '#2e9be6' },
  { name: 'MOSS', driver: 'Moss', body: '#37b24d', dark: '#1e6b2e', suit: '#fff3d6', helmet: '#37b24d' },
  { name: 'VIOLET', driver: 'Violet', body: '#8b46c7', dark: '#53257d', suit: '#ffe3f4', helmet: '#8b46c7' },
  { name: 'SUNNY', driver: 'Sunny', body: '#f5a623', dark: '#9a6308', suit: '#5b3a00', helmet: '#f5a623' },
  { name: 'TEAL', driver: 'Teal', body: '#12b5a5', dark: '#0a6e64', suit: '#e6fffa', helmet: '#12b5a5' },
  { name: 'ROSE', driver: 'Rose', body: '#ef5da8', dark: '#9c2b63', suit: '#fff0f7', helmet: '#ef5da8' },
  { name: 'SLATE', driver: 'Slate', body: '#5b6b7f', dark: '#323e4d', suit: '#dbe7f5', helmet: '#5b6b7f' },
];

// Pickup items. Icons are drawn shapes, names are our own.
export const ITEMS = {
  boost: { id: 'boost', label: 'EMBER BOOST', colour: '#ff7a1a', glyph: 'flame' },
  shield: { id: 'shield', label: 'BUBBLE SHIELD', colour: '#4dc9ff', glyph: 'bubble' },
  slick: { id: 'slick', label: 'OIL SLICK', colour: '#3a3f4a', glyph: 'drop' },
  comet: { id: 'comet', label: 'COMET ROCKET', colour: '#ffd23e', glyph: 'comet' },
  triple: { id: 'triple', label: 'TRIPLE SPARKS', colour: '#ff4d6d', glyph: 'sparks' },
};

// Comeback table: the further back you are, the stronger the pull.
// Rows are race positions 1..8; each row is weights over item ids.
export const ITEM_TABLE = [
  { shield: 45, slick: 40, boost: 15 },
  { shield: 30, slick: 30, boost: 30, comet: 10 },
  { boost: 35, shield: 20, slick: 20, comet: 25 },
  { boost: 30, comet: 35, triple: 15, shield: 20 },
  { boost: 25, comet: 35, triple: 25, shield: 15 },
  { triple: 35, comet: 35, boost: 30 },
  { triple: 45, comet: 30, boost: 25 },
  { triple: 55, comet: 25, boost: 20 },
];

export function rollItem(position, rng = Math.random) {
  const row = ITEM_TABLE[Math.min(7, Math.max(0, position - 1))];
  let total = 0;
  for (const w of Object.values(row)) total += w;
  let pick = rng() * total;
  for (const [id, w] of Object.entries(row)) {
    pick -= w;
    if (pick <= 0) return id;
  }
  return 'boost';
}

// AI skill spread: pace multiplies top speed, line is preferred lateral offset.
export const AI_SKILL = [
  { pace: 0.965, aggression: 0.7 }, { pace: 0.945, aggression: 0.55 },
  { pace: 0.93, aggression: 0.6 }, { pace: 0.915, aggression: 0.45 },
  { pace: 0.9, aggression: 0.5 }, { pace: 0.885, aggression: 0.35 },
  { pace: 0.87, aggression: 0.4 },
];

export const CONTROLS_TEXT = [
  'W / ↑  accelerate      S / ↓  brake & reverse',
  'A D / ← →  steer       SHIFT  drift (release for boost)',
  'SPACE / click  use item   R  reset to track',
  'P pause   M mute   T change track   ENTER start',
];
