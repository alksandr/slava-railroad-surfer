import * as THREE from 'three';
import { clamp, makeRng } from '../core/MathUtils';

/**
 * Every texture in the game is painted here at runtime — there are no image
 * files in the project. Each generator produces a height field first, then
 * derives an albedo, a roughness map and a normal map from it, which is what
 * makes flat geometry read as a real surface under the PBR lighting.
 */

const SIZE = 256;

function makeCanvas(size = SIZE) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

/** Tileable value noise sampled on a wrapped lattice. */
function valueNoise(size: number, cells: number, seed: number): Float32Array {
  const rng = makeRng(seed);
  const lattice = new Float32Array(cells * cells);
  for (let i = 0; i < lattice.length; i++) lattice[i] = rng();

  const out = new Float32Array(size * size);
  const smooth = (t: number) => t * t * (3 - 2 * t);

  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells;
    const y0 = Math.floor(fy) % cells;
    const y1 = (y0 + 1) % cells;
    const ty = smooth(fy - Math.floor(fy));
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells;
      const x0 = Math.floor(fx) % cells;
      const x1 = (x0 + 1) % cells;
      const tx = smooth(fx - Math.floor(fx));

      const a = lattice[y0 * cells + x0];
      const b = lattice[y0 * cells + x1];
      const c = lattice[y1 * cells + x0];
      const d = lattice[y1 * cells + x1];
      const top = a + (b - a) * tx;
      const bottom = c + (d - c) * tx;
      out[y * size + x] = top + (bottom - top) * ty;
    }
  }
  return out;
}

/** Fractal Brownian motion over several noise octaves. */
function fbm(size: number, baseCells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(size * size);
  let amplitude = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const layer = valueNoise(size, baseCells * Math.pow(2, o), seed + o * 977);
    for (let i = 0; i < out.length; i++) out[i] += layer[i] * amplitude;
    total += amplitude;
    amplitude *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function heightToNormal(height: Float32Array, size: number, strength: number): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const at = (x: number, y: number) =>
    height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      // Normalise (-dx, -dy, 1)
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len) * 0.5 * 255 + 127;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finish(canvas, false);
}

function grayToTexture(values: Float32Array, size: number): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < values.length; i++) {
    const v = clamp(values[i], 0, 1) * 255;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return finish(canvas, false);
}

function finish(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface SurfaceMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

interface SurfaceOptions {
  seed: number;
  /** base colour, tinted per-pixel by the height field */
  color: THREE.ColorRepresentation;
  /** how much the height field darkens/lightens the albedo (0..1) */
  contrast?: number;
  cells?: number;
  octaves?: number;
  normalStrength?: number;
  roughBase?: number;
  roughVariance?: number;
  /** optional extra painting pass on top of the noise albedo */
  decorate?: (ctx: CanvasRenderingContext2D, size: number) => void;
}

function surface(options: SurfaceOptions): SurfaceMaps {
  const size = SIZE;
  const {
    seed,
    color,
    contrast = 0.35,
    cells = 8,
    octaves = 4,
    normalStrength = 30,
    roughBase = 0.85,
    roughVariance = 0.15,
  } = options;

  const height = fbm(size, cells, octaves, seed);
  const base = new THREE.Color(color);
  const { canvas, ctx } = makeCanvas(size);
  const img = ctx.createImageData(size, size);

  for (let i = 0; i < height.length; i++) {
    const shade = 1 + (height[i] - 0.5) * 2 * contrast;
    img.data[i * 4] = clamp(base.r * shade, 0, 1) * 255;
    img.data[i * 4 + 1] = clamp(base.g * shade, 0, 1) * 255;
    img.data[i * 4 + 2] = clamp(base.b * shade, 0, 1) * 255;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  options.decorate?.(ctx, size);

  const rough = new Float32Array(height.length);
  for (let i = 0; i < height.length; i++) {
    rough[i] = clamp(roughBase + (height[i] - 0.5) * 2 * roughVariance, 0, 1);
  }

  return {
    map: finish(canvas, true),
    normalMap: heightToNormal(height, size, normalStrength),
    roughnessMap: grayToTexture(rough, size),
  };
}

function repeat(maps: SurfaceMaps, x: number, y: number): SurfaceMaps {
  for (const t of [maps.map, maps.normalMap, maps.roughnessMap]) t.repeat.set(x, y);
  return maps;
}

// ---------------------------------------------------------------------------
// Concrete generators, memoised so a texture is only painted once per session.
// ---------------------------------------------------------------------------

const cache = new Map<string, SurfaceMaps>();
function memo(key: string, build: () => SurfaceMaps): SurfaceMaps {
  let existing = cache.get(key);
  if (!existing) {
    existing = build();
    cache.set(key, existing);
  }
  return existing;
}

export const Textures = {
  asphalt: () =>
    memo('asphalt', () =>
      repeat(
        surface({
          seed: 11,
          color: 0x55565c,
          cells: 24,
          octaves: 5,
          contrast: 0.5,
          normalStrength: 22,
          roughBase: 0.94,
          roughVariance: 0.06,
        }),
        6,
        60,
      ),
    ),

  gravel: () =>
    memo('gravel', () =>
      repeat(
        surface({
          seed: 23,
          color: 0x7a7267,
          cells: 32,
          octaves: 4,
          contrast: 0.7,
          normalStrength: 55,
          roughBase: 0.98,
          roughVariance: 0.04,
        }),
        4,
        40,
      ),
    ),

  concrete: () =>
    memo('concrete', () =>
      repeat(
        surface({
          seed: 37,
          color: 0x8d8b86,
          cells: 6,
          octaves: 5,
          contrast: 0.28,
          normalStrength: 14,
          roughBase: 0.88,
          roughVariance: 0.1,
          decorate: (ctx, size) => {
            // Faint form-work seams so large concrete walls do not read as flat.
            ctx.strokeStyle = 'rgba(0,0,0,0.16)';
            ctx.lineWidth = 2;
            for (let i = 1; i < 4; i++) {
              ctx.beginPath();
              ctx.moveTo(0, (size / 4) * i);
              ctx.lineTo(size, (size / 4) * i);
              ctx.stroke();
            }
          },
        }),
        3,
        3,
      ),
    ),

  rustedMetal: () =>
    memo('rustedMetal', () =>
      repeat(
        surface({
          seed: 53,
          color: 0x7d5138,
          cells: 10,
          octaves: 5,
          contrast: 0.6,
          normalStrength: 26,
          roughBase: 0.8,
          roughVariance: 0.2,
        }),
        2,
        6,
      ),
    ),

  paintedSteel: (color: THREE.ColorRepresentation, key: string) =>
    memo(`steel:${key}`, () =>
      repeat(
        surface({
          seed: 71,
          color,
          cells: 5,
          octaves: 4,
          contrast: 0.16,
          normalStrength: 9,
          roughBase: 0.42,
          roughVariance: 0.18,
          decorate: (ctx, size) => {
            // Weathering streaks running down the panel.
            ctx.globalAlpha = 0.09;
            ctx.fillStyle = '#101014';
            for (let i = 0; i < 26; i++) {
              const x = Math.random() * size;
              ctx.fillRect(x, Math.random() * size * 0.5, 1 + Math.random() * 2, size * 0.5);
            }
            ctx.globalAlpha = 1;
          },
        }),
        1,
        1,
      ),
    ),

  cloth: (color: THREE.ColorRepresentation, key: string) =>
    memo(`cloth:${key}`, () =>
      repeat(
        surface({
          seed: 97,
          color,
          cells: 20,
          octaves: 3,
          contrast: 0.11,
          normalStrength: 10,
          roughBase: 0.95,
          roughVariance: 0.05,
        }),
        2,
        2,
      ),
    ),

  skin: (color: THREE.ColorRepresentation, key: string) =>
    memo(`skin:${key}`, () =>
      repeat(
        surface({
          seed: 131,
          color,
          cells: 14,
          octaves: 3,
          contrast: 0.05,
          normalStrength: 3,
          roughBase: 0.66,
          roughVariance: 0.08,
        }),
        1,
        1,
      ),
    ),

  glassFacade: () =>
    memo('glassFacade', () => {
      const size = SIZE;
      const { canvas, ctx } = makeCanvas(size);
      ctx.fillStyle = '#2b3440';
      ctx.fillRect(0, 0, size, size);
      const cols = 8;
      const rows = 16;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const lit = Math.random();
          const shade =
            lit > 0.82
              ? `rgba(255,226,168,${0.5 + Math.random() * 0.4})`
              : `rgba(${90 + Math.random() * 50},${115 + Math.random() * 50},${
                  140 + Math.random() * 60
                },1)`;
          ctx.fillStyle = shade;
          const w = size / cols;
          const h = size / rows;
          ctx.fillRect(x * w + 1.5, y * h + 1.5, w - 3, h - 3);
        }
      }
      const height = fbm(size, 8, 3, 149);
      return {
        map: finish(canvas, true),
        normalMap: heightToNormal(height, size, 4),
        roughnessMap: grayToTexture(height.map((v) => 0.15 + v * 0.2) as Float32Array, size),
      };
    }),

  brick: () =>
    memo('brick', () =>
      repeat(
        surface({
          seed: 181,
          color: 0x84544a,
          cells: 12,
          octaves: 4,
          contrast: 0.3,
          normalStrength: 20,
          roughBase: 0.92,
          roughVariance: 0.08,
          decorate: (ctx, size) => {
            const rows = 10;
            const h = size / rows;
            ctx.strokeStyle = 'rgba(200,196,186,0.55)';
            ctx.lineWidth = 2.5;
            for (let r = 0; r < rows; r++) {
              ctx.beginPath();
              ctx.moveTo(0, r * h);
              ctx.lineTo(size, r * h);
              ctx.stroke();
              const offset = r % 2 === 0 ? 0 : size / 8;
              for (let c = 0; c < 4; c++) {
                const x = offset + (size / 4) * c;
                ctx.beginPath();
                ctx.moveTo(x, r * h);
                ctx.lineTo(x, r * h + h);
                ctx.stroke();
              }
            }
          },
        }),
        2,
        3,
      ),
    ),

  hazardStripe: (a: string, b: string, key: string) =>
    memo(`hazard:${key}`, () => {
      const size = SIZE;
      const { canvas, ctx } = makeCanvas(size);
      ctx.fillStyle = a;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = b;
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.rotate(Math.PI / 4);
      for (let i = -size; i < size; i += size / 4) {
        ctx.fillRect(i, -size, size / 8, size * 2);
      }
      ctx.restore();
      const height = fbm(size, 16, 3, 211);
      return {
        map: finish(canvas, true),
        normalMap: heightToNormal(height, size, 12),
        roughnessMap: grayToTexture(height.map((v) => 0.6 + v * 0.25) as Float32Array, size),
      };
    }),
};

/** Sky gradient used by the backdrop dome. */
export function skyTexture(top: string, horizon: string, ground: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, top);
  grad.addColorStop(0.52, horizon);
  grad.addColorStop(0.58, ground);
  grad.addColorStop(1, ground);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Radial soft sprite used for dust, sparks and coin bursts. */
export function sparkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
