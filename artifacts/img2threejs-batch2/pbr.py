"""Cut a crop per material and extract reference PBR evidence onto the sculpt spec.

Crop rectangles are normalized (x, y, w, h) read off the reference image so each
material's evidence comes from the pixels of the part it describes — never from an
averaged whole-frame sample.

Usage: python3 artifacts/img2threejs-batch2/pbr.py [asset-id ...]
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKILL = Path.home() / ".codex" / "skills" / "img2threejs"
OUT = ROOT / "artifacts" / "img2threejs-batch2"
HERE = Path(__file__).resolve().parent

# asset -> material id -> (x, y, w, h) normalized crop of the reference
CROPS: dict[str, dict[str, tuple[float, float, float, float]]] = {
    "jetpack": {
        "orange-tank-paint": (0.655, 0.22, 0.15, 0.11),
        "white-band-paint": (0.60, 0.365, 0.13, 0.06),
        "gunmetal-steel": (0.43, 0.09, 0.15, 0.07),
        "heat-tint-steel": (0.13, 0.72, 0.15, 0.07),
        "strap-webbing": (0.345, 0.20, 0.10, 0.20),
        "thruster-glow": (0.15, 0.775, 0.13, 0.05),
        "gauge-face": (0.775, 0.40, 0.07, 0.07),
    },
    "shield-emitter": {
        "gunmetal-plate": (0.68, 0.20, 0.12, 0.12),
        "groove-recess": (0.44, 0.63, 0.10, 0.08),
        "emitter-glow": (0.58, 0.30, 0.10, 0.08),
        "fin-edge-light": (0.37, 0.10, 0.10, 0.08),
    },
    "boost-dash-canister": {
        "polished-steel": (0.33, 0.20, 0.14, 0.07),
        "hazard-stripe": (0.30, 0.44, 0.09, 0.13),
        "brass-fitting": (0.43, 0.155, 0.14, 0.035),
        "gunmetal-dark": (0.445, 0.115, 0.09, 0.035),
        "plasma-core": (0.46, 0.40, 0.09, 0.15),
    },
    "upgrade-token": {
        "token-steel": (0.55, 0.20, 0.12, 0.08),
        "token-steel-dark": (0.21, 0.38, 0.07, 0.22),
        "amber-emblem": (0.42, 0.52, 0.12, 0.10),
        "bolt-steel": (0.655, 0.16, 0.06, 0.06),
    },
    "hoverboard-refill-crate": {
        "crate-plastic": (0.33, 0.60, 0.20, 0.16),
        "corner-metal": (0.70, 0.38, 0.09, 0.09),
        "latch-steel": (0.23, 0.44, 0.06, 0.11),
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
            run([sys.executable, str(HERE / "crop.py"), f"assets/img2threejs/{asset}.png",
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
                failures.append(f"{asset}/{material_id}: {result.stdout.strip() or result.stderr.strip()}")
            print(f"{asset:26} {material_id:20} {status}")
    if failures:
        print("\nbelow-threshold extractions (refine-input signal, not a pass):")
        for line in failures:
            print("  " + line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
