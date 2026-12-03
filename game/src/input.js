// Keyboard and mouse input: arrows/WASD to drive, P to pause, R to restart,
// Enter/Space/click to start. Also exposes the shot mode used to take the
// entry's screenshots (?shot=cover|start|finish).

export const keys = new Set();

export function initInput(onFirstGesture, onRestart, onPause) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    onFirstGesture();
    keys.add(e.key.toLowerCase());
    if (e.key === 'r' || e.key === 'R') onRestart();
    if (e.key === 'p' || e.key === 'P') onPause();
    if (e.key === 'Enter' || e.key === ' ') onRestart();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  window.addEventListener('mousedown', onFirstGesture);
}

/** Drive input for the player from the held keys. */
export function playerDrive() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
  };
}

/** Screenshot scene requested by the URL, or null in normal play. */
export function shotMode() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  return shot === 'cover' || shot === 'start' || shot === 'finish' ? shot : null;
}
