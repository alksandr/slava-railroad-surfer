"""Decode the review harness's data-URL payload into render PNGs.

Usage: python3 decode.py <asset-id> <payload.json>
"""
import base64, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

def main(asset: str, payload: str) -> int:
    data = json.loads(Path(payload).read_text())
    out = ROOT / "artifacts" / "img2threejs-batch2" / asset / "renders"
    out.mkdir(parents=True, exist_ok=True)
    for view, url in data.items():
        target = out / f"render-{view}.png"
        target.write_bytes(base64.b64decode(url.split(",", 1)[1]))
        print(f"{target.relative_to(ROOT)} {target.stat().st_size}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1], sys.argv[2]))
