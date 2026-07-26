import { ABILITIES, SPEED, UPGRADE_STEPS } from '../config/GameConfig';
import { clamp } from '../core/MathUtils';

/** Power-ups that spawn in crates on the track. */
export type PowerUpKind = 'magnet' | 'jetpack' | 'shield' | 'x2' | 'x3';

export const POWERUP_KINDS: PowerUpKind[] = ['magnet', 'jetpack', 'shield', 'x2', 'x3'];

export type UpgradeKey = 'magnet' | 'jetpack' | 'boost';

export interface AbilityUpgrades {
  magnet: number;
  jetpack: number;
  boost: number;
}

export interface AbilityState {
  magnet: number;
  jetpack: number;
  shield: number;
  x2: number;
  x3: number;
  hoverboard: number;
  boost: number;
}

const LABELS: Record<keyof AbilityState, string> = {
  magnet: 'Magnet',
  jetpack: 'Jetpack',
  shield: 'Shield',
  x2: 'Score x2',
  x3: 'Score x3',
  hoverboard: 'Hoverboard',
  boost: 'Boost',
};

export const abilityLabel = (key: keyof AbilityState) => LABELS[key];

/**
 * Owns every timed effect. Multiple abilities run at once, each with its own
 * independent countdown; picking one up again refreshes rather than stacks.
 */
export class Abilities {
  readonly timers: AbilityState = {
    magnet: 0,
    jetpack: 0,
    shield: 0,
    x2: 0,
    x3: 0,
    hoverboard: 0,
    boost: 0,
  };

  /** 0..100; filled by collecting coins, spent by the dash boost. */
  boostMeter = 0;
  upgrades: AbilityUpgrades = { magnet: 0, jetpack: 0, boost: 0 };

  /** Events for the rest of the game to react to (sound, HUD, particles). */
  onActivate: ((kind: keyof AbilityState) => void) | null = null;
  onExpire: ((kind: keyof AbilityState) => void) | null = null;
  onAbsorb: ((kind: 'shield' | 'hoverboard') => void) | null = null;

  reset() {
    for (const key of Object.keys(this.timers) as (keyof AbilityState)[]) this.timers[key] = 0;
    this.boostMeter = 0;
  }

  private duration(kind: keyof AbilityState): number {
    switch (kind) {
      case 'magnet':
        return ABILITIES.magnet.duration + UPGRADE_STEPS[this.upgrades.magnet];
      case 'jetpack':
        return ABILITIES.jetpack.duration + UPGRADE_STEPS[this.upgrades.jetpack];
      case 'shield':
        return ABILITIES.shield.duration;
      case 'x2':
      case 'x3':
        return ABILITIES.multiplier.duration;
      case 'hoverboard':
        return ABILITIES.hoverboard.duration;
      case 'boost':
        return ABILITIES.boost.duration + UPGRADE_STEPS[this.upgrades.boost] * 0.35;
    }
  }

  activate(kind: keyof AbilityState) {
    this.timers[kind] = this.duration(kind);
    // The two score multipliers are exclusive — the better one wins.
    if (kind === 'x3') this.timers.x2 = 0;
    if (kind === 'x2' && this.timers.x3 > 0) this.timers.x2 = 0;
    this.onActivate?.(kind);
  }

  collectPowerUp(kind: PowerUpKind) {
    this.activate(kind);
  }

  /** Returns false when the meter is not full enough to dash. */
  tryBoost(): boolean {
    if (this.boostMeter < 100 || this.timers.boost > 0) return false;
    this.boostMeter = 0;
    this.activate('boost');
    return true;
  }

  /** Returns false when the player has no boards left. */
  tryHoverboard(available: number): boolean {
    if (available <= 0 || this.timers.hoverboard > 0) return false;
    this.activate('hoverboard');
    return true;
  }

  addBoostCharge(coins: number) {
    this.boostMeter = clamp(this.boostMeter + coins * ABILITIES.boost.chargePerCoin, 0, 100);
  }

  /**
   * Consumes a protective effect when the player hits something.
   * Shield goes first because it is the cheaper one to re-acquire.
   */
  absorbHit(): 'shield' | 'hoverboard' | null {
    if (this.timers.shield > 0) {
      this.timers.shield = 0;
      this.onAbsorb?.('shield');
      return 'shield';
    }
    if (this.timers.hoverboard > 0) {
      this.timers.hoverboard = 0;
      this.onAbsorb?.('hoverboard');
      return 'hoverboard';
    }
    return null;
  }

  update(dt: number) {
    for (const key of Object.keys(this.timers) as (keyof AbilityState)[]) {
      if (this.timers[key] <= 0) continue;
      this.timers[key] -= dt;
      if (this.timers[key] <= 0) {
        this.timers[key] = 0;
        this.onExpire?.(key);
      }
    }
  }

  get isFlying() {
    return this.timers.jetpack > 0;
  }
  get isHovering() {
    return this.timers.hoverboard > 0;
  }
  get isBoosting() {
    return this.timers.boost > 0;
  }
  get hasShield() {
    return this.timers.shield > 0;
  }
  get isMagnetic() {
    return this.timers.magnet > 0;
  }
  /** Boost and jetpack both make the player untouchable. */
  get isInvulnerable() {
    return this.timers.boost > 0 || this.timers.jetpack > 0;
  }
  /** Boost also plows through breakable obstacles. */
  get breaksObstacles() {
    return this.timers.boost > 0;
  }

  get scoreMultiplier() {
    if (this.timers.x3 > 0) return 3;
    if (this.timers.x2 > 0) return 2;
    return 1;
  }

  get speedMultiplier() {
    let m = 1;
    if (this.timers.boost > 0) m *= SPEED.boostMultiplier;
    if (this.timers.hoverboard > 0) m *= SPEED.hoverboardMultiplier;
    if (this.timers.jetpack > 0) m *= SPEED.jetpackMultiplier;
    return m;
  }

  get magnetRadius() {
    return ABILITIES.magnet.radius;
  }

  /** Active timed effects for the HUD, longest first. */
  activeList(): { key: keyof AbilityState; remaining: number; total: number }[] {
    const out: { key: keyof AbilityState; remaining: number; total: number }[] = [];
    for (const key of Object.keys(this.timers) as (keyof AbilityState)[]) {
      if (this.timers[key] > 0) {
        out.push({ key, remaining: this.timers[key], total: this.duration(key) });
      }
    }
    return out.sort((a, b) => b.remaining - a.remaining);
  }
}
