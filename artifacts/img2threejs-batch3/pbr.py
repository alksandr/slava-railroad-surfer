"""Cut a crop per material and extract reference PBR evidence onto the batch-3 specs.

Same contract as the batch-2 version: crop rectangles are normalized (x, y, w, h) read off
the reference so each material's evidence comes from the pixels of the part it describes.

Usage: python3 artifacts/img2threejs-batch3/pbr.py [asset-id ...]
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKILL = Path.home() / ".codex" / "skills" / "img2threejs"
OUT = ROOT / "artifacts" / "img2threejs-batch3"
BATCH2 = ROOT / "artifacts" / "img2threejs-batch2"

CROPS: dict[str, dict[str, tuple[float, float, float, float]]] = {
    "city-car": {
        "car-paint": (0.22, 0.42, 0.15, 0.11),        # bonnet / front wing
        "car-glass": (0.36, 0.25, 0.15, 0.09),        # windscreen
        "car-chrome": (0.60, 0.235, 0.13, 0.035),     # window bead along the side glass
        "car-mesh": (0.11, 0.545, 0.14, 0.05),        # honeycomb grille
        "car-lamp": (0.30, 0.495, 0.10, 0.08),        # right headlamp lens
        "car-tyre": (0.43, 0.66, 0.08, 0.11),         # front tyre sidewall
        "car-alloy": (0.475, 0.655, 0.11, 0.10),      # alloy face
    },
    "delivery-van": {
        "van-paint": (0.62, 0.28, 0.16, 0.14),        # cargo flank
        "van-cladding": (0.09, 0.60, 0.15, 0.09),     # front bumper / valance
        "van-glass": (0.305, 0.355, 0.10, 0.065),      # windscreen, clear of the A-pillar and body edge
        "van-lamp": (0.075, 0.53, 0.10, 0.05),        # headlamp
        "van-tyre": (0.385, 0.71, 0.08, 0.10),        # front tyre
        "van-steel-wheel": (0.42, 0.72, 0.075, 0.07), # steel dish
    },
    "traffic-cone": {
        "cone-plastic": (0.42, 0.45, 0.15, 0.13),     # orange taper
        "cone-band": (0.43, 0.235, 0.15, 0.08),       # reflective sleeve
        "cone-base": (0.20, 0.79, 0.15, 0.08),        # base slab
    },
}


def run(cmd: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)


def main(argv: list[str]) -> int:
    failures: list[str] = []
    for asset in argv or list(CROPS):
        spec = OUT / asset / "sculpt-spec.json"
        crop_dir = OUT / asset / "crops"
        crop_dir.mkdir(parents=True, exist_ok=True)
        for material_id, rect in CROPS[asset].items():
            crop_path = crop_dir / f"{material_id}.png"
            run([sys.executable, str(BATCH2 / "crop.py"), f"assets/img2threejs/{asset}.png",
                 str(crop_path), *[str(v) for v in rect]])
            result = run([
                sys.executable, str(SKILL / "forge" / "stage1_intake" / "extract_pbr_evidence.py"),
                str(crop_path),
                "--out-dir", str(OUT / asset / "pbr" / material_id),
                "--material-id", material_id,
                "--spec", str(spec),
                "--in-place",
                "--target-threshold", "0.7",
            ])
            status = "ok" if result.returncode == 0 else "LOW-CONFIDENCE"
            if result.returncode != 0:
                failures.append(f"{asset}/{material_id}: {(result.stdout or result.stderr).strip()[:160]}")
            print(f"{asset:16} {material_id:18} {status}", flush=True)
    if failures:
        print("\nbelow-threshold extractions (refine-input signal, not a pass):")
        for line in failures:
            print("  " + line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
