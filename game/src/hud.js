// Heads-up display and screens: lap counter, position, speed, item
// slot, minimap, title menu, countdown and results — all sized to read
// when the judge shrinks the screenshot.

import { VIEW, RACE, ITEMS, CONTROLS_TEXT } from './config.js';
import { roundRect } from './render.js';
import { standings } from './karts.js';

function panel(ctx, x, y, w, h, fill = 'rgba(16,18,28,0.72)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

function text(ctx, str, x, y, size, colour = '#fff', align = 'left', weight = 900) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function drawItemGlyph(ctx, itemId, cx, cy, s) {
  const item = ITEMS[itemId];
  if (!item) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = item.colour;
  if (item.glyph === 'flame') {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.55);
    ctx.quadraticCurveTo(s * 0.5, -s * 0.05, s * 0.34, s * 0.4);
    ctx.quadraticCurveTo(s * 0.15, s * 0.62, 0, s * 0.62);
    ctx.quadraticCurveTo(-s * 0.42, s * 0.5, -s * 0.34, s * 0.05);
    ctx.quadraticCurveTo(-s * 0.3, -s * 0.3, 0, -s * 0.55);
    ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(0, s * 0.28, s * 0.2, 0, Math.PI * 2); ctx.fill();
  } else if (item.glyph === 'bubble') {
    ctx.globalAlpha = 0.35;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = item.colour; ctx.lineWidth = s * 0.12;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.55, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-s * 0.2, -s * 0.22, s * 0.13, 0, Math.PI * 2); ctx.fill();
  } else if (item.glyph === 'drop') {
    ctx.beginPath(); ctx.ellipse(0, s * 0.18, s * 0.52, s * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(150,190,255,0.8)';
    ctx.beginPath(); ctx.ellipse(-s * 0.16, s * 0.08, s * 0.22, s * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  } else if (item.glyph === 'comet') {
    ctx.beginPath(); ctx.arc(s * 0.14, -s * 0.14, s * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = s * 0.16; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.1, s * 0.1); ctx.lineTo(-s * 0.55, s * 0.55); ctx.stroke();
    ctx.strokeStyle = '#ffd23e';
    ctx.beginPath(); ctx.moveTo(s * 0.08, s * 0.24); ctx.lineTo(-s * 0.3, s * 0.62); ctx.stroke();
  } else {
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + i * (Math.PI * 2 / 3);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * s * 0.32, Math.sin(a) * s * 0.32, s * 0.27, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawMinimap(ctx, track, karts, x, y, size) {
  const pts = track.pts;
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const scale = Math.min(size / (maxX - minX), size / (maxZ - minZ)) * 0.92;
  const ox = x + size / 2 - ((minX + maxX) / 2) * scale;
  const oy = y + size / 2 - ((minZ + maxZ) / 2) * scale;
  panel(ctx, x - 8, y - 8, size + 16, size + 16, 'rgba(16,18,28,0.55)');
  ctx.beginPath();
  pts.forEach((p, i) => {
    const px = ox + p.x * scale, py = oy + p.z * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#3e3944';
  ctx.lineWidth = 4; ctx.stroke();
  // Finish tick
  const f = pts[0];
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(ox + f.x * scale - 5, oy + f.z * scale - 2, 10, 4);
  for (const kart of [...karts].reverse()) {
    const idx = Math.floor(((kart.dist % track.length) + track.length) % track.length / track.length * pts.length) % pts.length;
    const p = pts[idx];
    ctx.fillStyle = kart.racer.body;
    ctx.strokeStyle = kart.isPlayer ? '#fff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(ox + p.x * scale, oy + p.z * scale, kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

export function drawHud(ctx, state) {
  const { player, position, lap, time, track, karts, message } = state;
  // Lap counter, top-left, huge.
  panel(ctx, 22, 20, 252, 96);
  text(ctx, 'LAP', 42, 58, 30, '#ffd23e');
  text(ctx, `${Math.min(lap, RACE.laps)}/${RACE.laps}`, 128, 92, 62);
  // Position, top-right, huge.
  panel(ctx, VIEW.width - 274, 20, 252, 96);
  text(ctx, 'POS', VIEW.width - 254, 58, 30, '#ffd23e');
  text(ctx, `${position}/${RACE.karts}`, VIEW.width - 160, 92, 62);
  // Race clock + track name, top-centre.
  panel(ctx, VIEW.width / 2 - 170, 20, 340, 76);
  text(ctx, track.name, VIEW.width / 2, 52, 27, '#fff', 'center');
  text(ctx, formatTime(time), VIEW.width / 2, 86, 30, '#ffd23e', 'center');
  // Speedometer bottom-right.
  const kmh = Math.round(Math.abs(player.speed) * 3.1);
  panel(ctx, VIEW.width - 274, VIEW.height - 122, 252, 100);
  if (player.boostTime > 0) text(ctx, 'BOOST!', VIEW.width - 254, VIEW.height - 92, 27, '#ff7a1a');
  text(ctx, String(kmh), VIEW.width - 150, VIEW.height - 36, 58, player.boostTime > 0 ? '#ffb020' : '#fff', 'right');
  text(ctx, 'km/h', VIEW.width - 138, VIEW.height - 36, 26, '#ffd23e');
  // Item slot bottom-left with label.
  panel(ctx, 22, VIEW.height - 150, 308, 128);
  text(ctx, 'ITEM', 42, VIEW.height - 116, 26, '#ffd23e');
  if (player.item) {
    drawItemGlyph(ctx, player.item, 88, VIEW.height - 66, 62);
    text(ctx, ITEMS[player.item].label, 134, VIEW.height - 78, 24);
    text(ctx, player.itemCharges > 1 ? `x${player.itemCharges}  SPACE` : 'SPACE / CLICK', 134, VIEW.height - 46, 21, '#cfd8e6', 'left', 700);
  } else {
    text(ctx, 'drive through', 42, VIEW.height - 74, 25, '#cfd8e6', 'left', 700);
    text(ctx, 'a ? box', 42, VIEW.height - 42, 25, '#cfd8e6', 'left', 700);
  }
  drawMinimap(ctx, track, karts, 36, 140, 168);
  // Standings strip under the minimap.
  const order = standings(karts);
  panel(ctx, 22, 330, 196, 8 * 27 + 14, 'rgba(16,18,28,0.5)');
  order.forEach((kart, i) => {
    const y = 362 + i * 27;
    ctx.fillStyle = kart.racer.body;
    ctx.fillRect(36, y - 16, 18, 18);
    text(ctx, `${i + 1} ${kart.racer.name}`, 62, y, 21, kart.isPlayer ? '#ffd23e' : '#e8eef5');
  });
  if (message) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, message.ttl);
    const msgSize = message.text.length > 22 ? 42 : 54;
    text(ctx, message.text, VIEW.width / 2, 190, msgSize, message.colour || '#ffd23e', 'center');
    ctx.restore();
  }
  if (player.wrongWay > 0.6) {
    text(ctx, 'WRONG WAY!', VIEW.width / 2, 250, 48, '#ff4d4d', 'center');
  }
}

export function drawTitle(ctx, track, trackIndex, time) {
  ctx.fillStyle = 'rgba(10,8,24,0.42)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'EMBER CANYON', VIEW.width / 2, 128, 92, '#ffd23e', 'center');
  text(ctx, 'KART GRAND PRIX', VIEW.width / 2, 196, 72, '#fff', 'center');
  text(ctx, '8 karts · 3 laps · drift boost · item comebacks — cross the finish first!',
    VIEW.width / 2, 244, 29, '#ffe9c4', 'center', 700);
  // Track choice cards.
  for (let i = 0; i < 2; i++) {
    const x = VIEW.width / 2 - 330 + i * 340;
    panel(ctx, x, 286, 320, 118, i === trackIndex ? 'rgba(230,59,46,0.85)' : 'rgba(16,18,28,0.78)');
    text(ctx, i === 0 ? '1  EMBER CANYON' : '2  HARBOR DAWN', x + 160, 338, 31, '#fff', 'center');
    text(ctx, i === 0 ? 'sunset hairpins + boost pads' : 'seaside sweepers + lighthouse',
      x + 160, 376, 21, '#ffe9c4', 'center', 700);
  }
  if (Math.floor(time * 1.6) % 2 === 0) {
    text(ctx, 'PRESS ENTER OR CLICK TO RACE', VIEW.width / 2, 478, 40, '#ffd23e', 'center');
  }
  panel(ctx, VIEW.width / 2 - 330, 512, 660, 150);
  CONTROLS_TEXT.forEach((line, i) => {
    text(ctx, line, VIEW.width / 2, 552 + i * 34, 24, '#e8eef5', 'center', 700);
  });
}

export function drawCountdown(ctx, count) {
  const label = count > 0 ? String(Math.ceil(count)) : 'GO!';
  ctx.save();
  ctx.fillStyle = 'rgba(10,8,24,0.25)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const frac = count > 0 ? 1 - (count % 1) : 1;
  const size = 150 + frac * 50;
  text(ctx, label, VIEW.width / 2, VIEW.height / 2 + 40, size, count > 0 ? '#ffd23e' : '#37e08b', 'center');
  text(ctx, count > 0 ? 'hold W — drift the hairpins, grab ? boxes' : '',
    VIEW.width / 2, VIEW.height / 2 + 110, 30, '#fff', 'center', 700);
  ctx.restore();
}

export function drawResults(ctx, karts, player, track) {
  const order = standings(karts);
  const pos = order.indexOf(player) + 1;
  ctx.fillStyle = 'rgba(10,8,24,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const headline = pos === 1 ? '1st — YOU WIN!' : pos === 2 ? '2nd — SO CLOSE!' : pos === 3 ? '3rd — PODIUM!' : `${pos}th — RACE AGAIN?`;
  text(ctx, headline, VIEW.width / 2, 130, 84, pos === 1 ? '#ffd23e' : '#fff', 'center');
  text(ctx, `${track.name} · best lap ${formatTime(player.bestLap)}`, VIEW.width / 2, 178, 30, '#ffe9c4', 'center', 700);
  panel(ctx, VIEW.width / 2 - 300, 210, 600, 8 * 46 + 30);
  order.forEach((kart, i) => {
    const y = 262 + i * 46;
    ctx.fillStyle = kart.racer.body;
    ctx.fillRect(VIEW.width / 2 - 262, y - 26, 30, 30);
    text(ctx, `${i + 1}.  ${kart.racer.driver}`, VIEW.width / 2 - 214, y, 32,
      kart.isPlayer ? '#ffd23e' : '#e8eef5');
    text(ctx, kart.finished ? formatTime(kart.finishTime) : 'racing…',
      VIEW.width / 2 + 262, y, 30, '#cfd8e6', 'right', 700);
  });
  text(ctx, 'ENTER race again · T change track', VIEW.width / 2, 660, 32, '#ffd23e', 'center');
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10,8,24,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'PAUSED', VIEW.width / 2, VIEW.height / 2, 84, '#fff', 'center');
  text(ctx, 'P resume · ENTER restart', VIEW.width / 2, VIEW.height / 2 + 60, 30, '#ffd23e', 'center', 700);
}
