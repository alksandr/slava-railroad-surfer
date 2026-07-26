import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createHoverboardModel } from '../entities/Hoverboard';
import { HumanRig } from '../entities/HumanRig';
import {
  createBoostCanisterModel,
  createJetpackModel,
  createRefillCrateModel,
  createShieldEmitterModel,
  createUpgradeTokenModel,
} from '../entities/Equipment';
import { createMagneticPowerupModel } from '../entities/MagneticPowerup';
import { OBSTACLES, type ObstacleKind } from '../entities/Obstacles';
import { createTrainCarModel } from '../entities/TrainModel';
import { Materials, geo } from '../render/Materials';
import { getSkin } from '../shop/Skins';
import { buildGroundSegment, buildTunnelShell } from '../world/Environment';

export const ASSET_IDS = [
  'boost-dash-canister', 'catenary-pole-with-lamp', 'chrome-robot', 'city-block-building',
  'city-car', 'coin-stack', 'coin', 'delivery-van', 'high-jump-over-barrier',
  'hoverboard-refill-crate', 'hoverboard', 'jake-standard-runner', 'jetpack', 'launch-ramp',
  'low-roll-under-barrier', 'magnetic-powerup', 'maintenance-barricade', 'nova-hoodie',
  'overhead-beam', 'overhead-sign-gantry', 'phantom-shadow-runner', 'powerup-crate-jetpack',
  'powerup-crate-magnet', 'powerup-crate-score-x2', 'powerup-crate-score-x3',
  'powerup-crate-shield', 'rail-track-section', 'rev-skater', 'rin-courier', 'rooftop-hvac',
  'rooftop-water-tank', 'shield-emitter', 'station-platform-edge', 'subway-switch-box',
  'subway-train-red', 'subway-train-silver', 'subway-train-yellow', 'trackside-pipe-rack',
  'traffic-cone', 'trash-bag-pile', 'tunnel-mouth', 'unit-7-hazmat', 'upgrade-token',
  'volt-neon',
] as const;

export type AssetId = (typeof ASSET_IDS)[number];

function rbox(w: number, h: number, d: number, r: number, key: string) {
  return geo(`catalog:${key}`, () => new RoundedBoxGeometry(w, h, d, 3, r));
}

function finish(root: THREE.Object3D, assetId: AssetId, extras: Record<string, unknown> = {}) {
  root.name ||= assetId;
  root.userData.sculptRuntime = {
    ...(root.userData.sculptRuntime ?? {}),
    assetId,
    approximations: ['hidden surfaces inferred from one reference view'],
    ...extras,
  };
  return root;
}

function obstacle(id: AssetId, kind: ObstacleKind) {
  return finish(OBSTACLES[kind].build(), id, {
    collider: { type: 'box', halfExtents: OBSTACLES[kind].half, centerY: OBSTACLES[kind].centerY, roofY: OBSTACLES[kind].roof },
  });
}

function character(id: AssetId, skinId: string) {
  return finish(new HumanRig(getSkin(skinId), { shadows: true }).root, id);
}

function coin(stack = 1) {
  const root = new THREE.Group();
  const gold = Materials.gold();
  for (let i = 0; i < stack; i++) {
    const mesh = new THREE.Mesh(geo('catalog:coin', () => new THREE.CylinderGeometry(0.3, 0.3, 0.075, 24).rotateX(Math.PI / 2)), gold);
    mesh.position.y = i * 0.085;
    root.add(mesh);
  }
  const inset = new THREE.Mesh(geo('catalog:coinInset', () => new THREE.TorusGeometry(0.205, 0.025, 6, 24)), Materials.solid(0xffe27a, 'coin-inset', { metalness: 0.8, roughness: 0.25 }));
  inset.position.set(0, (stack - 1) * 0.085, 0.043);
  root.add(inset);
  return root;
}

function powerCrate(color: number, symbol: 'magnet' | 'jetpack' | 'shield' | 'x2' | 'x3') {
  const root = new THREE.Group();
  const shell = new THREE.Mesh(rbox(0.9, 0.9, 0.9, 0.1, 'powerCrate'), Materials.solid(0x232832, `crate-${symbol}`, { metalness: 0.52, roughness: 0.35 }));
  root.add(shell);
  const frame = new THREE.Mesh(geo('catalog:crateFrame', () => new THREE.TorusGeometry(0.58, 0.035, 8, 24)), Materials.emissive(color, `crate-glow-${symbol}`, 2.8));
  frame.rotation.x = Math.PI / 2;
  root.add(frame);
  const badge = new THREE.Mesh(rbox(0.48, 0.42, 0.035, 0.06, 'crateBadge'), Materials.emissive(color, `crate-badge-${symbol}`, 2.1));
  badge.position.z = 0.47;
  badge.name = `symbol-${symbol}`;
  root.add(badge);
  return root;
}




function environment(id: AssetId) {
  const root = new THREE.Group();
  const metal = Materials.solid(0x616a72, `env-${id}`, { metalness: 0.72, roughness: 0.48 });
  if (id === 'rail-track-section') return finish(buildGroundSegment(0), id);
  if (id === 'tunnel-mouth') return finish(buildTunnelShell(), id);
  if (id === 'station-platform-edge') {
    root.add(new THREE.Mesh(rbox(4.2, 0.65, 2.2, 0.05, id), Materials.concrete()));
    const line = new THREE.Mesh(rbox(4.2, 0.035, 0.32, 0.01, `${id}:line`), Materials.solid(0xe6c438, `${id}:yellow`, { roughness: 0.75 }));
    line.position.set(0, 0.35, 0.82); root.add(line);
  } else if (id === 'catenary-pole-with-lamp' || id === 'overhead-sign-gantry') {
    const span = id === 'overhead-sign-gantry' ? 5.2 : 3.8;
    for (const side of [-1, 1]) { const post = new THREE.Mesh(rbox(0.16, 4.8, 0.16, 0.03, `${id}:post`), metal); post.position.set(side * span / 2, 2.4, 0); root.add(post); }
    const beam = new THREE.Mesh(rbox(span, 0.18, 0.18, 0.03, `${id}:beam`), metal); beam.position.y = 4.7; root.add(beam);
    if (id === 'catenary-pole-with-lamp') { const lamp = new THREE.Mesh(geo('catalog:poleLamp', () => new THREE.SphereGeometry(0.18, 10, 8)), Materials.emissive(0xffedc2, 'pole-lamp', 2.5)); lamp.position.set(0, 4.48, 0); root.add(lamp); }
  } else if (id === 'trackside-pipe-rack') {
    for (let i = 0; i < 4; i++) { const pipe = new THREE.Mesh(geo(`catalog:pipe:${i}`, () => new THREE.CylinderGeometry(0.12, 0.12, 3.8, 12).rotateZ(Math.PI / 2)), metal); pipe.position.y = 0.35 + i * 0.28; root.add(pipe); }
  } else if (id === 'rooftop-water-tank') {
    const tank = new THREE.Mesh(geo('catalog:waterTank', () => new THREE.CylinderGeometry(0.8, 0.92, 1.35, 20)), Materials.rustedMetal()); tank.position.y = 1.8; root.add(tank);
    for (const side of [-1, 1]) { const leg = new THREE.Mesh(rbox(0.12, 1.4, 0.12, 0.02, 'tankLeg'), metal); leg.position.set(side * 0.58, 0.7, 0); root.add(leg); }
  } else if (id === 'rooftop-hvac') {
    const unit = new THREE.Mesh(rbox(1.8, 1.05, 1.4, 0.08, id), metal); unit.position.y = 0.55; root.add(unit);
    const fan = new THREE.Mesh(geo('catalog:hvacFan', () => new THREE.CylinderGeometry(0.42, 0.42, 0.08, 20)), Materials.solid(0x24282c, 'hvac-fan')); fan.position.set(0, 1.08, 0); root.add(fan);
  } else {
    const building = new THREE.Mesh(rbox(4.5, 7.5, 4, 0.12, id), Materials.brick()); building.position.y = 3.75; root.add(building);
    for (let y = 1.2; y < 7; y += 1.3) for (const x of [-1.3, 0, 1.3]) { const window = new THREE.Mesh(rbox(0.7, 0.72, 0.04, 0.04, 'buildingWindow'), Materials.glass()); window.position.set(x, y, 2.02); root.add(window); }
  }
  return finish(root, id);
}

export function createCatalogAsset(id: AssetId): THREE.Object3D {
  const obstacleKinds: Partial<Record<AssetId, ObstacleKind>> = {
    'city-car': 'car', 'delivery-van': 'van', 'high-jump-over-barrier': 'barrierHigh',
    'low-roll-under-barrier': 'barrierLow', 'maintenance-barricade': 'barrierHigh',
    'overhead-beam': 'beam', 'launch-ramp': 'ramp', 'subway-switch-box': 'switchBox',
    'traffic-cone': 'cone', 'trash-bag-pile': 'trashBag',
  };
  if (obstacleKinds[id]) return obstacle(id, obstacleKinds[id]!);
  const skinIds: Partial<Record<AssetId, string>> = {
    'jake-standard-runner': 'runner', 'nova-hoodie': 'hoodie', 'rev-skater': 'skater',
    'rin-courier': 'courier', 'volt-neon': 'neon', 'unit-7-hazmat': 'hazmat',
    'chrome-robot': 'chrome', 'phantom-shadow-runner': 'phantom',
  };
  if (skinIds[id]) return character(id, skinIds[id]!);
  if (id === 'hoverboard') return finish(createHoverboardModel(), id);
  if (id === 'magnetic-powerup') return finish(createMagneticPowerupModel(), id);
  if (id === 'subway-train-silver') return finish(createTrainCarModel(0xc4c6c4, 'catalog-silver', 18), id);
  if (id === 'subway-train-yellow') return finish(createTrainCarModel(0xd9b13f, 'catalog-yellow', 14), id);
  if (id === 'subway-train-red') return finish(createTrainCarModel(0xa8493f, 'catalog-red', 14, true), id);
  if (id === 'coin') return finish(coin(), id);
  if (id === 'coin-stack') return finish(coin(6), id);
  if (id === 'upgrade-token') return finish(createUpgradeTokenModel(), id);
  if (id.startsWith('powerup-crate-')) {
    const configs = {
      'powerup-crate-magnet': [0xff4d6d, 'magnet'], 'powerup-crate-jetpack': [0x3ba7ff, 'jetpack'],
      'powerup-crate-shield': [0x35d07f, 'shield'], 'powerup-crate-score-x2': [0xffc93c, 'x2'],
      'powerup-crate-score-x3': [0xc86bff, 'x3'],
    } as const;
    const config = configs[id as keyof typeof configs];
    return finish(powerCrate(config[0], config[1]), id);
  }
  if (id === 'jetpack') return finish(createJetpackModel(), id);
  if (id === 'shield-emitter') return finish(createShieldEmitterModel(), id);
  if (id === 'boost-dash-canister') return finish(createBoostCanisterModel(), id);
  if (id === 'hoverboard-refill-crate') return finish(createRefillCrateModel(), id);
  return environment(id);
}
