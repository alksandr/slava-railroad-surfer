import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Materials, geo } from '../render/Materials';
import { createCarModel } from './CarModel';
import { createVanModel } from './VanModel';
import { createTrainCarModel } from './TrainModel';

export type DodgeAction = 'lane' | 'jump' | 'roll' | 'jumpOrLane' | 'rollOrLane';

export type ObstacleKind =
  | 'trainStatic'
  | 'trainMoving'
  | 'trainOncoming'
  | 'car'
  | 'van'
  | 'barrierLow'
  | 'barrierHigh'
  | 'cone'
  | 'trashBag'
  | 'switchBox'
  | 'beam'
  | 'ramp';

export interface ObstacleSpec {
  /** half-extents of the collision box */
  half: [number, number, number];
  /** vertical centre of the collision box above the track */
  centerY: number;
  /** height of the walkable roof, or -1 when the obstacle cannot be landed on */
  roof: number;
  action: DodgeAction;
  /** destroyed by the dash boost instead of ending the run */
  breakable: boolean;
  /** ramps launch the player instead of hurting them */
  launch?: number;
  build: () => THREE.Object3D;
}

// ---------------------------------------------------------------------------
// Mesh builders
// ---------------------------------------------------------------------------

function rbox(w: number, h: number, d: number, r: number, key: string) {
  return geo(`ob:${key}`, () => new RoundedBoxGeometry(w, h, d, 3, r));
}

function addWheels(parent: THREE.Object3D, length: number, width: number, radius: number, y: number) {
  const wheel = geo('wheel', () => new THREE.CylinderGeometry(1, 1, 1, 14).rotateZ(Math.PI / 2));
  const mat = Materials.solid(0x161618, 'tyre', { roughness: 0.9 });
  const count = Math.max(2, Math.round(length / 4));
  for (let i = 0; i < count; i++) {
    const z = -length / 2 + (length / (count - 1 || 1)) * i;
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(wheel, mat);
      w.scale.set(0.16, radius, radius);
      w.position.set((side * width) / 2, y, z * 0.86);
      w.castShadow = true;
      parent.add(w);
    }
  }
}

function trainCar(color: number, key: string, length: number, oncoming = false): THREE.Object3D {
  return createTrainCarModel(color, key, length, oncoming);
}

function roadVehicle(kind: 'car' | 'van'): THREE.Object3D {
  // Both road vehicles are reference-matched now: the car from
  // artifacts/img2threejs-batch3/city-car, the van from .../delivery-van. The generic
  // builder below is dead for these two kinds and kept only as the shape the pooling and
  // collision code was originally written against.
  if (kind === 'car') return createCarModel();
  if (kind === 'van') return createVanModel();

  const g = new THREE.Group();
  const isVan = kind === 'van';
  const width = isVan ? 1.95 : 1.8;
  const length = isVan ? 4.6 : 4.0;
  const bodyH = isVan ? 1.5 : 0.82;
  const color = isVan ? 0xdedee2 : 0xb4342c;

  const body = new THREE.Mesh(
    rbox(width, bodyH, length, 0.16, `${kind}Body`),
    Materials.paintedSteel(color, `${kind}Paint`),
  );
  body.position.y = bodyH / 2 + 0.42;
  body.castShadow = true;
  g.add(body);

  const cabinH = isVan ? 0.5 : 0.62;
  const cabin = new THREE.Mesh(
    rbox(width * 0.9, cabinH, isVan ? 1.5 : 2.0, 0.14, `${kind}Cab`),
    Materials.glassTinted(0x1d2830, 'carGlass', 0.55),
  );
  cabin.position.set(0, bodyH + cabinH / 2 + 0.42, isVan ? length / 2 - 1.0 : -0.15);
  g.add(cabin);

  for (const side of [-1, 1]) {
    const light = new THREE.Mesh(
      geo('carLamp', () => new THREE.SphereGeometry(0.1, 8, 6)),
      Materials.emissive(0xfff0cc, 'carLamp', 3),
    );
    light.position.set(side * (width / 2 - 0.28), 0.78, length / 2 - 0.03);
    g.add(light);
  }

  addWheels(g, length * 0.62, width, 0.36, 0.36);
  return g;
}

function barrier(low: boolean): THREE.Object3D {
  const g = new THREE.Group();
  const h = low ? 0.85 : 1.15;
  const frameMat = Materials.hazard('#f2c400', '#1c1c1e', low ? 'low' : 'high');

  const bar = new THREE.Mesh(rbox(2.0, low ? 0.42 : 0.3, 0.16, 0.05, low ? 'barLow' : 'barHigh'), frameMat);
  bar.position.y = low ? h : h * 0.72;
  bar.castShadow = true;
  g.add(bar);

  if (!low) {
    const bar2 = new THREE.Mesh(rbox(2.0, 0.22, 0.14, 0.05, 'barHigh2'), frameMat);
    bar2.position.y = h * 0.32;
    g.add(bar2);
  }

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(
      rbox(0.13, low ? h : h * 0.9, 0.13, 0.03, 'barLeg'),
      Materials.solid(0x3a3a3e, 'barLeg', { metalness: 0.6, roughness: 0.45 }),
    );
    leg.position.set(side * 0.95, (low ? h : h * 0.9) / 2, 0);
    leg.castShadow = true;
    g.add(leg);
  }

  if (low) {
    // A solid panel makes it obvious that this one must be rolled under… over.
    const panel = new THREE.Mesh(rbox(1.86, 0.5, 0.06, 0.02, 'barPanel'), Materials.rustedMetal());
    panel.position.y = h - 0.46;
    g.add(panel);
  }
  return g;
}

/** Overhead beam: run into it, or roll under it. */
function overheadBeam(): THREE.Object3D {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(rbox(2.2, 0.5, 0.5, 0.06, 'beam'), Materials.hazard('#e04a2f', '#f2e6d8', 'beam'));
  beam.position.y = 1.55;
  beam.castShadow = true;
  g.add(beam);
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(rbox(0.16, 2.4, 0.16, 0.04, 'beamPost'), Materials.rustedMetal());
    post.position.set(side * 1.12, 1.2, 0);
    g.add(post);
  }
  return g;
}

function trafficCone(): THREE.Object3D {
  const g = new THREE.Group();
  const cone = new THREE.Mesh(
    geo('coneMesh', () => new THREE.ConeGeometry(0.24, 0.62, 12)),
    Materials.solid(0xf05a1e, 'cone', { roughness: 0.7 }),
  );
  cone.position.y = 0.36;
  cone.castShadow = true;
  g.add(cone);
  const band = new THREE.Mesh(
    geo('coneBand', () => new THREE.CylinderGeometry(0.16, 0.19, 0.09, 12)),
    Materials.solid(0xf2f2f2, 'coneBand', { roughness: 0.6 }),
  );
  band.position.y = 0.42;
  g.add(band);
  const base = new THREE.Mesh(rbox(0.5, 0.06, 0.5, 0.02, 'coneBase'), Materials.solid(0x27272a, 'coneBase'));
  base.position.y = 0.03;
  g.add(base);
  return g;
}

function trashBag(): THREE.Object3D {
  const g = new THREE.Group();
  const mat = Materials.solid(0x24262c, 'bag', { roughness: 0.85 });
  for (let i = 0; i < 3; i++) {
    const bag = new THREE.Mesh(
      geo('bagMesh', () => {
        const s = new THREE.SphereGeometry(0.34, 10, 8);
        s.scale(1, 0.86, 1.05);
        return s;
      }),
      mat,
    );
    bag.position.set((i - 1) * 0.34, 0.3 + (i === 1 ? 0.12 : 0), (i - 1) * 0.12);
    bag.castShadow = true;
    g.add(bag);
  }
  return g;
}

function switchBox(): THREE.Object3D {
  const g = new THREE.Group();
  const box = new THREE.Mesh(rbox(1.1, 1.35, 0.8, 0.08, 'switchBox'), Materials.paintedSteel(0x5c6b58, 'switchBox'));
  box.position.y = 0.72;
  box.castShadow = true;
  g.add(box);
  const roof = new THREE.Mesh(rbox(1.24, 0.1, 0.94, 0.03, 'switchRoof'), Materials.rustedMetal());
  roof.position.y = 1.44;
  g.add(roof);
  const light = new THREE.Mesh(
    geo('switchLight', () => new THREE.SphereGeometry(0.09, 8, 8)),
    Materials.emissive(0x35d07f, 'switchLight', 3),
  );
  light.position.set(0, 1.52, 0);
  g.add(light);
  return g;
}

function ramp(): THREE.Object3D {
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(
    geo('rampGeo', () => {
      const s = new THREE.Shape();
      s.moveTo(-1.6, 0);
      s.lineTo(1.6, 0);
      s.lineTo(1.6, 1.45);
      s.lineTo(-1.6, 0);
      const g2 = new THREE.ExtrudeGeometry(s, { depth: 1.9, bevelEnabled: false });
      g2.rotateY(Math.PI / 2);
      g2.translate(0.95, 0, 0);
      return g2;
    }),
    Materials.hazard('#2f6fb2', '#dbe4ec', 'ramp'),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return g;
}

// ---------------------------------------------------------------------------
// Specs
// ---------------------------------------------------------------------------

export const OBSTACLES: Record<ObstacleKind, ObstacleSpec> = {
  trainStatic: {
    half: [1.06, 1.72, 9],
    centerY: 1.72,
    roof: 3.42,
    action: 'lane',
    breakable: false,
    build: () => trainCar(0xb9c3cc, 'trainA', 18),
  },
  trainMoving: {
    half: [1.06, 1.72, 7],
    centerY: 1.72,
    roof: 3.42,
    action: 'lane',
    breakable: false,
    build: () => trainCar(0xd9b13f, 'trainB', 14),
  },
  trainOncoming: {
    half: [1.06, 1.72, 7],
    centerY: 1.72,
    roof: -1,
    action: 'lane',
    breakable: false,
    build: () => trainCar(0xa8493f, 'trainC', 14, true),
  },
  car: {
    half: [0.95, 0.78, 2.05],
    centerY: 0.82,
    roof: 1.78,
    action: 'jumpOrLane',
    breakable: false,
    build: () => roadVehicle('car'),
  },
  van: {
    half: [1.0, 1.2, 2.35],
    centerY: 1.2,
    roof: 2.46,
    action: 'lane',
    breakable: false,
    build: () => roadVehicle('van'),
  },
  barrierLow: {
    half: [1.02, 0.34, 0.22],
    centerY: 0.9,
    roof: -1,
    action: 'roll',
    breakable: true,
    build: () => barrier(true),
  },
  barrierHigh: {
    half: [1.02, 0.62, 0.2],
    centerY: 0.62,
    roof: -1,
    action: 'jump',
    breakable: true,
    build: () => barrier(false),
  },
  cone: {
    half: [0.28, 0.34, 0.28],
    centerY: 0.34,
    roof: -1,
    action: 'jumpOrLane',
    breakable: true,
    build: trafficCone,
  },
  trashBag: {
    half: [0.55, 0.34, 0.34],
    centerY: 0.34,
    roof: -1,
    action: 'jumpOrLane',
    breakable: true,
    build: trashBag,
  },
  switchBox: {
    half: [0.6, 0.75, 0.45],
    centerY: 0.75,
    roof: -1,
    action: 'lane',
    breakable: false,
    build: switchBox,
  },
  beam: {
    half: [1.12, 0.3, 0.28],
    centerY: 1.55,
    roof: -1,
    action: 'roll',
    breakable: false,
    build: overheadBeam,
  },
  ramp: {
    half: [1.05, 0.7, 0.95],
    centerY: 0.7,
    roof: -1,
    action: 'lane',
    breakable: false,
    launch: 14.2,
    build: ramp,
  },
};

export const OBSTACLE_KINDS = Object.keys(OBSTACLES) as ObstacleKind[];

/** Live obstacle placed on the track. */
export interface ObstacleInstance {
  kind: ObstacleKind;
  spec: ObstacleSpec;
  object: THREE.Object3D;
  lane: number;
  /** world Z of the obstacle centre (updated as the track scrolls) */
  z: number;
  /** relative speed for moving trains, in m/s (positive = moving away) */
  drift: number;
  active: boolean;
  scored: boolean;
  destroyed: boolean;
}
