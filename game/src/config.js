// Ember Ridge Grand Prix — tuning constants, track shape and the starting field.
// Every number here is ours: an original arcade racer, no licensed cars or tracks.

export const WORLD = { width: 2000, height: 1400 };

export const TRACK = {
  halfWidth: 58,
  laps: 3,
  // Closed loop of control points (world pixels). The spline through them makes
  // the circuit: a long start straight, a tight hairpin, an S-curve, a fast
  // sweeper and a chicane back onto the straight.
  controlPoints: [
    [320, 1060],
    [720, 1130],
    [1120, 1100],
    [1420, 1010],
    [1640, 830],
    [1560, 560],
    [1280, 430],
    [1010, 560],
    [760, 430],
    [470, 520],
    [290, 720],
    [240, 940],
  ],
};

// Start/finish sits on the bottom straight, just after the first control point.
export const START_POINT = { x: 520, y: 1098 };

export const PLAYER = {
  name: 'Ember',
  color: '#ff7a1a',
  dark: '#c24e00',
  accel: 440,
  brake: 780,
  reverseMax: 170,
  maxSpeed: 400,
  turnRate: 2.75,
  offTrackMax: 180,
};

export const AI_CARS = [
  { name: 'Comet', color: '#19b8c4', dark: '#0e6f78', maxSpeed: 385, accel: 340, skill: 0.96 },
  { name: 'Vesper', color: '#8b5cf6', dark: '#5b34b8', maxSpeed: 372, accel: 330, skill: 0.92 },
  { name: 'Juniper', color: '#84cc16', dark: '#4d7c0f', maxSpeed: 360, accel: 322, skill: 0.88 },
];

export const RACE = {
  countdownStepMs: 800,
  // Rubber-band window: an AI car this far behind the player gains a little
  // speed, one this far ahead loses a little, so the field stays close.
  rubberBand: 0.045,
  rubberBandCap: 34,
};

export const HUD = {
  speedUnit: 'km/h',
  // Displayed speed is the world speed scaled to feel like a real car.
  speedScale: 0.85,
};
