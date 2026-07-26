import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Materials, geo } from '../render/Materials';

function rbox(w: number, h: number, d: number, r: number, key: string) {
  return geo(`train:${key}`, () => new RoundedBoxGeometry(w, h, d, 3, r));
}

export function createTrainCarModel(color: number, key: string, length: number, oncoming = false) {
  const root = new THREE.Group();
  root.name = 'subway-train';
  const width = 2.05;
  const height = 3.05;
  const steel = Materials.paintedSteel(color, `train-${key}`);
  const dark = Materials.solid(0x202329, 'train-undercarriage', { metalness: 0.55, roughness: 0.72 });
  const glass = Materials.glassTinted(0x10202b, 'train-glass', 0.68);
  const blue = Materials.paintedSteel(0x284d76, 'train-blue-stripe');
  const trim = Materials.solid(0xaeb3b5, 'train-trim', { metalness: 0.82, roughness: 0.3 });

  const body = new THREE.Mesh(rbox(width, height, length, 0.22, `body:${length}`), steel);
  body.name = 'carriage-shell';
  body.position.y = height / 2 + 0.34;
  body.castShadow = body.receiveShadow = true;
  root.add(body);

  const undercarriage = new THREE.Mesh(rbox(width * 0.86, 0.38, length * 0.94, 0.04, `under:${length}`), dark);
  undercarriage.name = 'undercarriage';
  undercarriage.position.y = 0.22;
  root.add(undercarriage);

  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(rbox(0.035, 0.28, length * 0.9, 0.01, `stripe:${length}`), blue);
    stripe.position.set(side * (width / 2 + 0.022), 1.55, 0);
    root.add(stripe);
    const ribCount = Math.max(12, Math.floor(length * 1.4));
    for (let i = 0; i < ribCount; i++) {
      const rib = new THREE.Mesh(rbox(0.025, 0.025, 0.035, 0.004, 'rib'), trim);
      rib.name = 'corrugation-rib';
      rib.scale.x = 1;
      rib.scale.z = 1;
      rib.position.set(side * (width / 2 + 0.044), 0.92 + (i % 5) * 0.09, -length * 0.42 + (i / ribCount) * length * 0.84);
      root.add(rib);
    }

    const bayCount = Math.max(6, Math.round(length / 2.6));
    for (let i = 0; i < bayCount; i++) {
      const z = -length * 0.39 + (i / Math.max(1, bayCount - 1)) * length * 0.78;
      const isDoor = i === 1 || i === bayCount - 2;
      const panel = new THREE.Mesh(
        rbox(0.045, isDoor ? 1.5 : 0.78, isDoor ? 0.86 : 1.0, 0.055, isDoor ? 'door' : 'window'),
        isDoor ? steel : glass,
      );
      panel.name = isDoor ? 'side-door' : 'side-window';
      panel.position.set(side * (width / 2 + 0.04), isDoor ? 1.72 : 2.25, z);
      root.add(panel);
      if (isDoor) {
        const pane = new THREE.Mesh(rbox(0.052, 0.72, 0.25, 0.03, 'door-pane'), glass);
        pane.name = 'side-window';
        pane.position.set(side * (width / 2 + 0.07), 2.12, z);
        root.add(pane);
      }
    }
  }

  const faceZ = (oncoming ? -1 : 1) * (length / 2 + 0.025);
  const face = new THREE.Mesh(rbox(width * 0.98, height * 0.95, 0.16, 0.14, 'cab-face'), steel);
  face.name = 'cab-face';
  face.position.set(0, height / 2 + 0.4, faceZ);
  root.add(face);
  for (const x of [-0.58, 0, 0.58]) {
    const pane = new THREE.Mesh(rbox(x === 0 ? 0.42 : 0.47, 0.86, 0.035, 0.07, 'cab-pane'), glass);
    pane.name = 'cab-window';
    pane.position.set(x, 2.3, faceZ + (oncoming ? -0.1 : 0.1));
    root.add(pane);
  }
  for (const side of [-1, 1]) {
    const lamp = new THREE.Mesh(
      geo('train:lamp', () => new THREE.CylinderGeometry(0.13, 0.13, 0.045, 16).rotateX(Math.PI / 2)),
      Materials.emissive(oncoming ? 0xfff1cf : 0xff493d, oncoming ? 'headlamp' : 'taillamp', 4),
    );
    lamp.position.set(side * 0.6, 1.18, faceZ + (oncoming ? -0.11 : 0.11));
    root.add(lamp);
    const wiper = new THREE.Mesh(rbox(0.025, 0.62, 0.025, 0.006, 'wiper'), dark);
    wiper.name = 'wiper';
    wiper.position.set(side * 0.54, 2.22, faceZ + (oncoming ? -0.125 : 0.125));
    wiper.rotation.z = side * 0.25;
    root.add(wiper);
  }

  for (const z of [-length * 0.25, length * 0.25]) {
    const hvac = new THREE.Mesh(rbox(0.92, 0.22, 1.25, 0.06, 'hvac'), trim);
    hvac.name = 'roof-hvac';
    hvac.position.set(0, 3.52, z);
    root.add(hvac);
    const bogie = new THREE.Group();
    bogie.name = 'bogie';
    bogie.position.z = z;
    root.add(bogie);
    for (const wheelZ of [-0.4, 0.4]) for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(
        geo('train:wheel', () => new THREE.CylinderGeometry(0.3, 0.3, 0.12, 16).rotateZ(Math.PI / 2)), dark,
      );
      wheel.name = 'wheel';
      wheel.position.set(side * 0.86, 0.31, wheelZ);
      bogie.add(wheel);
    }
  }

  const coupler = new THREE.Mesh(rbox(0.42, 0.3, 0.45, 0.04, 'coupler'), dark);
  coupler.name = 'coupler';
  coupler.position.set(0, 0.37, faceZ + (oncoming ? -0.3 : 0.3));
  root.add(coupler);

  root.userData.sculptRuntime = {
    assetId: 'subway-train-silver',
    nodes: { root, body, face, undercarriage },
    sockets: {},
    collider: { type: 'box', halfExtents: [1.06, 1.72, length / 2], centerY: 1.72, roofY: 3.42 },
    materialSlots: { steel, dark, glass, blue, trim },
    destructionGroups: { shell: [body], undercarriage: [undercarriage] },
    approximations: ['rear face and underside equipment inferred from one three-quarter view'],
  };
  return root;
}
