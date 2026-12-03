// Track geometry: a closed Catmull-Rom spline through the control points,
// sampled densely so every car can ask "where am I on the circuit?" cheaply.
// A car's progress is its nearest sample index; laps are counted when that
// index wraps past the start/finish line.

import { TRACK } from './config.js';

const SAMPLES = 2400;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const pts = TRACK.controlPoints;
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const per = Math.floor(SAMPLES / n);
    for (let j = 0; j < per; j++) {
      out.push(catmullRom(p0, p1, p2, p3, j / per));
    }
  }
  return out;
}

export const samples = buildSamples();
export const sampleCount = samples.length;

// Cumulative length along the samples, and the tangent angle at each sample.
export const cumLength = new Float64Array(sampleCount + 1);
export const tangent = new Float64Array(sampleCount);
{
  let total = 0;
  for (let i = 0; i < sampleCount; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % sampleCount];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cumLength[i + 1] = total;
  }
  for (let i = 0; i < sampleCount; i++) {
    const a = samples[(i - 1 + sampleCount) % sampleCount];
    const b = samples[(i + 1) % sampleCount];
    tangent[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
}
export const trackLength = cumLength[sampleCount];

/** Index of the sample nearest to (x, y), searching the whole loop. */
export function nearestSample(x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < sampleCount; i++) {
    const dx = samples[i][0] - x;
    const dy = samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/**
 * Nearest sample to (x, y), searching only a window around `hint` (the car's
 * last known index). Falls back to a full search if the window looks wrong,
 * e.g. right after a reset.
 */
export function nearestSampleNear(x, y, hint) {
  const window = 90;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (hint + k + sampleCount) % sampleCount;
    const dx = samples[i][0] - x;
    const dy = samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // If the closest point in the window is far away, the car must have jumped.
  if (bestD > 120 * 120) return nearestSample(x, y);
  return best;
}

/** Distance from (x, y) to the centreline, signed: positive is left of travel. */
export function lateralOffset(x, y, index) {
  const s = samples[index];
  const ang = tangent[index];
  const dx = x - s[0];
  const dy = y - s[1];
  return -dx * Math.sin(ang) + dy * Math.cos(ang);
}

/** Signed curvature (1/px) a few samples ahead of `index`. */
export function curvatureAhead(index, ahead) {
  const a = tangent[index];
  const b = tangent[(index + ahead) % sampleCount];
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const dist = Math.max(1, cumLength[(index + ahead) % sampleCount + 1] - cumLength[index + 1]);
  return d / dist;
}

/** World position of the sample `index`, shifted sideways by `offset` px. */
export function pointAt(index, offset) {
  const s = samples[index];
  const ang = tangent[index];
  return { x: s[0] - Math.sin(ang) * offset, y: s[1] + Math.cos(ang) * offset };
}
