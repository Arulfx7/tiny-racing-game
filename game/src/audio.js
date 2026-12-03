// Sound: everything is synthesised with WebAudio — an engine hum that rises
// with speed, a skid hiss, countdown beeps and a finish fanfare. No audio
// files, so the game loads nothing over the network.

let ctx = null;
let engineOsc = null;
let engineGain = null;
let skidSrc = null;
let skidGain = null;

function ensure() {
  if (ctx) return true;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    // Skid: looped filtered noise.
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    skidSrc = ctx.createBufferSource();
    skidSrc.buffer = buf;
    skidSrc.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1400;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSrc.connect(band);
    band.connect(skidGain);
    skidGain.connect(ctx.destination);
    skidSrc.start();
    return true;
  } catch {
    return false;
  }
}

/** Call from a user gesture (key or click) so the browser allows audio. */
export function unlockAudio() {
  if (ensure() && ctx.state === 'suspended') ctx.resume();
}

/** Engine pitch follows speed (0..1 of max); skidding adds the hiss. */
export function updateEngine(speedRatio, skidding, racing) {
  if (!ctx) return;
  const target = racing ? 0.045 + speedRatio * 0.05 : 0;
  engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
  engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, ctx.currentTime, 0.08);
  skidGain.gain.setTargetAtTime(skidding && racing ? 0.05 : 0, ctx.currentTime, 0.05);
}

function beep(freq, dur, when = 0) {
  if (!ensure()) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

export function beepCountdown(final) {
  beep(final ? 880 : 440, final ? 0.5 : 0.18);
}

export function beepFinish() {
  [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.35, i * 0.14));
}
