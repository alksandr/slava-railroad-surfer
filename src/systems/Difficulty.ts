import { SPEED } from '../config/GameConfig';
import { clamp } from '../core/MathUtils';

/**
 * Speed and spawn pressure both derive from distance travelled, on a curve
 * that is generous early and flattens out near the top so the last stretch
 * stays playable rather than turning into a coin flip.
 */
export class Difficulty {
  distance = 0;

  reset() {
    this.distance = 0;
  }

  update(metres: number) {
    this.distance += metres;
  }

  /** 0..1 */
  get normalised() {
    const t = clamp(this.distance / SPEED.rampDistance, 0, 1);
    // Ease-out so early speed gain is noticeable and late gain tapers.
    return 1 - Math.pow(1 - t, 1.8);
  }

  get baseSpeed() {
    return SPEED.start + (SPEED.max - SPEED.start) * this.normalised;
  }

  /** Drives obstacle density and pattern weighting. */
  get pressure() {
    return this.normalised;
  }
}
