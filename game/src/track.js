// Track geometry: a closed Catmull-Rom spline sampled into segments.
// Karts live in (dist, lat) space — arc length along the spline and a
// lateral offset in half-widths — so laps, positions and the camera are
// all simple arithmetic on dist.

import { TRACK_HALF_WIDTH } from './config.js';

const SAMPLES = 720;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    z: 0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  };
}

export function buildSpline(controlPoints) {
  const n = controlPoints.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = controlPoints[(i - 1 + n) % n], p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % n], p3 = controlPoints[(i + 2) % n];
    const steps = Math.floor(SAMPLES / n);
    for (let s = 0; s < steps; s++) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Arc-length table + tangent/normal/curvature per sample.
  const pts = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i], b = raw[(i + 1) % raw.length];
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    pts.push({ x: a.x, z: a.z, dist: length, seg });
    length += seg;
  }
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const next = pts[(i + 1) % pts.length];
    let tx = next.x - prev.x, tz = next.z - prev.z;
    const m = Math.hypot(tx, tz) || 1;
    tx /= m; tz /= m;
    pts[i].tx = tx; pts[i].tz = tz;
    pts[i].nx = -tz; pts[i].nz = tx; // left normal
    const ahead = pts[(i + 14) % pts.length];
    let ax = ahead.x - pts[i].x, az = ahead.z - pts[i].z;
    const am = Math.hypot(ax, az) || 1;
    ax /= am; az /= am;
    // Signed curvature: how fast the heading turns, for AI braking + signs.
    pts[i].curve = (tx * az - tz * ax);
  }
  return { pts, length };
}

export function wrapDist(track, dist) {
  const L = track.length;
  return ((dist % L) + L) % L;
}

// World position + frame at (dist, lat). lat is in half-widths.
export function pointAt(track, dist, lat = 0) {
  const pts = track.pts;
  const d = wrapDist(track, dist);
  // Binary search the sample at or before d.
  let lo = 0, hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (pts[mid].dist <= d) lo = mid; else hi = mid - 1;
  }
  const a = pts[lo], b = pts[(lo + 1) % pts.length];
  const f = a.seg > 0 ? Math.min(1, (d - a.dist) / a.seg) : 0;
  const cx = a.x + (b.x - a.x) * f, cz = a.z + (b.z - a.z) * f;
  const off = lat * TRACK_HALF_WIDTH;
  // lat+ is the driver's right, opposite the left normal.
  return {
    x: cx - a.nx * off, z: cz - a.nz * off,
    cx, cz, tx: a.tx, tz: a.tz, nx: a.nx, nz: a.nz,
    curve: a.curve + (b.curve - a.curve) * f,
  };
}

// Deterministic placement helper: a tiny seeded RNG so every race and
// every screenshot stages the same world.
export function seededRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function ring(points) { return points.map(([x, z]) => ({ x, z })); }

// Two original circuits. Control points are (x, z) in world units;
// the start/finish line sits at dist 0, heading along +tangent.
export const TRACKS = [
  {
    id: 'ember',
    name: 'EMBER CANYON',
    tagline: 'Sunset hairpins, apex boost pads, one gravel cut',
    theme: {
      skyTop: '#2b1a4d', skyMid: '#b83a5e', skyLow: '#ff9a3d', sun: '#ffd23e',
      far: '#6e2b4a', near: '#8a3b2e', ground: '#c96f3b', groundDark: '#a8562c',
      road: '#4a4450', roadDark: '#3e3944', edgeA: '#f4f1ea', edgeB: '#e63b2e',
      scenery: 'canyon',
    },
    cut: { from: 0.36, to: 0.42 },
    points: ring([
      [0, 0], [90, -30], [180, -20], [240, 40], [230, 130], [160, 170],
      [150, 250], [210, 320], [170, 410], [70, 430], [10, 370], [-60, 390],
      [-130, 330], [-120, 240], [-180, 180], [-170, 90], [-110, 40], [-50, 60],
    ]),
  },
  {
    id: 'harbor',
    name: 'HARBOR DAWN',
    tagline: 'Seaside sweepers past the lighthouse and docks',
    theme: {
      skyTop: '#123a6d', skyMid: '#2e7fb8', skyLow: '#ffd9a0', sun: '#fff3d6',
      far: '#1d5c7a', near: '#2a7a5c', ground: '#3f9e63', groundDark: '#2f7d4c',
      road: '#454b57', roadDark: '#3a404b', edgeA: '#f4f1ea', edgeB: '#12b5a5',
      scenery: 'harbor',
    },
    cut: { from: 0.26, to: 0.32 },
    points: ring([
      [0, 0], [110, -10], [200, 30], [250, 110], [210, 200], [120, 210],
      [90, 300], [150, 380], [110, 460], [0, 470], [-80, 410], [-70, 320],
      [-150, 280], [-190, 190], [-150, 100], [-80, 70], [-40, 30],
    ]),
  },
];

// Item-box rows and boost pads as fractions of lap length, so they land
// on the same corners whatever the spline measures.
const BOX_ROWS = [0.02, 0.22, 0.41, 0.58, 0.76, 0.92];
const PADS = [
  { at: 0.16, lat: -0.55 }, { at: 0.34, lat: 0.55 }, { at: 0.5, lat: -0.5 },
  { at: 0.68, lat: 0.5 }, { at: 0.85, lat: -0.55 }, { at: 0.97, lat: 0.45 },
];

export function buildTrack(def, seed = 7) {
  const spline = buildSpline(def.points);
  const L = spline.length;
  const boxes = [];
  for (const frac of BOX_ROWS) {
    for (const lat of [-0.55, 0, 0.55]) {
      boxes.push({ dist: frac * L, lat, taken: 0, spin: boxes.length * 0.7 });
    }
  }
  const pads = PADS.map((p) => ({ dist: p.at * L, lat: p.lat }));
  // Scenery anchors hug both edges so screenshots have foreground depth.
  const rng = seededRng(seed * 31 + def.id.length);
  const scenery = [];
  for (let d = 14; d < L; d += 17 + rng() * 16) {
    const side = rng() < 0.5 ? -1 : 1;
    scenery.push({
      dist: d, lat: side * (1.55 + rng() * 1.5),
      kind: Math.floor(rng() * 4), scale: 0.8 + rng() * 0.9, seed: rng(),
    });
    if (rng() < 0.55) {
      scenery.push({
        dist: d + 8, lat: -side * (1.6 + rng() * 1.8),
        kind: Math.floor(rng() * 4), scale: 0.8 + rng() * 0.9, seed: rng(),
      });
    }
  }
  return { ...def, ...spline, boxes, pads, scenery };
}
