import * as THREE from 'three';
import { LANE_X, PLAYER } from '../config/GameConfig';
import { clamp, damp, easeInOutCubic } from '../core/MathUtils';
import type { SkinDef } from '../shop/Skins';
import { createHoverboardModel } from './Hoverboard';
import { HumanRig } from './HumanRig';
import {
  blendPose,
  createPose,
  poseCrash,
  poseIdle,
  poseJet,
  poseJump,
  poseRide,
  poseRoll,
  poseRun,
  poseStumble,
} from './Poses';

export type PlayerState = 'idle' | 'run' | 'jump' | 'roll' | 'stumble' | 'dead';

/** The world runs along +Z; the player stays at Z = 0 and the track scrolls past. */
export class Player {
  readonly group = new THREE.Group();
  readonly rig: HumanRig;

  state: PlayerState = 'idle';
  lane = 1;
  private laneFrom = 1;
  private laneT = 1;
  private queuedLane: number | null = null;

  y = 0;
  /** Height of whatever is under the player — 0 on the track, higher on a train roof. */
  groundY = 0;
  private vy = 0;
  private rollTimer = 0;
  private stumbleTimer = 0;
  private deadTimer = 0;
  private runPhase = 0;
  private fastFalling = false;

  hovering = false;
  flying = false;
  private hoverBlend = 0;
  private flyBlend = 0;

  private pose = createPose();
  private scratch = createPose();
  private board: THREE.Group;
  private boardVisible = false;

  /** Set by the ability system so the rig can dim/flare with the active effect. */
  invulnerable = false;

  constructor(skin: SkinDef) {
    this.rig = new HumanRig(skin);
    this.group.add(this.rig.root);
    this.board = createHoverboardModel();
    this.board.visible = false;
    this.group.add(this.board);
    this.group.position.set(LANE_X[this.lane], 0, 0);
  }

  setSkin(skin: SkinDef) {
    this.rig.setSkin(skin);
  }

  reset() {
    this.state = 'run';
    this.lane = this.laneFrom = 1;
    this.laneT = 1;
    this.queuedLane = null;
    this.y = 0;
    this.groundY = 0;
    this.vy = 0;
    this.rollTimer = 0;
    this.stumbleTimer = 0;
    this.deadTimer = 0;
    this.runPhase = 0;
    this.fastFalling = false;
    this.hovering = false;
    this.flying = false;
    this.hoverBlend = 0;
    this.flyBlend = 0;
    this.invulnerable = false;
    this.group.position.set(LANE_X[1], 0, 0);
    this.group.rotation.set(0, 0, 0);
  }

  // -- input ---------------------------------------------------------------

  moveLane(direction: -1 | 1): boolean {
    if (this.state === 'dead') return false;
    if (this.laneT < 1) {
      // Buffer the next input so quick double-swipes are not swallowed.
      const base = this.queuedLane ?? this.lane;
      const target = clamp(base + direction, 0, LANE_X.length - 1);
      this.queuedLane = target === base ? null : target;
      return this.queuedLane !== null;
    }
    const target = clamp(this.lane + direction, 0, LANE_X.length - 1);
    if (target === this.lane) return false;
    this.laneFrom = this.lane;
    this.lane = target;
    this.laneT = 0;
    return true;
  }

  jump(): boolean {
    if (this.state === 'dead' || this.flying) return false;
    if (this.state === 'jump') return false;
    if (this.state === 'roll') this.endRoll();
    this.state = 'jump';
    this.vy = PLAYER.jumpVelocity * (this.hovering ? 1.08 : 1);
    this.fastFalling = false;
    return true;
  }

  roll(): boolean {
    if (this.state === 'dead' || this.flying) return false;
    if (this.state === 'jump') {
      // Down while airborne is a fast-fall, which is how you clear low beams.
      this.fastFalling = true;
      return true;
    }
    if (this.state === 'roll') {
      this.rollTimer = PLAYER.rollDuration;
      return false;
    }
    this.state = 'roll';
    this.rollTimer = PLAYER.rollDuration;
    return true;
  }

  private endRoll() {
    this.rollTimer = 0;
    if (this.state === 'roll') this.state = 'run';
  }

  /** Ramps throw the player up rather than ending the run. */
  launch(velocity: number) {
    this.state = 'jump';
    this.vy = velocity;
    this.fastFalling = false;
  }

  stumble() {
    if (this.state === 'dead') return;
    this.state = 'stumble';
    this.stumbleTimer = PLAYER.stumbleRecovery;
  }

  kill() {
    this.state = 'dead';
    this.deadTimer = 0;
    this.hovering = false;
    this.flying = false;
  }

  // -- simulation ----------------------------------------------------------

  update(dt: number, speed: number, speedNorm: number) {
    // Lane interpolation
    if (this.laneT < 1) {
      this.laneT = Math.min(1, this.laneT + dt / PLAYER.laneChangeTime);
      if (this.laneT >= 1 && this.queuedLane !== null) {
        this.laneFrom = this.lane;
        this.lane = this.queuedLane;
        this.queuedLane = null;
        this.laneT = 0;
      }
    }
    const k = easeInOutCubic(this.laneT);
    const x = LANE_X[this.laneFrom] + (LANE_X[this.lane] - LANE_X[this.laneFrom]) * k;
    this.group.position.x = x;

    // Bank into the lane change for a bit of weight.
    const laneVel = (LANE_X[this.lane] - LANE_X[this.laneFrom]) * (1 - Math.abs(this.laneT * 2 - 1));
    this.group.rotation.z = damp(this.group.rotation.z, -laneVel * 0.09, 14, dt);
    this.group.rotation.y = damp(this.group.rotation.y, laneVel * 0.12, 12, dt);

    // Vertical motion
    this.flyBlend = damp(this.flyBlend, this.flying ? 1 : 0, 4.5, dt);
    this.hoverBlend = damp(this.hoverBlend, this.hovering ? 1 : 0, 10, dt);

    if (this.state === 'dead') {
      this.deadTimer += dt;
      this.vy += PLAYER.gravity * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
    } else if (this.flying) {
      this.y = damp(this.y, 6.2, 3.2, dt);
      if (this.state === 'jump' || this.state === 'roll') this.state = 'run';
      this.vy = 0;
    } else if (this.state === 'jump') {
      const g = this.fastFalling ? PLAYER.fastFallGravity : PLAYER.gravity;
      this.vy += g * dt;
      this.y += this.vy * dt;
      if (this.y <= this.groundY && this.vy <= 0) {
        this.y = this.groundY;
        this.vy = 0;
        this.fastFalling = false;
        this.state = 'run';
      }
    } else {
      // Running off the end of a train roof drops the player into a fall.
      if (this.y > this.groundY + 0.12) {
        this.state = 'jump';
        this.vy = 0;
      }
      this.y = damp(this.y, this.groundY, 16, dt);
      if (this.state === 'roll') {
        this.rollTimer -= dt;
        if (this.rollTimer <= 0) this.state = 'run';
      } else if (this.state === 'stumble') {
        this.stumbleTimer -= dt;
        if (this.stumbleTimer <= 0) this.state = 'run';
      }
    }

    const hoverLift = this.hoverBlend * 0.18;
    this.group.position.y = this.y + hoverLift;

    this.updateAnimation(dt, speed, speedNorm);
    this.updateBoard(dt);
  }

  private updateAnimation(dt: number, speed: number, speedNorm: number) {
    // Stride frequency scales with speed so footfalls stay believable.
    const strideHz = 1.05 + speedNorm * 0.75;
    this.runPhase += dt * Math.PI * 2 * strideHz * (this.state === 'dead' ? 0 : 1);

    const s = this.scratch;
    if (this.state === 'dead') poseCrash(s, this.deadTimer);
    else if (this.flyBlend > 0.5) poseJet(s, this.runPhase);
    else if (this.hovering) poseRide(s, this.runPhase);
    else if (this.state === 'roll') poseRoll(s, PLAYER.rollDuration - this.rollTimer);
    else if (this.state === 'jump') poseJump(s, Math.abs(this.vy) / PLAYER.jumpVelocity, this.vy > 0);
    else if (this.state === 'stumble') poseStumble(s, PLAYER.stumbleRecovery - this.stumbleTimer);
    else if (this.state === 'idle') poseIdle(s, this.runPhase * 0.25);
    else poseRun(s, this.runPhase, speedNorm);

    // 0.12s cross-fade means state changes never pop.
    blendPose(this.pose, s, 1 - Math.exp(-14 * dt));
    this.rig.applyPose(this.pose);
    void speed;
  }

  private updateBoard(dt: number) {
    const visible = this.hoverBlend > 0.02;
    if (visible !== this.boardVisible) {
      this.boardVisible = visible;
      this.board.visible = visible;
    }
    if (!visible) return;
    // The ride pose drops the hips, so the deck sits just under the feet and
    // slides into place as the board materialises.
    this.board.position.set(0, -0.15 - (1 - this.hoverBlend) * 0.12, 0.03);
    this.board.rotation.z = damp(this.board.rotation.z, this.group.rotation.z * -1.6, 12, dt);
    this.board.scale.setScalar(0.65 + this.hoverBlend * 0.35);
  }

  // -- collision -----------------------------------------------------------

  /** Half-extents of the current hitbox, in metres. */
  getHalfExtents(target: THREE.Vector3): THREE.Vector3 {
    const box =
      this.state === 'roll'
        ? PLAYER.hitbox.roll
        : this.hovering
          ? PLAYER.hitbox.hover
          : PLAYER.hitbox.run;
    return target.set(box[0], box[1], box[2]);
  }

  /** Centre of the current hitbox in world space. */
  getHitCenter(target: THREE.Vector3): THREE.Vector3 {
    const halfHeight = this.state === 'roll' ? PLAYER.hitbox.roll[1] : PLAYER.hitbox.run[1];
    return target.set(this.group.position.x, this.group.position.y + halfHeight, 0);
  }

  get worldY() {
    return this.group.position.y;
  }
}
