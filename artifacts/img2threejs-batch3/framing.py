"""Measure the framing gap between a reference and its render, using the gate's own masks.

The tier-1 silhouette IoU compares two masks pixel-for-pixel, so it only measures SHAPE
when both images frame the subject the same way. If the render sits smaller in frame than
the reference, IoU is capped at roughly the area ratio no matter how good the geometry is —
the gate then reports a model failure that is really a camera failure.

`solve_camera_pose.py` emits `"solved": false` placeholders precisely because a single image
under-constrains the pose; it says the agent must close the loop by rendering and comparing
silhouettes. This script is that loop's measurement half: it reports the zoom and pan
correction that would align the render's silhouette bbox onto the reference's.

Usage: python3 artifacts/img2threejs-batch3/framing.py <asset-id> [...]
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKILL = Path.home() / ".codex" / "skills" / "img2threejs"
sys.path.insert(0, str(SKILL / "forge" / "stage4_review"))

from diagnose_render import MASK_GRID_SIZE, bbox_of, load_mask, silhouette_iou  # noqa: E402

BATCH_DIRS = [ROOT / "artifacts" / "img2threejs-batch2", ROOT / "artifacts" / "img2threejs-batch3"]


def find_render(asset: str) -> Path | None:
    for batch in BATCH_DIRS:
        candidate = batch / asset / "renders" / "render-match.png"
        if candidate.exists():
            return candidate
    return None


def report(asset: str) -> dict | None:
    reference = ROOT / "assets" / "img2threejs" / f"{asset}.png"
    render = find_render(asset)
    if not reference.exists() or render is None:
        print(f"{asset:26} MISSING reference or render-match.png")
        return None

    ref_mask, rnd_mask = load_mask(reference), load_mask(render)
    # bbox_of returns (x, y, WIDTH, HEIGHT) — not (min, min, max, max). Reading it as a
    # corner pair silently mixes an origin into every span and makes the whole comparison
    # meaningless, which is exactly how the first version of this script went wrong.
    r0, r1, ref_w, ref_h = bbox_of(ref_mask)
    d0, d1, rnd_w, rnd_h = bbox_of(rnd_mask)
    r2, r3 = r0 + ref_w - 1, r1 + ref_h - 1
    d2, d3 = d0 + rnd_w - 1, d1 + rnd_h - 1
    # Zoom on the tighter axis: growing until the looser axis matches would push the
    # other one out of frame and clip the silhouette.
    zoom = min(ref_w / rnd_w, ref_h / rnd_h)
    # Pan in NDC: bbox centres, mapped from grid space to [-1, 1].
    pan_x = ((r0 + r2) - (d0 + d2)) / MASK_GRID_SIZE
    pan_y = -((r1 + r3) - (d1 + d3)) / MASK_GRID_SIZE   # image Y grows down, NDC Y grows up

    out = {
        "asset": asset,
        "iou": silhouette_iou(ref_mask, rnd_mask),
        "refBox": [ref_w, ref_h],
        "renderBox": [rnd_w, rnd_h],
        "zoom": zoom,
        "panNdc": [pan_x, pan_y],
        "areaRatio": (rnd_w * rnd_h) / (ref_w * ref_h),
    }
    print(
        f"{asset:26} iou={out['iou']:.3f}  ref={ref_w:3d}x{ref_h:<3d} render={rnd_w:3d}x{rnd_h:<3d}"
        f"  zoom={zoom:.3f}  pan=({pan_x:+.3f},{pan_y:+.3f})  areaRatio={out['areaRatio']:.2f}"
    )
    return out


def main(argv: list[str]) -> int:
    assets = argv or [
        "jetpack", "shield-emitter", "boost-dash-canister", "upgrade-token",
        "hoverboard-refill-crate", "city-car",
    ]
    for asset in assets:
        report(asset)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
