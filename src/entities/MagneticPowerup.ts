import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface MagneticPowerupOptions {
  scale?: number;
}

function armGeometry(side: -1 | 1) {
  const x = (value: number) => value * side;
  const shape = new THREE.Shape();
  shape.moveTo(x(0.22), -0.8);
  shape.lineTo(x(0.58), -0.76);
  shape.bezierCurveTo(x(1.08), -0.68, x(1.24), -0.1, x(1.13), 0.52);
  shape.lineTo(x(0.98), 1.04);
  shape.lineTo(x(0.5), 1.04);
  shape.lineTo(x(0.67), 0.43);
  shape.bezierCurveTo(x(0.76), 0.08, x(0.67), -0.3, x(0.48), -0.43);
  shape.lineTo(x(0.22), -0.52);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.42,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.055,
    bevelThickness: 0.055,
    curveSegments: 16,
  }).translate(0, 0, -0.21);
}

function roundedBox(width: number, height: number, depth: number, radius = 0.06) {
  return new RoundedBoxGeometry(width, height, depth, 3, radius);
}

export function createMagneticPowerupModel(options: MagneticPowerupOptions = {}): THREE.Group {
  const root = new THREE.Group();
  root.name = 'magnetic-powerup';
  root.scale.setScalar(options.scale ?? 1);

  const red = new THREE.MeshPhysicalMaterial({
    color: 0xd92f2c,
    metalness: 0.25,
    roughness: 0.28,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
  });
  const graphite = new THREE.MeshStandardMaterial({ color: 0x20242c, metalness: 0.55, roughness: 0.34 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xbfc4ca, metalness: 0.92, roughness: 0.2 });
  const cyan = new THREE.MeshStandardMaterial({
    color: 0x078fa8,
    emissive: 0x00cde8,
    emissiveIntensity: 2.0,
    metalness: 0.05,
    roughness: 0.18,
  });

  const arms = new THREE.Group();
  arms.name = 'horseshoe-arms';
  for (const side of [-1, 1] as const) {
    const arm = new THREE.Mesh(armGeometry(side), red);
    arm.name = side < 0 ? 'left-arm' : 'right-arm';
    arm.castShadow = true;
    arms.add(arm);

    const cap = new THREE.Mesh(roundedBox(0.48, 0.34, 0.5, 0.07), steel);
    cap.name = side < 0 ? 'left-pole-cap' : 'right-pole-cap';
    cap.position.set(side * 0.74, 1.12, 0);
    cap.rotation.z = side * -0.05;
    cap.castShadow = true;
    arms.add(cap);
  }
  root.add(arms);

  const chassis = new THREE.Group();
  chassis.name = 'central-chassis';
  const backplate = new THREE.Mesh(roundedBox(0.95, 1.58, 0.5, 0.11), graphite);
  backplate.position.z = -0.05;
  backplate.castShadow = true;
  chassis.add(backplate);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.78, 16), cyan);
  core.name = 'energy-core';
  core.position.set(0, 0.18, 0.31);
  chassis.add(core);

  for (const y of [-0.25, 0.61]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.16, 18), graphite);
    collar.position.set(0, y, 0.28);
    chassis.add(collar);
  }

  for (const side of [-1, 1]) {
    const brace = new THREE.Mesh(roundedBox(0.2, 0.92, 0.2, 0.04), steel);
    brace.position.set(side * 0.39, 0.18, 0.38);
    brace.castShadow = true;
    chassis.add(brace);
  }
  root.add(chassis);

  const handle = new THREE.Group();
  handle.name = 'carry-handle';
  const handleTop = new THREE.Mesh(roundedBox(0.76, 0.18, 0.28, 0.06), graphite);
  handleTop.position.y = 1.42;
  handle.add(handleTop);
  for (const side of [-1, 1]) {
    const gripPost = new THREE.Mesh(roundedBox(0.18, 0.48, 0.28, 0.05), graphite);
    gripPost.position.set(side * 0.38, 1.23, 0);
    gripPost.rotation.z = side * -0.18;
    handle.add(gripPost);
  }
  root.add(handle);

  const bolts = new THREE.Group();
  bolts.name = 'fastener-array';
  const boltPositions: Array<[number, number]> = [
    [-0.78, -0.32], [0.78, -0.32], [-0.46, 0.78], [0.46, 0.78], [-0.42, -0.69], [0.42, -0.69],
  ];
  for (const [x, y] of boltPositions) {
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 6), steel);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(x, y, 0.31);
    bolts.add(bolt);
  }
  root.add(bolts);

  const pickupSocket = new THREE.Object3D();
  pickupSocket.name = 'pickup-effect-socket';
  pickupSocket.position.set(0, 0.18, 0.55);
  root.add(pickupSocket);

  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  root.userData.sculptRuntime = {
    nodes: { arms, chassis, core, handle, bolts },
    sockets: { pickupEffect: pickupSocket },
    colliders: [{ type: 'box', size: [2.4, 2.35, 0.7], center: [0, 0.25, 0] }],
    destructionGroups: { shell: arms, mechanism: chassis, hardware: bolts },
  };
  root.userData.tick = (elapsed: number) => {
    const pulse = 1.8 + Math.sin(elapsed * 4.2) * 0.45;
    cyan.emissiveIntensity = pulse;
    core.scale.setScalar(1 + Math.sin(elapsed * 3.1) * 0.035);
  };

  return root;
}
