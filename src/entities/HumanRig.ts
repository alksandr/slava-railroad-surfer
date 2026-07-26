import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Materials, geo } from '../render/Materials';
import type { SkinDef } from '../shop/Skins';
import { JOINTS, type JointName, type Pose } from './Poses';

/**
 * A humanoid built entirely from code: a joint hierarchy of empty Object3Ds
 * with capsule/rounded-box limb meshes hung off them. Animation rotates the
 * joints, so no skinning, no bones and no external model are needed — and
 * every skin reuses this same construction with a different palette.
 */

const PROPORTIONS = {
  hipY: 0.94,
  thigh: 0.45,
  shin: 0.43,
  foot: 0.1,
  spine: 0.2,
  chest: 0.3,
  neck: 0.07,
  headR: 0.137,
  /** Shoulders sit outside the chest half-width so the arms read separately. */
  shoulderX: 0.235,
  upperArm: 0.3,
  forearm: 0.28,
  limbR: 0.068,
};

function capsule(radius: number, length: number, key: string) {
  return geo(`cap:${key}`, () => {
    const g = new THREE.CapsuleGeometry(radius, Math.max(0.01, length), 4, 10);
    // Hang the capsule downward from the joint origin.
    g.translate(0, -length / 2 - radius * 0.0, 0);
    return g;
  });
}

function roundedBox(w: number, h: number, d: number, r: number, key: string) {
  return geo(`rbox:${key}`, () => new RoundedBoxGeometry(w, h, d, 3, r));
}

export interface RigOptions {
  /** Cast shadows — disabled for the small shop preview to save fill rate. */
  shadows?: boolean;
}

export class HumanRig {
  readonly root = new THREE.Group();
  readonly joints = {} as Record<JointName, THREE.Object3D>;
  /** World-space anchor at the upper back, used by jetpack/backpack effects. */
  readonly backAnchor = new THREE.Object3D();
  private skin: SkinDef;
  private shadows: boolean;
  private parts: THREE.Mesh[] = [];
  private rigGroup = new THREE.Group();

  constructor(skin: SkinDef, options: RigOptions = {}) {
    this.skin = skin;
    this.shadows = options.shadows ?? true;
    this.root.add(this.rigGroup);
    this.build();
  }

  setSkin(skin: SkinDef) {
    if (skin.id === this.skin.id) return;
    this.skin = skin;
    this.rebuild();
  }

  get skinDef() {
    return this.skin;
  }

  private rebuild() {
    // Geometries and materials are shared through the caches, so the old rig
    // only needs detaching — there is nothing per-instance to dispose.
    this.rigGroup.removeFromParent();
    this.rigGroup = new THREE.Group();
    this.parts.length = 0;
    this.root.add(this.rigGroup);
    this.build();
  }

  // -- material selection ---------------------------------------------------

  private matFor(slot: 'skin' | 'top' | 'bottom' | 'shoe' | 'accent' | 'hair'): THREE.Material {
    const p = this.skin.palette;
    const key = `${this.skin.id}:${slot}`;
    switch (this.skin.style) {
      case 'metal':
        return Materials.solid(p[slot], key, { metalness: 1, roughness: 0.16 });
      case 'neon':
        return slot === 'accent' || slot === 'shoe'
          ? Materials.emissive(p[slot], key, 2.4)
          : Materials.solid(p[slot], key, { metalness: 0.35, roughness: 0.4 });
      case 'ghost':
        return Materials.glassTinted(p[slot], key, slot === 'skin' ? 0.55 : 0.45);
      default:
        if (slot === 'skin') return Materials.skin(p.skin, key);
        if (slot === 'hair') return Materials.solid(p.hair, key, { roughness: 0.85 });
        if (slot === 'shoe') return Materials.solid(p.shoe, key, { roughness: 0.6 });
        if (slot === 'accent') return Materials.solid(p.accent, key, { roughness: 0.5 });
        return Materials.cloth(p[slot], key);
    }
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material, parent: THREE.Object3D) {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = this.shadows;
    m.receiveShadow = false;
    parent.add(m);
    this.parts.push(m);
    return m;
  }

  private joint(name: JointName, parent: THREE.Object3D, x: number, y: number, z = 0) {
    const j = new THREE.Object3D();
    j.position.set(x, y, z);
    parent.add(j);
    this.joints[name] = j;
    return j;
  }

  // -- construction ---------------------------------------------------------

  private build() {
    const P = PROPORTIONS;
    const isJake = this.skin.id === 'runner';
    const hips = this.joint('hips', this.rigGroup, 0, P.hipY, 0);

    // Pelvis
    this.mesh(roundedBox(0.33, 0.2, 0.22, 0.07, 'pelvis'), this.matFor('bottom'), hips).position.y =
      -0.05;

    // --- spine / chest / head ---
    // The torso tapers from a narrow waist to a broad chest, which is most of
    // what stops a box-built character reading as a crate with legs.
    const spine = this.joint('spine', hips, 0, 0.04, 0);
    const waist = this.mesh(
      roundedBox(0.3, P.spine, 0.19, 0.07, 'abdomen'),
      this.matFor('top'),
      spine,
    );
    waist.position.y = P.spine / 2;

    const chest = this.joint('chest', spine, 0, P.spine, 0);
    const torso = this.mesh(
      roundedBox(0.4, P.chest, 0.23, 0.09, 'chest'),
      this.matFor('top'),
      chest,
    );
    torso.position.y = P.chest / 2;
    torso.scale.set(0.94, 1, 1);

    // Shoulder yoke widens the silhouette at the top of the chest.
    const yoke = this.mesh(
      roundedBox(0.46, 0.12, 0.23, 0.06, 'yoke'),
      this.matFor('top'),
      chest,
    );
    yoke.position.y = P.chest * 0.88;

    const neck = this.joint('neck', chest, 0, P.chest, 0);
    this.mesh(capsule(0.05, P.neck * 0.6, 'neck'), this.matFor('skin'), neck).position.y =
      P.neck * 0.85;

    const headGroup = new THREE.Object3D();
    headGroup.position.y = P.neck + P.headR * 0.9;
    neck.add(headGroup);

    const head = this.mesh(
      geo('head', () => {
        const g = new THREE.SphereGeometry(P.headR, 16, 14);
        g.scale(0.92, 1.12, 1);
        return g;
      }),
      this.matFor('skin'),
      headGroup,
    );
    head.name = 'head';

    // Nose gives the silhouette a facing direction at a distance.
    this.mesh(
      geo('nose', () => new THREE.ConeGeometry(0.028, 0.06, 8).rotateX(Math.PI / 2)),
      this.matFor('skin'),
      headGroup,
    ).position.set(0, -0.005, P.headR * 0.95);

    // Eyes
    for (const side of [-1, 1]) {
      const eye = this.mesh(
        geo('eye', () => new THREE.SphereGeometry(0.022, 8, 8)),
        Materials.solid(0x18181c, 'eye', { roughness: 0.25 }),
        headGroup,
      );
      eye.position.set(side * 0.048, 0.035, P.headR * 0.85);
      eye.castShadow = false;
    }

    this.buildHair(headGroup);
    this.buildAccessories(headGroup, chest);
    if (isJake) this.buildJakeFace(headGroup);

    if (isJake) {
      const collar = this.mesh(
        geo('jakeCollar', () => new THREE.TorusGeometry(0.105, 0.018, 6, 18)),
        this.matFor('accent'),
        chest,
      );
      collar.name = 'shirt-collar';
      collar.rotation.x = Math.PI / 2;
      collar.position.y = P.chest * 0.98;
    }

    // --- arms ---
    for (const side of [-1, 1] as const) {
      const tag = side < 0 ? 'R' : 'L';
      const shoulder = this.joint(
        `shoulder${tag}` as JointName,
        chest,
        side * P.shoulderX,
        P.chest * 0.86,
        0,
      );
      this.mesh(capsule(P.limbR * 1.05, P.upperArm, 'upperArm'), this.matFor('top'), shoulder);
      // Deltoid cap smooths the shoulder join.
      this.mesh(
        geo('delt', () => new THREE.SphereGeometry(PROPORTIONS.limbR * 1.25, 10, 8)),
        this.matFor('top'),
        shoulder,
      );

      const elbow = this.joint(`elbow${tag}` as JointName, shoulder, 0, -P.upperArm, 0);
      // Joint spheres fill the gap that opens when a limb bends sharply.
      this.mesh(
        geo('elbowBall', () => new THREE.SphereGeometry(PROPORTIONS.limbR * 0.95, 10, 8)),
        this.matFor('skin'),
        elbow,
      );
      this.mesh(capsule(P.limbR * 0.92, P.forearm, 'forearm'), this.matFor('skin'), elbow);
      const hand = this.mesh(
        geo('hand', () => {
          const g = new THREE.SphereGeometry(PROPORTIONS.limbR * 1.15, 10, 8);
          g.scale(0.8, 1.15, 0.75);
          return g;
        }),
        this.matFor('skin'),
        elbow,
      );
      hand.position.y = -P.forearm - 0.03;
    }

    // --- legs ---
    for (const side of [-1, 1] as const) {
      const tag = side < 0 ? 'R' : 'L';
      const thigh = this.joint(`thigh${tag}` as JointName, hips, side * 0.095, -0.06, 0);
      this.mesh(capsule(P.limbR * 1.35, P.thigh, 'thigh'), this.matFor('bottom'), thigh);
      if (isJake) {
        const pocket = this.mesh(
          roundedBox(0.12, 0.16, 0.035, 0.018, 'cargoPocket'),
          this.matFor('bottom'),
          thigh,
        );
        pocket.name = 'cargo-pocket';
        pocket.position.set(side * 0.055, -P.thigh * 0.42, 0.1);
      }

      const knee = this.joint(`knee${tag}` as JointName, thigh, 0, -P.thigh, 0);
      this.mesh(
        geo('kneeBall', () => new THREE.SphereGeometry(PROPORTIONS.limbR * 1.12, 10, 8)),
        this.matFor('bottom'),
        knee,
      );
      this.mesh(capsule(P.limbR * 1.1, P.shin, 'shin'), this.matFor('bottom'), knee);

      const ankle = this.joint(`ankle${tag}` as JointName, knee, 0, -P.shin, 0);
      const shoe = this.mesh(
        roundedBox(0.115, 0.075, 0.245, 0.035, 'shoe'),
        this.matFor('shoe'),
        ankle,
      );
      shoe.position.set(0, -0.03, 0.055);
      const sole = this.mesh(
        roundedBox(0.12, 0.03, 0.25, 0.014, 'sole'),
        this.matFor('accent'),
        ankle,
      );
      sole.position.set(0, -0.062, 0.055);
      if (isJake) {
        const cuff = this.mesh(
          geo('jakeCuff', () => new THREE.CylinderGeometry(0.095, 0.088, 0.075, 12)),
          this.matFor('bottom'),
          ankle,
        );
        cuff.name = 'trouser-cuff';
        cuff.position.y = 0.025;
        for (let laceIndex = 0; laceIndex < 4; laceIndex++) {
          const lace = this.mesh(
            roundedBox(0.085, 0.009, 0.012, 0.004, 'jakeLace'),
            this.matFor('accent'),
            ankle,
          );
          lace.name = 'shoe-laces';
          lace.position.set(0, -0.005 + laceIndex * 0.014, 0.14 + laceIndex * 0.012);
          lace.rotation.y = laceIndex % 2 ? 0.22 : -0.22;
        }
      }
    }

    this.backAnchor.position.set(0, 0.12, -0.14);
    chest.add(this.backAnchor);
    this.root.userData.sculptRuntime = {
      assetId: isJake ? 'jake-standard-runner' : `character-${this.skin.id}`,
      nodes: { root: this.root, rig: this.rigGroup, ...this.joints },
      sockets: { back: this.backAnchor },
      collider: { type: 'capsule', radius: 0.28, height: 1.8, centerY: 0.9 },
      materialSlots: { skin: 'skin', top: 'top', bottom: 'bottom', shoe: 'shoe', accent: 'accent', hair: 'hair' },
      approximations: ['face and hidden garment surfaces inferred from one three-quarter reference'],
    };
  }

  private buildJakeFace(headGroup: THREE.Object3D) {
    for (const side of [-1, 1]) {
      const ear = this.mesh(
        geo('jakeEar', () => {
          const g = new THREE.SphereGeometry(0.04, 10, 8);
          g.scale(0.55, 1, 0.5);
          return g;
        }),
        this.matFor('skin'),
        headGroup,
      );
      ear.name = 'ear';
      ear.position.set(side * 0.13, 0.005, 0);
      const eyebrow = this.mesh(
        roundedBox(0.065, 0.012, 0.012, 0.005, 'jakeBrow'),
        this.matFor('hair'),
        headGroup,
      );
      eyebrow.name = 'eyebrow';
      eyebrow.position.set(side * 0.05, 0.078, 0.124);
      eyebrow.rotation.z = side * -0.08;
    }
  }

  private buildHair(headGroup: THREE.Object3D) {
    if (this.skin.accessories.includes('helmet') || this.skin.accessories.includes('hood')) return;
    const hair = this.mesh(
      geo('hair', () => {
        const g = new THREE.SphereGeometry(PROPORTIONS.headR * 1.04, 14, 12, 0, Math.PI * 2, 0, 1.5);
        g.scale(0.96, 1.16, 1.02);
        return g;
      }),
      this.matFor('hair'),
      headGroup,
    );
    hair.position.y = 0.012;
  }

  private buildAccessories(headGroup: THREE.Object3D, chest: THREE.Object3D) {
    const P = PROPORTIONS;
    const acc = this.skin.accessories;

    if (acc.includes('cap')) {
      const cap = this.mesh(
        geo('cap', () => {
          const g = new THREE.SphereGeometry(P.headR * 1.08, 14, 10, 0, Math.PI * 2, 0, 1.1);
          g.scale(1, 0.95, 1);
          return g;
        }),
        this.matFor('accent'),
        headGroup,
      );
      cap.position.y = 0.02;
      const brim = this.mesh(
        geo('brim', () => new THREE.CylinderGeometry(P.headR * 1.35, P.headR * 1.35, 0.016, 16, 1, false, -0.9, 1.9)),
        this.matFor('accent'),
        headGroup,
      );
      brim.position.set(0, 0.03, 0.02);
    }

    if (acc.includes('helmet')) {
      const helmet = this.mesh(
        geo('helmet', () => {
          const g = new THREE.SphereGeometry(P.headR * 1.22, 18, 14);
          g.scale(1, 1.05, 1.05);
          return g;
        }),
        this.skin.style === 'metal'
          ? Materials.chrome()
          : Materials.solid(this.skin.palette.accent, `${this.skin.id}:helmet`, {
              roughness: 0.28,
              metalness: 0.35,
            }),
        headGroup,
      );
      helmet.position.y = 0.02;
    }

    if (acc.includes('hood')) {
      const hood = this.mesh(
        geo('hood', () => {
          const g = new THREE.SphereGeometry(P.headR * 1.35, 16, 12, 0, Math.PI * 2, 0, 2.1);
          g.scale(1.05, 1.05, 1.12);
          return g;
        }),
        this.matFor('top'),
        headGroup,
      );
      hood.position.set(0, 0.01, -0.03);
    }

    if (acc.includes('visor')) {
      const visor = this.mesh(
        geo('visor', () => {
          const g = new THREE.SphereGeometry(P.headR * 1.18, 16, 10, -1.1, 2.2, 0.75, 0.75);
          return g;
        }),
        this.skin.style === 'neon'
          ? Materials.emissive(this.skin.palette.accent, `${this.skin.id}:visor`, 2.6)
          : Materials.glassTinted(0x0a1a2a, `${this.skin.id}:visor`, 0.72),
        headGroup,
      );
      visor.position.set(0, 0.01, 0.01);
    }

    if (acc.includes('headphones')) {
      const band = this.mesh(
        geo('hpBand', () => new THREE.TorusGeometry(P.headR * 1.16, 0.016, 6, 18, Math.PI)),
        Materials.solid(this.skin.palette.accent, `${this.skin.id}:hp`, { roughness: 0.4 }),
        headGroup,
      );
      band.rotation.z = 0;
      band.position.y = 0.01;
      for (const side of [-1, 1]) {
        const cup = this.mesh(
          geo('hpCup', () => new THREE.CylinderGeometry(0.045, 0.045, 0.032, 12).rotateZ(Math.PI / 2)),
          Materials.solid(this.skin.palette.accent, `${this.skin.id}:hp`, { roughness: 0.4 }),
          headGroup,
        );
        cup.position.set(side * P.headR * 1.12, 0.005, 0);
      }
    }

    if (acc.includes('antenna')) {
      const rod = this.mesh(
        geo('antenna', () => new THREE.CylinderGeometry(0.006, 0.006, 0.2, 6)),
        Materials.chrome(),
        headGroup,
      );
      rod.position.set(0.06, P.headR * 1.25, -0.02);
      const tip = this.mesh(
        geo('antennaTip', () => new THREE.SphereGeometry(0.02, 8, 8)),
        Materials.emissive(0xff3b30, 'antennaTip', 3),
        headGroup,
      );
      tip.position.set(0.06, P.headR * 1.25 + 0.11, -0.02);
    }

    if (acc.includes('backpack')) {
      const pack = this.mesh(
        roundedBox(0.28, 0.32, 0.14, 0.05, 'backpack'),
        this.matFor('accent'),
        chest,
      );
      pack.position.set(0, 0.1, -0.17);
      const strap = this.mesh(roundedBox(0.05, 0.3, 0.03, 0.012, 'strap'), this.matFor('bottom'), chest);
      strap.position.set(0.11, 0.07, 0.11);
      const strap2 = this.mesh(
        roundedBox(0.05, 0.3, 0.03, 0.012, 'strap'),
        this.matFor('bottom'),
        chest,
      );
      strap2.position.set(-0.11, 0.07, 0.11);
    }

    if (acc.includes('scarf')) {
      const scarf = this.mesh(
        geo('scarf', () => new THREE.TorusGeometry(0.1, 0.035, 6, 14)),
        this.matFor('accent'),
        chest,
      );
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = P.chest * 0.98;
      const tail = this.mesh(roundedBox(0.1, 0.34, 0.03, 0.015, 'scarfTail'), this.matFor('accent'), chest);
      tail.position.set(0.02, P.chest * 0.72, -0.14);
      tail.rotation.x = -0.35;
    }

    if (acc.includes('jacket')) {
      const jacket = this.mesh(
        roundedBox(0.42, PROPORTIONS.chest * 1.15, 0.26, 0.08, 'jacket'),
        this.matFor('accent'),
        chest,
      );
      jacket.position.y = PROPORTIONS.chest * 0.48;
    }
  }

  // -- animation ------------------------------------------------------------

  applyPose(pose: Pose) {
    for (const name of JOINTS) {
      const joint = this.joints[name];
      const r = pose.rot[name];
      joint.rotation.set(r.x, r.y, r.z);
    }
    this.rigGroup.position.y = pose.rootY;
    this.rigGroup.rotation.x = pose.rootLean;
    this.rigGroup.rotation.z = pose.rootRoll;
  }

  setOpacity(value: number) {
    for (const part of this.parts) {
      const mat = part.material as THREE.Material;
      if (mat.transparent) mat.opacity = value;
    }
  }

  dispose() {
    this.root.removeFromParent();
  }
}
