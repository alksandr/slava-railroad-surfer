import * as THREE from 'three';
import { sparkTexture } from '../render/Textures';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  r: number;
  g: number;
  b: number;
  gravity: number;
}

const CAPACITY = 700;

/**
 * One additive Points cloud covers every effect in the game — dust, sparks,
 * coin bursts, jet exhaust and debris — so effects cost a single draw call.
 */
export class Particles {
  readonly points: THREE.Points;
  private pool: Particle[] = [];
  private positions = new Float32Array(CAPACITY * 3);
  private colors = new Float32Array(CAPACITY * 3);
  private sizes = new Float32Array(CAPACITY);
  private geometry = new THREE.BufferGeometry();
  private scale = 1;

  constructor() {
    for (let i = 0; i < CAPACITY; i++) {
      this.pool.push({
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1, size: 1, r: 1, g: 1, b: 1, gravity: 0,
      });
    }

    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1));
    this.geometry.setDrawRange(0, 0);

    const material = new THREE.ShaderMaterial({
      uniforms: { uTexture: { value: sparkTexture() } },
      vertexShader: /* glsl */ `
        attribute float size;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          // Clamped so particles spawning right next to the camera cannot
          // blow up into screen-filling blobs.
          gl_PointSize = clamp(size * (45.0 / -mv.z), 1.0, 22.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTexture;
        varying vec3 vColor;
        void main() {
          vec4 tex = texture2D(uTexture, gl_PointCoord);
          gl_FragColor = vec4(vColor, 1.0) * tex;
          if (gl_FragColor.a < 0.02) discard;
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
    });

    this.points = new THREE.Points(this.geometry, material);
    this.points.frustumCulled = false;
  }

  /** Scales emission counts with the quality setting. */
  setScale(scale: number) {
    this.scale = scale;
  }

  private emitOne(): Particle | null {
    for (const p of this.pool) if (p.life <= 0) return p;
    return null;
  }

  burst(
    x: number,
    y: number,
    z: number,
    count: number,
    color: THREE.Color,
    options: { speed?: number; life?: number; size?: number; gravity?: number; spread?: number } = {},
  ) {
    const {
      speed = 4,
      life = 0.6,
      size = 6,
      gravity = -9,
      spread = 1,
    } = options;
    const n = Math.max(1, Math.round(count * this.scale));
    for (let i = 0; i < n; i++) {
      const p = this.emitOne();
      if (!p) return;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.sin(phi) * Math.cos(theta) * speed * spread;
      p.vy = Math.abs(Math.cos(phi)) * speed;
      p.vz = Math.sin(phi) * Math.sin(theta) * speed * spread;
      p.life = p.maxLife = life * (0.6 + Math.random() * 0.7);
      p.size = size * (0.6 + Math.random() * 0.8);
      p.gravity = gravity;
      p.r = color.r;
      p.g = color.g;
      p.b = color.b;
    }
  }

  /** Continuous emitter used for dust trails and jet exhaust. */
  stream(
    x: number,
    y: number,
    z: number,
    color: THREE.Color,
    options: { speed?: number; life?: number; size?: number; gravity?: number } = {},
  ) {
    const { speed = 1.5, life = 0.4, size = 5, gravity = -2 } = options;
    const p = this.emitOne();
    if (!p) return;
    p.x = x + (Math.random() - 0.5) * 0.3;
    p.y = y + (Math.random() - 0.5) * 0.2;
    p.z = z + (Math.random() - 0.5) * 0.3;
    p.vx = (Math.random() - 0.5) * speed;
    p.vy = Math.random() * speed * 0.5;
    p.vz = -Math.random() * speed;
    p.life = p.maxLife = life;
    p.size = size;
    p.gravity = gravity;
    p.r = color.r;
    p.g = color.g;
    p.b = color.b;
  }

  /** `scroll` moves live particles with the track so they do not float in place. */
  update(dt: number, scroll: number) {
    let index = 0;
    for (const p of this.pool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;

      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt - scroll;

      const fade = Math.max(0, p.life / p.maxLife);
      this.positions[index * 3] = p.x;
      this.positions[index * 3 + 1] = p.y;
      this.positions[index * 3 + 2] = p.z;
      this.colors[index * 3] = p.r * fade;
      this.colors[index * 3 + 1] = p.g * fade;
      this.colors[index * 3 + 2] = p.b * fade;
      this.sizes[index] = p.size * (0.4 + fade * 0.6);
      index++;
    }

    this.geometry.setDrawRange(0, index);
    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('size') as THREE.BufferAttribute).needsUpdate = true;
  }

  clear() {
    for (const p of this.pool) p.life = 0;
    this.geometry.setDrawRange(0, 0);
  }
}
