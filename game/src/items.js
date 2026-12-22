// Pickup boxes and item effects: boost, shield, oil slick, comet rocket
// and triple sparks. Projectiles and slicks live in (dist, lat) space.

import { PHYSICS, rollItem } from './config.js';
import { grantBoost, applyHit, racePosition } from './karts.js';

export function createItemWorld() {
  return { comets: [], slicks: [], events: [] };
}

function near(distA, distB, range) { return Math.abs(distA - distB) < range; }

// Boxes respawn after 6 s. Driving through one rolls by race position,
// so last place pulls the strongest comeback items.
export function stepPickups(world, track, karts, dt, rng = Math.random) {
  for (const box of track.boxes) {
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const kart of karts) {
      if (kart.item || kart.finished) continue;
      // Boxes sit at a lap fraction; match on lap-relative distance.
      const rel = ((kart.dist % track.length) + track.length) % track.length;
      const dd = Math.min(Math.abs(rel - box.dist), track.length - Math.abs(rel - box.dist));
      if (dd < 3.2 && Math.abs(kart.lat - box.lat) < 0.34) {
        box.taken = 6;
        kart.item = rollItem(racePosition(karts, kart), rng);
        kart.itemCharges = kart.item === 'triple' ? 3 : 1;
        world.events.push({ type: 'pickup', kart, item: kart.item });
        break;
      }
    }
  }
  for (const pad of track.pads) {
    for (const kart of karts) {
      const rel = ((kart.dist % track.length) + track.length) % track.length;
      const dd = Math.min(Math.abs(rel - pad.dist), track.length - Math.abs(rel - pad.dist));
      if (dd < 4.5 && Math.abs(kart.lat - pad.lat) < 0.36 && kart.speed > 10) {
        if (kart.boostTime <= 0.05) world.events.push({ type: 'pad', kart });
        grantBoost(kart, PHYSICS.padBoostSpeed, PHYSICS.padBoostTime);
      }
    }
  }
}

// Use the held item. Returns the item id used, or null.
export function useItem(world, kart, karts) {
  if (!kart.item || kart.spinTime > 0) return null;
  const id = kart.item;
  if (id === 'boost' || id === 'triple') {
    grantBoost(kart, PHYSICS.itemBoostSpeed, PHYSICS.itemBoostTime);
  } else if (id === 'shield') {
    kart.shieldTime = PHYSICS.shieldTime;
  } else if (id === 'slick') {
    world.slicks.push({ dist: kart.dist - 5, lat: kart.lat, life: 22, owner: kart });
  } else if (id === 'comet') {
    // Homes on the kart directly ahead in the standings.
    const ahead = karts.filter((k) => k !== kart && k.dist > kart.dist && !k.finished)
      .sort((a, b) => a.dist - b.dist)[0];
    world.comets.push({
      dist: kart.dist + 4, lat: kart.lat, speed: kart.speed + 46,
      target: ahead || null, life: 6, owner: kart,
    });
  }
  kart.itemCharges--;
  if (kart.itemCharges <= 0) kart.item = null;
  world.events.push({ type: 'use', kart, item: id });
  return id;
}

// Comets chase their target's lateral line; slicks wait where dropped.
// Both end in applyHit, which spins the victim exactly once.
export function stepProjectiles(world, karts, dt) {
  for (const comet of world.comets) {
    comet.life -= dt;
    if (comet.target && !comet.target.finished) {
      const want = comet.target.lat;
      comet.lat += Math.max(-2.2 * dt, Math.min(2.2 * dt, (want - comet.lat) * 3 * dt));
      comet.speed = Math.max(comet.speed, comet.target.speed + 34);
    }
    comet.dist += comet.speed * dt;
    for (const kart of karts) {
      if (kart === comet.owner || kart.finished) continue;
      if (near(comet.dist, kart.dist, 3.4) && Math.abs(comet.lat - kart.lat) < 0.36) {
        if (applyHit(kart)) world.events.push({ type: 'hit', kart, by: comet.owner });
        else world.events.push({ type: 'blocked', kart });
        comet.life = 0;
        break;
      }
    }
  }
  world.comets = world.comets.filter((c) => c.life > 0);

  for (const slick of world.slicks) {
    slick.life -= dt;
    for (const kart of karts) {
      if (kart === slick.owner || kart.finished) continue;
      if (near(slick.dist, kart.dist, 3) && Math.abs(slick.lat - kart.lat) < 0.32) {
        if (applyHit(kart)) world.events.push({ type: 'hit', kart, by: slick.owner });
        slick.life = 0;
        break;
      }
    }
  }
  world.slicks = world.slicks.filter((s) => s.life > 0);
}

// AI uses items on a timer with aggression weighting; leaders defend,
// chasers attack. Returns ids used this step.
export function aiUseItems(world, karts, dt, rng = Math.random) {
  const used = [];
  for (const kart of karts) {
    if (!kart.ai || !kart.item) continue;
    kart.ai.itemTimer -= dt;
    if (kart.ai.itemTimer <= 0) {
      kart.ai.itemTimer = 3 + rng() * 6 / kart.ai.aggression;
      const id = useItem(world, kart, karts);
      if (id) used.push(id);
    }
  }
  return used;
}
