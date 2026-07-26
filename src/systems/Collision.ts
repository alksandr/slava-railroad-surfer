import * as THREE from 'three';
import { LANE_X, SCORE } from '../config/GameConfig';
import type { ObstacleInstance } from '../entities/Obstacles';
import type { Player } from '../entities/Player';
import type { Abilities } from './Abilities';
import type { Track, CrateInstance } from '../world/Track';
import type { Coin } from '../entities/Pickups';
import { ABILITIES } from '../config/GameConfig';

const center = new THREE.Vector3();
const half = new THREE.Vector3();

export interface HitReport {
  crash: ObstacleInstance | null;
  absorbedBy: 'shield' | 'hoverboard' | null;
  smashed: ObstacleInstance[];
  launchedBy: ObstacleInstance | null;
  nearMisses: number;
  coinsCollected: Coin[];
  crate: CrateInstance | null;
}

const report: HitReport = {
  crash: null,
  absorbedBy: null,
  smashed: [],
  launchedBy: null,
  nearMisses: 0,
  coinsCollected: [],
  crate: null,
};

function resetReport() {
  report.crash = null;
  report.absorbedBy = null;
  report.smashed.length = 0;
  report.launchedBy = null;
  report.nearMisses = 0;
  report.coinsCollected.length = 0;
  report.crate = null;
  return report;
}

/**
 * Highest surface under the player. Train roofs are walkable, which is what
 * makes ramps and roof-running possible.
 */
export function computeSupport(player: Player, track: Track): number {
  let support = 0;
  const px = player.group.position.x;
  for (const obstacle of track.nearbyObstacles(14)) {
    const spec = obstacle.spec;
    if (spec.roof < 0) continue;
    if (Math.abs(px - LANE_X[obstacle.lane]) > spec.half[0] + 0.1) continue;
    if (Math.abs(obstacle.z) > spec.half[2]) continue;
    // Only counts as support if the player is at or above the roof line.
    if (player.y < spec.roof - 0.45) continue;
    support = Math.max(support, spec.roof);
  }
  return support;
}

export function checkHits(
  player: Player,
  track: Track,
  abilities: Abilities,
  dt: number,
): HitReport {
  const result = resetReport();
  player.getHitCenter(center);
  player.getHalfExtents(half);

  for (const obstacle of track.nearbyObstacles(12)) {
    const spec = obstacle.spec;
    const ox = LANE_X[obstacle.lane];
    const dx = Math.abs(center.x - ox);
    const dz = Math.abs(obstacle.z);
    const dy = Math.abs(center.y - spec.centerY);

    const overlapX = dx < half.x + spec.half[0];
    const overlapZ = dz < half.z + spec.half[2];
    const overlapY = dy < half.y + spec.half[1];

    if (overlapX && overlapZ && overlapY) {
      if (spec.launch) {
        // Ramps bounce the player skyward instead of ending the run.
        if (!result.launchedBy) {
          player.launch(spec.launch);
          result.launchedBy = obstacle;
        }
        continue;
      }
      // Standing on the roof is not a collision.
      if (spec.roof >= 0 && player.y >= spec.roof - 0.35) continue;

      if (abilities.breaksObstacles && spec.breakable) {
        track.destroyObstacle(obstacle);
        result.smashed.push(obstacle);
        continue;
      }
      if (abilities.isInvulnerable) continue;

      const absorbed = abilities.absorbHit();
      if (absorbed) {
        result.absorbedBy = absorbed;
        track.destroyObstacle(obstacle);
        continue;
      }
      result.crash = obstacle;
      break;
    }

    // Near miss: same slice of track, one lane over, cleanly avoided.
    if (!obstacle.scored && dz < 1.2 && dx > half.x + spec.half[0] && dx < half.x + spec.half[0] + SCORE.nearMissDistance) {
      obstacle.scored = true;
      result.nearMisses++;
    }
  }

  // --- coins ---
  const magnet = abilities.isMagnetic;
  const magnetR = ABILITIES.magnet.radius;
  const pickupR = 0.95;
  for (const coin of track.coinField.coins) {
    if (!coin.active) continue;
    if (Math.abs(coin.z) > magnetR + 2) continue;

    const cdx = coin.x - center.x;
    const cdy = coin.y - center.y;
    const cdz = coin.z;
    const distSq = cdx * cdx + cdy * cdy + cdz * cdz;

    if (magnet && distSq < magnetR * magnetR) {
      const dist = Math.sqrt(distSq) || 1;
      const pull = (ABILITIES.magnet.pullSpeed * dt) / dist;
      coin.x -= cdx * pull;
      coin.y -= cdy * pull;
      coin.z -= cdz * pull;
      coin.vacuum = Math.min(1, coin.vacuum + dt * 3);
    }

    if (distSq < pickupR * pickupR) {
      coin.active = false;
      result.coinsCollected.push(coin);
    }
  }

  // --- power-up crates ---
  for (const crate of track.nearbyCrates(3)) {
    const cdx = LANE_X[crate.lane] - center.x;
    const cdy = crate.object.position.y - center.y;
    if (Math.abs(crate.z) < 1.1 && Math.abs(cdx) < 1.2 && Math.abs(cdy) < 1.5) {
      track.collectCrate(crate);
      result.crate = crate;
      break;
    }
  }

  return result;
}
