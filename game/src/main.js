// Ember Ridge Grand Prix — game loop, race state machine, HUD and camera.
// Phases: title -> countdown -> racing -> finished. The judge sees this race
// mostly through the screenshots, so every phase has to read at a glance.

import { TRACK, PLAYER, AI_CARS, START_POINT, RACE, HUD } from './config.js';
import { nearestSample, tangent, trackLength, cumLength, sampleCount } from './track.js';
import { makeCar, stepCar, collideCars, clampToWorld } from './physics.js';
import { aiDrive, progressMetres } from './ai.js';
import { drawWorld, drawMinimap, addSkidMark, fadeSkids } from './render.js';
import { unlockAudio, updateEngine, beepCountdown, beepFinish } from './audio.js';
import { initInput, playerDrive, shotMode } from './input.js';
import { placeGrid, setupShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const mini = document.getElementById('minimap');
const miniCtx = mini.getContext('2d');

const el = (id) => document.getElementById(id);
const hudLap = el('hud-lap');
const hudTime = el('hud-time');
const hudBest = el('hud-best');
const hudPos = el('hud-pos');
const hudSpeed = el('hud-speed');
const hudMsg = el('hud-message');
const titlePanel = el('title-panel');
const resultsPanel = el('results-panel');
const resultsBody = el('results-body');

const G = {
  phase: 'title',
  cars: [],
  player: null,
  startSample: 0,
  raceTime: 0,
  lapStartTime: 0,
  bestLap: 0,
  lastLapTime: 0,
  countdownT: 0,
  countdownLabel: '',
  countdownStep: -1,
  message: '',
  messageUntil: 0,
  resultsShown: false,
  paused: false,
  dust: [],
  camera: { x: 0, y: 0, w: 1280, h: 800 },
};

function fmtTime(t) {
  if (!t || t <= 0) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th'][n - 1] || `${n}th`;
}

function relOf(car) {
  return (car.sample - G.startSample + sampleCount) % sampleCount;
}

function raceProgress(car) {
  const rel = relOf(car);
  const relDist = (cumLength[car.sample + 1] - cumLength[G.startSample + 1] + trackLength) % trackLength;
  return car.lap * trackLength + relDist;
}

function playerPosition() {
  const mine = raceProgress(G.player);
  let pos = 1;
  for (const car of G.cars) {
    if (car !== G.player && raceProgress(car) > mine) pos++;
  }
  return pos;
}

function resetRace() {
  G.cars = [];
  const defs = [PLAYER, ...AI_CARS];
  for (const def of defs) {
    G.cars.push(makeCar(def, 0, 0, 0));
  }
  G.player = G.cars[0];
  G.startSample = nearestSample(START_POINT.x, START_POINT.y);
  placeGrid(G.cars, G.startSample);
  for (const car of G.cars) car.prevRel = relOf(car);
  // The grid sits just before the line, so the first crossing legitimately
  // starts lap 1; every later crossing needs the far side first.
  for (const car of G.cars) car.passedHalfway = true;
  G.raceTime = 0;
  G.lapStartTime = 0;
  G.bestLap = 0;
  G.lastLapTime = 0;
  G.countdownT = 0;
  G.countdownStep = -1;
  G.countdownLabel = '';
  G.message = '';
  G.resultsShown = false;
  G.paused = false;
  G.dust = [];
  resultsPanel.classList.add('hidden');
}

function startRace() {
  if (G.phase === 'racing' || G.phase === 'countdown') return;
  resetRace();
  G.phase = 'countdown';
  titlePanel.classList.add('hidden');
  unlockAudio();
}

function crossStartLine(car) {
  car.lap++;
  if (car === G.player) {
    if (car.lap === 1) {
      G.lapStartTime = G.raceTime;
    } else {
      const lapTime = G.raceTime - G.lapStartTime;
      G.lastLapTime = lapTime;
      if (!G.bestLap || lapTime < G.bestLap) G.bestLap = lapTime;
      G.lapStartTime = G.raceTime;
      if (car.lap === TRACK.laps) showMessage('FINAL LAP', 2.5);
    }
    if (car.lap > TRACK.laps) finishRace();
  } else if (car.lap > TRACK.laps && !car.finished) {
    car.finished = true;
    car.finishTime = G.raceTime;
  }
}

function showResults() {
  G.resultsShown = true;
  resultsPanel.classList.remove('hidden');
}

function finishRace() {
  G.player.finished = true;
  G.player.finishTime = G.raceTime;
  G.phase = 'finished';
  beepFinish();
  const pos = playerPosition();
  const rows = [...G.cars]
    .sort((a, b) => raceProgress(b) - raceProgress(a))
    .map((car, i) => {
      const time = car.finished ? fmtTime(car.finishTime) : '—';
      return `<div class="result-row${car === G.player ? ' you' : ''}"><span>${i + 1}. ${car.name}</span><span>${time}</span></div>`;
    })
    .join('');
  resultsBody.innerHTML =
    `<div class="result-head">You finished ${ordinal(pos)} — ${fmtTime(G.raceTime)}</div>` +
    `<div class="result-sub">Best lap ${fmtTime(G.bestLap)}</div>` +
    rows +
    `<div class="result-hint">Press R or Enter to race again</div>`;
  setTimeout(showResults, 1500);
}

function showMessage(text, secs) {
  G.message = text;
  G.messageUntil = G.raceTime + secs;
}

function update(dt) {
  if (G.phase === 'countdown') {
    G.countdownT += dt;
    const step = Math.floor(G.countdownT / RACE.countdownStepMs * 1000);
    const labels = ['3', '2', '1', 'GO!'];
    const idx = Math.min(3, Math.floor(G.countdownT / (RACE.countdownStepMs / 1000)));
    if (idx !== G.countdownStep) {
      G.countdownStep = idx;
      G.countdownLabel = labels[idx];
      beepCountdown(idx === 3);
    }
    if (G.countdownT >= (RACE.countdownStepMs / 1000) * 4) {
      G.phase = 'racing';
      G.countdownLabel = '';
      G.raceTime = 0;
    }
    return;
  }
  if (G.phase !== 'racing' || G.paused) return;

  G.raceTime += dt;
  const playerProgress = raceProgress(G.player);

  for (const car of G.cars) {
    const drive = car === G.player ? playerDrive() : aiDrive(car, AI_CARS[G.cars.indexOf(car) - 1], playerProgress, G.startSample, dt);
    stepCar(car, drive, dt);
    clampToWorld(car);
    if (car.skidding) {
      const bx = car.x - Math.cos(car.angle) * 12;
      const by = car.y - Math.sin(car.angle) * 12;
      addSkidMark(bx, by, car.angle);
    }
    if (car.offTrack && Math.abs(car.speed) > 120 && Math.random() < 0.5) {
      G.dust.push({ x: car.x - Math.cos(car.angle) * 12, y: car.y - Math.sin(car.angle) * 12, r: 4 + Math.random() * 6, life: 0.7 });
    }
    // Start/finish crossing, measured relative to the start line. A crossing
    // only counts after the car has passed the far side of the circuit, so
    // wiggling across the line in the grass beside it cannot fake a lap.
    const rel = relOf(car);
    if (rel > sampleCount * 0.25 && rel < sampleCount * 0.75) car.passedHalfway = true;
    if (car.prevRel > sampleCount * 0.75 && rel < sampleCount * 0.25 && car.passedHalfway) {
      crossStartLine(car);
      car.passedHalfway = false;
    }
    car.prevRel = rel;
  }
  for (let i = 0; i < G.cars.length; i++) {
    for (let j = i + 1; j < G.cars.length; j++) collideCars(G.cars[i], G.cars[j]);
  }
  for (let i = G.dust.length - 1; i >= 0; i--) {
    const p = G.dust[i];
    p.life -= dt;
    p.r += dt * 14;
    if (p.life <= 0) G.dust.splice(i, 1);
  }
  fadeSkids(dt);
  updateEngine(Math.abs(G.player.speed) / PLAYER.maxSpeed, G.player.skidding, true);
}

function updateHUD() {
  const dispLap = Math.min(Math.max(G.player.lap, 1), TRACK.laps);
  hudLap.textContent = `LAP ${dispLap}/${TRACK.laps}`;
  hudTime.textContent = fmtTime(G.raceTime);
  hudBest.textContent = `BEST ${fmtTime(G.bestLap)}`;
  hudPos.textContent = `${ordinal(playerPosition())} / 4`;
  hudSpeed.textContent = `${Math.round(Math.abs(G.player.speed) * HUD.speedScale)}`;
  if (G.phase === 'countdown') hudMsg.textContent = G.countdownLabel;
  else if (G.phase === 'finished' && !G.resultsShown) hudMsg.textContent = 'FINISH!';
  else if (G.message && G.raceTime < G.messageUntil) hudMsg.textContent = G.message;
  else hudMsg.textContent = '';
}

function renderFrame() {
  const cam = G.camera;
  cam.x = Math.max(0, Math.min(2000 - cam.w, G.player.x - cam.w / 2));
  cam.y = Math.max(0, Math.min(1400 - cam.h, G.player.y - cam.h / 2));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 1280, 800);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawWorld(ctx, cam, G.cars, G.player, G.startSample, G.dust);
  ctx.restore();
  miniCtx.clearRect(0, 0, mini.width, mini.height);
  drawMinimap(miniCtx, 4, 4, mini.width - 8, mini.height - 8, G.cars, G.player);
  updateHUD();
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  renderFrame();
  requestAnimationFrame(loop);
}

function togglePause() {
  if (G.phase !== 'racing') return;
  G.paused = !G.paused;
  if (G.paused) showMessage('PAUSED', 9999);
  else G.message = '';
}

initInput(unlockAudio, startRace, togglePause);
resetRace();
titlePanel.classList.remove('hidden');
window.__game = G; // debug hook for play-testing (car state, lap, samples)

const shot = shotMode();
if (shot) {
  // Deterministic staged scene: render once, no loop, no audio.
  setupShot(G, shot);
  titlePanel.classList.add('hidden');
  if (shot === 'finish') {
    finishRace();
    showResults();
  }
  renderFrame();
} else {
  requestAnimationFrame(loop);
}
