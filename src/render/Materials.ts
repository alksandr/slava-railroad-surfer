import * as THREE from 'three';
import { Textures, type SurfaceMaps } from './Textures';

/**
 * Shared material cache. Chunks are recycled constantly, so every prop pulls
 * from here rather than constructing its own material — this keeps the scene
 * at a couple of dozen unique materials no matter how much track is alive.
 */
const materials = new Map<string, THREE.Material>();

function make<T extends THREE.Material>(key: string, build: () => T): T {
  let m = materials.get(key) as T | undefined;
  if (!m) {
    m = build();
    materials.set(key, m);
  }
  return m;
}

function fromSurface(
  key: string,
  maps: SurfaceMaps,
  extra: THREE.MeshStandardMaterialParameters = {},
) {
  return make(key, () =>
    new THREE.MeshStandardMaterial({
      map: maps.map,
      normalMap: maps.normalMap,
      roughnessMap: maps.roughnessMap,
      normalScale: new THREE.Vector2(1, 1),
      ...extra,
    }),
  );
}

export const Materials = {
  asphalt: () => fromSurface('asphalt', Textures.asphalt(), { metalness: 0.02 }),
  gravel: () => fromSurface('gravel', Textures.gravel(), { metalness: 0 }),
  concrete: () => fromSurface('concrete', Textures.concrete(), { metalness: 0.02 }),
  brick: () => fromSurface('brick', Textures.brick(), { metalness: 0 }),
  rustedMetal: () => fromSurface('rusted', Textures.rustedMetal(), { metalness: 0.55 }),
  glass: () =>
    fromSurface('glass', Textures.glassFacade(), {
      metalness: 0.5,
      roughness: 0.18,
      emissive: new THREE.Color(0x1b2430),
      emissiveIntensity: 0.35,
    }),

  paintedSteel: (color: THREE.ColorRepresentation, key: string) =>
    fromSurface(`painted:${key}`, Textures.paintedSteel(color, key), {
      metalness: 0.62,
      roughness: 0.42,
    }),

  hazard: (a: string, b: string, key: string) =>
    fromSurface(`hazard:${key}`, Textures.hazardStripe(a, b, key), {
      metalness: 0.2,
      roughness: 0.65,
    }),

  cloth: (color: THREE.ColorRepresentation, key: string) =>
    fromSurface(`cloth:${key}`, Textures.cloth(color, key), {
      metalness: 0.0,
      roughness: 0.95,
    }),

  skin: (color: THREE.ColorRepresentation, key: string) =>
    fromSurface(`skinmat:${key}`, Textures.skin(color, key), {
      metalness: 0.0,
      roughness: 0.62,
    }),

  /** Flat-ish PBR material with no texture, for small props and accents. */
  solid: (
    color: THREE.ColorRepresentation,
    key: string,
    params: THREE.MeshStandardMaterialParameters = {},
  ) =>
    make(`solid:${key}`, () =>
      new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...params }),
    ),

  emissive: (color: THREE.ColorRepresentation, key: string, intensity = 2) =>
    make(`emis:${key}`, () =>
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: intensity,
        roughness: 0.4,
        metalness: 0.1,
      }),
    ),

  chrome: () =>
    make('chrome', () =>
      new THREE.MeshStandardMaterial({ color: 0xdfe6ef, metalness: 1, roughness: 0.12 }),
    ),

  gold: () =>
    make('gold', () =>
      new THREE.MeshStandardMaterial({
        color: 0xffc632,
        metalness: 0.95,
        roughness: 0.22,
        emissive: 0x7a4b00,
        emissiveIntensity: 0.55,
      }),
    ),

  glassTinted: (color: THREE.ColorRepresentation, key: string, opacity = 0.35) =>
    make(`tint:${key}`, () =>
      new THREE.MeshStandardMaterial({
        color,
        transparent: true,
        opacity,
        metalness: 0.6,
        roughness: 0.08,
        side: THREE.DoubleSide,
      }),
    ),
};

/** Reusable geometry cache — same reasoning as the material cache. */
const geometries = new Map<string, THREE.BufferGeometry>();

export function geo<T extends THREE.BufferGeometry>(key: string, build: () => T): T {
  let g = geometries.get(key) as T | undefined;
  if (!g) {
    g = build();
    geometries.set(key, g);
  }
  return g;
}

export function disposeAll() {
  for (const m of materials.values()) m.dispose();
  for (const g of geometries.values()) g.dispose();
  materials.clear();
  geometries.clear();
}
