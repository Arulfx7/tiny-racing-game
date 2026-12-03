// Screenshot scenes: deterministic staged states of the real game, used only
// when the page is opened with ?shot=cover|start|finish. Every scene is the
// game's own code rendering its own state — no edited or borrowed images.

import { nearestSample, pointAt, tangent, sampleCount } from './track.js';

function placeOnTrack(car, x, y, lap, speed) {
  const sample = nearestSample(x, y);
  const p = pointAt(sample, 0);
  car.sample = sample;
  car.x = p.x;
  car.y = p.y;
  car.angle = tangent[sample];
  car.lap = lap;
  car.speed = speed;
  car.slip = 0;
  car.skidding = false;
}

/** Place a car exactly on a centreline sample (for staged scenes). */
function placeAtSample(car, sample, lap, speed) {
  const p = pointAt(sample, 0);
  car.sample = sample;
  car.x = p.x;
  car.y = p.y;
  car.angle = tangent[sample];
  car.lap = lap;
  car.speed = speed;
  car.slip = 0;
  car.skidding = false;
}

/** Put the field on the starting grid, two by two, behind the start line. */
export function placeGrid(cars, startSample) {
  const slots = [
    { back: 34, side: -28 },
    { back: 34, side: 28 },
    { back: 66, side: -28 },
    { back: 66, side: 28 },
  ];
  cars.forEach((car, i) => {
    const slot = slots[i];
    const idx = (startSample - slot.back + sampleCount) % sampleCount;
    const p = pointAt(idx, slot.side);
    car.sample = idx;
    car.x = p.x;
    car.y = p.y;
    car.angle = tangent[idx];
    car.lap = 0;
    car.speed = 0;
    car.slip = 0;
  });
}

/**
 * Stage a screenshot scene on the live game object G. G carries the cars,
 * the race clock and the phase; this only sets values, the renderer draws them.
 */
export function setupShot(G, mode) {
  const [player, comet, vesper, juniper] = G.cars;
  if (mode === 'start') {
    placeGrid(G.cars, G.startSample);
    G.phase = 'countdown';
    G.countdownLabel = '2';
    G.raceTime = 0;
    G.message = '';
    return;
  }
  if (mode === 'cover') {
    // Lap 2, mid S-curve, the player tucked right behind the leader.
    G.phase = 'racing';
    G.raceTime = 95.42;
    G.lapStartTime = 49.1;
    G.bestLap = 46.32;
    placeAtSample(comet, 1490, 2, 430);
    placeAtSample(player, 1440, 2, 445);
    player.skidding = true;
    player.slip = 0.4;
    placeAtSample(vesper, 1390, 2, 415);
    placeAtSample(juniper, 1340, 2, 400);
    G.message = '';
    return;
  }
  // finish: the player has just taken the chequered flag in 1st.
  placeOnTrack(player, 560, 1095, 4, 180);
  player.finished = true;
  player.finishTime = 148.26;
  placeOnTrack(comet, 480, 1105, 3, 320);
  placeOnTrack(vesper, 380, 1080, 3, 300);
  placeOnTrack(juniper, 300, 1060, 3, 290);
  G.phase = 'finished';
  G.raceTime = 148.26;
  G.bestLap = 46.32;
  G.lastLapTime = 47.9;
  G.message = '';
}
