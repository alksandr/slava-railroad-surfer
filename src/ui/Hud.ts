import { abilityLabel, type AbilityState, type Abilities } from '../systems/Abilities';
import type { Score } from '../systems/Score';

const PILL_COLORS: Record<keyof AbilityState, string> = {
  magnet: '#ff4d6d',
  jetpack: '#3ba7ff',
  shield: '#35d07f',
  x2: '#ffc93c',
  x3: '#c86bff',
  hoverboard: '#39d7ff',
  boost: '#ff7a3c',
};

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Thin DOM layer over the run state — no canvas text anywhere in the game. */
export class Hud {
  private root = $('hud');
  private scoreEl = $('hud-score');
  private coinsEl = $('hud-coins');
  private multiplierEl = $('hud-multiplier');
  private distanceEl = $('hud-distance');
  private pills = $('ability-pills');
  private boostFill = $('boost-fill');
  private boardCount = $('board-count');
  private fpsEl = $('fps');

  private lastMultiplier = 1;
  private pillNodes = new Map<string, { root: HTMLElement; bar: HTMLElement }>();

  show() {
    this.root.classList.remove('hidden');
  }

  hide() {
    this.root.classList.add('hidden');
  }

  setFpsVisible(visible: boolean) {
    this.fpsEl.classList.toggle('hidden', !visible);
  }

  setFps(avgMs: number, p95: number) {
    this.fpsEl.textContent = `${(1000 / Math.max(avgMs, 0.001)).toFixed(0)} fps · p95 ${p95.toFixed(1)} ms`;
  }

  update(score: Score, abilities: Abilities, boards: number) {
    this.scoreEl.textContent = score.displayScore.toLocaleString();
    this.coinsEl.textContent = score.coins.toLocaleString();
    this.distanceEl.textContent = `${Math.floor(score.distance)} m`;

    const multiplier = score.totalMultiplier(abilities.scoreMultiplier);
    if (multiplier !== this.lastMultiplier) {
      this.lastMultiplier = multiplier;
      this.multiplierEl.textContent = `x${multiplier}`;
      this.multiplierEl.classList.add('bump');
      window.setTimeout(() => this.multiplierEl.classList.remove('bump'), 180);
    }

    this.boostFill.style.width = `${abilities.boostMeter}%`;
    this.boostFill.classList.toggle('ready', abilities.boostMeter >= 100);
    this.boardCount.textContent = String(boards);

    this.syncPills(abilities);
  }

  private syncPills(abilities: Abilities) {
    const active = abilities.activeList();
    const seen = new Set<string>();

    for (const entry of active) {
      seen.add(entry.key);
      let node = this.pillNodes.get(entry.key);
      if (!node) {
        const root = document.createElement('div');
        root.className = 'pill';
        root.style.color = PILL_COLORS[entry.key];
        const bar = document.createElement('div');
        bar.className = 'bar';
        const dot = document.createElement('div');
        dot.className = 'dot';
        const label = document.createElement('span');
        label.textContent = abilityLabel(entry.key);
        root.append(bar, dot, label);
        this.pills.appendChild(root);
        node = { root, bar };
        this.pillNodes.set(entry.key, node);
      }
      node.bar.style.transform = `scaleX(${Math.max(0, entry.remaining / entry.total)})`;
    }

    for (const [key, node] of this.pillNodes) {
      if (seen.has(key)) continue;
      node.root.remove();
      this.pillNodes.delete(key);
    }
  }

  clearPills() {
    for (const [, node] of this.pillNodes) node.root.remove();
    this.pillNodes.clear();
  }
}

/** Transient centre-screen messages ("Shield!", "+250 near miss"). */
export class Toasts {
  private host = $('toast-host');

  show(message: string, color?: string) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    if (color) el.style.color = color;
    this.host.appendChild(el);
    window.setTimeout(() => el.classList.add('fade'), 900);
    window.setTimeout(() => el.remove(), 1300);
  }
}

/** Full-screen colour flash for hits and pickups. */
export class Flash {
  private el = $('flash');

  fire(kind: 'hit' | 'white', strength = 0.45) {
    this.el.classList.toggle('hit', kind === 'hit');
    this.el.style.transition = 'none';
    this.el.style.opacity = String(strength);
    requestAnimationFrame(() => {
      this.el.style.transition = 'opacity 0.35s ease';
      this.el.style.opacity = '0';
    });
  }
}
