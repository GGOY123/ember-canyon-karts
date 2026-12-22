// Headless simulation tests: spline geometry, physics, drift, spins,
// item comeback table and a full AI race that must finish.
import assert from 'node:assert';
import { TRACKS, buildTrack, pointAt, seededRng } from '../game/src/track.js';
import { createKarts, stepKart, aiInput, applyHit, racePosition } from '../game/src/karts.js';
import { createItemWorld, stepPickups, stepProjectiles, useItem, aiUseItems } from '../game/src/items.js';
import { rollItem, PHYSICS } from '../game/src/config.js';

const track = buildTrack(TRACKS[0], 7);
assert.ok(track.length > 900 && track.length < 2400, `lap length ${track.length}`);
const start = pointAt(track, 0, 0);
const wrapped = pointAt(track, track.length, 0);
assert.ok(Math.hypot(start.x - wrapped.x, start.z - wrapped.z) < 1, 'spline wraps');
const right = pointAt(track, 100, 1);
const centre = pointAt(track, 100, 0);
assert.ok(Math.hypot(right.x - centre.x, right.z - centre.z) > 9, 'lateral offset moves');
assert.equal(track.boxes.length, 18, 'six rows of three item boxes');
assert.equal(track.pads.length, 6, 'six boost pads');

// Player physics: throttle reaches near top speed, steering moves lat.
const karts = createKarts();
const player = karts[0];
assert.equal(racePosition(karts, player), 8, 'player starts last on the grid');
for (let i = 0; i < 60 * 6; i++) {
  stepKart(player, { throttle: 1, brake: 0, steer: 0, drift: false }, 1 / 60, track);
}
assert.ok(player.speed > PHYSICS.topSpeed * 0.9, `top speed ${player.speed}`);
const latBefore = player.lat;
for (let i = 0; i < 60; i++) {
  stepKart(player, { throttle: 1, brake: 0, steer: 1, drift: false }, 1 / 60, track);
}
assert.ok(player.lat > latBefore + 0.4, 'steering right moves right');

// Drift charge pays boost on release; a hit spins exactly once.
player.lat = 0; player.speed = 55;
for (let i = 0; i < 60 * 2; i++) {
  stepKart(player, { throttle: 1, brake: 0, steer: 1, drift: true }, 1 / 60, track);
  player.lat = Math.min(player.lat, 0.6);
}
assert.ok(player.drift > PHYSICS.driftChargeTime, 'drift charged');
stepKart(player, { throttle: 1, brake: 0, steer: 0, drift: false }, 1 / 60, track);
assert.ok(player.boostTime > 0, 'drift release boosts');
assert.equal(applyHit(player), true, 'first hit lands');
assert.equal(applyHit(player), false, 'no chain spin during spin');
for (let i = 0; i < 60 * 2; i++) {
  stepKart(player, { throttle: 1, brake: 0, steer: 0, drift: false }, 1 / 60, track);
}
assert.equal(player.spinTime <= 0, true, 'spin ends');
assert.equal(applyHit(player), false, 'invulnerability after spin');
player.shieldTime = 5; player.invulnTime = 0;
assert.equal(applyHit(player), false, 'shield eats the hit');
assert.equal(player.shieldTime, 0, 'shield consumed');

// Comeback table: last place pulls triple/comet far more than first.
const rng = seededRng(42);
let lastStrong = 0, firstStrong = 0;
for (let i = 0; i < 4000; i++) {
  if (['triple', 'comet'].includes(rollItem(8, rng))) lastStrong++;
  if (['triple', 'comet'].includes(rollItem(1, rng))) firstStrong++;
}
assert.ok(lastStrong > 2400, `last place strong items ${lastStrong}/4000`);
assert.equal(firstStrong, 0, 'leader never pulls comet/triple');

// Comet homes and spins the kart ahead exactly once.
const world = createItemWorld();
const racers = createKarts();
racers[0].dist = 500; racers[0].lat = 0; racers[0].speed = 55;
racers[1].dist = 530; racers[1].lat = 0.3; racers[1].speed = 50;
racers[0].item = 'comet'; racers[0].itemCharges = 1;
assert.equal(useItem(world, racers[0], racers), 'comet');
for (let i = 0; i < 60 * 3 && racers[1].spinTime <= 0; i++) {
  racers[1].dist += racers[1].speed / 60;
  stepProjectiles(world, racers, 1 / 60);
}
assert.ok(racers[1].spinTime > 0, 'comet spun the rival');

// Full AI race: all seven rivals finish 3 laps, nobody gets stuck,
// and the winner's time is a sane grand-prix length.
const race = createKarts();
const raceWorld = createItemWorld();
const raceRng = seededRng(99);
race[0].dist = -10000; // park the player: AI pace measured alone
let t = 0;
const finishTimes = new Map();
while (t < 420 && finishTimes.size < 7) {
  t += 1 / 30;
  for (const kart of race) {
    if (!kart.ai || finishTimes.has(kart.index)) continue;
    stepKart(kart, aiInput(kart, 1 / 30, track, race[0], t), 1 / 30, track);
    if (kart.dist >= track.length * 3) finishTimes.set(kart.index, t);
  }
  stepPickups(raceWorld, track, race, 1 / 30, raceRng);
  aiUseItems(raceWorld, race, 1 / 30, raceRng);
  stepProjectiles(raceWorld, race, 1 / 30);
}
assert.equal(finishTimes.size, 7, `all AI finished (${finishTimes.size}/7)`);
const winner = Math.min(...finishTimes.values());
assert.ok(winner > 75 && winner < 300, `winner time ${winner.toFixed(1)}s`);
console.log(`sim ok: lap ${track.length.toFixed(0)}u, AI winner ${winner.toFixed(1)}s, last-place strong ${lastStrong}/4000`);
