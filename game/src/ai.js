// Opponent drivers: each AI car chases a point ahead on the centreline,
// brakes for sharp corners, and gets a small rubber-band so the field stays
// close for the whole race instead of spreading out.

import { RACE } from './config.js';
import { curvatureAhead, pointAt, sampleCount, trackLength, cumLength } from './track.js';

/** Progress in metres along the circuit, measured from the start line. */
export function progressMetres(car, startSample) {
  const relDist = (cumLength[car.sample + 1] - cumLength[startSample + 1] + trackLength) % trackLength;
  return car.lap * trackLength + relDist;
}

/**
 * Drive input for an AI car. `playerProgress` is the player's progress in
 * metres, used only for the rubber-band.
 */
export function aiDrive(car, def, playerProgress, startSample, dt) {
  void dt;
  // Look further ahead the faster we go.
  const lookahead = 26 + Math.abs(car.speed) * 0.09;
  const target = pointAt((car.sample + Math.floor(lookahead)) % sampleCount, 0);
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const want = Math.atan2(dy, dx);
  let steer = want - car.angle;
  while (steer > Math.PI) steer -= 2 * Math.PI;
  while (steer < -Math.PI) steer += 2 * Math.PI;
  steer = Math.max(-1, Math.min(1, steer * 1.6));

  // Brake before a sharp corner: the tighter the bend ahead, the slower.
  const curve = Math.abs(curvatureAhead(car.sample, 55));
  let targetSpeed = def.maxSpeed * def.skill;
  if (curve > 0.0016) targetSpeed = Math.min(targetSpeed, 215);
  else if (curve > 0.0009) targetSpeed = Math.min(targetSpeed, 295);

  // Rubber-band: behind the player we gain a little, ahead we lose a little.
  const gap = playerProgress - progressMetres(car, startSample);
  const band = Math.max(-RACE.rubberBandCap, Math.min(RACE.rubberBandCap, gap * RACE.rubberBand));
  targetSpeed += band;

  const throttle = car.speed < targetSpeed ? 1 : 0;
  return { throttle, steer };
}
