// Canvas rendering: the world (grass, track, curbs, start line, decorations),
// the cars with drift skid marks, and the minimap. Everything is drawn with
// the 2D canvas API — no image assets, so the game loads nothing over the
// network and works offline.

import { TRACK } from './config.js';
import { samples, sampleCount, tangent, pointAt } from './track.js';

// Deterministic decoration: seeded so every run paints the same trees.
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const decorations = [];
{
  const rand = mulberry32(20261203);
  for (let i = 0; i < 90; i++) {
    const x = 60 + rand() * 1880;
    const y = 60 + rand() * 1280;
    // Keep trees off the asphalt: nearest sample must be well outside the road.
    let near = Infinity;
    for (let s = 0; s < sampleCount; s += 12) {
      const dx = samples[s][0] - x;
      const dy = samples[s][1] - y;
      const d = dx * dx + dy * dy;
      if (d < near) near = d;
    }
    if (near > (TRACK.halfWidth + 55) * (TRACK.halfWidth + 55)) {
      decorations.push({ x, y, r: 10 + rand() * 16, kind: rand() < 0.75 ? 'tree' : 'bush' });
    }
  }
}

const skidMarks = [];
export function addSkidMark(x, y, angle) {
  skidMarks.push({ x, y, angle, life: 1 });
  if (skidMarks.length > 400) skidMarks.shift();
}
export function fadeSkids(dt) {
  for (let i = skidMarks.length - 1; i >= 0; i--) {
    skidMarks[i].life -= dt * 0.25;
    if (skidMarks[i].life <= 0) skidMarks.splice(i, 1);
  }
}

function drawTrack(ctx) {
  // Asphalt: one thick stroke along the centreline.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(samples[0][0], samples[0][1]);
  for (let i = 1; i < sampleCount; i++) ctx.lineTo(samples[i][0], samples[i][1]);
  ctx.closePath();
  ctx.strokeStyle = '#3a3f47';
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke();
  // Inner asphalt tone.
  ctx.strokeStyle = '#43484f';
  ctx.lineWidth = TRACK.halfWidth * 2 - 14;
  ctx.stroke();
  // Centre dashed line.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Red/white curbs on both edges.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= sampleCount; i += 2) {
      const idx = i % sampleCount;
      const p = pointAt(idx, side * (TRACK.halfWidth - 4));
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.strokeStyle = side < 0 ? '#d23b3b' : '#e8e8e8';
    ctx.lineWidth = 7;
    ctx.stroke();
  }
}

function drawStartLine(ctx, startSample) {
  const p = pointAt(startSample, 0);
  const ang = tangent[startSample];
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ang);
  const w = TRACK.halfWidth * 2;
  const rows = 2;
  const cols = 8;
  const cw = w / cols;
  const ch = 9;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f5f5';
      ctx.fillRect(-w / 2 + c * cw, -ch + r * ch, cw, ch);
    }
  }
  ctx.restore();
}

function drawDecorations(ctx, view) {
  for (const d of decorations) {
    if (d.x < view.x - 60 || d.x > view.x + view.w + 60 || d.y < view.y - 60 || d.y > view.y + view.h + 60) continue;
    if (d.kind === 'tree') {
      ctx.fillStyle = '#1d4d24';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2c6b34';
      ctx.beginPath();
      ctx.arc(d.x - d.r * 0.25, d.y - d.r * 0.25, d.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#2f7a37';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.roundRect(-13, -8 + 3, 30, 18, 5);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.roundRect(-15, -9, 30, 18, 5);
  ctx.fill();
  // Nose and cockpit.
  ctx.fillStyle = car.dark;
  ctx.beginPath();
  ctx.roundRect(6, -7, 8, 14, 3);
  ctx.fill();
  ctx.fillStyle = '#101418';
  ctx.beginPath();
  ctx.roundRect(-4, -6, 9, 12, 3);
  ctx.fill();
  // Racing stripe.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-15, -1.5, 30, 3);
  // Wheels.
  ctx.fillStyle = '#0c0d0f';
  for (const [wx, wy] of [[-9, -10], [8, -10], [-9, 8], [8, 8]]) {
    ctx.fillRect(wx, wy, 7, 4);
  }
  if (isPlayer) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-17, -11, 34, 22, 6);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw the whole world from the camera's point of view. */
export function drawWorld(ctx, view, cars, player, startSample, dust) {
  // Grass.
  const g = ctx.createLinearGradient(0, view.y, 0, view.y + view.h);
  g.addColorStop(0, '#4c8a3f');
  g.addColorStop(1, '#3e7a35');
  ctx.fillStyle = g;
  ctx.fillRect(view.x, view.y, view.w, view.h);

  drawTrack(ctx);
  drawStartLine(ctx, startSample);
  drawDecorations(ctx, view);

  // Skid marks.
  for (const m of skidMarks) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    ctx.fillStyle = `rgba(15,15,15,${0.4 * m.life})`;
    ctx.fillRect(-8, -9, 16, 3);
    ctx.fillRect(-8, 6, 16, 3);
    ctx.restore();
  }

  // Dust puffs when a car runs off the road.
  for (const p of dust) {
    ctx.fillStyle = `rgba(210,190,150,${p.life * 0.5})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cars, furthest first is unnecessary here; draw AI first, player last.
  for (const car of cars) {
    if (car !== player) drawCar(ctx, car, false);
  }
  drawCar(ctx, player, true);
}

/** Draw the minimap: track outline plus one dot per car. */
export function drawMinimap(ctx, x, y, w, h, cars, player) {
  const scale = Math.min(w / 2000, h / 1400);
  const ox = x + (w - 2000 * scale) / 2;
  const oy = y + (h - 1400 * scale) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,10,0.55)';
  ctx.beginPath();
  ctx.roundRect(x - 6, y - 6, w + 12, h + 12, 8);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(ox + samples[0][0] * scale, oy + samples[0][1] * scale);
  for (let i = 1; i < sampleCount; i++) ctx.lineTo(ox + samples[i][0] * scale, oy + samples[i][1] * scale);
  ctx.closePath();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car === player ? '#ffd23f' : car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car === player ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
