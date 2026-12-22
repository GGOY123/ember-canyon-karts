// Ember Canyon Kart Grand Prix — game loop and race state machine.
// Title -> countdown -> race (3 laps, 8 karts) -> results. Renders the
// spline world far-to-near each frame; HUD on top.

import { VIEW, RACE } from './config.js';
import { TRACKS, buildTrack, pointAt, seededRng } from './track.js';
import { createKarts, stepKart, aiInput, collideKarts, racePosition, lapOf } from './karts.js';
import { createItemWorld, stepPickups, stepProjectiles, useItem, aiUseItems } from './items.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import {
  makeCamera, project, drawSky, drawTrack, drawSceneryPiece,
  drawFinishArch, drawKart, drawItemBox, drawSlick, drawComet, drawConfetti,
} from './render.js';
import { drawHud, drawTitle, drawCountdown, drawResults, drawPaused } from './hud.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = createAudio();
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  canvas.style.width = `${VIEW.width * scale}px`;
  canvas.style.height = `${VIEW.height * scale}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const state = {
  mode: 'title', trackIndex: 0, track: null, karts: [], world: null,
  time: 0, countdown: 0, message: null, confetti: false, paused: false,
  rng: seededRng(seed), lastCount: 99, itemWasHeld: false,
};

function newRace(trackIndex) {
  state.trackIndex = trackIndex;
  state.track = buildTrack(TRACKS[trackIndex], seed);
  state.karts = createKarts();
  state.world = createItemWorld();
  state.time = 0;
  state.countdown = RACE.countdown;
  state.message = null;
  state.confetti = false;
  state.paused = false;
  state.lastCount = 99;
  state.rng = seededRng(seed + trackIndex * 101);
}

function announce(text, colour) {
  state.message = { text, ttl: 2.4, colour };
  if (statusEl) statusEl.textContent = text;
}

function startRace() {
  newRace(state.trackIndex);
  state.mode = 'countdown';
  audio.unlock();
}

const input = createInput(canvas, {
  onKey(code) {
    audio.unlock();
    if (code === 'KeyM') announce(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON', '#cfd8e6');
    if (state.mode === 'title') {
      if (code === 'Digit1') newRace(0);
      if (code === 'Digit2') newRace(1);
      if (code === 'KeyT') newRace(1 - state.trackIndex);
      if (code === 'Enter' || code === 'Space') startRace();
    } else if (state.mode === 'results') {
      if (code === 'Enter') startRace();
      if (code === 'KeyT') { newRace(1 - state.trackIndex); state.mode = 'title'; }
    } else if (state.mode === 'race' || state.mode === 'countdown') {
      if (code === 'KeyP' || code === 'Escape') state.paused = !state.paused;
      if (code === 'Enter' && state.paused) startRace();
      if (code === 'KeyR') resetPlayer();
    }
  },
  onClick(fx, fy) {
    audio.unlock();
    if (state.mode === 'title') {
      if (fy > 0.38 && fy < 0.58) newRace(fx < 0.5 ? 0 : 1);
      else startRace();
    } else if (state.mode === 'results') startRace();
    else if (state.mode === 'race' && !state.paused) fireItem();
  },
});

function resetPlayer() {
  const player = state.karts[0];
  player.lat = 0;
  player.speed = Math.min(player.speed, 18);
  player.spinTime = 0;
  announce('BACK ON TRACK', '#cfd8e6');
}

function fireItem() {
  const player = state.karts[0];
  const used = useItem(state.world, player, state.karts);
  if (used) audio.boost();
}

function drainEvents() {
  const player = state.karts[0];
  for (const ev of state.world.events) {
    if (ev.type === 'pickup' && ev.kart === player) audio.pickup();
    if (ev.type === 'pad' && ev.kart === player) audio.boost();
    if (ev.type === 'hit' && ev.kart === player) { audio.hit(); announce('SPUN OUT!', '#ff4d4d'); }
    if (ev.type === 'hit' && ev.by === player) announce('DIRECT HIT!', '#37e08b');
    if (ev.type === 'blocked' && ev.kart === player) announce('SHIELD BLOCKED IT!', '#4dc9ff');
  }
  state.world.events.length = 0;
}

function updateRace(dt) {
  const player = state.karts[0];
  state.time += dt;
  const keys = input.poll();
  if (keys.item && !state.itemWasHeld) fireItem();
  state.itemWasHeld = keys.item;

  const prevLap = lapOf(player, state.track);
  stepKart(player, keys, dt, state.track);
  for (const kart of state.karts) {
    if (!kart.ai) continue;
    stepKart(kart, aiInput(kart, dt, state.track, player, state.time), dt, state.track);
  }
  collideKarts(state.karts);
  stepPickups(state.world, state.track, state.karts, dt, state.rng);
  aiUseItems(state.world, state.karts, dt, state.rng);
  stepProjectiles(state.world, state.karts, dt);
  drainEvents();

  const lap = lapOf(player, state.track);
  if (lap > prevLap && lap <= RACE.laps) {
    const lapTime = state.time - player.lapStart;
    if (player.bestLap === 0 || lapTime < player.bestLap) player.bestLap = lapTime;
    player.lapStart = state.time;
    announce(lap === RACE.laps ? 'FINAL LAP!' : `LAP ${lap}/${RACE.laps}`, '#ffd23e');
    audio.count(true);
  }
  // Finishes: total distance past the line on the last lap.
  for (const kart of state.karts) {
    if (!kart.finished && kart.dist >= state.track.length * RACE.laps) {
      kart.finished = true;
      kart.finishTime = state.time;
      if (kart === player) {
        const pos = racePosition(state.karts, player);
        state.mode = 'results';
        state.confetti = pos === 1;
        if (pos === 1) audio.fanfare();
        announce(pos === 1 ? 'YOU WIN!' : `FINISHED ${pos}`, '#ffd23e');
      }
    }
  }
  audio.engine(Math.abs(player.speed) / 88, player.boostTime > 0);
  if (state.message) {
    state.message.ttl -= dt;
    if (state.message.ttl <= 0 && !shot) state.message = null;
  }
}

function update(dt) {
  if (shot) return; // staged scene: render only, exactly as posed
  if (state.mode === 'countdown' && !state.paused) {
    state.countdown -= dt;
    const whole = Math.ceil(state.countdown);
    if (whole !== state.lastCount && whole >= 0) {
      state.lastCount = whole;
      audio.count(whole === 0);
    }
    // Karts rev on the grid; throttle input is live but wheels hold.
    const keys = input.poll();
    state.karts[0].steerVis = keys.steer * 0.5;
    if (state.countdown <= -0.55) {
      state.mode = 'race';
      state.time = 0;
      state.karts[0].lapStart = 0;
      announce('GO!', '#37e08b');
    }
  } else if (state.mode === 'race' && !state.paused) {
    updateRace(dt);
  } else if (state.mode === 'results') {
    // Rivals keep rolling home behind the results panel.
    const player = state.karts[0];
    for (const kart of state.karts) {
      if (kart.ai && !kart.finished) {
        stepKart(kart, aiInput(kart, dt, state.track, player, state.time), dt, state.track);
        if (kart.dist >= state.track.length * RACE.laps) {
          kart.finished = true; kart.finishTime = state.time;
        }
      }
    }
    state.time += dt;
  }
}

function render(now) {
  const track = state.track;
  const player = state.karts[0];
  const focusDist = state.mode === 'title' ? -19 : player.dist;
  const focusLat = state.mode === 'title' ? 0 : player.lat;
  const cam = makeCamera(track, focusDist, focusLat);
  const heading = Math.atan2(cam.tx, cam.tz);
  drawSky(ctx, track.theme, now, heading);
  drawTrack(ctx, cam, track, focusDist);

  // Everything standing on the world, far to near.
  const drawables = [];
  const lapBase = Math.floor(focusDist / track.length);
  const pushAt = (dist, lat, draw) => {
    const rel = dist - focusDist;
    if (rel < -18 || rel > 265) return;
    const wp = pointAt(track, dist, lat);
    const p = project(cam, wp.x, wp.z);
    if (p) drawables.push({ forward: p.forward, draw: () => draw(p) });
  };
  for (const piece of track.scenery) {
    for (let lap = lapBase - 1; lap <= lapBase + 1; lap++) {
      pushAt(piece.dist + lap * track.length, piece.lat,
        (p) => drawSceneryPiece(ctx, track.theme, piece.kind, p, p.scale * piece.scale));
    }
  }
  for (const box of track.boxes) {
    if (box.taken > 0) continue;
    for (let lap = lapBase - 1; lap <= lapBase + 1; lap++) {
      pushAt(box.dist + lap * track.length, box.lat,
        (p) => drawItemBox(ctx, p, now, box.spin));
    }
  }
  if (track.cut) {
    for (let lap = lapBase - 1; lap <= lapBase + 1; lap++) {
      for (let f = track.cut.from; f <= track.cut.to; f += 0.012) {
        for (const side of [-1.52, 1.52]) {
          pushAt((lap + f) * track.length, side, (p) => {
            const u = p.scale;
            ctx.fillStyle = '#ff7a1a';
            ctx.beginPath();
            ctx.moveTo(p.x - 0.32 * u, p.y);
            ctx.lineTo(p.x, p.y - 1.05 * u);
            ctx.lineTo(p.x + 0.32 * u, p.y);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.fillRect(p.x - 0.18 * u, p.y - 0.62 * u, 0.36 * u, 0.2 * u);
          });
        }
      }
    }
  }
  for (const slick of state.world.slicks) {
    pushAt(slick.dist, slick.lat, (p) => drawSlick(ctx, p));
  }
  for (const comet of state.world.comets) {
    pushAt(comet.dist, comet.lat, (p) => drawComet(ctx, p, now));
  }
  for (const kart of state.karts) {
    pushAt(kart.dist, kart.lat, (p) => drawKart(ctx, kart, p, now));
  }
  drawables.sort((a, b) => b.forward - a.forward);
  drawFinishArch(ctx, cam, track, focusDist, track.name);
  for (const d of drawables) d.draw();
  if (state.confetti) drawConfetti(ctx, now);

  if (state.mode === 'title') {
    drawTitle(ctx, track, state.trackIndex, now);
  } else {
    drawHud(ctx, {
      player,
      position: racePosition(state.karts, player),
      lap: lapOf(player, track),
      time: state.time,
      track, karts: state.karts, message: state.message,
    });
    if (state.mode === 'countdown') drawCountdown(ctx, state.countdown);
    if (state.mode === 'results') drawResults(ctx, state.karts, player, track);
    if (state.paused) drawPaused(ctx);
  }
}

newRace(0);
if (shot) stageShot(state, shot);
else state.mode = 'title';

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  // Fixed substeps keep physics stable at any refresh rate.
  const steps = Math.max(1, Math.round(dt / (1 / 120)));
  for (let i = 0; i < steps; i++) update(dt / steps);
  render(nowMs / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Play-test hook: race state mirrored onto the canvas dataset so an
// automated browser can verify driving without reaching into modules.
setInterval(() => {
  const player = state.karts[0];
  canvas.dataset.mode = state.mode;
  canvas.dataset.dist = String(Math.round(player.dist));
  canvas.dataset.speed = String(Math.round(player.speed));
  canvas.dataset.paused = String(state.paused);
}, 250);
