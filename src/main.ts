import { Game } from './core/Game';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const game = new Game(canvas);

// Fixed-step simulation with a single render per frame, so physics and
// collision behave identically at 30, 60 or 144 Hz.
const STEP = 1 / 60;
const MAX_FRAME = 0.25;

let last = performance.now();
let accumulator = 0;
let elapsed = 0;

function frame(now: number) {
  requestAnimationFrame(frame);

  const frameTime = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  accumulator += frameTime;
  elapsed += frameTime;

  let steps = 0;
  while (accumulator >= STEP && steps < 5) {
    game.step(STEP);
    accumulator -= STEP;
    steps++;
  }
  game.render(elapsed, frameTime);
}

requestAnimationFrame(frame);

// Pause automatically when the tab loses focus so nobody comes back to a corpse.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'running') {
    (document.getElementById('pause') as HTMLElement).classList.remove('hidden');
    game.state = 'paused';
    game.audio.stopMusic();
  }
  last = performance.now();
});

// Dev handles used by the verification steps in the plan.
declare global {
  interface Window {
    __game: Game;
  }
}
window.__game = game;
