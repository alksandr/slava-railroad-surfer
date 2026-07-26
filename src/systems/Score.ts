import { SCORE } from '../config/GameConfig';

/**
 * Score = distance run, scaled by a streak multiplier that grows the longer
 * you stay clean and by any active x2/x3 pickup.
 */
export class Score {
  score = 0;
  distance = 0;
  coins = 0;
  streakMultiplier = 1;
  bestThisSession = 0;
  private cleanDistance = 0;

  reset() {
    this.score = 0;
    this.distance = 0;
    this.coins = 0;
    this.streakMultiplier = 1;
    this.cleanDistance = 0;
  }

  update(metres: number, abilityMultiplier: number) {
    this.distance += metres;
    this.cleanDistance += metres;

    const steps = Math.floor(this.cleanDistance / SCORE.streakStepMetres);
    this.streakMultiplier = Math.min(5, 1 + steps);

    const total = Math.min(SCORE.maxMultiplier, this.streakMultiplier * abilityMultiplier);
    this.score += metres * SCORE.perMetre * total;
    this.bestThisSession = Math.max(this.bestThisSession, this.score);
  }

  addCoin(count: number, abilityMultiplier: number) {
    this.coins += count;
    const total = Math.min(SCORE.maxMultiplier, this.streakMultiplier * abilityMultiplier);
    this.score += SCORE.perCoin * count * total;
  }

  addNearMiss(abilityMultiplier: number) {
    const total = Math.min(SCORE.maxMultiplier, this.streakMultiplier * abilityMultiplier);
    this.score += SCORE.nearMissBonus * total;
  }

  /** A hit resets the streak but keeps the score earned so far. */
  breakStreak() {
    this.cleanDistance = 0;
    this.streakMultiplier = 1;
  }

  get displayScore() {
    return Math.floor(this.score);
  }

  totalMultiplier(abilityMultiplier: number) {
    return Math.min(SCORE.maxMultiplier, this.streakMultiplier * abilityMultiplier);
  }
}
