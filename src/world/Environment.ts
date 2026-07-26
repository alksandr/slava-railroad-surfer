import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { CHUNK_LENGTH, LANE_X } from '../config/GameConfig';
import { makeRng, randRange } from '../core/MathUtils';
import { Materials, geo } from '../render/Materials';

export const SEGMENT_LENGTH = 60;
const TRACK_HALF_WIDTH = 5.4;

/**
 * A 60 m slab of world: ballast, three rail lanes, platform walls and the
 * skyline behind them. Four variants are built once and recycled forever, so
 * the city never re-allocates while you run.
 */
export function buildGroundSegment(variant: number): THREE.Group {
  const g = new THREE.Group();
  const rng = makeRng(1000 + variant * 77);

  // --- ballast ---
  const ballast = new THREE.Mesh(
    geo('ballast', () => new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 2, SEGMENT_LENGTH).rotateX(-Math.PI / 2)),
    Materials.gravel(),
  );
  ballast.receiveShadow = true;
  g.add(ballast);

  // --- rails + sleepers ---
  const sleeperGeo = geo('sleeper', () => new RoundedBoxGeometry(1.85, 0.12, 0.28, 2, 0.03));
  const sleeperMat = Materials.solid(0x6b5b49, 'sleeper', { roughness: 0.95 });
  // ceil, not floor: the loop below steps from -L/2 while z < L/2, which is ceil(L / 0.85)
  // sleepers per lane. Under-allocating writes past the instance buffer and every frame
  // then logs GL_INVALID_OPERATION from glDrawArraysInstanced.
  const sleeperCount = Math.ceil(SEGMENT_LENGTH / 0.85) * LANE_X.length;
  const sleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
  sleepers.receiveShadow = true;
  const m = new THREE.Matrix4();
  let idx = 0;
  for (const laneX of LANE_X) {
    for (let z = -SEGMENT_LENGTH / 2; z < SEGMENT_LENGTH / 2; z += 0.85) {
      m.makeTranslation(laneX, 0.06, z);
      sleepers.setMatrixAt(idx++, m);
    }
  }
  sleepers.count = idx;
  sleepers.instanceMatrix.needsUpdate = true;
  g.add(sleepers);

  const railGeo = geo('rail', () => new THREE.BoxGeometry(0.1, 0.14, SEGMENT_LENGTH));
  const railMat = Materials.solid(0x8e929a, 'rail', { metalness: 0.95, roughness: 0.28 });
  for (const laneX of LANE_X) {
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(laneX + side * 0.72, 0.15, 0);
      rail.receiveShadow = true;
      g.add(rail);
    }
  }

  // --- side platforms ---
  for (const side of [-1, 1]) {
    const platform = new THREE.Mesh(
      geo('platform', () => new RoundedBoxGeometry(3.4, 1.05, SEGMENT_LENGTH, 2, 0.04)),
      Materials.concrete(),
    );
    platform.position.set(side * (TRACK_HALF_WIDTH + 1.7), 0.5, 0);
    platform.receiveShadow = true;
    platform.castShadow = true;
    g.add(platform);

    // Yellow safety line at the platform edge.
    const line = new THREE.Mesh(
      geo('safetyLine', () => new THREE.PlaneGeometry(0.35, SEGMENT_LENGTH).rotateX(-Math.PI / 2)),
      Materials.solid(0xe8c33a, 'safetyLine', { roughness: 0.8 }),
    );
    line.position.set(side * (TRACK_HALF_WIDTH + 0.42), 1.035, 0);
    g.add(line);

    const wall = new THREE.Mesh(
      geo('sideWall', () => new THREE.BoxGeometry(0.6, 4.2, SEGMENT_LENGTH)),
      variant % 2 === 0 ? Materials.brick() : Materials.concrete(),
    );
    wall.position.set(side * (TRACK_HALF_WIDTH + 3.6), 2.1, 0);
    wall.receiveShadow = true;
    wall.castShadow = true;
    g.add(wall);
  }

  // --- catenary poles + lamps ---
  const poleGeo = geo('pole', () => new THREE.CylinderGeometry(0.09, 0.12, 6.4, 8));
  const armGeo = geo('poleArm', () => new THREE.BoxGeometry(4.6, 0.12, 0.12));
  const poleMat = Materials.solid(0x5a5f66, 'pole', { metalness: 0.7, roughness: 0.4 });
  for (let z = -SEGMENT_LENGTH / 2 + 6; z < SEGMENT_LENGTH / 2; z += 15) {
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(side * (TRACK_HALF_WIDTH + 0.6), 3.2, z);
      pole.castShadow = true;
      g.add(pole);
      const arm = new THREE.Mesh(armGeo, poleMat);
      arm.position.set(side * (TRACK_HALF_WIDTH - 1.7), 6.1, z);
      g.add(arm);
      const lamp = new THREE.Mesh(
        geo('lampHead', () => new THREE.SphereGeometry(0.16, 8, 6)),
        Materials.emissive(0xfff0c8, 'streetLamp', 2.4),
      );
      lamp.position.set(side * (TRACK_HALF_WIDTH - 3.6), 5.95, z);
      g.add(lamp);
    }
  }

  // --- skyline ---
  const detail = 1;
  for (const side of [-1, 1]) {
    let z = -SEGMENT_LENGTH / 2;
    while (z < SEGMENT_LENGTH / 2) {
      const depth = randRange(rng, 7, 15);
      const height = randRange(rng, 8, 34) * detail;
      const width = randRange(rng, 8, 16);
      const useGlass = rng() > 0.5;
      const building = new THREE.Mesh(
        geo(`bld:${Math.round(width)}:${Math.round(height)}:${Math.round(depth)}`, () =>
          new RoundedBoxGeometry(width, height, depth, 2, 0.12),
        ),
        useGlass ? Materials.glass() : rng() > 0.5 ? Materials.concrete() : Materials.brick(),
      );
      building.position.set(
        side * (TRACK_HALF_WIDTH + 5 + width / 2 + randRange(rng, 0, 6)),
        height / 2,
        z + depth / 2,
      );
      building.castShadow = true;
      building.receiveShadow = true;
      g.add(building);

      // Rooftop clutter breaks up the boxy silhouette.
      if (rng() > 0.45) {
        const box = new THREE.Mesh(
          geo('roofUnit', () => new RoundedBoxGeometry(2.4, 1.6, 2.4, 2, 0.1)),
          Materials.rustedMetal(),
        );
        box.position.set(building.position.x + randRange(rng, -3, 3), height + 0.8, building.position.z);
        g.add(box);
      }
      z += depth + randRange(rng, 1, 5);
    }
  }

  return g;
}

/** Arch shell dropped over tunnel chunks. */
export function buildTunnelShell(): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(
    geo('tunnelShell', () => {
      const geometry = new THREE.CylinderGeometry(7.6, 7.6, CHUNK_LENGTH, 20, 1, true, 0, Math.PI);
      geometry.rotateZ(Math.PI / 2);
      geometry.rotateY(Math.PI / 2);
      return geometry;
    }),
    Materials.concrete(),
  );
  shell.material = Materials.concrete();
  shell.position.y = 0;
  shell.receiveShadow = true;
  (shell.material as THREE.MeshStandardMaterial).side = THREE.BackSide;
  g.add(shell);

  const lampMat = Materials.emissive(0xffd79a, 'tunnelLamp', 3.2);
  for (let z = -CHUNK_LENGTH / 2 + 4; z < CHUNK_LENGTH / 2; z += 9) {
    const lamp = new THREE.Mesh(
      geo('tunnelLampGeo', () => new THREE.BoxGeometry(1.6, 0.12, 0.4)),
      lampMat,
    );
    lamp.position.set(0, 6.4, z);
    // Emissive strips plus bloom read as lighting without paying for real
    // point lights, which would blow the shader's light budget in a tunnel.
    g.add(lamp);
  }
  return g;
}
