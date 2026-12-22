// Deterministic screenshot staging: ?shot=cover|drift|item|finish puts
// the real game into a posed race moment so screenshots are renders of
// the game's own code showing every required element at thumbnail size.

import { RACE } from './config.js';

export function stageShot(state, shot) {
  const { karts, track, world } = state;
  const player = karts[0];
  state.mode = 'race';
  state.countdown = 0;
  const L = track.length;
  const place = (kart, dist, lat, speed) => {
    kart.dist = dist; kart.lat = lat; kart.speed = speed;
    kart.spinTime = 0; kart.boostTime = 0; kart.drift = 0; kart.shieldTime = 0;
  };

  if (shot === 'cover') {
    // Starting grid: player big in the foreground, seven rivals ahead,
    // finish arch and checker line in frame, ? boxes beyond it.
    state.time = 0;
    const grid = [
      [-19, 0], [-12, -0.45], [-12, 0.45], [-6, -0.45],
      [-6, 0.45], [0, -0.45], [0, 0.45], [6, -0.2],
    ];
    karts.forEach((kart, i) => place(kart, grid[i][0], grid[i][1], 0));
    player.item = null;
    state.message = { text: 'ON THE GRID!', ttl: 9, colour: '#ffd23e' };
  } else if (shot === 'drift') {
    // Mid-race drift boost through the pack, ? box row ahead.
    const base = L * 1 + L * 0.40;
    state.time = 74.5;
    place(player, base, -0.25, 79);
    player.drift = 1.9; player.driftDir = 1; player.steerVis = 0.9;
    player.boostTime = 1.2; player.boostSpeed = 86;
    player.item = 'boost'; player.itemCharges = 1;
    const rivals = [[16, 0.4], [24, -0.35], [34, 0.15], [-8, 0.5], [-16, -0.5], [44, -0.2], [-26, 0.1]];
    rivals.forEach(([dd, lat], i) => place(karts[i + 1], base + dd, lat, 56 + i));
    state.message = { text: 'DRIFT BOOST!', ttl: 9, colour: '#ffb020' };
  } else if (shot === 'item') {
    // Item comeback: comet in hand, a rival spinning ahead, shield up.
    const base = L * 1 + L * 0.60;
    state.time = 96.2;
    place(player, base, 0.1, 64);
    player.item = 'comet'; player.itemCharges = 1;
    const rivals = [[15, -0.2], [26, 0.45], [38, -0.4], [-10, -0.5], [-19, 0.45], [52, 0.1], [-30, -0.1]];
    rivals.forEach(([dd, lat], i) => place(karts[i + 1], base + dd, lat, 54 + i));
    karts[1].spinTime = 0.75; karts[1].speed = 18;
    karts[2].shieldTime = 8;
    world.comets.push({ dist: base + 11, lat: -0.12, speed: 110, target: karts[1], life: 5, owner: player });
    world.slicks.push({ dist: base + 30, lat: 0.3, life: 20, owner: karts[3] });
    state.message = { text: 'COMET ROCKET AWAY!', ttl: 9, colour: '#ffd23e' };
  } else if (shot === 'finish') {
    // Crossing the line first on the final lap, confetti falling.
    const base = L * RACE.laps - 6;
    state.time = 148.6;
    place(player, base, 0, 82);
    player.boostTime = 1.4; player.boostSpeed = 88;
    player.item = 'shield'; player.itemCharges = 1;
    const rivals = [[-14, 0.45], [-22, -0.45], [-31, 0.2], [-40, -0.2], [-49, 0.5], [-58, -0.5], [-67, 0]];
    rivals.forEach(([dd, lat], i) => place(karts[i + 1], base + dd, lat, 58));
    state.confetti = true;
    state.message = { text: 'FINISH — 1st PLACE!', ttl: 9, colour: '#37e08b' };
  }
  return state;
}
