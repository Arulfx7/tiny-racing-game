// Car physics: arcade handling with speed-sensitive steering, off-track drag,
// a touch of drift, and simple circle collisions between cars.

import { TRACK } from './config.js';
import { lateralOffset, nearestSampleNear } from './track.js';

export function makeCar(def, x, y, angle) {
  return {
    name: def.name,
    color: def.color,
    dark: def.dark,
    x,
    y,
    angle,
    speed: 0,
    slip: 0, // lateral slide, for drift feel and skid marks
    sample: 0,
    lap: 1,
    progress: 0, // metres of centreline covered this race (laps * length + s)
    finished: false,
    finishTime: 0,
    offTrack: false,
    skidding: false,
    maxSpeed: def.maxSpeed,
    accel: def.accel,
  };
}

/**
 * Advance one car by dt seconds. `drive` is { throttle: -1..1, steer: -1..1 }.
 * Returns nothing; the car is mutated in place.
 */
export function stepCar(car, drive, dt) {
  const onGrass = Math.abs(lateralOffset(car.x, car.y, car.sample)) > TRACK.halfWidth + 4;
  car.offTrack = onGrass;

  // Longitudinal: throttle, braking, reverse, drag, grass drag.
  if (drive.throttle > 0) {
    car.speed += car.accel * drive.throttle * dt;
  } else if (drive.throttle < 0) {
    if (car.speed > 5) car.speed += 780 * drive.throttle * dt; // brake
    else car.speed += 300 * drive.throttle * dt; // reverse
  }
  const cap = onGrass ? 180 : car.maxSpeed;
  if (car.speed > cap) car.speed += (cap - car.speed) * Math.min(1, 3.2 * dt);
  if (car.speed < -170) car.speed = -170;
  car.speed -= car.speed * 0.22 * dt; // rolling drag
  if (onGrass) car.speed -= car.speed * 1.4 * dt;
  if (Math.abs(car.speed) < 4 && drive.throttle === 0) car.speed = 0;

  // Steering: less bite at very low speed, less at the very top end.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 140) * (1 - 0.35 * Math.min(1, Math.abs(car.speed) / car.maxSpeed));
  const turn = 2.75 * speedFactor * drive.steer;
  car.angle += turn * dt * Math.sign(car.speed || 1);

  // Drift: hard steering at speed builds lateral slide, which bleeds speed
  // a little and leaves skid marks (rendered from car.skidding).
  const targetSlip = Math.abs(drive.steer) > 0.75 && Math.abs(car.speed) > 300 ? drive.steer * 0.55 : 0;
  car.slip += (targetSlip - car.slip) * Math.min(1, 5 * dt);
  car.skidding = Math.abs(car.slip) > 0.3 && Math.abs(car.speed) > 280;
  if (car.skidding) car.speed -= car.speed * 0.12 * dt;

  const forward = car.speed * dt;
  const side = car.slip * car.speed * 0.35 * dt;
  car.x += Math.cos(car.angle) * forward - Math.sin(car.angle) * side;
  car.y += Math.sin(car.angle) * forward + Math.cos(car.angle) * side;

  car.sample = nearestSampleNear(car.x, car.y, car.sample);
}

/** Push two overlapping cars apart and trade a little speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 30;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const avg = (a.speed + b.speed) / 2;
  a.speed += (avg - a.speed) * 0.25;
  b.speed += (avg - b.speed) * 0.25;
}

/** Keep a car inside the world; the track never touches the edge, so this is a guard. */
export function clampToWorld(car) {
  car.x = Math.max(30, Math.min(1970, car.x));
  car.y = Math.max(30, Math.min(1370, car.y));
}
