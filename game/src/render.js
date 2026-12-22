// Pseudo-3D chase renderer: the spline ribbon, scenery, karts and
// items projected through one camera behind the player. Everything is
// drawn shapes — no images, no network, readable at thumbnail size.

import { VIEW, CAMERA, TRACK_HALF_WIDTH, ITEMS } from './config.js';
import { pointAt, wrapDist } from './track.js';

export function makeCamera(track, focusDist, focusLat) {
  const back = pointAt(track, focusDist - CAMERA.back, focusLat * 0.55);
  const ahead = pointAt(track, focusDist + CAMERA.lookAhead, focusLat * 0.3);
  let tx = ahead.x - back.x, tz = ahead.z - back.z;
  const m = Math.hypot(tx, tz) || 1;
  tx /= m; tz /= m;
  return {
    x: back.x, z: back.z, height: CAMERA.height,
    tx, tz, rx: tz, rz: -tx, // right vector
    focusDist,
  };
}

// Project a world point. Returns null behind the camera.
export function project(cam, x, z, y = 0) {
  const dx = x - cam.x, dz = z - cam.z;
  const forward = dx * cam.tx + dz * cam.tz;
  if (forward < 1.2) return null;
  const right = dx * cam.rx + dz * cam.rz;
  const scale = VIEW.focal / forward;
  return {
    x: VIEW.width / 2 + right * scale,
    y: VIEW.horizon + (cam.height - y) * scale,
    scale, forward,
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawSky(ctx, theme, time, camHeading) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.horizon + 60);
  grad.addColorStop(0, theme.skyTop);
  grad.addColorStop(0.55, theme.skyMid);
  grad.addColorStop(1, theme.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Sun with a halo, drifting slowly against the heading for parallax.
  const sunX = VIEW.width * 0.84 - camHeading * 90;
  const halo = ctx.createRadialGradient(sunX, 122, 8, sunX, 122, 170);
  halo.addColorStop(0, 'rgba(255,240,200,0.95)');
  halo.addColorStop(0.25, 'rgba(255,210,110,0.55)');
  halo.addColorStop(1, 'rgba(255,210,110,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 180, -60, 360, 360);
  ctx.fillStyle = theme.sun;
  ctx.beginPath(); ctx.arc(sunX, 122, 38, 0, Math.PI * 2); ctx.fill();
  // Two mountain ridges, seeded silhouettes.
  for (const [base, amp, colour, seed] of [[VIEW.horizon + 6, 92, theme.far, 3], [VIEW.horizon + 26, 58, theme.near, 9]]) {
    ctx.beginPath();
    ctx.moveTo(0, base);
    for (let x = 0; x <= VIEW.width; x += 64) {
      const h = amp * (0.45 + 0.55 * Math.abs(Math.sin((x + seed * 131 + camHeading * 160) * 0.011)));
      ctx.lineTo(x, base - h);
    }
    ctx.lineTo(VIEW.width, base);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }
  // Ground base under the ribbon.
  const g = ctx.createLinearGradient(0, VIEW.horizon, 0, VIEW.height);
  g.addColorStop(0, theme.groundDark);
  g.addColorStop(1, theme.ground);
  ctx.fillStyle = g;
  ctx.fillRect(0, VIEW.horizon + 18, VIEW.width, VIEW.height - VIEW.horizon);
}

function quadAt(ctx, cam, track, d0, d1, lat0, lat1, fill) {
  const a = pointAt(track, d0, lat0), b = pointAt(track, d0, lat1);
  const c = pointAt(track, d1, lat1), e = pointAt(track, d1, lat0);
  const pa = project(cam, a.x, a.z), pb = project(cam, b.x, b.z);
  const pc = project(cam, c.x, c.z), pe = project(cam, e.x, e.z);
  if (!pa || !pb || !pc || !pe) return;
  poly(ctx, [pa, pb, pc, pe], fill);
}

export function drawTrack(ctx, cam, track, focusDist) {
  const theme = track.theme;
  const start = focusDist - 24;
  const end = focusDist + CAMERA.drawAhead;
  // Far to near so nearer tarmac paints over the distance.
  let d = end;
  while (d > start) {
    const ahead = d - focusDist;
    const step = ahead > 150 ? 14 : ahead > 80 ? 8 : ahead > 36 ? 4.5 : 2.6;
    const d0 = Math.max(start, d - step);
    const band = Math.floor(d0 / 9) % 2 === 0;
    quadAt(ctx, cam, track, d0, d, -3.4, 3.4, band ? theme.ground : theme.groundDark);
    quadAt(ctx, cam, track, d0, d, -1.14, 1.14, band ? theme.edgeA : theme.edgeB);
    quadAt(ctx, cam, track, d0, d, -1, 1, band ? theme.road : theme.roadDark);
    if (band) quadAt(ctx, cam, track, d0, d, -0.035, 0.035, 'rgba(255,255,255,0.75)');
    d = d0;
  }
  // Start/finish checker band across the full width.
  const lapBase = Math.floor(focusDist / track.length) * track.length;
  for (const base of [lapBase, lapBase + track.length]) {
    if (base < focusDist - 30 || base > focusDist + CAMERA.drawAhead) continue;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 10; col++) {
        const lat0 = -1 + col * 0.2, lat1 = lat0 + 0.2;
        quadAt(ctx, cam, track, base + row * 2.2, base + (row + 1) * 2.2,
          lat0, lat1, (row + col) % 2 ? '#14161c' : '#f7f7f2');
      }
    }
  }
  // Gravel cut: packed-dirt shoulders inside the coned shortcut zone.
  if (track.cut) {
    const lapBase = Math.floor(focusDist / track.length) * track.length;
    for (const base of [lapBase, lapBase + track.length]) {
      const z0 = base + track.cut.from * track.length;
      const z1 = base + track.cut.to * track.length;
      if (z1 < focusDist - 20 || z0 > focusDist + CAMERA.drawAhead) continue;
      for (let d0 = Math.max(z0, focusDist - 20); d0 < z1; d0 += 6) {
        quadAt(ctx, cam, track, d0, d0 + 6, 1.0, 1.52, '#e8c48a');
        quadAt(ctx, cam, track, d0, d0 + 6, -1.52, -1.0, '#e8c48a');
      }
    }
  }
  // Boost pads: glowing chevrons on the racing line.
  for (const pad of track.pads) {
    for (let lap = -1; lap <= 1; lap++) {
      const pd = pad.dist + (Math.floor(focusDist / track.length) + lap) * track.length;
      if (pd < focusDist - 10 || pd > focusDist + CAMERA.drawAhead) continue;
      quadAt(ctx, cam, track, pd - 3, pd + 3, pad.lat - 0.3, pad.lat + 0.3, '#ff7a1a');
      quadAt(ctx, cam, track, pd - 1.4, pd + 1.4, pad.lat - 0.18, pad.lat + 0.18, '#ffd23e');
    }
  }
}

// Scenery silhouettes: canyon cacti/mesas/rocks/signs or harbor
// pines/lighthouse posts/crates/buoys, big in the foreground.
export function drawSceneryPiece(ctx, theme, kind, p, s) {
  const u = s; // pixels per world unit at this depth
  ctx.save();
  ctx.translate(p.x, p.y);
  if (theme.scenery === 'canyon') {
    if (kind === 0) { // saguaro cactus
      ctx.fillStyle = '#2e7d4f';
      const w = 0.55 * u, h = 4.6 * u;
      ctx.fillRect(-w / 2, -h, w, h);
      ctx.fillRect(-w / 2 - 0.85 * u, -h * 0.72, 0.4 * u, 1.5 * u);
      ctx.fillRect(-w / 2 - 0.85 * u, -h * 0.72, 0.9 * u, 0.4 * u);
      ctx.fillRect(w / 2 + 0.45 * u, -h * 0.58, 0.4 * u, 1.2 * u);
      ctx.fillRect(w / 2, -h * 0.58, 0.85 * u, 0.4 * u);
      ctx.fillStyle = '#ff5da8';
      ctx.beginPath(); ctx.arc(0, -h - 0.18 * u, 0.3 * u, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 1) { // mesa rock
      ctx.fillStyle = '#9c4a2f';
      ctx.beginPath();
      ctx.moveTo(-2.4 * u, 0); ctx.lineTo(-1.5 * u, -3.4 * u); ctx.lineTo(1.4 * u, -3.4 * u);
      ctx.lineTo(2.4 * u, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c96f3b';
      ctx.fillRect(-1.5 * u, -3.4 * u, 2.9 * u, 0.55 * u);
    } else if (kind === 2) { // boulder
      ctx.fillStyle = '#7a4a38';
      ctx.beginPath(); ctx.ellipse(0, -0.8 * u, 1.5 * u, 0.95 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#96604a';
      ctx.beginPath(); ctx.ellipse(-0.4 * u, -1.15 * u, 0.9 * u, 0.55 * u, 0, 0, Math.PI * 2); ctx.fill();
    } else { // trackside sign
      ctx.fillStyle = '#5b3a22';
      ctx.fillRect(-0.12 * u, -2.6 * u, 0.24 * u, 2.6 * u);
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(-1.15 * u, -3.5 * u, 2.3 * u, 1.05 * u);
      ctx.fillStyle = '#8f1d14';
      ctx.font = `900 ${Math.max(6, 0.72 * u)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('GO!', 0, -2.72 * u);
    }
  } else {
    if (kind === 0) { // pine
      ctx.fillStyle = '#5b3a22';
      ctx.fillRect(-0.16 * u, -1.4 * u, 0.32 * u, 1.4 * u);
      ctx.fillStyle = '#1e6b4a';
      for (let i = 0; i < 3; i++) {
        const w = (2.3 - i * 0.55) * u, y = -(1.2 + i * 1.25) * u;
        ctx.beginPath();
        ctx.moveTo(-w / 2, y); ctx.lineTo(0, y - 1.7 * u); ctx.lineTo(w / 2, y);
        ctx.closePath(); ctx.fill();
      }
    } else if (kind === 1) { // lighthouse post
      ctx.fillStyle = '#f4f1ea';
      ctx.fillRect(-0.55 * u, -4.6 * u, 1.1 * u, 4.6 * u);
      ctx.fillStyle = '#e63b2e';
      ctx.fillRect(-0.55 * u, -3.9 * u, 1.1 * u, 0.8 * u);
      ctx.fillRect(-0.55 * u, -2.2 * u, 1.1 * u, 0.8 * u);
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(0, -4.95 * u, 0.5 * u, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 2) { // crates
      ctx.fillStyle = '#a8763e';
      ctx.fillRect(-1.2 * u, -1.5 * u, 1.5 * u, 1.5 * u);
      ctx.fillStyle = '#c08d4e';
      ctx.fillRect(0.1 * u, -2.4 * u, 1.3 * u, 1.3 * u);
      ctx.strokeStyle = 'rgba(70,45,20,0.6)';
      ctx.lineWidth = Math.max(1, 0.09 * u);
      ctx.strokeRect(-1.2 * u, -1.5 * u, 1.5 * u, 1.5 * u);
    } else { // buoy flag
      ctx.fillStyle = '#e8eef5';
      ctx.fillRect(-0.1 * u, -3 * u, 0.2 * u, 3 * u);
      ctx.fillStyle = '#12b5a5';
      ctx.beginPath();
      ctx.moveTo(0.1 * u, -3 * u); ctx.lineTo(1.7 * u, -2.55 * u); ctx.lineTo(0.1 * u, -2.1 * u);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

// Finish arch with banner over the line, grandstand crowd beside it.
export function drawFinishArch(ctx, cam, track, focusDist, label) {
  const lapBase = Math.floor(focusDist / track.length) * track.length;
  for (const base of [lapBase, lapBase + track.length]) {
    if (base < focusDist - 26 || base > focusDist + CAMERA.drawAhead) continue;
    const left = pointAt(track, base, -1.25), right = pointAt(track, base, 1.25);
    const pl = project(cam, left.x, left.z), pr = project(cam, right.x, right.z);
    if (!pl || !pr) continue;
    const h = 9.5 * pl.scale;
    ctx.fillStyle = '#232733';
    ctx.fillRect(pl.x - 0.35 * pl.scale, pl.y - h, 0.7 * pl.scale, h);
    ctx.fillRect(pr.x - 0.35 * pr.scale, pr.y - h, 0.7 * pr.scale, h);
    const top = Math.min(pl.y, pr.y) - h;
    const grad = ctx.createLinearGradient(pl.x, 0, pr.x, 0);
    grad.addColorStop(0, '#e63b2e'); grad.addColorStop(0.5, '#ff7a1a'); grad.addColorStop(1, '#ffd23e');
    ctx.fillStyle = grad;
    const bh = Math.max(16, 2.1 * pl.scale);
    ctx.fillRect(pl.x, top, pr.x - pl.x, bh);
    // Checker strip under the banner.
    const cells = 16, cw = (pr.x - pl.x) / cells;
    for (let i = 0; i < cells; i++) {
      ctx.fillStyle = i % 2 ? '#14161c' : '#f7f7f2';
      ctx.fillRect(pl.x + i * cw, top + bh, cw, Math.max(5, bh * 0.32));
    }
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${Math.max(11, bh * 0.62)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, (pl.x + pr.x) / 2, top + bh * 0.72);
  }
}

// Rear three-quarter kart, drawn big and readable: fat rear tyres,
// coloured body, spoiler, driver helmet, exhaust flames on boost.
export function drawKart(ctx, kart, p, time) {
  const u = p.scale; // pixels per world unit
  const w = 2.5 * u; // kart width on screen
  if (w < 4) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  const spin = kart.spinTime > 0 ? Math.sin((1.15 - kart.spinTime) * 11) * 0.9 : 0;
  ctx.rotate(kart.steerVis * 0.16 + spin);
  // Shadow
  ctx.fillStyle = 'rgba(20,10,5,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 0.12 * u, w * 0.58, 0.32 * u, 0, 0, Math.PI * 2); ctx.fill();
  const bounce = Math.abs(kart.speed) > 4 ? Math.sin(time * 31 + kart.index * 2) * 0.045 * u : 0;
  ctx.translate(0, bounce - kart.bump * 0.22 * u);
  const r = kart.racer;
  // Rear tyres
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#191c22';
    roundRect(ctx, side * w * 0.40 - w * 0.15, -1.05 * u, w * 0.30, 1.05 * u, 0.22 * u);
    ctx.fill();
    ctx.fillStyle = '#f4f1ea';
    ctx.beginPath(); ctx.arc(side * w * 0.40, -0.5 * u, 0.30 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = r.body;
    ctx.beginPath(); ctx.arc(side * w * 0.40, -0.5 * u, 0.17 * u, 0, Math.PI * 2); ctx.fill();
  }
  // Body tub + nose hinted behind
  ctx.fillStyle = r.dark;
  roundRect(ctx, -w * 0.42, -1.28 * u, w * 0.84, 0.95 * u, 0.3 * u); ctx.fill();
  ctx.fillStyle = r.body;
  roundRect(ctx, -w * 0.40, -1.52 * u, w * 0.80, 0.85 * u, 0.34 * u); ctx.fill();
  // Racing stripe
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(-w * 0.07, -1.52 * u, w * 0.14, 0.8 * u);
  // Seat + driver torso
  ctx.fillStyle = '#232733';
  roundRect(ctx, -w * 0.24, -2.05 * u, w * 0.48, 0.85 * u, 0.2 * u); ctx.fill();
  ctx.fillStyle = r.suit;
  roundRect(ctx, -w * 0.20, -2.12 * u, w * 0.40, 0.72 * u, 0.2 * u); ctx.fill();
  // Arms to the wheel
  ctx.strokeStyle = r.suit;
  ctx.lineWidth = Math.max(1.5, 0.24 * u);
  ctx.beginPath();
  ctx.moveTo(-w * 0.18, -1.95 * u); ctx.lineTo(-w * 0.30, -1.62 * u);
  ctx.moveTo(w * 0.18, -1.95 * u); ctx.lineTo(w * 0.30, -1.62 * u);
  ctx.stroke();
  // Helmet
  ctx.fillStyle = r.helmet;
  ctx.beginPath(); ctx.arc(0, -2.42 * u, 0.46 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = r.body;
  ctx.beginPath(); ctx.arc(0, -2.42 * u, 0.46 * u, Math.PI * 1.08, Math.PI * 1.92); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-0.07 * u, -2.86 * u, 0.14 * u, 0.5 * u);
  // Spoiler on struts
  ctx.fillStyle = '#232733';
  ctx.fillRect(-w * 0.30, -1.95 * u, 0.14 * u, 0.55 * u);
  ctx.fillRect(w * 0.30 - 0.14 * u, -1.95 * u, 0.14 * u, 0.55 * u);
  ctx.fillStyle = r.body;
  roundRect(ctx, -w * 0.52, -2.02 * u, w * 1.04, 0.30 * u, 0.1 * u); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `900 ${Math.max(6, 0.34 * u)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  if (w > 34) ctx.fillText(r.name, 0, -1.78 * u);
  // Exhausts + boost flames
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#3a3f4a';
    ctx.beginPath(); ctx.arc(side * w * 0.22, -0.62 * u, 0.16 * u, 0, Math.PI * 2); ctx.fill();
    if (kart.boostTime > 0) {
      const fl = (0.9 + Math.sin(time * 40 + side) * 0.35) * u;
      const fg = ctx.createLinearGradient(0, -0.62 * u, 0, -0.62 * u + fl);
      fg.addColorStop(0, '#fff3d6'); fg.addColorStop(0.4, '#ffb020'); fg.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.22 - 0.20 * u, -0.62 * u);
      ctx.lineTo(side * w * 0.22, -0.62 * u + fl);
      ctx.lineTo(side * w * 0.22 + 0.20 * u, -0.62 * u);
      ctx.closePath(); ctx.fill();
    }
  }
  // Drift smoke / dust
  if (kart.drift > 0.08 || Math.abs(kart.lat) > 1) {
    ctx.fillStyle = kart.drift >= 1.7 ? 'rgba(255,120,40,0.55)'
      : kart.drift >= 0.85 ? 'rgba(90,200,255,0.55)' : 'rgba(240,240,240,0.45)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * w * 0.50, -0.14 * u, (0.20 + kart.drift * 0.09) * u, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Bubble shield
  if (kart.shieldTime > 0) {
    ctx.strokeStyle = 'rgba(110,220,255,0.95)';
    ctx.lineWidth = Math.max(2, 0.09 * u);
    ctx.fillStyle = 'rgba(110,220,255,0.16)';
    ctx.beginPath(); ctx.arc(0, -1.45 * u, 1.72 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// Floating pickup box: a glowing cube with a big ? — reads at thumbnail.
export function drawItemBox(ctx, p, time, seed) {
  const u = p.scale;
  const bob = Math.sin(time * 3.2 + seed) * 0.22 * u;
  const s = 1.05 * u;
  if (s < 5) return;
  ctx.save();
  ctx.translate(p.x, p.y - 1.35 * u + bob);
  ctx.rotate(Math.sin(time * 2.4 + seed) * 0.14);
  const grad = ctx.createLinearGradient(0, -s, 0, s);
  grad.addColorStop(0, '#ffe98a'); grad.addColorStop(0.5, '#ffb020'); grad.addColorStop(1, '#ff7a1a');
  ctx.shadowColor = 'rgba(255,170,40,0.9)';
  ctx.shadowBlur = Math.min(26, s * 0.7);
  ctx.fillStyle = grad;
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.18); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#fff3d6';
  ctx.lineWidth = Math.max(1.5, s * 0.07);
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.18); ctx.stroke();
  ctx.fillStyle = '#7a2d00';
  ctx.font = `900 ${s * 0.78}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('?', 0, s * 0.30);
  ctx.restore();
}

export function drawSlick(ctx, p) {
  const u = p.scale;
  ctx.fillStyle = 'rgba(18,18,26,0.88)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, 1.25 * u, 0.34 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(140,180,255,0.5)';
  ctx.beginPath(); ctx.ellipse(p.x - 0.35 * u, p.y - 0.08 * u, 0.55 * u, 0.13 * u, 0, 0, Math.PI * 2); ctx.fill();
}

export function drawComet(ctx, p, time) {
  const u = p.scale;
  ctx.save();
  ctx.translate(p.x, p.y - 1.1 * u);
  const grad = ctx.createLinearGradient(0, 1.8 * u, 0, -0.6 * u);
  grad.addColorStop(0, 'rgba(255,90,20,0)');
  grad.addColorStop(0.6, '#ffb020');
  grad.addColorStop(1, '#fff3d6');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-0.34 * u, 0); ctx.lineTo(0, 1.9 * u); ctx.lineTo(0.34 * u, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e63b2e';
  ctx.beginPath(); ctx.arc(0, -0.25 * u, 0.52 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.arc(0, -0.25 * u, 0.30 * u, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Confetti burst for the finish shot and a real win.
export function drawConfetti(ctx, time, seed = 5) {
  const colours = ['#e63b2e', '#ffd23e', '#2e9be6', '#37b24d', '#ef5da8', '#ff7a1a'];
  for (let i = 0; i < 130; i++) {
    const x = ((i * 173 + seed * 57) % VIEW.width) + Math.sin(time * 2 + i) * 14;
    const y = ((i * 97 + time * (60 + (i % 5) * 26)) % (VIEW.height + 40)) - 20;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 3 + i * 1.3);
    ctx.fillStyle = colours[i % colours.length];
    ctx.fillRect(-5, -2.5, 10, 5);
    ctx.restore();
  }
}

export { ITEMS, TRACK_HALF_WIDTH, wrapDist };
