/**
 * Every tunable value in the game lives here so balancing never requires
 * hunting through systems.
 */

/**
 * The run heads towards +Z, so the camera sits behind at -Z and its right-hand
 * side is world -X. Lanes are therefore listed right-to-left in world space so
 * that lane 0 is the one on the left of the screen.
 */
export const LANE_X = [2.3, 0, -2.3] as const;
export const LANE_COUNT = LANE_X.length;

export const CHUNK_LENGTH = 36; // metres of track per generated chunk
export const CHUNKS_AHEAD = 7; // chunks kept alive in front of the player
export const CHUNK_RECYCLE_BEHIND = 45; // metres behind the camera before recycling

export const PLAYER = {
  laneChangeTime: 0.13,
  // Apex ≈ 1.9 m: clears every barrier and just reaches a car roof, but not a
  // train roof — those need a ramp, which is what makes ramps worth taking.
  jumpVelocity: 9.9,
  gravity: -26,
  fastFallGravity: -62,
  rollDuration: 0.55,
  height: 1.78,
  radius: 0.36,
  /** Hitbox half-extents per state: [x, y, z] */
  hitbox: {
    run: [0.34, 0.88, 0.3],
    roll: [0.34, 0.42, 0.4],
    hover: [0.34, 0.88, 0.3],
  },
  stumbleRecovery: 0.6,
} as const;

export const SPEED = {
  start: 13.5,
  max: 34,
  /** metres of distance over which speed ramps from start to max */
  rampDistance: 4200,
  boostMultiplier: 1.55,
  hoverboardMultiplier: 1.08,
  jetpackMultiplier: 1.12,
} as const;

export const SCORE = {
  perMetre: 1,
  perCoin: 5,
  nearMissBonus: 25,
  nearMissDistance: 0.95,
  maxMultiplier: 10,
  /** streak multiplier grows one step per this many metres without a hit */
  streakStepMetres: 350,
} as const;

export const ABILITIES = {
  hoverboard: { duration: 20, hoverHeight: 0.16 },
  magnet: { duration: 15, radius: 6.5, pullSpeed: 22 },
  jetpack: { duration: 9.5, flyHeight: 6.2, riseSpeed: 7 },
  shield: { duration: 25 },
  multiplier: { duration: 12 },
  boost: {
    duration: 3.2,
    /** boost meter units gained per coin; meter is full at 100 */
    chargePerCoin: 2.2,
  },
} as const;

/** Per-level duration bonus (seconds) purchasable in the shop. */
export const UPGRADE_STEPS = [0, 3, 6, 10] as const;
export const UPGRADE_PRICES = [1000, 3000, 7000] as const;

export const PICKUPS = {
  coinValue: 1,
  crateSpacingMin: 260, // metres between power-up crates
  crateSpacingMax: 460,
} as const;

export const CAMERA = {
  fov: 68,
  fovAtMaxSpeed: 82,
  offset: [0, 4.0, 8.8] as [number, number, number],
  lookAhead: 11,
  followStiffness: 9.5,
  jetpackOffset: [0, 5.2, 9.6] as [number, number, number],
} as const;

export const COLORS = {
  sky: 0x9dc4e8,
  fog: 0xa8c6e0,
  sun: 0xfff2dc,
  ground: 0x4a4a4d,
} as const;

export type QualityLevel = 'low' | 'medium' | 'high';

export const QUALITY: Record<
  QualityLevel,
  {
    shadowMapSize: number;
    shadows: boolean;
    post: boolean;
    bloom: boolean;
    particleScale: number;
    pixelRatioCap: number;
    environmentDetail: number;
  }
> = {
  low: {
    shadowMapSize: 0,
    shadows: false,
    post: false,
    bloom: false,
    particleScale: 0.35,
    pixelRatioCap: 1,
    environmentDetail: 0.4,
  },
  medium: {
    shadowMapSize: 1024,
    shadows: true,
    post: true,
    bloom: true,
    particleScale: 0.7,
    pixelRatioCap: 1.5,
    environmentDetail: 0.75,
  },
  high: {
    shadowMapSize: 2048,
    shadows: true,
    post: true,
    bloom: true,
    particleScale: 1,
    pixelRatioCap: 2,
    environmentDetail: 1,
  },
};

export const SHOP = {
  hoverboardPrice: 200,
} as const;
