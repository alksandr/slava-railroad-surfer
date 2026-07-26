import { clamp } from '../core/MathUtils';

export const JOINTS = [
  'hips',
  'spine',
  'chest',
  'neck',
  'shoulderL',
  'shoulderR',
  'elbowL',
  'elbowR',
  'thighL',
  'thighR',
  'kneeL',
  'kneeR',
  'ankleL',
  'ankleR',
] as const;

export type JointName = (typeof JOINTS)[number];

export interface Pose {
  rot: Record<JointName, { x: number; y: number; z: number }>;
  /** vertical offset applied to the whole rig, in metres */
  rootY: number;
  /** forward lean of the whole body, in radians */
  rootLean: number;
  rootRoll: number;
}

export function createPose(): Pose {
  const rot = {} as Pose['rot'];
  for (const j of JOINTS) rot[j] = { x: 0, y: 0, z: 0 };
  return { rot, rootY: 0, rootLean: 0, rootRoll: 0 };
}

function set(pose: Pose, joint: JointName, x: number, y = 0, z = 0) {
  const r = pose.rot[joint];
  r.x = x;
  r.y = y;
  r.z = z;
}

function reset(pose: Pose) {
  for (const j of JOINTS) set(pose, j, 0, 0, 0);
  pose.rootY = 0;
  pose.rootLean = 0;
  pose.rootRoll = 0;
}

/**
 * Poses are evaluated from trigonometric curves rather than baked keyframes.
 * `phase` is the run cycle position in radians; `intensity` scales stride
 * length with speed so the character visibly digs in as the run gets faster.
 */
export function poseRun(pose: Pose, phase: number, intensity: number) {
  reset(pose);
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const amp = 0.75 + intensity * 0.5;

  // Legs counter-phased; knees only bend on the recovery half of the cycle.
  set(pose, 'thighL', s * 0.95 * amp);
  set(pose, 'thighR', -s * 0.95 * amp);
  set(pose, 'kneeL', -Math.max(0, -s) * 1.75 * amp - 0.12);
  set(pose, 'kneeR', -Math.max(0, s) * 1.75 * amp - 0.12);
  set(pose, 'ankleL', 0.25 + s * 0.35);
  set(pose, 'ankleR', 0.25 - s * 0.35);

  // Arms drive opposite the legs, elbows locked at a sprinter's angle.
  set(pose, 'shoulderL', -s * 0.95 * amp, 0, 0.18);
  set(pose, 'shoulderR', s * 0.95 * amp, 0, -0.18);
  set(pose, 'elbowL', -1.15 - Math.max(0, -s) * 0.5);
  set(pose, 'elbowR', -1.15 - Math.max(0, s) * 0.5);

  // Torso counter-rotates against the arm swing; head stays level.
  set(pose, 'hips', 0, s * 0.12, 0);
  set(pose, 'spine', 0.06, -s * 0.14, 0);
  set(pose, 'chest', 0.05, -s * 0.1, 0);
  set(pose, 'neck', -0.16 - intensity * 0.08, s * 0.05, 0);

  pose.rootY = Math.abs(c) * 0.055 * amp - 0.02;
  pose.rootLean = 0.1 + intensity * 0.13;
}

export function poseJump(pose: Pose, t: number, rising: boolean) {
  reset(pose);
  const tuck = rising ? clamp(t * 4, 0, 1) : clamp(1 - t * 1.5, 0.15, 1);

  set(pose, 'thighL', 1.1 * tuck + 0.15);
  set(pose, 'thighR', 0.55 * tuck);
  set(pose, 'kneeL', -1.7 * tuck - 0.2);
  set(pose, 'kneeR', -0.9 * tuck - 0.2);
  set(pose, 'ankleL', 0.4);
  set(pose, 'ankleR', 0.5);

  set(pose, 'shoulderL', -1.9 * tuck - 0.2, 0, 0.4);
  set(pose, 'shoulderR', -1.9 * tuck - 0.2, 0, -0.4);
  set(pose, 'elbowL', -0.7);
  set(pose, 'elbowR', -0.7);
  set(pose, 'spine', -0.12 * tuck);
  set(pose, 'neck', -0.2);

  pose.rootLean = rising ? -0.08 : 0.16;
}

export function poseRoll(pose: Pose, t: number) {
  reset(pose);
  const k = clamp(t * 6, 0, 1);
  set(pose, 'thighL', 1.85 * k);
  set(pose, 'thighR', 1.7 * k);
  set(pose, 'kneeL', -2.2 * k);
  set(pose, 'kneeR', -2.3 * k);
  set(pose, 'ankleL', 0.5 * k);
  set(pose, 'ankleR', 0.5 * k);
  set(pose, 'shoulderL', -2.4 * k, 0, 0.5);
  set(pose, 'shoulderR', -2.4 * k, 0, -0.5);
  set(pose, 'elbowL', -1.9 * k);
  set(pose, 'elbowR', -1.9 * k);
  set(pose, 'spine', 0.75 * k);
  set(pose, 'chest', 0.5 * k);
  set(pose, 'neck', 0.35 * k);
  pose.rootY = -0.62 * k;
  pose.rootLean = 0.5 * k;
}

/** Knees-bent surfing stance used on the hoverboard. */
export function poseRide(pose: Pose, phase: number) {
  reset(pose);
  const bob = Math.sin(phase * 0.9) * 0.06;
  set(pose, 'thighL', 0.75 + bob, 0.22, 0.16);
  set(pose, 'thighR', 0.62 - bob, -0.2, -0.14);
  set(pose, 'kneeL', -1.05 - bob);
  set(pose, 'kneeR', -0.95 + bob);
  set(pose, 'ankleL', 0.35);
  set(pose, 'ankleR', 0.3);
  set(pose, 'shoulderL', -0.35, 0, 1.15);
  set(pose, 'shoulderR', -0.25, 0, -1.25);
  set(pose, 'elbowL', -0.45);
  set(pose, 'elbowR', -0.35);
  set(pose, 'hips', 0, 0.3, 0);
  set(pose, 'spine', 0.12, -0.18, 0);
  set(pose, 'neck', -0.18, -0.12, 0);
  pose.rootY = -0.12;
  pose.rootLean = 0.14;
  pose.rootRoll = 0.06;
}

/** Superman-ish trailing legs while the jetpack carries the player. */
export function poseJet(pose: Pose, phase: number) {
  reset(pose);
  const flap = Math.sin(phase * 2.2) * 0.1;
  set(pose, 'thighL', -0.35 + flap);
  set(pose, 'thighR', -0.3 - flap);
  set(pose, 'kneeL', -0.5 - flap);
  set(pose, 'kneeR', -0.45 + flap);
  set(pose, 'shoulderL', 0.3, 0, 1.35);
  set(pose, 'shoulderR', 0.3, 0, -1.35);
  set(pose, 'elbowL', -0.25);
  set(pose, 'elbowR', -0.25);
  set(pose, 'spine', -0.15);
  set(pose, 'neck', -0.25);
  pose.rootLean = -0.18 + flap * 0.2;
}

export function poseStumble(pose: Pose, t: number) {
  reset(pose);
  const k = clamp(t * 5, 0, 1);
  const wobble = Math.sin(t * 26) * (1 - k * 0.5);
  set(pose, 'thighL', 0.5 + wobble * 0.4);
  set(pose, 'thighR', -0.3 - wobble * 0.4);
  set(pose, 'kneeL', -0.9);
  set(pose, 'kneeR', -0.5);
  set(pose, 'shoulderL', -2.2 - wobble * 0.5, 0, 0.7);
  set(pose, 'shoulderR', -2.3 + wobble * 0.5, 0, -0.7);
  set(pose, 'elbowL', -0.5);
  set(pose, 'elbowR', -0.6);
  set(pose, 'spine', -0.35 * k);
  set(pose, 'neck', -0.4);
  pose.rootLean = -0.3 * k;
  pose.rootRoll = wobble * 0.15;
}

export function poseCrash(pose: Pose, t: number) {
  reset(pose);
  const k = clamp(t * 2.4, 0, 1);
  set(pose, 'thighL', 1.2 * k, 0.3, 0);
  set(pose, 'thighR', 0.4 * k, -0.4, 0);
  set(pose, 'kneeL', -1.6 * k);
  set(pose, 'kneeR', -0.7 * k);
  set(pose, 'shoulderL', -2.6 * k, 0, 1.0 * k);
  set(pose, 'shoulderR', -2.4 * k, 0, -1.1 * k);
  set(pose, 'elbowL', -1.0 * k);
  set(pose, 'elbowR', -0.8 * k);
  set(pose, 'spine', -0.5 * k, 0.3 * k, 0);
  set(pose, 'neck', 0.3 * k);
  pose.rootY = -0.55 * k;
  pose.rootLean = -1.15 * k;
  pose.rootRoll = 0.4 * k;
}

export function poseIdle(pose: Pose, t: number) {
  reset(pose);
  const breathe = Math.sin(t * 1.6) * 0.04;
  set(pose, 'shoulderL', 0.05, 0, 0.14);
  set(pose, 'shoulderR', 0.05, 0, -0.14);
  set(pose, 'elbowL', -0.28);
  set(pose, 'elbowR', -0.28);
  set(pose, 'chest', breathe);
  set(pose, 'neck', -0.06 - breathe);
  set(pose, 'thighL', 0.04);
  set(pose, 'thighR', -0.04);
  set(pose, 'kneeL', -0.08);
  set(pose, 'kneeR', -0.06);
  pose.rootY = breathe * 0.3;
  pose.rootLean = 0.02;
}

/** Blends `from` towards `to` in place. Used for all state transitions. */
export function blendPose(target: Pose, source: Pose, k: number) {
  for (const j of JOINTS) {
    const a = target.rot[j];
    const b = source.rot[j];
    a.x += (b.x - a.x) * k;
    a.y += (b.y - a.y) * k;
    a.z += (b.z - a.z) * k;
  }
  target.rootY += (source.rootY - target.rootY) * k;
  target.rootLean += (source.rootLean - target.rootLean) * k;
  target.rootRoll += (source.rootRoll - target.rootRoll) * k;
}
