# Regenerating the pruned evidence

70 MB of intermediate pixel output was pruned from this batch. Everything removed is
reproducible from the reference images plus the scripts in this directory; nothing that
records a *decision* was touched.

## What was removed

| Path | What it was | Size |
| --- | --- | --- |
| `<asset>/pbr/<material>/*.png` | albedo / roughness / height / normal / AO maps from reference-pixel extraction | 60 MB |
| `<asset>/zones/*.png` | 3x3 detail-inventory zone crops | 10 MB |
| `<asset>/crops/*.png` | per-material crops fed to the PBR extractor | 0.9 MB |

## What was kept, and why

- `sculpt-spec.json` — the spec, the `referencePbr` block (confidence, verdict, scalars,
  palettes) and the full `reviewHistory` with per-pass actions and tier-1 results. This is
  the record of what was decided and why.
- `assessment.json`, `detail-inventory.json` — the pre-spec assessment and the enumerated
  identity-defining details.
- `renders/*.png` — browser captures. These are **not** script-regenerable (they need the
  dev server plus a browser), and `reviewHistory` entries point at them as evidence.
- `comparison-*.png` — the side-by-side sheets that were actually inspected.

## Note on dangling paths

`materials[].referencePbr.maps[*].path` in each spec still points at the deleted PNGs.
Strict validation does not check that those files exist (it validates the locator is a
non-empty string), and it still passes — verified after pruning. Regenerate before relying
on those paths.

## Commands

Run from the repo root. `pbr.py` re-cuts the crops and re-runs extraction, patching the
specs in place; the crop rectangles live in `CROPS` inside that file.

```bash
python3 artifacts/img2threejs-batch2/pbr.py
```

Detail-inventory zone crops, per asset:

```bash
python3 ~/.codex/skills/img2threejs/forge/stage1_intake/build_detail_inventory.py assets/img2threejs/jetpack.png --mode grid-3x3 --out-dir artifacts/img2threejs-batch2/jetpack/zones --out artifacts/img2threejs-batch2/jetpack/detail-inventory.json
```

Renders (needs `npm run dev` on port 5180, then drive `review.html?asset=<id>` in a browser
and call `window.__capture(view, clay, shadow)` — see `decode.py` for the payload format).

Comparison sheets:

```bash
python3 ~/.codex/skills/img2threejs/forge/stage4_review/make_comparison_sheet.py --reference assets/img2threejs/jetpack.png --render artifacts/img2threejs-batch2/jetpack/renders/render-match.png --out artifacts/img2threejs-batch2/jetpack/comparison-match.png
```
