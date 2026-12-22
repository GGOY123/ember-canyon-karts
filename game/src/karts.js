// Kart state and movement: player physics, drift boost, spins, AI rivals.
// Pure logic (no DOM) so tests can drive it headlessly.

import { PHYSICS, RACERS, AI_SKILL } from './config.js';
import { pointAt, wrapDist } from './track.js';

// Grid slots: two columns, staggered back from the finish line.
// The player starts last — item comebacks are the game.
export function gridSlot(index) {
  const row = Math.floor(index / 2);
  return { dist: -8 - row * 9 - (index % 2) * 3.5, lat: index % 2 === 0 ? -0.42 : 0.42 };
}

export function createKarts() {
  return RACERS.map((racer, i) => {
    const slot = gridSlot(i === 0 ? 7 : i - 1);
    return {
      index: i, racer, isPlayer: i === 0,
      dist: slot.dist, lat: slot.lat, speed: 0,
      steerVis: 0, drift: 0, driftDir: 0, boostTime: 0, boostSpeed: 0,
      spinTime: 0, invulnTime: 0, shieldTime: 0,
      item: null, itemCharges: 0, finished: false, finishTime: 0,
      lap: 1, bestLap: 0, lapStart: 0, wrongWay: 0,
      ai: i === 0 ? null : { ...AI_SKILL[i - 1], wobble: i * 1.7, itemTimer: 4 + i },
      bump: 0,
    };
  });
}

export function racePosition(karts, kart) {
  let pos = 1;
  for (const other of karts) if (other !== kart && other.dist > kart.dist) pos++;
  return pos;
}

export function standings(karts) {
  return [...karts].sort((a, b) => b.dist - a.dist);
}

// One physics step. input = { throttle, brake, steer, drift } in -1..1.
export function stepKart(kart, input, dt, track) {
  const P = PHYSICS;
  kart.invulnTime = Math.max(0, kart.invulnTime - dt);
  kart.shieldTime = Math.max(0, kart.shieldTime - dt);
  kart.bump = Math.max(0, kart.bump - dt * 3);

  if (kart.spinTime > 0) {
    // A hit spins you exactly once: speed bleeds off, no steering,
    // then invulnerability stops any chain.
    kart.spinTime -= dt;
    kart.speed = Math.max(0, kart.speed - 55 * dt);
    kart.dist += kart.speed * dt;
    if (kart.spinTime <= 0) kart.invulnTime = P.spinInvuln;
    return;
  }

  // Gravel cut: inside the coned shortcut zone, a boosting kart keeps
  // its speed on the shoulder and gains a little ground — found by trying.
  const lapFrac = (((kart.dist % track.length) + track.length) % track.length) / track.length;
  const inCut = track.cut && lapFrac >= track.cut.from && lapFrac <= track.cut.to
    && Math.abs(kart.lat) > 1 && Math.abs(kart.lat) <= 1.5 && kart.boostTime > 0;
  kart.inCut = inCut;
  const offTrack = Math.abs(kart.lat) > 1 && !inCut;
  let top = P.topSpeed * (kart.ai ? kart.ai.pace : 1);
  if (kart.boostTime > 0) {
    kart.boostTime -= dt;
    top = Math.max(top, kart.boostSpeed);
  }
  if (offTrack && kart.boostTime <= 0) top = Math.min(top, P.offTrackTop);

  if (input.throttle > 0) {
    const urge = P.accel * (1 - Math.max(0, kart.speed) / (top * 1.25));
    kart.speed += urge * input.throttle * dt;
  } else if (input.brake > 0) {
    kart.speed -= P.brake * input.brake * dt;
    kart.speed = Math.max(kart.speed, -P.reverseTop);
  } else {
    kart.speed -= kart.speed * P.drag * dt;
  }
  if (offTrack) kart.speed -= kart.speed * P.offTrackDrag * dt;
  if (kart.speed > top) kart.speed = Math.max(top, kart.speed - 26 * dt);
  if (Math.abs(kart.speed) < 0.05 && !input.throttle && !input.brake) kart.speed = 0;

  // Steering: lateral speed grows with road speed, drift sharpens it.
  const speedFrac = Math.min(1, Math.abs(kart.speed) / 34);
  const drifting = input.drift && Math.abs(input.steer) > 0.1 && kart.speed > 26;
  if (drifting) {
    if (kart.driftDir === 0) kart.driftDir = Math.sign(input.steer);
    kart.drift = Math.min(2.4, kart.drift + dt);
  } else if (kart.drift > 0) {
    // Release: charge tiers pay out as boost.
    const tier = kart.drift >= PHYSICS.driftChargeTime * 2 ? 2
      : kart.drift >= PHYSICS.driftChargeTime ? 1 : 0;
    if (tier > 0) grantBoost(kart, PHYSICS.driftBoostSpeed, PHYSICS.driftBoostTime[tier]);
    kart.drift = 0; kart.driftDir = 0;
  }
  const steerPower = PHYSICS.steerRate * speedFrac *
    (drifting ? PHYSICS.driftSteerBonus : 1);
  kart.lat += input.steer * steerPower * dt * Math.sign(kart.speed || 1);
  kart.steerVis += ((drifting ? kart.driftDir * 0.9 : input.steer) - kart.steerVis) * Math.min(1, dt * 9);

  // Canyon wall: a soft bounce, never a full stop.
  if (Math.abs(kart.lat) > PHYSICS.wallLat) {
    kart.lat = Math.sign(kart.lat) * PHYSICS.wallLat;
    kart.speed *= 0.82;
    kart.bump = 1;
  }
  kart.dist += kart.speed * dt * (inCut ? 1.06 : 1);
  kart.wrongWay = kart.speed < -2 ? kart.wrongWay + dt : 0;
}

export function grantBoost(kart, speed, time) {
  kart.boostSpeed = Math.max(kart.boostSpeed, speed);
  kart.boostTime = Math.max(kart.boostTime, time);
}

// Returns true when the hit lands. Shield eats one hit; invulnerability
// after a spin means one hit can never chain into a second spin.
export function applyHit(kart) {
  if (kart.spinTime > 0 || kart.invulnTime > 0 || kart.finished) return false;
  if (kart.shieldTime > 0) { kart.shieldTime = 0; kart.invulnTime = 1; return false; }
  kart.spinTime = PHYSICS.spinTime;
  kart.drift = 0; kart.driftDir = 0; kart.boostTime = 0;
  return true;
}

// Kart-to-kart contact: shove apart sideways, scrub a little speed.
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dd = a.dist - b.dist, dl = a.lat - b.lat;
      if (Math.abs(dd) < 3.4 && Math.abs(dl) < 0.34) {
        const push = (0.34 - Math.abs(dl)) * 0.5 * (dl >= 0 ? 1 : -1);
        a.lat += push; b.lat -= push;
        const scrub = Math.min(a.speed, b.speed) * 0.04;
        a.speed -= scrub; b.speed -= scrub;
        a.bump = b.bump = 0.6;
      }
    }
  }
}

// AI rivals follow the racing line: aim at the inside of the corner
// ahead, brake for sharp curvature, drift on long bends, and keep a
// bounded rubber-band so the player can always fight back to first.
export function aiInput(kart, dt, track, player, time) {
  const ahead = pointAt(track, kart.dist + 46 + kart.speed * 0.55);
  const here = pointAt(track, kart.dist + 10);
  const curve = ahead.curve;
  // Racing line: sit opposite the turn early, clip the apex late.
  const lineLat = Math.max(-0.72, Math.min(0.72, -curve * 2.6));
  const wobble = Math.sin(time * 0.7 + kart.ai.wobble) * 0.14;
  const targetLat = lineLat + wobble;
  const steer = Math.max(-1, Math.min(1, (targetLat - kart.lat) * 2.4));

  const sharp = Math.abs(curve);
  const cornerSpeed = PHYSICS.topSpeed * kart.ai.pace *
    (sharp > 0.34 ? 0.62 : sharp > 0.2 ? 0.78 : 1);
  const input = { throttle: 1, brake: 0, steer, drift: false };
  if (kart.speed > cornerSpeed + 6) { input.throttle = 0; input.brake = 0.55; }
  if (sharp > 0.16 && kart.speed > 38 && Math.abs(steer) > 0.35) input.drift = true;

  // Rubber-band, bounded: far ahead eases off, far behind pushes,
  // never beyond +-7% so skill and items still decide.
  const gap = kart.dist - player.dist;
  kart.ai.pace = kart.ai.basePace ?? kart.ai.pace;
  kart.ai.basePace = kart.ai.pace;
  const band = gap > 160 ? -0.07 : gap > 80 ? -0.035 : gap < -160 ? 0.07 : gap < -80 ? 0.035 : 0;
  kart.ai.pace = Math.min(1.0, kart.ai.basePace + band);
  return input;
}

export function lapOf(kart, track) {
  return Math.max(1, Math.floor(kart.dist / track.length) + 1);
}

export function lapProgress(kart, track) {
  return wrapDist(track, kart.dist) / track.length;
}
