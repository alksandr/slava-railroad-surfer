import assert from 'node:assert/strict';

/**
 * Shared harness for the procedural-asset tests.
 *
 * Three.js texture generation reaches for a DOM canvas, so every suite needs the same stub
 * before it loads any module that builds a material.
 */
export function stubCanvas() {
  const gradient = { addColorStop() {} };
  const context = new Proxy({
    createImageData: (width, height) => ({ data: new Uint8ClampedArray(width * height * 4), width, height }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    measureText: () => ({ width: 0 }),
  }, {
    get: (target, key) => target[key] ?? (() => undefined),
    set: (target, key, value) => { target[key] = value; return true; },
  });
  globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: () => context }) };
}

export function named(root, name) {
  return root.getObjectsByProperty('name', name);
}

export async function bounds(root) {
  const THREE = await import('three');
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  return {
    size: box.getSize(new THREE.Vector3()),
    min: box.min.clone(),
    max: box.max.clone(),
  };
}

export async function vec(x, y, z) {
  const THREE = await import('three');
  return new THREE.Vector3(x, y, z);
}

/**
 * Assert a named part is actually the first surface a viewer meets from `from`.
 *
 * Counting nodes only proves a part was constructed, not that anyone can see it — a panel
 * sunk inside its own body, or a single-sided emissive facing away from every camera,
 * passes an existence check and still renders as nothing.
 *
 * Fires a grid of rays across the part's silhouette and asks: of the rays that touch this
 * part at all, how many meet it FIRST? Sampling mesh vertices does not work — an extruded
 * cap is triangulated from its outline, so it has no interior vertices to aim at.
 */
export async function assertFrontmost(model, name, from, message, minExposure = 0.25) {
  const THREE = await import('three');
  model.updateMatrixWorld(true);
  // `name` may be a picker when a model has several same-named parts and only one of them
  // faces the camera — asking whether the LEFT wheel is visible from the right measures the
  // right wheel's occlusion, not a defect.
  const target = typeof name === 'function' ? name(model) : named(model, name)[0];
  const label = typeof name === 'function' ? (message ?? 'selected part') : name;
  assert.ok(target, `${label} does not exist at all`);

  const direction = from.clone().normalize();
  const radius = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere()).radius;
  const box = new THREE.Box3().setFromObject(target);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const up = Math.abs(direction.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const axisU = new THREE.Vector3().crossVectors(direction, up).normalize();
  const axisV = new THREE.Vector3().crossVectors(axisU, direction).normalize();
  const spanU = Math.abs(size.x * axisU.x) + Math.abs(size.y * axisU.y) + Math.abs(size.z * axisU.z);
  const spanV = Math.abs(size.x * axisV.x) + Math.abs(size.y * axisV.y) + Math.abs(size.z * axisV.z);

  const isTarget = (object) => {
    for (let node = object; node; node = node.parent) if (node === target) return true;
    return false;
  };

  const STEPS = 15;
  let touching = 0;
  let exposed = 0;
  for (let iu = 0; iu < STEPS; iu++) {
    for (let iv = 0; iv < STEPS; iv++) {
      const u = (iu / (STEPS - 1) - 0.5) * spanU * 0.94;
      const v = (iv / (STEPS - 1) - 0.5) * spanV * 0.94;
      const point = center.clone().addScaledVector(axisU, u).addScaledVector(axisV, v);
      const origin = point.addScaledVector(direction, radius * 3);
      const ray = new THREE.Raycaster(origin, direction.clone().negate());
      const all = ray.intersectObject(model, true);
      if (!all.some((hit) => isTarget(hit.object))) continue;
      touching++;
      if (isTarget(all[0].object)) exposed++;
    }
  }
  assert.ok(touching > 0, `${label}: no ray reached it from ${JSON.stringify(from.toArray?.() ?? from)}`);
  const exposure = exposed / touching;
  assert.ok(
    exposure >= minExposure,
    `${message ?? label} is buried: only ${(exposure * 100).toFixed(0)}% of its front surface is ` +
      `visible from ${JSON.stringify(from.toArray?.() ?? from)} (need ${(minExposure * 100).toFixed(0)}%)`,
  );
}
