export type Intent = 'left' | 'right' | 'jump' | 'roll' | 'board' | 'boost' | 'pause';

type Handler = (intent: Intent) => void;

const KEY_MAP: Record<string, Intent> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'jump',
  KeyW: 'jump',
  Space: 'jump',
  ArrowDown: 'roll',
  KeyS: 'roll',
  KeyH: 'board',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
  KeyB: 'boost',
  Escape: 'pause',
  KeyP: 'pause',
};

const SWIPE_THRESHOLD = 28;

/** Keyboard, touch and gamepad all funnel into the same intent stream. */
export class Input {
  private handler: Handler | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private touchStartTime = 0;
  private touchActive = false;
  private lastDownTap = 0;
  private padPrev: boolean[] = [];
  /** Anything the game wants to swallow (menus open, etc). */
  enabled = true;

  constructor(private target: HTMLElement) {
    window.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('touchstart', this.onTouchStart, { passive: false });
    target.addEventListener('touchend', this.onTouchEnd, { passive: false });
    target.addEventListener('touchmove', this.preventScroll, { passive: false });
  }

  onIntent(handler: Handler) {
    this.handler = handler;
  }

  private emit(intent: Intent) {
    if (!this.enabled) return;
    this.handler?.(intent);
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat) return;
    const intent = KEY_MAP[event.code];
    if (!intent) return;
    // Space doubles as "deploy board" when held with the run already going;
    // the game decides, so it just needs both intents.
    if (event.code === 'Space') {
      event.preventDefault();
      this.emit('jump');
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
    this.emit(intent);
  };

  private preventScroll = (event: TouchEvent) => {
    if (this.touchActive) event.preventDefault();
  };

  private onTouchStart = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    this.touchStartX = touch.clientX;
    this.touchStartY = touch.clientY;
    this.touchStartTime = performance.now();
    this.touchActive = true;
  };

  private onTouchEnd = (event: TouchEvent) => {
    if (!this.touchActive) return;
    this.touchActive = false;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - this.touchStartX;
    const dy = touch.clientY - this.touchStartY;
    const elapsed = performance.now() - this.touchStartTime;

    if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) {
      if (elapsed < 250) this.emit('jump');
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) {
      this.emit(dx > 0 ? 'right' : 'left');
    } else if (dy < 0) {
      this.emit('jump');
    } else {
      // A quick second downward swipe deploys the hoverboard.
      const now = performance.now();
      if (now - this.lastDownTap < 400) this.emit('board');
      else this.emit('roll');
      this.lastDownTap = now;
    }
  };

  /** Polled once per frame — gamepads have no event API. */
  pollGamepad() {
    if (!this.enabled || !navigator.getGamepads) return;
    const pad = navigator.getGamepads()[0];
    if (!pad) return;

    const pressed = [
      pad.buttons[14]?.pressed || pad.axes[0] < -0.5, // left
      pad.buttons[15]?.pressed || pad.axes[0] > 0.5, // right
      pad.buttons[0]?.pressed || pad.buttons[12]?.pressed || pad.axes[1] < -0.5, // jump
      pad.buttons[1]?.pressed || pad.buttons[13]?.pressed || pad.axes[1] > 0.5, // roll
      pad.buttons[2]?.pressed, // board
      pad.buttons[3]?.pressed || pad.buttons[7]?.pressed, // boost
      pad.buttons[9]?.pressed, // pause
    ];
    const intents: Intent[] = ['left', 'right', 'jump', 'roll', 'board', 'boost', 'pause'];
    for (let i = 0; i < pressed.length; i++) {
      if (pressed[i] && !this.padPrev[i]) this.emit(intents[i]);
      this.padPrev[i] = !!pressed[i];
    }
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('touchstart', this.onTouchStart);
    this.target.removeEventListener('touchend', this.onTouchEnd);
    this.target.removeEventListener('touchmove', this.preventScroll);
  }
}
