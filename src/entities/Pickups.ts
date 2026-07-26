import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Materials, geo } from '../render/Materials';
import type { PowerUpKind } from '../systems/Abilities';
import { createMagneticPowerupModel } from './MagneticPowerup';

export interface Coin {
  x: number;
  y: number;
  z: number;
  active: boolean;
  /** 0 = idle, >0 = being sucked in by the magnet or collected */
  vacuum: number;
  spin: number;
}

const CAPACITY = 900;

/**
 * All coins on the track are drawn by a single InstancedMesh, so a gauntlet of
 * three hundred coins still costs one draw call.
 */
export class CoinField {
  readonly mesh: THREE.InstancedMesh;
  readonly coins: Coin[] = [];
  private matrix = new THREE.Matrix4();
  private quat = new THREE.Quaternion();
  private euler = new THREE.Euler();
  private scale = new THREE.Vector3(1, 1, 1);
  private position = new THREE.Vector3();

  constructor() {
    const geometry = geo('coin', () => {
      const g = new THREE.CylinderGeometry(0.3, 0.3, 0.07, 18);
      g.rotateX(Math.PI / 2);
      return g;
    });
    this.mesh = new THREE.InstancedMesh(geometry, Materials.gold(), CAPACITY);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.count = 0;

    for (let i = 0; i < CAPACITY; i++) {
      this.coins.push({ x: 0, y: 0, z: 0, active: false, vacuum: 0, spin: 0 });
    }
  }

  spawn(x: number, y: number, z: number): Coin | null {
    for (const coin of this.coins) {
      if (coin.active) continue;
      coin.active = true;
      coin.x = x;
      coin.y = y;
      coin.z = z;
      coin.vacuum = 0;
      coin.spin = Math.random() * Math.PI * 2;
      return coin;
    }
    return null;
  }

  clear() {
    for (const coin of this.coins) coin.active = false;
    this.mesh.count = 0;
  }

  /** Rebuilds the instance buffer from whichever coins are alive this frame. */
  sync(dt: number) {
    let count = 0;
    for (const coin of this.coins) {
      if (!coin.active) continue;
      coin.spin += dt * 4.2;
      this.position.set(coin.x, coin.y, coin.z);
      this.euler.set(0, coin.spin, 0.35);
      this.quat.setFromEuler(this.euler);
      const s = coin.vacuum > 0 ? 1 + coin.vacuum * 0.4 : 1;
      this.scale.set(s, s, s);
      this.matrix.compose(this.position, this.quat, this.scale);
      this.mesh.setMatrixAt(count++, this.matrix);
      if (count >= CAPACITY) break;
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const CRATE_COLORS: Record<PowerUpKind, number> = {
  magnet: 0xff4d6d,
  jetpack: 0x3ba7ff,
  shield: 0x35d07f,
  x2: 0xffc93c,
  x3: 0xc86bff,
};

export const crateColor = (kind: PowerUpKind) => CRATE_COLORS[kind];

/** Floating power-up crate: a dark shell with a glowing core and icon face. */
export function buildCrate(): THREE.Group {
  const g = new THREE.Group();
  const generic = new THREE.Group();
  generic.name = 'generic-powerup-crate';
  g.add(generic);

  const shell = new THREE.Mesh(
    geo('crateShell', () => new RoundedBoxGeometry(0.9, 0.9, 0.9, 3, 0.1)),
    Materials.solid(0x23262e, 'crateShell', { metalness: 0.5, roughness: 0.35 }),
  );
  shell.castShadow = true;
  generic.add(shell);
  g.userData.shell = shell;

  const core = new THREE.Mesh(
    geo('crateCore', () => new THREE.IcosahedronGeometry(0.34, 0)),
    Materials.emissive(0xffffff, 'crateCoreBase', 2.6).clone(),
  );
  generic.add(core);
  g.userData.core = core;

  const ring = new THREE.Mesh(
    geo('crateRing', () => new THREE.TorusGeometry(0.62, 0.035, 8, 22)),
    Materials.emissive(0xffffff, 'crateRingBase', 2.2).clone(),
  );
  ring.rotation.x = Math.PI / 2;
  generic.add(ring);
  g.userData.ring = ring;

  const magnet = createMagneticPowerupModel({ scale: 0.58 });
  magnet.visible = false;
  g.add(magnet);
  g.userData.generic = generic;
  g.userData.magnet = magnet;

  return g;
}

export function tintCrate(crate: THREE.Group, kind: PowerUpKind) {
  const isMagnet = kind === 'magnet';
  const generic = crate.userData.generic as THREE.Group | undefined;
  const magnet = crate.userData.magnet as THREE.Group | undefined;
  if (generic) generic.visible = !isMagnet;
  if (magnet) magnet.visible = isMagnet;

  const color = new THREE.Color(CRATE_COLORS[kind]);
  for (const key of ['core', 'ring'] as const) {
    const mesh = crate.userData[key] as THREE.Mesh | undefined;
    if (!mesh) continue;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    mat.color.copy(color);
    mat.emissive.copy(color);
  }
}
