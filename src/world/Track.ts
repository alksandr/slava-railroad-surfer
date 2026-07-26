import * as THREE from 'three';
import {
  CHUNKS_AHEAD,
  CHUNK_LENGTH,
  CHUNK_RECYCLE_BEHIND,
  LANE_X,
  PICKUPS,
} from '../config/GameConfig';
import { makeRng, randInt, randRange, type Rng } from '../core/MathUtils';
import {
  OBSTACLES,
  type ObstacleInstance,
  type ObstacleKind,
} from '../entities/Obstacles';
import { CoinField, buildCrate, tintCrate } from '../entities/Pickups';
import { POWERUP_KINDS, type PowerUpKind } from '../systems/Abilities';
import { generateChunk, isSolvable, type ChunkPlan } from './ChunkFactory';
import { SEGMENT_LENGTH, buildGroundSegment, buildTunnelShell } from './Environment';
import { Pool } from './Pool';

export interface CrateInstance {
  object: THREE.Group;
  kind: PowerUpKind;
  lane: number;
  z: number;
  active: boolean;
}

interface Chunk {
  plan: ChunkPlan;
  /** world Z of the chunk start */
  z: number;
  obstacles: ObstacleInstance[];
  crates: CrateInstance[];
  coinIds: number[];
  tunnel: THREE.Group | null;
}

/**
 * Owns everything that scrolls: the ground slabs, the generated chunks and
 * every obstacle, coin and crate on them. The player never moves in Z — the
 * world slides towards them, which keeps float precision constant no matter
 * how long the run lasts.
 */
export class Track {
  readonly group = new THREE.Group();
  readonly coinField = new CoinField();

  private groundSegments: THREE.Group[] = [];
  private chunks: Chunk[] = [];
  private obstaclePools = new Map<ObstacleKind, Pool<THREE.Object3D>>();
  private cratePool = new Pool<THREE.Group>(buildCrate, 4);
  private tunnelPool = new Pool<THREE.Group>(buildTunnelShell, 2);
  private rng: Rng = makeRng(1);
  private nextChunkZ = 0;
  private distance = 0;
  private nextCrateAt = 0;
  private crateBag: PowerUpKind[] = [];

  constructor() {
    this.group.add(this.coinField.mesh);
    for (let i = 0; i < 8; i++) {
      const segment = buildGroundSegment(i % 4);
      segment.position.z = i * SEGMENT_LENGTH - SEGMENT_LENGTH;
      this.groundSegments.push(segment);
      this.group.add(segment);
    }
  }

  private poolFor(kind: ObstacleKind): Pool<THREE.Object3D> {
    let pool = this.obstaclePools.get(kind);
    if (!pool) {
      pool = new Pool<THREE.Object3D>(() => OBSTACLES[kind].build());
      this.obstaclePools.set(kind, pool);
    }
    return pool;
  }

  reset(seed = Math.floor(Math.random() * 1e9)) {
    for (const chunk of this.chunks) this.recycleChunk(chunk);
    this.chunks.length = 0;
    this.coinField.clear();
    this.rng = makeRng(seed);
    this.distance = 0;
    this.nextChunkZ = 30;
    this.nextCrateAt = randRange(this.rng, 180, 280);
    this.crateBag = [];

    for (let i = 0; i < this.groundSegments.length; i++) {
      this.groundSegments[i].position.z = i * SEGMENT_LENGTH - SEGMENT_LENGTH;
    }
    // The first chunk is always calm so the run does not open on a wall.
    this.spawnChunk(true);
    while (this.chunks.length < CHUNKS_AHEAD) this.spawnChunk(false);
  }

  /** Draw power-ups from a shuffled bag so the same one never repeats twice. */
  private nextPowerUp(): PowerUpKind {
    if (!this.crateBag.length) {
      this.crateBag = [...POWERUP_KINDS].sort(() => this.rng() - 0.5);
    }
    return this.crateBag.pop()!;
  }

  private spawnChunk(forceSafe: boolean) {
    let crate: PowerUpKind | undefined;
    const chunkStartDistance = this.distance + this.nextChunkZ;
    if (chunkStartDistance >= this.nextCrateAt) {
      crate = this.nextPowerUp();
      this.nextCrateAt =
        chunkStartDistance + randRange(this.rng, PICKUPS.crateSpacingMin, PICKUPS.crateSpacingMax);
    }

    const plan = generateChunk({
      rng: this.rng,
      distance: this.distance,
      difficulty: Math.min(1, this.distance / 4200),
      forceSafe,
      crate,
    });

    const chunk: Chunk = {
      plan,
      z: this.nextChunkZ,
      obstacles: [],
      crates: [],
      coinIds: [],
      tunnel: null,
    };

    for (const placement of plan.obstacles) {
      const spec = OBSTACLES[placement.kind];
      const object = this.poolFor(placement.kind).acquire();
      object.position.set(LANE_X[placement.lane], 0, chunk.z + placement.z);
      object.visible = true;
      this.group.add(object);
      chunk.obstacles.push({
        kind: placement.kind,
        spec,
        object,
        lane: placement.lane,
        z: chunk.z + placement.z,
        drift: placement.drift,
        active: true,
        scored: false,
        destroyed: false,
      });
    }

    for (const coin of plan.coins) {
      const spawned = this.coinField.spawn(LANE_X[coin.lane], coin.y, chunk.z + coin.z);
      if (spawned) chunk.coinIds.push(this.coinField.coins.indexOf(spawned));
    }

    for (const placement of plan.crates) {
      const object = this.cratePool.acquire();
      tintCrate(object, placement.kind);
      object.position.set(LANE_X[placement.lane], 1.25, chunk.z + placement.z);
      object.visible = true;
      this.group.add(object);
      chunk.crates.push({
        object,
        kind: placement.kind,
        lane: placement.lane,
        z: chunk.z + placement.z,
        active: true,
      });
    }

    if (plan.tunnel) {
      const shell = this.tunnelPool.acquire();
      shell.position.set(0, 0, chunk.z + CHUNK_LENGTH / 2);
      shell.visible = true;
      this.group.add(shell);
      chunk.tunnel = shell;
    }

    this.chunks.push(chunk);
    this.nextChunkZ += CHUNK_LENGTH;
  }

  private recycleChunk(chunk: Chunk) {
    for (const obstacle of chunk.obstacles) {
      obstacle.object.removeFromParent();
      obstacle.object.visible = true;
      obstacle.object.scale.setScalar(1);
      obstacle.object.rotation.set(0, 0, 0);
      this.poolFor(obstacle.kind).release(obstacle.object);
    }
    for (const crate of chunk.crates) {
      crate.object.removeFromParent();
      crate.object.visible = true;
      this.cratePool.release(crate.object);
    }
    for (const id of chunk.coinIds) this.coinField.coins[id].active = false;
    if (chunk.tunnel) {
      chunk.tunnel.removeFromParent();
      this.tunnelPool.release(chunk.tunnel);
    }
    chunk.obstacles.length = 0;
    chunk.crates.length = 0;
    chunk.coinIds.length = 0;
    chunk.tunnel = null;
  }

  update(dt: number, speed: number) {
    const shift = speed * dt;
    this.distance += shift;
    // The spawn cursor lives in the same scrolling space as the chunks.
    this.nextChunkZ -= shift;

    // Ground slabs
    for (const segment of this.groundSegments) {
      segment.position.z -= shift;
      if (segment.position.z < -SEGMENT_LENGTH * 1.5) {
        segment.position.z += SEGMENT_LENGTH * this.groundSegments.length;
      }
    }

    // Chunks and their contents
    for (const chunk of this.chunks) {
      chunk.z -= shift;
      for (const obstacle of chunk.obstacles) {
        obstacle.z -= shift;
        if (obstacle.drift !== 0) obstacle.z += obstacle.drift * dt;
        obstacle.object.position.z = obstacle.z;
      }
      for (const crate of chunk.crates) {
        crate.z -= shift;
        crate.object.position.z = crate.z;
        crate.object.rotation.y += dt * 1.6;
        crate.object.position.y = 1.25 + Math.sin(performance.now() * 0.003 + crate.z) * 0.12;
      }
      if (chunk.tunnel) chunk.tunnel.position.z -= shift;
    }

    for (const coin of this.coinField.coins) {
      if (coin.active) coin.z -= shift;
    }

    // Recycle and top up
    while (this.chunks.length && this.chunks[0].z + CHUNK_LENGTH < -CHUNK_RECYCLE_BEHIND) {
      const chunk = this.chunks.shift()!;
      this.recycleChunk(chunk);
    }
    while (this.chunks.length < CHUNKS_AHEAD) this.spawnChunk(false);

    this.coinField.sync(dt);
  }

  /** Obstacles close enough to matter this frame. */
  *nearbyObstacles(range = 26): Generator<ObstacleInstance> {
    for (const chunk of this.chunks) {
      if (chunk.z > range || chunk.z + CHUNK_LENGTH < -range) continue;
      for (const obstacle of chunk.obstacles) {
        if (!obstacle.active || obstacle.destroyed) continue;
        if (Math.abs(obstacle.z) > range) continue;
        yield obstacle;
      }
    }
  }

  *nearbyCrates(range = 8): Generator<CrateInstance> {
    for (const chunk of this.chunks) {
      for (const crate of chunk.crates) {
        if (!crate.active) continue;
        if (Math.abs(crate.z) > range) continue;
        yield crate;
      }
    }
  }

  destroyObstacle(obstacle: ObstacleInstance) {
    obstacle.destroyed = true;
    obstacle.active = false;
    obstacle.object.visible = false;
  }

  collectCrate(crate: CrateInstance) {
    crate.active = false;
    crate.object.visible = false;
  }

  /** True when the player is currently inside a tunnel chunk. */
  get inTunnel() {
    for (const chunk of this.chunks) {
      if (chunk.tunnel && chunk.z < 2 && chunk.z + CHUNK_LENGTH > -2) return true;
    }
    return false;
  }

  /** Dev helper: hammer the generator to prove it never emits a dead end. */
  soak(count: number) {
    const rng = makeRng(12345);
    let unsolvable = 0;
    for (let i = 0; i < count; i++) {
      const plan = generateChunk({
        rng,
        distance: randRange(rng, 0, 6000),
        difficulty: rng(),
        crate: randInt(rng, 0, 6) === 0 ? POWERUP_KINDS[randInt(rng, 0, 4)] : undefined,
      });
      // generateChunk only ever returns validated plans, so this must stay 0.
      if (!isSolvable(plan)) unsolvable++;
    }
    return { generated: count, unsolvable };
  }
}
