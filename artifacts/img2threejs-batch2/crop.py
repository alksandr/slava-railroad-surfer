"""Crop a normalized rectangle out of a reference PNG.

Used to cut the per-material regions that extract_pbr_evidence.py needs, so every
material's PBR evidence comes from the pixels of the part it actually describes.

Usage: python3 crop.py <src.png> <out.png> <x> <y> <w> <h>   (normalized 0..1)
"""
from __future__ import annotations

import sys
from pathlib import Path

SKILL = Path.home() / ".codex" / "skills" / "img2threejs"
sys.path.insert(0, str(SKILL / "forge" / "stage1_intake"))

from build_detail_inventory import composite_over_white, load_image, write_png_rgb  # noqa: E402


def main(argv: list[str]) -> int:
    src, out, x, y, w, h = argv[0], argv[1], *[float(v) for v in argv[2:6]]
    width, height, pixels = load_image(Path(src))
    x0, y0 = int(x * width), int(y * height)
    x1, y1 = min(width, int((x + w) * width)), min(height, int((y + h) * height))
    crop = [
        composite_over_white(pixels[row * width + col])
        for row in range(y0, y1)
        for col in range(x0, x1)
    ]
    write_png_rgb(Path(out), x1 - x0, y1 - y0, crop)
    print(f"{out} {x1 - x0}x{y1 - y0}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
