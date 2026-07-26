import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Materials, geo } from '../render/Materials';

function rounded(w: number, h: number, d: number, radius: number, key: string) {
  return geo(`hover:${key}`, () => new RoundedBoxGeometry(w, h, d, 4, radius));
}

function socket(parent: THREE.Object3D, name: string, x: number, y: number, z: number) {
  const node = new THREE.Object3D();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

/** Reference-matched gameplay hoverboard. +Z is the rider's forward direction. */
export function createHoverboardModel(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'hoverboard';
  const shellMat = Materials.paintedSteel(0x117985, 'hover-shell');
  const gripMat = Materials.solid(0x202226, 'hover-grip', { roughness: 0.92 });
  const trimMat = Materials.solid(0xe6e8e7, 'hover-trim', { metalness: 0.76, roughness: 0.24 });
  const ventMat = Materials.solid(0x10161a, 'hover-vent', { metalness: 0.45, roughness: 0.64 });
  const glowMat = Materials.emissive(0x42efff, 'hover-emitter', 4.2);

  const shell = new THREE.Mesh(rounded(0.52, 0.085, 1.5, 0.08, 'shell'), shellMat);
  shell.name = 'shell';
  shell.castShadow = true;
  root.add(shell);

  const inset = new THREE.Mesh(rounded(0.45, 0.03, 1.32, 0.055, 'deck-inset'), gripMat);
  inset.name = 'deck-inset';
  inset.position.y = 0.055;
  root.add(inset);

  const padLayout: Array<[number, number, number, number]> = [
    [0, 0.43, 0.39, 0.37], [0, 0, 0.42, 0.36], [0, -0.43, 0.39, 0.37],
  ];
  for (const [x, z, w, d] of padLayout) {
    const pad = new THREE.Mesh(rounded(w, 0.018, d, 0.025, `pad:${z}`), gripMat);
    pad.name = 'grip-pad';
    pad.position.set(x, 0.077, z);
    root.add(pad);
  }

  for (const side of [-1, 1]) {
    const graphic = new THREE.Mesh(rounded(0.012, 0.035, 0.34, 0.005, 'graphic'), trimMat);
    graphic.name = 'side-graphic';
    graphic.position.set(side * 0.263, -0.005, -0.22);
    graphic.rotation.z = side * -0.3;
    root.add(graphic);
    const vent = new THREE.Mesh(rounded(0.018, 0.052, 0.3, 0.008, 'vent'), ventMat);
    vent.name = 'side-vent';
    vent.position.set(side * 0.271, -0.02, 0.26);
    root.add(vent);
  }

  const rail = new THREE.Mesh(
    geo('hover:rear-rail', () => new THREE.TorusGeometry(0.28, 0.025, 8, 24, Math.PI)),
    trimMat,
  );
  rail.name = 'rear-rail';
  rail.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  rail.position.set(0, 0.075, -0.69);
  root.add(rail);

  const emitterPositions: Array<[number, number, number]> = [[0, -0.08, 0.45], [0, -0.08, 0], [0, -0.08, -0.45]];
  const emitterSockets: Record<string, THREE.Object3D> = {};
  const emitterNames = ['emitterFront', 'emitterCenter', 'emitterRear'];
  emitterPositions.forEach(([x, y, z], i) => {
    const housing = new THREE.Mesh(
      geo('hover:emitter-housing', () => new THREE.CylinderGeometry(0.105, 0.12, 0.045, 18)),
      ventMat,
    );
    housing.position.set(x, y + 0.018, z);
    root.add(housing);
    const emitter = new THREE.Mesh(
      geo('hover:emitter', () => new THREE.CylinderGeometry(0.085, 0.085, 0.014, 18)),
      glowMat,
    );
    emitter.name = 'hover-emitter';
    emitter.position.set(x, y - 0.008, z);
    root.add(emitter);
    emitterSockets[emitterNames[i]] = socket(root, emitterNames[i], x, y - 0.03, z);
  });

  const sockets = {
    footFront: socket(root, 'footFront', 0, 0.1, 0.36),
    footRear: socket(root, 'footRear', 0, 0.1, -0.36),
    ...emitterSockets,
  };
  root.userData.sculptRuntime = {
    assetId: 'hoverboard',
    nodes: { root, shell },
    sockets,
    collider: { type: 'box', halfExtents: [0.26, 0.08, 0.75], center: [0, 0, 0] },
    materialSlots: { shell: shellMat, grip: gripMat, trim: trimMat, vent: ventMat, glow: glowMat },
    approximations: ['underside vent routing inferred from the single three-quarter reference'],
  };
  return root;
}
