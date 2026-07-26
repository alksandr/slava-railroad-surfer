import { CHUNK_LENGTH, LANE_COUNT } from '../config/GameConfig';
import { randInt, randRange, pickWeighted, type Rng } from '../core/MathUtils';
import { OBSTACLES, type ObstacleKind } from '../entities/Obstacles';
import type { PowerUpKind } from '../systems/Abilities';

export interface ObstaclePlacement {
  kind: ObstacleKind;
  lane: number;
  /** local Z inside the chunk, 0 = chunk start */
  z: number;
  /** relative speed for moving trains (m/s, positive = pulling away) */
  drift: number;
}

export interface CoinPlacement {
  lane: number;
  z: number;
  y: number;
}

export interface CratePlacement {
  lane: number;
  z: number;
  kind: PowerUpKind;
}

export interface ChunkPlan {
  pattern: PatternId;
  obstacles: ObstaclePlacement[];
  coins: CoinPlacement[];
  crates: CratePlacement[];
  /** true for tunnel chunks, which get a ceiling and different lighting */
  tunnel: boolean;
}

export type PatternId =
  | 'safe'
  | 'trainWall'
  | 'hurdleRun'
  | 'traffic'
  | 'tunnel'
  | 'movingTrains'
  | 'coinGauntlet'
  | 'rampRoof'
  | 'gauntletMix';

interface PatternDef {
  id: PatternId;
  /** minimum distance (metres) before this pattern can appear */
  minTier: number;
  weight: (tier: number) => number;
  build: (rng: Rng, plan: ChunkPlan, difficulty: number) => void;
}

const COIN_Y = 0.95;

function coinLine(plan: ChunkPlan, lane: number, from: number, to: number, step = 1.6, y = COIN_Y) {
  for (let z = from; z <= to; z += step) plan.coins.push({ lane, z, y });
}

/** Coins arcing over a jump so the reward lines up with the required action. */
function coinArc(plan: ChunkPlan, lane: number, centerZ: number, span = 6, peak = 2.4) {
  const steps = 7;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = centerZ - span / 2 + span * t;
    const y = COIN_Y + Math.sin(t * Math.PI) * peak;
    plan.coins.push({ lane, z, y });
  }
}

const PATTERNS: PatternDef[] = [
  {
    id: 'safe',
    minTier: 0,
    // A breather chunk. Common early, rare once the run is up to speed.
    weight: (t) => Math.max(0.3, 1.0 - t * 0.8),
    build: (rng, plan, difficulty) => {
      const lane = randInt(rng, 0, LANE_COUNT - 1);
      coinLine(plan, lane, 4, CHUNK_LENGTH - 4);
      if (rng() > 0.5) coinLine(plan, (lane + 1) % LANE_COUNT, 12, 24, 2.2);
      // Even the breather gets a token obstacle once the pace picks up.
      if (difficulty > 0.15 && rng() > 0.45) {
        const kind: ObstacleKind = rng() > 0.5 ? 'cone' : 'trashBag';
        plan.obstacles.push({ kind, lane: randInt(rng, 0, LANE_COUNT - 1), z: 22, drift: 0 });
      }
    },
  },
  {
    id: 'trainWall',
    minTier: 0,
    weight: (t) => 1.2 + t * 1.4,
    build: (rng, plan, difficulty) => {
      // One or two lanes fully blocked by parked trains; the gap is the answer.
      const blocked = difficulty > 0.55 && rng() > 0.45 ? 2 : 1;
      const lanes = [0, 1, 2].sort(() => rng() - 0.5).slice(0, blocked);
      const z = randRange(rng, 10, 16);
      for (const lane of lanes) {
        plan.obstacles.push({ kind: 'trainStatic', lane, z, drift: 0 });
      }
      const openLane = [0, 1, 2].find((l) => !lanes.includes(l))!;
      coinLine(plan, openLane, 4, CHUNK_LENGTH - 4, 1.5);
      // Reward for running on the roof.
      if (rng() > 0.5) coinLine(plan, lanes[0], z - 6, z + 8, 1.8, 4.2);
    },
  },
  {
    id: 'hurdleRun',
    minTier: 0,
    weight: (t) => 1.4 + t * 0.9,
    build: (rng, plan) => {
      const lane = randInt(rng, 0, LANE_COUNT - 1);
      let z = randRange(rng, 6, 9);
      let index = 0;
      while (z < CHUNK_LENGTH - 6) {
        const kind: ObstacleKind = index % 2 === 0 ? 'barrierHigh' : 'barrierLow';
        const targetLane = index === 0 ? lane : randInt(rng, 0, LANE_COUNT - 1);
        plan.obstacles.push({ kind, lane: targetLane, z, drift: 0 });
        if (kind === 'barrierHigh') coinArc(plan, targetLane, z);
        else coinLine(plan, targetLane, z + 2, z + 6, 1.6, 0.7);
        z += randRange(rng, 8.5, 11);
        index++;
      }
    },
  },
  {
    id: 'traffic',
    minTier: 150,
    weight: (t) => 0.9 + t * 1.3,
    build: (rng, plan, difficulty) => {
      const count = 2 + Math.round(difficulty * 3);
      const used: number[] = [];
      for (let i = 0; i < count; i++) {
        const z = 6 + i * ((CHUNK_LENGTH - 12) / count) + randRange(rng, -1.5, 1.5);
        const lane = randInt(rng, 0, LANE_COUNT - 1);
        const kind: ObstacleKind = rng() > 0.55 ? 'van' : 'car';
        plan.obstacles.push({ kind, lane, z, drift: 0 });
        used.push(lane);
        if (kind === 'car' && rng() > 0.4) coinArc(plan, lane, z, 7, 1.9);
      }
      const quiet = [0, 1, 2].find((l) => !used.includes(l));
      if (quiet !== undefined) coinLine(plan, quiet, 4, CHUNK_LENGTH - 4, 1.7);
      if (rng() > 0.6) plan.obstacles.push({ kind: 'cone', lane: randInt(rng, 0, 2), z: 30, drift: 0 });
    },
  },
  {
    id: 'tunnel',
    minTier: 450,
    weight: (t) => 0.5 + t * 0.9,
    build: (rng, plan, difficulty) => {
      plan.tunnel = true;
      let z = randRange(rng, 7, 10);
      while (z < CHUNK_LENGTH - 7) {
        const lanes = difficulty > 0.6 ? randInt(rng, 1, 2) : 1;
        const chosen = [0, 1, 2].sort(() => rng() - 0.5).slice(0, lanes);
        for (const lane of chosen) plan.obstacles.push({ kind: 'beam', lane, z, drift: 0 });
        const open = [0, 1, 2].find((l) => !chosen.includes(l));
        if (open !== undefined) coinLine(plan, open, z - 3, z + 3, 1.5);
        for (const lane of chosen) coinLine(plan, lane, z + 1.5, z + 5, 1.5, 0.65);
        z += randRange(rng, 10, 14);
      }
    },
  },
  {
    id: 'movingTrains',
    minTier: 700,
    weight: (t) => 0.7 + t * 1.5,
    build: (rng, plan, difficulty) => {
      const lane = randInt(rng, 0, LANE_COUNT - 1);
      const oncoming = difficulty > 0.5 && rng() > 0.55;
      plan.obstacles.push({
        kind: oncoming ? 'trainOncoming' : 'trainMoving',
        lane,
        z: randRange(rng, 14, 22),
        drift: oncoming ? -randRange(rng, 12, 18) : randRange(rng, 3, 7),
      });
      if (difficulty > 0.7 && rng() > 0.6) {
        const other = (lane + 1 + randInt(rng, 0, 1)) % LANE_COUNT;
        plan.obstacles.push({ kind: 'trainStatic', lane: other, z: randRange(rng, 8, 12), drift: 0 });
      }
      for (const l of [0, 1, 2]) {
        if (l !== lane && rng() > 0.5) coinLine(plan, l, 4, CHUNK_LENGTH - 6, 1.8);
      }
    },
  },
  {
    id: 'coinGauntlet',
    minTier: 200,
    weight: () => 0.85,
    build: (rng, plan) => {
      const lane = randInt(rng, 0, LANE_COUNT - 1);
      coinLine(plan, lane, 3, CHUNK_LENGTH - 3, 1.05);
      const side = lane === 0 ? 1 : lane === 2 ? 1 : rng() > 0.5 ? 1 : -1;
      const other = Math.max(0, Math.min(2, lane + side));
      coinLine(plan, other, 8, CHUNK_LENGTH - 8, 1.4);
      plan.obstacles.push({ kind: 'cone', lane: other, z: 20, drift: 0 });
      plan.obstacles.push({ kind: 'trashBag', lane, z: 27, drift: 0 });
    },
  },
  {
    id: 'rampRoof',
    minTier: 1000,
    weight: (t) => 0.5 + t * 0.8,
    build: (rng, plan) => {
      const lane = randInt(rng, 0, LANE_COUNT - 1);
      const rampZ = randRange(rng, 8, 11);
      plan.obstacles.push({ kind: 'ramp', lane, z: rampZ, drift: 0 });
      plan.obstacles.push({ kind: 'trainStatic', lane, z: rampZ + 13, drift: 0 });
      coinLine(plan, lane, rampZ + 3, rampZ + 22, 1.6, 4.3);
      const other = (lane + 1) % LANE_COUNT;
      coinLine(plan, other, 4, CHUNK_LENGTH - 4, 2.2);
    },
  },
  {
    id: 'gauntletMix',
    minTier: 1500,
    weight: (t) => t * 2.2,
    build: (rng, plan, difficulty) => {
      const kinds: ObstacleKind[] = ['barrierHigh', 'barrierLow', 'switchBox', 'cone', 'car', 'beam'];
      let z = randRange(rng, 5, 8);
      while (z < CHUNK_LENGTH - 5) {
        const lanesBlocked = difficulty > 0.75 ? randInt(rng, 1, 2) : 1;
        const chosen = [0, 1, 2].sort(() => rng() - 0.5).slice(0, lanesBlocked);
        for (const lane of chosen) {
          const kind = kinds[randInt(rng, 0, kinds.length - 1)];
          plan.obstacles.push({ kind, lane, z, drift: 0 });
        }
        const open = [0, 1, 2].find((l) => !chosen.includes(l));
        if (open !== undefined) coinLine(plan, open, z - 2, z + 3, 1.5);
        z += randRange(rng, 7.5, 10);
      }
    },
  },
];

/**
 * Walks the chunk forward in 0.5 m slices and rejects layouts with no
 * survivable line. Without this, random placement eventually produces
 * unavoidable deaths, which is the fastest way to make a runner feel unfair.
 */
export function isSolvable(plan: ChunkPlan): boolean {
  const SLICE = 0.5;
  const slices = Math.ceil(CHUNK_LENGTH / SLICE) + 8;
  // blocked[lane][slice] = the obstacle cannot be cleared by any action
  const hardBlocked: boolean[][] = [];
  const actionRequired: (null | 'jump' | 'roll')[][] = [];
  for (let l = 0; l < LANE_COUNT; l++) {
    hardBlocked.push(new Array(slices).fill(false));
    actionRequired.push(new Array(slices).fill(null));
  }

  for (const o of plan.obstacles) {
    const spec = OBSTACLES[o.kind];
    // Slight margin so the player is not asked to thread a pixel-perfect gap.
    const halfZ = spec.half[2] + 0.6;
    const start = Math.max(0, Math.floor((o.z - halfZ) / SLICE));
    const end = Math.min(slices - 1, Math.ceil((o.z + halfZ) / SLICE));
    for (let s = start; s <= end; s++) {
      if (spec.action === 'lane') hardBlocked[o.lane][s] = true;
      else if (spec.action === 'jump' || spec.action === 'jumpOrLane')
        actionRequired[o.lane][s] = actionRequired[o.lane][s] ?? 'jump';
      else if (spec.action === 'roll' || spec.action === 'rollOrLane')
        actionRequired[o.lane][s] = actionRequired[o.lane][s] ?? 'roll';
    }
  }

  for (let s = 0; s < slices; s++) {
    let survivable = 0;
    for (let l = 0; l < LANE_COUNT; l++) if (!hardBlocked[l][s]) survivable++;
    if (survivable === 0) return false;
  }

  // A jump and a roll demanded in the same lane within one reaction window is
  // not clearable; require 5 m of breathing room between conflicting actions.
  for (let l = 0; l < LANE_COUNT; l++) {
    let lastAction: 'jump' | 'roll' | null = null;
    let lastSlice = -999;
    for (let s = 0; s < slices; s++) {
      const a = actionRequired[l][s];
      if (!a) continue;
      if (lastAction && a !== lastAction && (s - lastSlice) * SLICE < 5) return false;
      if (a !== lastAction) {
        lastAction = a;
        lastSlice = s;
      }
    }
  }
  return true;
}

export interface GenerateOptions {
  rng: Rng;
  /** total metres travelled, used for tier gating */
  distance: number;
  /** 0..1 overall difficulty */
  difficulty: number;
  /** force a calm chunk, e.g. right after a revive */
  forceSafe?: boolean;
  crate?: PowerUpKind;
}

export function generateChunk(options: GenerateOptions): ChunkPlan {
  const { rng, distance, difficulty, forceSafe } = options;

  for (let attempt = 0; attempt < 12; attempt++) {
    const plan: ChunkPlan = { pattern: 'safe', obstacles: [], coins: [], crates: [], tunnel: false };

    if (forceSafe) {
      PATTERNS[0].build(rng, plan, difficulty);
      plan.pattern = 'safe';
      return withCrate(plan, options, rng);
    }

    const eligible = PATTERNS.filter((p) => distance >= p.minTier);
    const weights = eligible.map((p) => Math.max(0.01, p.weight(difficulty)));
    const chosen = pickWeighted(rng, eligible, weights);
    plan.pattern = chosen.id;
    chosen.build(rng, plan, difficulty);

    if (isSolvable(plan)) return withCrate(plan, options, rng);
  }

  // Fell through every attempt — hand back a guaranteed-clear chunk.
  const fallback: ChunkPlan = {
    pattern: 'safe',
    obstacles: [],
    coins: [],
    crates: [],
    tunnel: false,
  };
  PATTERNS[0].build(rng, fallback, difficulty);
  return withCrate(fallback, options, rng);
}

function withCrate(plan: ChunkPlan, options: GenerateOptions, rng: Rng): ChunkPlan {
  if (!options.crate) return plan;
  // Drop the crate in a lane that stays clear for a comfortable window.
  const blocked = new Set(plan.obstacles.filter((o) => Math.abs(o.z - 18) < 10).map((o) => o.lane));
  const open = [0, 1, 2].filter((l) => !blocked.has(l));
  const lane = open.length ? open[randInt(rng, 0, open.length - 1)] : 1;
  plan.crates.push({ lane, z: CHUNK_LENGTH / 2, kind: options.crate });
  return plan;
}
