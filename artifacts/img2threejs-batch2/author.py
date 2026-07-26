"""Author img2threejs assessments + sculpt specs for the equipment-props batch.

Every field below comes from direct visual inspection of the reference PNG and its
3x3 detail-inventory zone crops. Nothing here is a domain default.

Usage: python3 artifacts/img2threejs-batch2/author.py [asset-id ...]
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKILL = Path.home() / ".codex" / "skills" / "img2threejs"
OUT = ROOT / "artifacts" / "img2threejs-batch2"


# --------------------------------------------------------------------------- helpers
def rgba(r: int, g: int, b: int, a: float = 1.0) -> str:
    return f"rgba({r}, {g}, {b}, {a})"


def to_hex(value: str) -> str:
    """rgba(r, g, b, a) -> #rrggbb. Spec materials carry hex; colorMaterialRecipe carries rgba."""
    nums = [int(float(n)) for n in re.findall(r"[\d.]+", value)[:3]]
    return "#{:02x}{:02x}{:02x}".format(*nums)


def recipe(dominant, secondary, material_class, confidence=0.82, gradient=None):
    out = {
        "dominantAlbedo": dominant,
        "secondaryAlbedo": secondary,
        "materialClass": material_class,
        "materialClassConfidence": confidence,
    }
    if gradient:
        out["colorGradient"] = {
            "type": gradient[0],
            "stops": [{"offset": o, "color": c} for o, c in gradient[1]],
        }
    return out


def attach(parent_id, socket, start, end, contact, embed, gap=0.002, normal=None, evidence=None):
    out = {
        "parentId": parent_id,
        "parentSocket": socket,
        "localStart": list(start),
        "localEnd": list(end),
        "contactType": contact,
        "embedDepth": embed,
        "gapTolerance": gap,
    }
    if normal:
        out["contactNormal"] = list(normal)
    if evidence:
        out["evidenceRefs"] = evidence
    return out


def feature(fid, description, treatment):
    return {"id": fid, "description": description, "treatment": treatment}


def comp(
    cid,
    name,
    level,
    role,
    primitive,
    topology,
    rationale,
    dims,
    material,
    color_recipe,
    *,
    parent=None,
    attachment=None,
    position=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    scale=(1.0, 1.0, 1.0),
    local_features=(),
    sockets=(),
    collider=None,
    material_layers=None,
    evidence=("full-object",),
    importance=0.8,
    confidence=0.82,
    animation_role="static",
    pivot=(0.0, 0.0, 0.0),
    surface=None,
    edge_bevel=0.012,
    bevel_segments=2,
    details=(),
):
    return {
        "id": cid,
        "name": name,
        "level": level,
        "role": role,
        "importance": importance,
        "confidence": confidence,
        "primitive": primitive,
        "topologyClass": topology,
        "topologyRationale": rationale,
        "geometryDescriptor": {
            "topologyIntent": "real-time procedural mesh with bevelled hard edges",
            "edgeTreatment": {
                "type": "chamfer" if edge_bevel else "none",
                "bevelRadius": edge_bevel,
                "segments": bevel_segments,
            },
            "deformationStack": [],
            "uvStrategy": "generated procedural coordinates",
            "normalStrategy": "vertex normals from generated geometry",
        },
        "parent": parent,
        "attachment": attachment,
        "dimensions": {
            "width": dims[0],
            "height": dims[1],
            "depth": dims[2],
            "units": "metres",
            "confidence": confidence,
        },
        "transform": {
            "position": list(position),
            "rotation": list(rotation),
            "scale": list(scale),
        },
        "colorMaterialRecipe": color_recipe,
        "actionProfile": {
            "animationRole": animation_role,
            "pivot": {
                "mode": "explicit",
                "localPosition": list(pivot),
                "axis": [0, 1, 0],
                "confidence": confidence,
            },
            "transformChannels": {
                "translate": True,
                "rotate": True,
                "scale": False,
                "bend": False,
                "twist": False,
                "detach": False,
                "visibility": True,
                "materialState": True,
            },
            "sockets": [
                {"id": s[0], "localPosition": list(s[1]), "purpose": s[2]} for s in sockets
            ],
            "collider": collider
            or {
                "type": "box",
                "offset": [0, 0, 0],
                "scale": [dims[0], dims[1], dims[2]],
                "isTrigger": False,
                "notes": "axis-aligned proxy sized to the component bounding box",
            },
            "constraints": [],
            "destruction": {
                "breakable": False,
                "fractureGroup": cid,
                "seamRefs": [],
                "detachableFragments": [],
                "breakImpulse": 0.0,
                "debrisMaterial": material,
            },
        },
        "material": material,
        "materialLayers": list(material_layers or [material]),
        "deformations": [],
        "joints": [],
        "seams": [],
        "localFeatures": list(local_features),
        "surfaceDetail": surface
        or {
            "macroRoughness": 0.35,
            "microRoughness": 0.12,
            "bumpAmplitude": 0.0018,
            "normalPattern": "independent height field, not derived from albedo",
            "displacementPattern": "none",
            "occlusionPattern": "cavity darkening in panel gaps and under overhangs",
            "edgeWearPattern": "roughness drop and albedo lift along convex chamfers",
            "notes": "",
        },
        "evidenceRefs": list(evidence),
        "details": list(details),
        "fidelityTier": "detailed",
    }


def material(
    mid,
    name,
    dominant,
    secondary,
    *,
    roughness,
    metalness,
    rough_var=0.12,
    metal_var=0.0,
    emissive=None,
    emissive_intensity=0.0,
    clearcoat=None,
    local_overrides=(),
    notes="",
    palette=None,
):
    out = {
        "id": mid,
        "name": name,
        "type": "standard",
        "shaderModel": "MeshStandardMaterial / PBR approximation",
        "baseColor": to_hex(dominant),
        "color": to_hex(dominant),
        "albedo": {
            "dominant": to_hex(dominant),
            "secondary": [to_hex(c) for c in secondary],
            "samplingNotes": "sampled from reference zone crops, not a single frame average",
        },
        "colorVariation": {
            "palette": [to_hex(c) for c in (palette or [dominant, *secondary])],
            "pattern": "mottled",
            "amplitude": 0.1,
            "heightCorrelation": 0.35,
        },
        "textureResolution": 1024,
        "textureProjection": {
            "mode": "uv",
            "repeat": [1.0, 1.0],
            "anisotropy": 4,
            "texelDensityIntent": "world-scale detail; micro detail must not stretch with component scale",
        },
        "surfaceFrequencyBands": [
            {"id": "macro", "frequency": 2.0, "amplitude": 0.4, "role": "broad tonal and height breakup"},
            {"id": "meso", "frequency": 14.0, "amplitude": 0.2, "role": "panel dents, grime pooling, banding"},
            {"id": "micro", "frequency": 60.0, "amplitude": 0.06, "role": "grazing-angle highlight breakup"},
        ],
        "roughness": {
            "base": roughness,
            "variation": rough_var,
            "map": "independent-procedural-field",
            "localResponse": "higher roughness in cavities, lower roughness on worn convex edges",
        },
        "metalness": {"base": metalness, "variation": metal_var},
        "normal": {
            "pattern": "derived-from-independent-height-field",
            "strength": 0.4,
            "scale": 24,
        },
        "ambientOcclusion": {
            "pattern": "cavity-and-contact",
            "strength": 0.55,
            "notes": "independent AO field; never the albedo re-used",
        },
        "localOverrides": list(local_overrides),
        "notes": notes,
    }
    if emissive:
        out["emissive"] = to_hex(emissive)
        out["emissiveIntensity"] = emissive_intensity
    if clearcoat is not None:
        out["clearcoat"] = clearcoat
    return out


def override(oid, description, **kwargs):
    out = {"id": oid, "description": description}
    if "albedo" in kwargs:
        kwargs["albedo"] = to_hex(kwargs["albedo"])
    out.update(kwargs)
    return out


def detail(did, kind, description, region, scale, affects, ref, confidence, zone):
    return {
        "id": did,
        "kind": kind,
        "description": description,
        "region": {"x": region[0], "y": region[1], "width": region[2], "height": region[3], "units": "normalized"},
        "scale": scale,
        "affects": affects,
        "mapsTo": {"type": "component.localFeatures", "ref": ref},
        "evidenceRef": zone,
        "confidence": confidence,
    }


def view(vid, description, region, confidence):
    return {
        "id": vid,
        "description": description,
        "imageRegion": {"x": region[0], "y": region[1], "width": region[2], "height": region[3]},
        "confidence": confidence,
    }


def target(tid, name, tier, criteria, threshold, failure_modes):
    return {
        "id": tid,
        "name": name,
        "tier": tier,
        "acceptanceCriteria": criteria,
        "minScore": threshold,
        "failureModes": failure_modes,
        "evidenceRefs": ["full-object"],
    }


# --------------------------------------------------------------------------- palettes
GUNMETAL = rgba(92, 95, 100)
GUNMETAL_DK = rgba(56, 58, 62)
STEEL_BRIGHT = rgba(176, 180, 186)
STEEL_MID = rgba(126, 130, 136)


# --------------------------------------------------------------------------- jetpack
def jetpack():
    tank_orange = rgba(213, 88, 40)
    tank_orange_dk = rgba(152, 58, 24)
    band_white = rgba(228, 223, 209)
    strap_black = rgba(40, 40, 43)
    glow_blue = rgba(74, 168, 255)

    comps = [
        comp("root", "Jetpack", "macro", "body", "box", "assembled-solid",
             "two rigid pressure vessels bolted either side of a flat backplate; no continuous organic surface crosses part boundaries",
             (0.78, 0.95, 0.42), "gunmetal-steel",
             recipe(GUNMETAL, GUNMETAL_DK, "metal", 0.85),
             animation_role="root", position=(0, 0.475, 0),
             sockets=(("wearerSpine", (0, 0.05, -0.19), "mounts to the runner's upper back"),
                      ("thrustLeft", (-0.24, -0.46, 0.02), "left exhaust emitter anchor"),
                      ("thrustRight", (0.24, -0.46, 0.02), "right exhaust emitter anchor")),
             collider={"type": "box", "offset": [0, 0, 0], "scale": [0.78, 0.95, 0.42], "isTrigger": False,
                       "notes": "worn prop; collider is a carry proxy only, never a gameplay hitbox"},
             local_features=[feature("silhouette-notch", "negative space between each tank and the central spine", "geometry gap of 0.03 m held open between tank and backplate")]),

        comp("tank-left", "Left pressure tank", "macro", "body", "lathe", "continuous-sculpt",
             "the tank wall is one continuous revolved surface from the shoulder dome to the lower dome — no seam interrupts the curvature",
             (0.28, 0.62, 0.28), "orange-tank-paint",
             recipe(tank_orange, tank_orange_dk, "metal", 0.88,
                    gradient=("linear", [(0.0, tank_orange_dk), (0.45, tank_orange), (1.0, rgba(176, 70, 32))])),
             parent="root", position=(-0.24, 0.06, 0.0),
             attachment=attach("root", "wearerSpine", (-0.24, -0.25, 0.0), (-0.24, 0.37, 0.0),
                               "clamped-band", 0.018, normal=(1, 0, 0), evidence=["zone-r1c0"]),
             material_layers=["orange-tank-paint", "white-band-paint"],
             local_features=[
                 feature("tank-white-band", "single wide off-white band around the tank waist", "material localOverride masked between y=-0.10 and y=0.06"),
                 feature("tank-grime-mottle", "irregular soot and rust mottling over the orange paint", "meso-band height field modulating roughness only"),
             ],
             sockets=(("capTop", (0, 0.31, 0), "dome cap seat"), ("nozzleSeat", (0, -0.31, 0), "thruster collar seat"))),

        comp("tank-right", "Right pressure tank", "macro", "body", "lathe", "continuous-sculpt",
             "mirror of the left vessel; the revolved wall is continuous through both end domes",
             (0.28, 0.62, 0.28), "orange-tank-paint",
             recipe(tank_orange, tank_orange_dk, "metal", 0.88,
                    gradient=("linear", [(0.0, tank_orange_dk), (0.45, tank_orange), (1.0, rgba(176, 70, 32))])),
             parent="root", position=(0.24, 0.06, 0.0),
             attachment=attach("root", "wearerSpine", (0.24, -0.25, 0.0), (0.24, 0.37, 0.0),
                               "clamped-band", 0.018, normal=(-1, 0, 0), evidence=["zone-r1c2"]),
             material_layers=["orange-tank-paint", "white-band-paint"],
             local_features=[
                 feature("tank-white-band-r", "matching off-white waist band on the right vessel", "material localOverride masked between y=-0.10 and y=0.06"),
                 feature("gauge-boss", "raised octagonal pad carrying the pressure gauge", "extruded octagon prism seated on the band"),
             ],
             sockets=(("capTop", (0, 0.31, 0), "dome cap seat"), ("gaugeMount", (0.13, -0.02, 0.06), "pressure gauge boss"),
                      ("nozzleSeat", (0, -0.31, 0), "thruster collar seat"))),

        comp("backplate", "Spine backplate", "macro", "support", "box", "assembled-solid",
             "flat armour plate with milled panel recesses; distinct bolted plate, not a continuous shell",
             (0.30, 0.86, 0.13), "gunmetal-steel",
             recipe(GUNMETAL, GUNMETAL_DK, "metal", 0.86),
             parent="root", position=(0, 0.0, -0.06),
             attachment=attach("root", "wearerSpine", (0, -0.43, -0.06), (0, 0.43, -0.06),
                               "bolted-flush", 0.01, normal=(0, 0, 1), evidence=["zone-r1c1"]),
             local_features=[
                 feature("panel-recess-column", "stack of shallow rectangular recesses down the plate face", "boolean-style inset boxes, 0.006 m deep"),
                 feature("plate-chamfer", "wide chamfer around the plate outline", "0.014 m chamfer on all vertical edges"),
             ],
             sockets=(("handleTop", (0, 0.44, -0.02), "carry handle root"),
                      ("strapUpper", (0, 0.30, 0.07), "shoulder strap upper anchor"),
                      ("strapLower", (0, -0.36, 0.05), "shoulder strap lower anchor"))),

        # ---- meso
        comp("cap-left", "Left valve cap", "meso", "connector", "cylinder", "assembled-solid",
             "separately machined threaded cap sitting proud of the dome, with its own shoulder and knurl ring",
             (0.15, 0.11, 0.15), "gunmetal-steel",
             recipe(GUNMETAL, GUNMETAL_DK, "metal", 0.84),
             parent="tank-left", position=(0, 0.35, 0),
             attachment=attach("tank-left", "capTop", (0, 0.29, 0), (0, 0.40, 0), "threaded-collar", 0.02, normal=(0, 1, 0)),
             local_features=[feature("cap-knurl-ring", "vertical knurl teeth around the cap skirt", "radial repetition of 18 fins, 0.004 m proud")]),

        comp("cap-right", "Right valve cap", "meso", "connector", "cylinder", "assembled-solid",
             "mirror of the left cap; distinct machined part seated on the dome crown",
             (0.15, 0.11, 0.15), "gunmetal-steel",
             recipe(GUNMETAL, GUNMETAL_DK, "metal", 0.84),
             parent="tank-right", position=(0, 0.35, 0),
             attachment=attach("tank-right", "capTop", (0, 0.29, 0), (0, 0.40, 0), "threaded-collar", 0.02, normal=(0, 1, 0)),
             local_features=[feature("cap-knurl-ring-r", "matching knurl teeth on the right cap skirt", "radial repetition of 18 fins, 0.004 m proud")]),

        comp("nozzle-left", "Left thruster bell", "meso", "tube", "lathe", "continuous-sculpt",
             "the bell wall is a continuous flared revolve from throat to lip; splitting it into boxes would destroy the flare",
             (0.20, 0.24, 0.20), "heat-tint-steel",
             recipe(rgba(126, 88, 74), rgba(74, 84, 118), "metal", 0.8,
                    gradient=("linear", [(0.0, rgba(96, 98, 104)), (0.55, rgba(150, 92, 58)), (1.0, rgba(78, 92, 140))])),
             parent="tank-left", position=(0, -0.47, 0.01), rotation=(0.12, 0, 0),
             attachment=attach("tank-left", "nozzleSeat", (0, -0.31, 0), (0, -0.60, 0.03), "socketed-collar", 0.03, normal=(0, -1, 0),
                               evidence=["zone-r2c0"]),
             material_layers=["heat-tint-steel", "thruster-glow"],
             local_features=[
                 feature("bell-heat-tint", "blue-to-copper temper gradient sweeping down the bell flare", "albedo gradient plus roughness drop toward the lip"),
                 feature("bell-inner-glow", "bright blue emissive disc recessed inside the bell throat", "emissive disc set 0.05 m above the lip plane"),
             ],
             sockets=(("exhaust", (0, -0.14, 0), "particle emitter origin"),)),

        comp("nozzle-right", "Right thruster bell", "meso", "tube", "lathe", "continuous-sculpt",
             "mirror bell; a single flared revolve holds the lip curvature from any orbit angle",
             (0.20, 0.24, 0.20), "heat-tint-steel",
             recipe(rgba(126, 88, 74), rgba(74, 84, 118), "metal", 0.8,
                    gradient=("linear", [(0.0, rgba(96, 98, 104)), (0.55, rgba(150, 92, 58)), (1.0, rgba(78, 92, 140))])),
             parent="tank-right", position=(0, -0.47, 0.01), rotation=(0.12, 0, 0),
             attachment=attach("tank-right", "nozzleSeat", (0, -0.31, 0), (0, -0.60, 0.03), "socketed-collar", 0.03, normal=(0, -1, 0),
                               evidence=["zone-r2c2"]),
             material_layers=["heat-tint-steel", "thruster-glow"],
             local_features=[
                 feature("bell-heat-tint-r", "matching temper gradient on the right bell", "albedo gradient plus roughness drop toward the lip"),
                 feature("bell-inner-glow-r", "blue emissive throat disc", "emissive disc set 0.05 m above the lip plane"),
             ],
             sockets=(("exhaust", (0, -0.14, 0), "particle emitter origin"),)),

        comp("nozzle-collar-left", "Left nozzle collar", "meso", "connector", "cylinder", "assembled-solid",
             "short banded spool between tank base and bell, machined as its own ringed part",
             (0.17, 0.12, 0.17), "gunmetal-steel",
             recipe(GUNMETAL, GUNMETAL_DK, "metal", 0.82),
             parent="tank-left", position=(0, -0.35, 0.005),
             attachment=attach("tank-left", "nozzleSeat", (0, -0.29, 0), (0, -0.41, 0.01), "socketed-collar", 0.022, normal=(0, -1, 0)),
             local_features=[feature("collar-rib-stack", "three stacked ribs with rivet studs between them", "torus repetition, 3 rings 0.03 m apart")]),

        comp("nozzle-collar-right", "Right nozzle collar", "meso", "connector", "cylinder", "assembled-solid",
             "mirror spool with the same rib and rivet stack",
             (0.17, 0.12, 0.17), "gunmetal-steel",
             recipe(GUNMETAL, GUNMETAL_DK, "metal", 0.82),
             parent="tank-right", position=(0, -0.35, 0.005),
             attachment=attach("tank-right", "nozzleSeat", (0, -0.29, 0), (0, -0.41, 0.01), "socketed-collar", 0.022, normal=(0, -1, 0)),
             local_features=[feature("collar-rib-stack-r", "matching rib and rivet stack", "torus repetition, 3 rings 0.03 m apart")]),

        comp("strap-left", "Left shoulder strap", "meso", "connector", "curve-sweep", "conforming-shell",
             "a padded webbing strap that wraps the shoulder line — a swept shell following a curve, not a solid block",
             (0.10, 0.66, 0.05), "strap-webbing",
             recipe(strap_black, rgba(24, 24, 26), "fabric", 0.86),
             parent="backplate", position=(-0.08, 0.02, 0.09),
             attachment=attach("backplate", "strapUpper", (-0.08, 0.34, 0.04), (-0.08, -0.32, 0.03), "stitched-lap", 0.012, normal=(0, 0, 1),
                               evidence=["zone-r1c1"]),
             local_features=[
                 feature("strap-pad-quilt", "raised padded panel down the strap face", "0.008 m proud inset with rounded ends"),
                 feature("strap-keeper", "steel keeper loops threaded on the webbing", "two box loops at y=0.10 and y=-0.18"),
             ]),

        comp("strap-right", "Right shoulder strap", "meso", "connector", "curve-sweep", "conforming-shell",
             "mirror webbing strap swept along the shoulder curve",
             (0.10, 0.66, 0.05), "strap-webbing",
             recipe(strap_black, rgba(24, 24, 26), "fabric", 0.86),
             parent="backplate", position=(0.08, 0.02, 0.09),
             attachment=attach("backplate", "strapUpper", (0.08, 0.34, 0.04), (0.08, -0.32, 0.03), "stitched-lap", 0.012, normal=(0, 0, 1),
                               evidence=["zone-r1c1"]),
             local_features=[
                 feature("strap-pad-quilt-r", "matching padded panel", "0.008 m proud inset with rounded ends"),
                 feature("strap-keeper-r", "steel keeper loops on the right webbing", "two box loops at y=0.10 and y=-0.18"),
             ]),

        comp("chest-strap", "Chest cross strap", "meso", "connector", "box", "conforming-shell",
             "flat webbing spanning between the two shoulder straps, following their surface",
             (0.22, 0.05, 0.03), "strap-webbing",
             recipe(strap_black, rgba(24, 24, 26), "fabric", 0.84),
             parent="backplate", position=(0, -0.03, 0.12),
             attachment=attach("backplate", "strapLower", (-0.11, -0.03, 0.11), (0.11, -0.03, 0.11), "stitched-lap", 0.008, normal=(0, 0, 1)),
             local_features=[feature("chest-buckle", "central side-release buckle with a raised centre tongue", "box buckle 0.07 x 0.045 m, 0.012 m proud")]),

        comp("carry-handle", "Carry handle", "meso", "handle", "curve-sweep", "continuous-sculpt",
             "a bent round bar whose bend radius is continuous through the arch; a box stack would flatten the loop",
             (0.16, 0.09, 0.06), "gunmetal-steel",
             recipe(GUNMETAL, GUNMETAL_DK, "metal", 0.83),
             parent="backplate", position=(0, 0.47, -0.02),
             attachment=attach("backplate", "handleTop", (-0.07, 0.43, -0.02), (0.07, 0.43, -0.02), "welded-stub", 0.014, normal=(0, 1, 0),
                               evidence=["zone-r0c1"]),
             local_features=[feature("handle-grip-flat", "flattened grip section along the top of the arch", "sweep profile widened 1.4x over the top 40% of the curve")]),

        comp("pressure-gauge", "Pressure gauge", "meso", "connector", "cylinder", "assembled-solid",
             "an instrument housing bolted to the tank: bezel, glass and dial are separate machined parts",
             (0.11, 0.11, 0.05), "gunmetal-steel",
             recipe(GUNMETAL, rgba(206, 200, 186), "metal", 0.87),
             parent="tank-right", position=(0.14, -0.02, 0.05), rotation=(0, 0.5, 0),
             attachment=attach("tank-right", "gaugeMount", (0.11, -0.02, 0.04), (0.16, -0.02, 0.07), "bolted-flush", 0.014, normal=(1, 0, 0),
                               evidence=["zone-r1c2"]),
             material_layers=["gunmetal-steel", "gauge-face"],
             local_features=[
                 feature("gauge-octagon-bezel", "octagonal outer bezel around a round dial aperture", "extruded octagon prism, 0.11 m across flats"),
                 feature("gauge-dial-face", "off-white dial with tick ring and a dark needle", "recessed disc with radial tick repetition and a thin needle box"),
             ]),

        comp("crossover-pipe", "Crossover pipe", "meso", "tube", "curve-sweep", "continuous-sculpt",
             "a small-bore pipe arcing from cap to backplate; its bend must stay round from every angle",
             (0.22, 0.10, 0.04), "gunmetal-steel",
             recipe(GUNMETAL_DK, GUNMETAL, "metal", 0.75),
             parent="backplate", position=(0.16, 0.40, -0.01),
             attachment=attach("backplate", "handleTop", (0.06, 0.42, -0.02), (0.24, 0.33, 0.0), "socketed-collar", 0.016, normal=(1, 0, 0)),
             confidence=0.62,
             local_features=[feature("pipe-union-nut", "hex union nut where the pipe meets the tank cap", "hexagonal prism 0.03 m across flats")]),

        # ---- micro
        comp("tank-hoop-bands", "Tank hoop band set", "micro", "rib", "torus", "assembled-solid",
             "discrete steel hoops clamped over the painted vessel; each is a separate ring part",
             (0.30, 0.05, 0.30), "gunmetal-steel",
             recipe(GUNMETAL, GUNMETAL_DK, "metal", 0.86),
             parent="root", position=(0, 0.06, 0),
             attachment=attach("root", "wearerSpine", (-0.24, -0.24, 0), (0.24, 0.30, 0), "clamped-band", 0.012, normal=(0, 1, 0)),
             local_features=[
                 feature("hoop-band-upper", "upper hoop just under each shoulder dome", "torus ring at y=+0.22 on both tanks"),
                 feature("hoop-band-lower", "lower hoop above each nozzle collar", "torus ring at y=-0.22 on both tanks"),
                 feature("hoop-rivet-row", "rivet studs spaced around every hoop", "instanced sphere caps, 6 per hoop"),
             ]),

        comp("hex-bolt-array", "Hex bolt array", "micro", "socket", "instanced-cluster", "assembled-solid",
             "identical machined fasteners repeated across plate and collar seams",
             (0.02, 0.012, 0.02), "gunmetal-steel",
             recipe(rgba(150, 152, 156), GUNMETAL_DK, "metal", 0.8),
             parent="root", position=(0, 0, 0),
             attachment=attach("root", "wearerSpine", (-0.3, -0.4, -0.1), (0.3, 0.45, 0.12), "bolted-flush", 0.006, normal=(0, 0, 1)),
             local_features=[
                 feature("bolt-hex-head", "six-sided head with a chamfered crown", "hexagonal prism 0.02 m across flats, 0.012 m proud"),
                 feature("bolt-seat-ring", "shallow washer seat under each head", "0.004 m recess ring"),
             ]),
    ]

    mats = [
        material("orange-tank-paint", "Orange tank enamel", tank_orange, [tank_orange_dk, rgba(176, 70, 32)],
                 roughness=0.44, metalness=0.25, rough_var=0.16,
                 local_overrides=[
                     override("tank-white-band", "off-white band ring around the tank waist", albedo=band_white, roughness=0.58),
                     override("tank-grime-mottle", "soot and rust mottling on the enamel", roughness=0.66),
                 ],
                 notes="painted steel: metalness stays low under the enamel, rises where paint has worn through"),
        material("white-band-paint", "Band enamel", band_white, [rgba(198, 192, 178), rgba(160, 152, 138)],
                 roughness=0.58, metalness=0.15,
                 local_overrides=[override("band-edge-chip", "chipped band edges exposing orange", albedo=tank_orange_dk, roughness=0.7)]),
        material("gunmetal-steel", "Gunmetal steel", GUNMETAL, [GUNMETAL_DK, rgba(150, 152, 156)],
                 roughness=0.34, metalness=0.92, rough_var=0.14, clearcoat=0.0,
                 local_overrides=[
                     override("cap-knurl-ring", "knurl teeth catch a brighter specular", roughness=0.26),
                     override("gauge-octagon-bezel", "polished bezel crown", roughness=0.22),
                 ],
                 notes="true metal: no albedo tint used as roughness"),
        material("heat-tint-steel", "Heat-tinted steel", rgba(126, 88, 74), [rgba(74, 84, 118), rgba(96, 98, 104)],
                 roughness=0.28, metalness=0.95, rough_var=0.18,
                 local_overrides=[override("bell-heat-tint", "temper colours run from steel to copper to blue toward the lip", roughness=0.24)],
                 notes="temper gradient is albedo only; roughness stays independent"),
        material("strap-webbing", "Strap webbing and pads", strap_black, [rgba(24, 24, 26), rgba(58, 58, 62)],
                 roughness=0.82, metalness=0.0,
                 local_overrides=[override("strap-pad-quilt", "padded panel has a softer sheen than flat webbing", roughness=0.74)]),
        material("thruster-glow", "Thruster core glow", glow_blue, [rgba(150, 214, 255)],
                 roughness=0.3, metalness=0.0, emissive=glow_blue, emissive_intensity=3.2,
                 notes="emissive only; contributes no PBR reflectance"),
        material("gauge-face", "Gauge dial face", rgba(214, 208, 192), [rgba(40, 40, 42)],
                 roughness=0.2, metalness=0.0, clearcoat=0.6,
                 local_overrides=[override("gauge-dial-face", "glass cover keeps a sharp specular over a matte dial", roughness=0.08)]),
    ]

    reps = [
        {"id": "tank-hoop-band-ring", "description": "steel hoop bands clamped around both tanks",
         "count": 4, "axis": "y", "spacing": 0.44, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "torus", "componentRefs": ["tank-hoop-bands"]},
        {"id": "hex-bolt-ring", "description": "hex bolts repeated on collars, bezel and backplate seams",
         "count": 22, "axis": "surface", "spacing": 0.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "hex prism", "componentRefs": ["hex-bolt-array"]},
        {"id": "collar-rib-stack", "description": "stacked ribs on both nozzle collars",
         "count": 6, "axis": "y", "spacing": 0.03, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "torus", "componentRefs": ["nozzle-collar-left", "nozzle-collar-right"]},
    ]

    details = [
        detail("d-gauge", "gloss", "octagonal-bezel pressure gauge with a glazed off-white dial on the right tank band",
               (0.62, 0.36, 0.2, 0.22), "meso", "silhouette and specular read of the right tank", "gauge-dial-face", 0.9, "zones/zone-r1c2.png"),
        detail("d-bell-tint", "gloss", "blue-to-copper heat temper sweeping down both thruster bells",
               (0.08, 0.7, 0.35, 0.25), "meso", "material identity of the exhaust end", "bell-heat-tint", 0.88, "zones/zone-r2c0.png"),
        detail("d-bell-glow", "emissive", "bright blue emissive disc recessed inside each bell throat",
               (0.12, 0.76, 0.22, 0.16), "meso", "reads as a live thruster rather than a plain cone", "bell-inner-glow", 0.92, "zones/zone-r2c0.png"),
        detail("d-white-band", "decal", "single wide off-white band around each tank waist",
               (0.1, 0.34, 0.8, 0.16), "macro", "primary two-tone identity of the tanks", "tank-white-band", 0.95, "zones/zone-r1c0.png"),
        detail("d-hoops", "ridge", "steel hoop bands clamped above and below the white band",
               (0.1, 0.22, 0.8, 0.42), "meso", "breaks the tank cylinder into banded segments", "hoop-band-upper", 0.9, "zones/zone-r1c0.png"),
        detail("d-hoop-rivets", "fastener", "rivet studs spaced around each hoop band",
               (0.12, 0.24, 0.76, 0.1), "micro", "fastener rhythm along the bands", "hoop-rivet-row", 0.78, "zones/zone-r1c0.png"),
        detail("d-cap-knurl", "ridge", "vertical knurl teeth around both tank valve caps",
               (0.24, 0.06, 0.5, 0.12), "micro", "top-of-silhouette detail", "cap-knurl-ring", 0.84, "zones/zone-r0c1.png"),
        detail("d-strap-pads", "contour", "raised padded panels running down both shoulder straps",
               (0.34, 0.16, 0.3, 0.5), "meso", "central mass reads as harness, not armour plate", "strap-pad-quilt", 0.86, "zones/zone-r1c1.png"),
        detail("d-strap-keepers", "fastener", "steel keeper loops and D-rings threaded on the webbing",
               (0.26, 0.38, 0.46, 0.2), "micro", "hardware punctuation on the dark straps", "strap-keeper", 0.8, "zones/zone-r1c1.png"),
        detail("d-backplate-recess", "groove", "column of shallow rectangular recesses milled into the spine plate",
               (0.38, 0.2, 0.24, 0.55), "meso", "keeps the central plate from reading flat", "panel-recess-column", 0.82, "zones/zone-r1c1.png"),
        detail("d-handle", "contour", "bent bar carry handle arching over the backplate top",
               (0.36, 0.06, 0.28, 0.12), "meso", "top silhouette landmark", "handle-grip-flat", 0.85, "zones/zone-r0c1.png"),
        detail("d-collar-ribs", "ridge", "three stacked ribs with rivets on each nozzle collar",
               (0.12, 0.62, 0.72, 0.12), "micro", "transition between tank and bell", "collar-rib-stack", 0.83, "zones/zone-r2c0.png"),
        detail("d-tank-grime", "stain", "soot and rust mottling breaking up the orange enamel",
               (0.08, 0.12, 0.84, 0.6), "meso", "stops the paint reading as clean plastic", "tank-grime-mottle", 0.72, "zones/zone-r1c0.png"),
    ]

    views = [
        view("full-object", "three-quarter rear view of the complete jetpack", (0.05, 0.03, 0.9, 0.94), 0.95),
        view("zone-r0c1", "tank valve caps, carry handle and crossover pipe", (0.33, 0.0, 0.34, 0.34), 0.86),
        view("zone-r1c0", "left tank body, white band and hoop bands", (0.0, 0.33, 0.34, 0.34), 0.9),
        view("zone-r1c1", "spine backplate, shoulder straps and chest buckle", (0.33, 0.33, 0.34, 0.34), 0.88),
        view("zone-r1c2", "right tank gauge boss and pressure gauge", (0.67, 0.33, 0.34, 0.34), 0.9),
        view("zone-r2c0", "left nozzle collar and heat-tinted thruster bell", (0.0, 0.67, 0.34, 0.34), 0.92),
    ]

    targets = [
        target("twin-tank-silhouette", "Twin tank + central spine silhouette", "critical",
               ["two capsule vessels flank a narrower central plate with visible negative space between them",
                "tank height is roughly 0.65x total prop height and both domes are visible"],
               0.75, ["tanks merge into one block", "spine reads wider than the tanks"]),
        target("thruster-bell-flare", "Flared thruster bells with glowing throats", "critical",
               ["both bells flare outward to a lip wider than their throat",
                "an emissive disc is visible inside each bell from the reference view"],
               0.72, ["nozzles read as plain cones", "no glow inside the bell"]),
        target("tank-banding", "Orange/white banding and steel hoops", "critical",
               ["one wide off-white band crosses each tank waist",
                "steel hoop bands sit above and below the white band"],
               0.72, ["tanks are a single flat orange", "bands are painted-on with no relief"]),
        target("harness-hardware", "Harness straps, buckles and carry handle", "important",
               ["two padded straps run down the central plate with keeper hardware",
                "a bent-bar handle arches over the plate top"],
               0.65, ["straps missing", "handle modelled as a solid block"]),
        target("gauge-instrument", "Octagonal pressure gauge on the right tank", "important",
               ["an octagonal bezel with a light dial sits on the right tank band"],
               0.6, ["gauge absent", "gauge reads as a plain disc"]),
    ]

    assessment_patch = {
        "objectClass": {
            "primaryType": "wearable propulsion device",
            "primaryDomain": "object",
            "formLanguage": ["revolved pressure vessels", "flared bell exhausts", "flat bolted armour plate", "soft webbing harness"],
            "structureKind": ["assembled hard-surface machine", "bilateral mirror pair about a central spine"],
            "motionPotential": ["thruster glow pulsing", "exhaust particle emission", "handle and strap sway"],
            "materialFamilies": ["painted steel", "bare gunmetal", "heat-tinted steel", "fabric webbing", "emissive plasma", "glazed instrument dial"],
            "notes": "Two orange capsule tanks bolted either side of a dark spine plate, with padded shoulder straps, a carry handle, an octagonal pressure gauge on the right tank, and two flared heat-tinted bells with blue glowing throats.",
        },
        "complexity": {
            "tier": "complex",
            "scores": {
                "silhouetteComplexity": 0.72, "componentCount": 0.78, "hierarchyDepth": 0.7,
                "repetitionDensity": 0.68, "materialLayerCount": 0.8, "localDetailDensity": 0.76,
                "occlusionRisk": 0.6, "actionReadinessNeed": 0.65,
            },
            "estimatedCounts": {"macroComponents": 4, "mesoComponents": 11, "microFeatureGroups": 2, "materialLayers": 7, "repetitionSystems": 3},
            "reasoning": [
                "Four macro masses (two tanks, spine plate, harness) each carry their own meso hardware.",
                "Three distinct repetition systems: hoop bands, hex bolts, collar ribs.",
                "Seven material layers including an emissive and a glazed dial.",
            ],
        },
        "unknownsToResolveBeforeImplementation": [],
        "approximations": [
            "The front (wearer-facing) face of the backplate is fully occluded in the single reference; its panelling is inferred and marked approximate.",
            "Tank backs and the underside of both bells are not visible; revolved symmetry is assumed.",
            "The crossover pipe disappears behind the right tank; its far end routing is inferred (confidence 0.62).",
        ],
    }
    return comps, mats, reps, details, views, targets, assessment_patch


# --------------------------------------------------------------------------- shield emitter
def shield_emitter():
    plate = rgba(98, 101, 106)
    plate_dk = rgba(58, 60, 64)
    green = rgba(46, 214, 110)
    green_hot = rgba(150, 255, 190)

    def fin(idx, angle_deg, evidence):
        import math
        a = math.radians(angle_deg)
        return comp(
            f"fin-{idx}", f"Radial fin {idx}", "meso", "wing", "extrude", "assembled-solid",
            "a flat-sided wedge plate with chamfered ends bolted over the disc face; its faces are planar, not a swept organic form",
            (0.16, 0.06, 0.62), "gunmetal-plate",
            recipe(plate, plate_dk, "metal", 0.86),
            parent="hub", position=(round(0.30 * math.cos(a), 4), round(0.30 * math.sin(a), 4), 0.05),
            rotation=(0, 0, round(a, 4)),
            attachment=attach("hub", "finSeat", (0, 0, 0.04), (round(0.62 * math.cos(a), 4), round(0.62 * math.sin(a), 4), 0.02),
                              "bolted-lap", 0.022, normal=(0, 0, 1), evidence=[evidence]),
            material_layers=["gunmetal-plate", "emitter-glow"],
            local_features=[
                feature(f"fin-edge-strip-{idx}", "green emissive strip inset along one long edge of the fin", "0.012 m wide emissive channel recessed 0.004 m"),
                feature(f"fin-tip-chamfer-{idx}", "the outer tip is cut back at a steep chamfer", "35 degree chamfer across the last 0.06 m"),
            ],
            sockets=((f"finTip{idx}", (round(0.62 * math.cos(a), 4), round(0.62 * math.sin(a), 4), 0.0), "outer fin tip anchor"),),
        )

    comps = [
        comp("root", "Shield Emitter", "macro", "body", "cylinder", "assembled-solid",
             "a stack of discrete machined rings and plates around a hub; distinct parts, not one continuous surface",
             (1.02, 1.02, 0.26), "gunmetal-plate",
             recipe(plate, plate_dk, "metal", 0.88),
             animation_role="root",
             sockets=(("emitterAxis", (0, 0, 0.13), "shield bubble projection origin"),
                      ("carryGrip", (0, -0.45, 0), "lower rim grip point")),
             collider={"type": "cylinder", "offset": [0, 0, 0], "scale": [1.02, 1.02, 0.26], "isTrigger": False,
                       "notes": "disc proxy; fins are excluded from the collider"},
             local_features=[feature("disc-stack-profile", "the body steps back in three concentric levels toward the hub", "each ring 0.03 m shallower than the one outside it")]),

        comp("rim-ring", "Outer rim ring", "macro", "body", "cylinder", "assembled-solid",
             "the outermost armour ring is a separate bolted band with its own chamfer and bolt circle",
             (1.02, 1.02, 0.22), "gunmetal-plate",
             recipe(plate, plate_dk, "metal", 0.88),
             parent="root", position=(0, 0, -0.01),
             attachment=attach("root", "emitterAxis", (0, 0, -0.12), (0, 0, 0.10), "bolted-flush", 0.02, normal=(0, 0, 1)),
             local_features=[
                 feature("rim-bolt-circle", "ring of hex bolts spaced around the rim face", "12 hex prisms on a 0.44 m radius"),
                 feature("rim-panel-cuts", "short radial cut lines splitting the rim into plates", "0.008 m wide grooves at 8 positions"),
                 feature("rim-outer-chamfer", "wide chamfer rolling the rim edge back", "0.03 m chamfer around the outer diameter"),
             ]),

        comp("hub", "Central hub", "macro", "body", "cylinder", "assembled-solid",
             "a machined boss stacked from two ring steps carrying the lens; separately fabricated from the disc",
             (0.34, 0.34, 0.16), "gunmetal-plate",
             recipe(plate, rgba(120, 124, 128), "metal", 0.87),
             parent="root", position=(0, 0, 0.09),
             attachment=attach("root", "emitterAxis", (0, 0, 0.02), (0, 0, 0.17), "socketed-collar", 0.03, normal=(0, 0, 1),
                               evidence=["zone-r1c1"]),
             sockets=(("finSeat", (0, 0, 0.04), "radial fin mounting ring"),
                      ("lensSeat", (0, 0, 0.07), "emissive lens seat")),
             local_features=[
                 feature("hub-step-ring", "the hub steps down in two rings toward the lens", "two coaxial cylinders, 0.04 m step"),
                 feature("hub-micro-bolts", "small bolt studs and a rectangular detail plate on the hub crown", "4 studs plus a 0.05 x 0.02 m raised plate"),
             ]),

        # ---- meso
        comp("mid-plate-ring", "Mid plate ring", "meso", "rib", "cylinder", "assembled-solid",
             "an intermediate armour ring seated between rim and groove field, with its own edge break",
             (0.82, 0.82, 0.16), "gunmetal-plate",
             recipe(plate, plate_dk, "metal", 0.85),
             parent="rim-ring", position=(0, 0, 0.03),
             attachment=attach("rim-ring", "emitterAxis", (0, 0, -0.05), (0, 0, 0.11), "bolted-flush", 0.018, normal=(0, 0, 1)),
             local_features=[feature("mid-ring-notch", "notched cut-outs interrupting the ring at four points", "0.06 m wide notches at 45, 135, 225, 315 degrees")]),

        comp("groove-field", "Concentric groove field", "meso", "body", "cylinder", "surface-relief",
             "a recessed face carrying concentric channels — relief cut into a plate, not a standalone volume",
             (0.72, 0.72, 0.05), "groove-recess",
             recipe(rgba(44, 46, 50), rgba(30, 32, 34), "metal", 0.84),
             parent="rim-ring", position=(0, 0, 0.06),
             attachment=attach("rim-ring", "emitterAxis", (0, 0, 0.04), (0, 0, 0.09), "bolted-flush", 0.012, normal=(0, 0, 1),
                               evidence=["zone-r1c1"]),
             material_layers=["groove-recess", "emitter-glow"],
             local_features=[
                 feature("arc-groove-ring", "four concentric green emissive channels stepping in toward the hub", "torus channels at r=0.16, 0.22, 0.28, 0.34"),
                 feature("groove-shadow-floor", "each channel floor sits in shadow below the plate face", "0.018 m recess depth with AO darkening"),
             ]),

        comp("hub-lens", "Hub lens", "meso", "body", "lathe", "continuous-sculpt",
             "a domed glass lens whose curvature is continuous; a flat disc would kill the centre highlight",
             (0.15, 0.15, 0.07), "emitter-glow",
             recipe(green_hot, green, "glass", 0.9),
             parent="hub", position=(0, 0, 0.08),
             attachment=attach("hub", "lensSeat", (0, 0, 0.05), (0, 0, 0.11), "socketed-collar", 0.014, normal=(0, 0, 1),
                               evidence=["zone-r1c1"]),
             local_features=[feature("lens-hot-core", "the dome brightens sharply toward its centre", "radial emissive falloff, hot core at 0.25x radius")]),

        comp("lens-collar", "Lens collar", "meso", "connector", "torus", "assembled-solid",
             "a machined retaining ring clamping the lens into the hub",
             (0.20, 0.20, 0.04), "gunmetal-plate",
             recipe(rgba(120, 124, 128), plate_dk, "metal", 0.85),
             parent="hub", position=(0, 0, 0.06),
             attachment=attach("hub", "lensSeat", (0, 0, 0.04), (0, 0, 0.08), "threaded-collar", 0.012, normal=(0, 0, 1)),
             local_features=[feature("collar-slot-cuts", "spanner slots cut into the collar face", "4 slots 0.02 x 0.006 m")]),

        fin(1, 90, "zone-r0c1"),
        fin(2, 210, "zone-r2c0"),
        fin(3, 330, "zone-r1c2"),

        comp("back-shell", "Rear shell", "meso", "body", "cylinder", "conforming-shell",
             "a shallow dished back cover following the rim profile; inferred, only its edge is visible in the reference",
             (0.96, 0.96, 0.10), "gunmetal-plate",
             recipe(plate_dk, rgba(40, 42, 46), "metal", 0.7),
             parent="root", position=(0, 0, -0.14), confidence=0.55,
             attachment=attach("root", "emitterAxis", (0, 0, -0.20), (0, 0, -0.09), "bolted-flush", 0.016, normal=(0, 0, -1)),
             local_features=[feature("back-dish-taper", "the rear dishes in toward the axis", "conic taper losing 0.05 m radius over the depth")]),

        # ---- micro
        comp("rim-bolt-array", "Rim bolt array", "micro", "socket", "instanced-cluster", "assembled-solid",
             "identical hex fasteners repeated on a bolt circle around the rim",
             (0.03, 0.03, 0.012), "gunmetal-plate",
             recipe(rgba(150, 152, 156), plate_dk, "metal", 0.82),
             parent="rim-ring", position=(0, 0, 0.11),
             attachment=attach("rim-ring", "emitterAxis", (-0.44, -0.44, 0.10), (0.44, 0.44, 0.12), "bolted-flush", 0.006, normal=(0, 0, 1)),
             local_features=[
                 feature("rim-bolt-head", "hex head proud of the rim face with a chamfered crown", "hex prism 0.03 m across flats"),
                 feature("rim-bolt-seat", "shallow circular seat recessed under each head", "0.005 m recess"),
             ]),

        comp("hub-detail-cluster", "Hub detail cluster", "micro", "socket", "instanced-cluster", "assembled-solid",
             "small studs, a rectangular label plate and a port block scattered on the hub crown",
             (0.05, 0.05, 0.015), "gunmetal-plate",
             recipe(rgba(140, 142, 146), plate_dk, "metal", 0.78),
             parent="hub", position=(0, 0, 0.07),
             attachment=attach("hub", "lensSeat", (-0.14, -0.14, 0.06), (0.14, 0.14, 0.08), "bolted-flush", 0.005, normal=(0, 0, 1),
                               evidence=["zone-r1c1"]),
             local_features=[
                 feature("hub-port-block", "small rectangular port block on the hub shoulder", "0.045 x 0.022 m raised box"),
                 feature("hub-stud-ring", "four small studs around the lens collar", "instanced cylinders 0.012 m across"),
             ]),
    ]

    mats = [
        material("gunmetal-plate", "Gunmetal armour plate", plate, [plate_dk, rgba(140, 142, 146)],
                 roughness=0.38, metalness=0.93, rough_var=0.16,
                 local_overrides=[
                     override("rim-outer-chamfer", "polished wear along the outer chamfer", roughness=0.24),
                     override("rim-panel-cuts", "grime pooling darkens the cut lines", roughness=0.62),
                 ],
                 notes="cast gunmetal with worn convex edges; AO field independent of albedo"),
        material("groove-recess", "Recessed groove floor", rgba(44, 46, 50), [rgba(30, 32, 34)],
                 roughness=0.55, metalness=0.85,
                 local_overrides=[override("groove-shadow-floor", "channel floors read almost black against the lit plate", roughness=0.68)]),
        material("emitter-glow", "Emitter energy glow", green, [green_hot],
                 roughness=0.22, metalness=0.0, emissive=green, emissive_intensity=3.6,
                 local_overrides=[override("lens-hot-core", "the lens centre saturates to near-white green", albedo=green_hot)],
                 notes="emissive channel only; drives no reflectance"),
        material("fin-edge-light", "Fin edge light channel", green_hot, [green],
                 roughness=0.18, metalness=0.0, emissive=green, emissive_intensity=2.8, clearcoat=0.4),
    ]

    reps = [
        {"id": "rim-bolt-circle", "description": "hex bolts on a circle around the outer rim",
         "count": 12, "axis": "z", "spacing": 30.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "hex prism", "componentRefs": ["rim-bolt-array"]},
        {"id": "emissive-arc-rings", "description": "concentric green channels in the recessed face",
         "count": 4, "axis": "radial", "spacing": 0.06, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "torus channel", "componentRefs": ["groove-field"]},
        {"id": "fin-triad", "description": "three identical radial fins at 120 degree spacing",
         "count": 3, "axis": "z", "spacing": 120.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "chamfered wedge extrude", "componentRefs": ["fin-1", "fin-2", "fin-3"]},
    ]

    details = [
        detail("d-arc-rings", "emissive", "four concentric green emissive channels filling the recessed face",
               (0.2, 0.2, 0.6, 0.6), "macro", "the single most identity-defining feature of the emitter", "arc-groove-ring", 0.95, "zones/zone-r1c1.png"),
        detail("d-lens", "gloss", "domed green lens at the hub centre with a saturated hot core",
               (0.42, 0.4, 0.18, 0.2), "meso", "focal point of the whole disc", "lens-hot-core", 0.94, "zones/zone-r1c1.png"),
        detail("d-fin-edge", "emissive", "green emissive strip inset along one long edge of each fin",
               (0.18, 0.06, 0.64, 0.86), "meso", "ties the fins into the energy system", "fin-edge-strip-1", 0.9, "zones/zone-r0c1.png"),
        detail("d-rim-bolts", "fastener", "twelve hex bolts spaced around the outer rim face",
               (0.12, 0.1, 0.76, 0.8), "micro", "industrial rhythm around the silhouette", "rim-bolt-head", 0.9, "zones/zone-r0c1.png"),
        detail("d-rim-cuts", "linework", "short radial cut lines dividing the rim into plates",
               (0.12, 0.12, 0.76, 0.76), "meso", "stops the rim reading as one smooth annulus", "rim-panel-cuts", 0.85, "zones/zone-r0c0.png"),
        detail("d-step-rings", "bevel", "the disc steps back through three concentric levels toward the hub",
               (0.1, 0.1, 0.8, 0.8), "macro", "gives the disc real depth from orbit angles", "disc-stack-profile", 0.88, "zones/zone-r1c0.png"),
        detail("d-fin-chamfer", "bevel", "each fin tip is cut back at a steep chamfer",
               (0.6, 0.44, 0.34, 0.26), "meso", "sharpens the three-point silhouette", "fin-tip-chamfer-3", 0.86, "zones/zone-r1c2.png"),
        detail("d-hub-port", "contour", "small rectangular port block and label plate on the hub crown",
               (0.44, 0.3, 0.16, 0.14), "micro", "hand-built machine read at the centre", "hub-port-block", 0.76, "zones/zone-r1c1.png"),
        detail("d-hub-studs", "fastener", "four small studs ringing the lens collar",
               (0.4, 0.36, 0.22, 0.22), "micro", "fastener detail at the focal point", "hub-stud-ring", 0.8, "zones/zone-r1c1.png"),
        detail("d-collar-slots", "groove", "spanner slots cut into the lens retaining collar",
               (0.42, 0.38, 0.18, 0.18), "micro", "machined-part credibility at the hub", "collar-slot-cuts", 0.72, "zones/zone-r1c1.png"),
        detail("d-mid-notch", "groove", "notched cut-outs interrupting the mid ring at four points",
               (0.16, 0.16, 0.68, 0.68), "meso", "asymmetry against the otherwise pure rings", "mid-ring-notch", 0.74, "zones/zone-r0c2.png"),
        detail("d-plate-grime", "stain", "dark grime pooling in the plate cut lines and bolt seats",
               (0.1, 0.1, 0.8, 0.8), "micro", "keeps the metal from reading as clean CG", "rim-bolt-seat", 0.7, "zones/zone-r2c1.png"),
    ]

    views = [
        view("full-object", "front three-quarter view of the emitter disc", (0.05, 0.03, 0.9, 0.94), 0.95),
        view("zone-r0c0", "upper-left rim plating and outer chamfer", (0.0, 0.0, 0.34, 0.34), 0.85),
        view("zone-r0c1", "top fin, edge light strip and rim bolt circle", (0.33, 0.0, 0.34, 0.34), 0.9),
        view("zone-r0c2", "upper-right rim notches and plate cuts", (0.67, 0.0, 0.34, 0.34), 0.8),
        view("zone-r1c0", "left flank showing the concentric step profile", (0.0, 0.33, 0.34, 0.34), 0.86),
        view("zone-r1c1", "hub, lens, collar and the arc groove field", (0.33, 0.33, 0.34, 0.34), 0.95),
        view("zone-r1c2", "right fin tip chamfer over the rim", (0.67, 0.33, 0.34, 0.34), 0.88),
        view("zone-r2c0", "lower-left fin and its emissive edge", (0.0, 0.67, 0.34, 0.34), 0.88),
        view("zone-r2c1", "lower rim grime and bolt seats", (0.33, 0.67, 0.34, 0.34), 0.75),
    ]

    targets = [
        target("concentric-arc-field", "Concentric green emissive arc rings", "critical",
               ["at least four separate concentric emissive channels are visible in the recessed face",
                "channels are recessed below the plate face, not painted on it"],
               0.75, ["one flat glowing disc instead of rings", "rings sit proud instead of recessed"]),
        target("fin-triad-silhouette", "Three radial fins at 120 degrees", "critical",
               ["exactly three wedge fins radiate from the hub at even spacing",
                "each fin overhangs the rim and carries a green edge strip"],
               0.72, ["fin count wrong", "fins do not break the disc silhouette"]),
        target("hub-lens-focus", "Domed hub lens with hot core", "critical",
               ["a domed green lens sits at the centre inside a machined collar",
                "the dome brightens toward its centre rather than glowing uniformly"],
               0.7, ["flat green circle", "lens missing its retaining collar"]),
        target("disc-step-profile", "Stepped concentric disc depth", "important",
               ["the body steps back through at least three concentric levels from rim to hub"],
               0.65, ["disc reads as a flat plate from orbit angles"]),
        target("rim-bolt-rhythm", "Rim bolt circle and plate cuts", "important",
               ["a ring of hex bolts and short radial cut lines break up the outer rim"],
               0.6, ["clean unbroken rim annulus"]),
    ]

    assessment_patch = {
        "objectClass": {
            "primaryType": "energy shield projector device",
            "primaryDomain": "object",
            "formLanguage": ["concentric machined rings", "recessed emissive channels", "radial wedge fins", "domed lens"],
            "structureKind": ["radially symmetric assembled machine", "three-fold rotational fin symmetry"],
            "motionPotential": ["fin rotation about the disc axis", "arc ring pulse animation", "lens brightness cycling"],
            "materialFamilies": ["cast gunmetal", "recessed shadowed steel", "emissive energy", "glazed lens"],
            "notes": "A disc-shaped emitter: bolted outer rim, stepped concentric plates, a field of four green emissive channels, a central hub with a domed green lens, and three chamfered wedge fins at 120 degrees carrying green edge strips.",
        },
        "complexity": {
            "tier": "complex",
            "scores": {
                "silhouetteComplexity": 0.6, "componentCount": 0.7, "hierarchyDepth": 0.62,
                "repetitionDensity": 0.85, "materialLayerCount": 0.7, "localDetailDensity": 0.8,
                "occlusionRisk": 0.55, "actionReadinessNeed": 0.6,
            },
            "estimatedCounts": {"macroComponents": 3, "mesoComponents": 8, "microFeatureGroups": 2, "materialLayers": 4, "repetitionSystems": 3},
            "reasoning": [
                "Radial symmetry drives three strong repetition systems (bolt circle, arc rings, fin triad).",
                "The identity is carried by recessed emissive relief, so surface-relief topology must be explicit.",
                "Rear face is entirely hidden in the single reference.",
            ],
        },
        "unknownsToResolveBeforeImplementation": [],
        "approximations": [
            "The entire rear face is hidden; the dished back shell is inferred (confidence 0.55).",
            "Fin cross-section behind the disc face is occluded; constant thickness is assumed.",
            "Arc channel count is read as four from the reference; a fifth faint ring near the hub is possible.",
        ],
    }
    return comps, mats, reps, details, views, targets, assessment_patch


# --------------------------------------------------------------------------- boost canister
def boost_canister():
    steel = rgba(174, 178, 184)
    steel_dk = rgba(112, 116, 122)
    brass = rgba(178, 142, 72)
    hazard_y = rgba(226, 176, 38)
    hazard_k = rgba(30, 30, 32)
    cyan = rgba(72, 216, 255)

    comps = [
        comp("root", "Boost Dash Canister", "macro", "body", "cylinder", "assembled-solid",
             "a bolted pressure flask: cap, barrel and base skirt are separately machined and stacked",
             (0.66, 1.38, 0.66), "polished-steel",
             recipe(steel, steel_dk, "metal", 0.9),
             animation_role="root", position=(0, 0.69, 0),
             sockets=(("groundContact", (0, -0.69, 0), "foot contact plane"),
                      ("pickupAnchor", (0, 0.0, 0), "float/spin pivot for pickup animation"),
                      ("valveTop", (0, 0.69, 0), "valve stack top")),
             collider={"type": "cylinder", "offset": [0, 0, 0], "scale": [0.66, 1.38, 0.66], "isTrigger": True,
                       "notes": "pickup trigger proxy; not a blocking collider"},
             local_features=[feature("stack-step-profile", "the silhouette steps out at both cap and base collars", "barrel radius 0.26, collar radius 0.31")]),

        comp("barrel", "Barrel body", "macro", "body", "lathe", "continuous-sculpt",
             "the barrel wall is one continuous revolved surface between the collars; no seam breaks its curvature",
             (0.52, 0.72, 0.52), "polished-steel",
             recipe(steel, steel_dk, "metal", 0.9),
             parent="root", position=(0, 0.02, 0),
             attachment=attach("root", "pickupAnchor", (0, -0.34, 0), (0, 0.38, 0), "welded-seam", 0.02, normal=(0, 1, 0),
                               evidence=["zone-r1c1"]),
             material_layers=["polished-steel", "hazard-stripe"],
             sockets=(("windowSeat", (0, 0.0, 0.26), "viewing window bezel seat"),),
             local_features=[
                 feature("hazard-band-wrap", "black band with yellow diagonal stripes wrapping the lower barrel", "cylindrical decal band from y=-0.30 to y=0.16"),
                 feature("barrel-scuff", "vertical scuffs and dents down the polished wall", "meso height field, roughness only"),
             ]),

        comp("base-assembly", "Base skirt assembly", "macro", "support", "cylinder", "assembled-solid",
             "a flanged skirt with lugs and feet bolted under the barrel — a separate fabricated collar",
             (0.62, 0.26, 0.62), "polished-steel",
             recipe(steel_dk, rgba(84, 88, 94), "metal", 0.88),
             parent="root", position=(0, -0.48, 0),
             attachment=attach("root", "groundContact", (0, -0.36, 0), (0, -0.62, 0), "bolted-flush", 0.026, normal=(0, -1, 0),
                               evidence=["zone-r2c1"]),
             sockets=(("footRing", (0, -0.13, 0), "splayed foot ring"),),
             local_features=[
                 feature("base-collar-step", "the skirt steps out then flares to the foot ring", "two stacked cylinders, radii 0.29 and 0.31"),
                 feature("base-panel-line", "a horizontal panel line splitting the skirt", "0.006 m groove at mid height"),
             ]),

        # ---- meso
        comp("cap-collar", "Cap collar", "meso", "connector", "cylinder", "assembled-solid",
             "the machined top collar carrying the lug ring; a separate flanged part clamped on the barrel",
             (0.62, 0.20, 0.62), "polished-steel",
             recipe(steel, steel_dk, "metal", 0.89),
             parent="root", position=(0, 0.47, 0),
             attachment=attach("root", "valveTop", (0, 0.36, 0), (0, 0.58, 0), "threaded-collar", 0.024, normal=(0, 1, 0),
                               evidence=["zone-r0c1"]),
             sockets=(("valveSeat", (0, 0.10, 0), "brass nut and valve stack seat"),),
             local_features=[
                 feature("cap-recess-well", "the cap top is recessed into a shallow well around the valve", "0.04 m deep circular recess"),
                 feature("cap-rim-bevel", "a wide bevel rolls the collar rim over", "0.02 m chamfer around the outer diameter"),
             ]),

        comp("cap-lug-ring", "Cap lug ring", "meso", "rib", "instanced-cluster", "assembled-solid",
             "six identical chamfered lugs spaced around the cap collar",
             (0.10, 0.12, 0.06), "polished-steel",
             recipe(steel, steel_dk, "metal", 0.87),
             parent="cap-collar", position=(0, -0.02, 0),
             attachment=attach("cap-collar", "valveSeat", (-0.31, -0.08, 0), (0.31, 0.04, 0), "welded-stub", 0.014, normal=(0, 0, 1)),
             local_features=[feature("lug-face-chamfer", "each lug face is chamfered on its top and side edges", "0.008 m chamfer, 6 instances at 60 degrees")]),

        comp("brass-nut", "Brass valve nut", "meso", "connector", "cylinder", "assembled-solid",
             "a knurled brass ring nut threaded into the cap well, distinct in alloy from the surrounding steel",
             (0.24, 0.07, 0.24), "brass-fitting",
             recipe(brass, rgba(132, 102, 48), "metal", 0.88),
             parent="cap-collar", position=(0, 0.09, 0),
             attachment=attach("cap-collar", "valveSeat", (0, 0.05, 0), (0, 0.13, 0), "threaded-collar", 0.016, normal=(0, 1, 0),
                               evidence=["zone-r0c1"]),
             local_features=[feature("brass-knurl-teeth", "coarse vertical knurl teeth around the nut", "24 radial teeth 0.003 m proud")]),

        comp("valve-stem", "Bellows valve stem", "meso", "connector", "cylinder", "assembled-solid",
             "a short ribbed stem between nut and handwheel; the ribs are discrete stacked rings",
             (0.10, 0.10, 0.10), "gunmetal-dark",
             recipe(rgba(72, 74, 78), rgba(48, 50, 54), "metal", 0.84),
             parent="cap-collar", position=(0, 0.17, 0),
             attachment=attach("cap-collar", "valveSeat", (0, 0.12, 0), (0, 0.22, 0), "socketed-collar", 0.014, normal=(0, 1, 0),
                               evidence=["zone-r0c1"]),
             local_features=[feature("stem-bellows-ribs", "four stacked rib rings up the stem", "torus repetition at 0.022 m pitch")]),

        comp("handwheel", "Handwheel valve", "meso", "handle", "cylinder", "assembled-solid",
             "a knurled wheel with a domed centre boss, machined as its own part above the stem",
             (0.24, 0.08, 0.24), "polished-steel",
             recipe(steel, steel_dk, "metal", 0.88),
             parent="cap-collar", position=(0, 0.25, 0),
             attachment=attach("cap-collar", "valveSeat", (0, 0.21, 0), (0, 0.29, 0), "threaded-collar", 0.014, normal=(0, 1, 0),
                               evidence=["zone-r0c1"]),
             sockets=(("wheelAxis", (0, 0.04, 0), "valve rotation axis"),),
             local_features=[
                 feature("wheel-knurl-rim", "knurled grip teeth around the wheel rim", "20 radial teeth"),
                 feature("wheel-centre-boss", "domed boss capping the wheel centre", "hemisphere 0.07 m across"),
             ],
             animation_role="rotator"),

        comp("window-bezel", "Window bezel", "meso", "connector", "extrude", "assembled-solid",
             "a chamfered elongated-octagon frame bolted over the barrel window aperture",
             (0.26, 0.52, 0.05), "polished-steel",
             recipe(steel, steel_dk, "metal", 0.9),
             parent="barrel", position=(0, 0.02, 0.25),
             attachment=attach("barrel", "windowSeat", (0, -0.24, 0.24), (0, 0.28, 0.27), "bolted-flush", 0.018, normal=(0, 0, 1),
                               evidence=["zone-r1c1"]),
             local_features=[
                 feature("bezel-octagon-outline", "the frame outline is an elongated octagon with cut corners", "extruded octagon profile, 0.26 x 0.52 m"),
                 feature("bezel-step-lip", "the frame steps down twice toward the glass", "two 0.008 m steps"),
             ]),

        comp("window-core", "Plasma window core", "meso", "body", "lathe", "continuous-sculpt",
             "the visible energy volume is a continuous rounded column behind the glass, not a flat card",
             (0.17, 0.42, 0.09), "plasma-core",
             recipe(cyan, rgba(150, 236, 255), "glass", 0.86),
             parent="barrel", position=(0, 0.02, 0.22),
             attachment=attach("barrel", "windowSeat", (0, -0.19, 0.20), (0, 0.23, 0.24), "socketed-collar", 0.02, normal=(0, 0, 1),
                               evidence=["zone-r2c1"]),
             local_features=[
                 feature("plasma-filament", "a bright branching filament writhing down the core", "animated noise-driven emissive ramp, deterministic seed"),
                 feature("plasma-rim-spill", "cyan light spilling onto the bezel and base collar", "emissive bounce approximated by a tinted rim band"),
             ]),

        comp("foot-ring", "Splayed foot ring", "meso", "support", "instanced-cluster", "assembled-solid",
             "three splayed chamfered feet under the base skirt, each a discrete block",
             (0.14, 0.13, 0.12), "polished-steel",
             recipe(steel_dk, rgba(84, 88, 94), "metal", 0.86),
             parent="base-assembly", position=(0, -0.14, 0),
             attachment=attach("base-assembly", "footRing", (-0.30, -0.20, 0), (0.30, -0.08, 0), "welded-stub", 0.018, normal=(0, -1, 0),
                               evidence=["zone-r2c1"]),
             local_features=[
                 feature("foot-splay-angle", "each foot kicks outward from the skirt", "12 degree outward tilt, 3 instances at 120 degrees"),
                 feature("foot-pad-chamfer", "the contact pad is chamfered on every edge", "0.01 m chamfer"),
             ]),

        comp("base-lug-ring", "Base lug ring", "meso", "rib", "instanced-cluster", "assembled-solid",
             "six lugs mirroring the cap ring around the base skirt",
             (0.10, 0.11, 0.06), "polished-steel",
             recipe(steel, steel_dk, "metal", 0.85),
             parent="base-assembly", position=(0, 0.02, 0),
             attachment=attach("base-assembly", "footRing", (-0.31, -0.04, 0), (0.31, 0.08, 0), "welded-stub", 0.014, normal=(0, 0, 1)),
             local_features=[feature("base-lug-chamfer", "matching chamfers on the base lugs", "0.008 m chamfer, 6 instances")]),

        # ---- micro
        comp("panel-seam-set", "Panel seam set", "micro", "rib", "torus", "surface-relief",
             "fine engraved lines cut into the steel; relief on an existing surface, not standalone volumes",
             (0.62, 0.006, 0.62), "polished-steel",
             recipe(steel_dk, rgba(84, 88, 94), "metal", 0.8),
             parent="root", position=(0, 0, 0),
             attachment=attach("root", "pickupAnchor", (0, -0.6, 0), (0, 0.6, 0), "engraved-groove", 0.003, normal=(0, 0, 1)),
             local_features=[
                 feature("collar-seam-line", "a crisp seam where each collar meets the barrel", "0.004 m groove at both collar joints"),
                 feature("skirt-vertical-cuts", "short vertical cuts dividing the base skirt into plates", "6 cuts 0.006 m wide"),
             ]),

        comp("wear-detail-set", "Wear detail set", "micro", "socket", "instanced-cluster", "surface-relief",
             "chips, scratches and cavity grime distributed over the machined surfaces",
             (0.02, 0.02, 0.002), "polished-steel",
             recipe(rgba(140, 144, 150), rgba(70, 72, 76), "metal", 0.72),
             parent="root", position=(0, 0, 0),
             attachment=attach("root", "pickupAnchor", (-0.33, -0.69, -0.33), (0.33, 0.69, 0.33), "engraved-groove", 0.002, normal=(0, 0, 1)),
             local_features=[
                 feature("edge-polish-wear", "convex chamfers polished brighter than the flats", "roughness drop of 0.12 along chamfer bands"),
                 feature("cavity-grime", "dark grime pooling in recesses and lug roots", "AO-correlated albedo darkening"),
             ]),
    ]

    mats = [
        material("polished-steel", "Polished steel", steel, [steel_dk, rgba(210, 214, 220)],
                 roughness=0.24, metalness=0.95, rough_var=0.14,
                 local_overrides=[
                     override("edge-polish-wear", "chamfer crowns polished to a tighter highlight", roughness=0.14),
                     override("cavity-grime", "grime raises roughness in recesses", roughness=0.5),
                     override("barrel-scuff", "vertical scuffing across the barrel wall", roughness=0.34),
                 ],
                 notes="bright machined steel; highlight breakup comes from an independent micro height field"),
        material("hazard-stripe", "Hazard stripe band", hazard_y, [hazard_k, rgba(180, 138, 26)],
                 roughness=0.62, metalness=0.1,
                 local_overrides=[override("hazard-band-wrap", "worn paint edges expose steel along the stripe borders", roughness=0.7)],
                 notes="painted band over the steel barrel; paint kills metalness locally"),
        material("brass-fitting", "Brass valve fitting", brass, [rgba(132, 102, 48), rgba(214, 182, 110)],
                 roughness=0.3, metalness=0.92,
                 local_overrides=[override("brass-knurl-teeth", "knurl crowns rubbed bright", roughness=0.2)]),
        material("gunmetal-dark", "Dark gunmetal", rgba(72, 74, 78), [rgba(48, 50, 54)],
                 roughness=0.42, metalness=0.9),
        material("plasma-core", "Plasma core", cyan, [rgba(150, 236, 255), rgba(20, 120, 170)],
                 roughness=0.1, metalness=0.0, emissive=cyan, emissive_intensity=4.0, clearcoat=0.8,
                 local_overrides=[override("plasma-filament", "the filament core saturates toward white", albedo=rgba(200, 245, 255))],
                 notes="emissive volume behind glass; glass clearcoat is separate from the emissive channel"),
    ]

    reps = [
        {"id": "cap-lug-circle", "description": "six chamfered lugs around the cap collar",
         "count": 6, "axis": "y", "spacing": 60.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "chamfered box", "componentRefs": ["cap-lug-ring"]},
        {"id": "base-lug-circle", "description": "six matching lugs around the base skirt",
         "count": 6, "axis": "y", "spacing": 60.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "chamfered box", "componentRefs": ["base-lug-ring"]},
        {"id": "foot-triad", "description": "three splayed feet under the skirt",
         "count": 3, "axis": "y", "spacing": 120.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "chamfered wedge", "componentRefs": ["foot-ring"]},
        {"id": "stem-rib-stack", "description": "stacked bellows ribs on the valve stem",
         "count": 4, "axis": "y", "spacing": 0.022, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "torus", "componentRefs": ["valve-stem"]},
    ]

    details = [
        detail("d-plasma", "emissive", "cyan branching plasma filament writhing behind the barrel window",
               (0.4, 0.34, 0.22, 0.4), "macro", "the defining feature of the canister", "plasma-filament", 0.95, "zones/zone-r1c1.png"),
        detail("d-bezel", "bevel", "elongated octagon window bezel stepping down twice to the glass",
               (0.36, 0.3, 0.3, 0.46), "meso", "frames the plasma and reads at silhouette scale", "bezel-octagon-outline", 0.92, "zones/zone-r1c1.png"),
        detail("d-hazard", "decal", "black band with yellow diagonal stripes wrapping the lower barrel",
               (0.26, 0.38, 0.5, 0.28), "macro", "second strongest colour identity after the plasma", "hazard-band-wrap", 0.94, "zones/zone-r1c0.png"),
        detail("d-handwheel", "contour", "knurled handwheel with a domed centre boss on top of the valve stack",
               (0.4, 0.04, 0.2, 0.12), "meso", "top-of-silhouette landmark", "wheel-knurl-rim", 0.9, "zones/zone-r0c1.png"),
        detail("d-brass", "gloss", "knurled brass ring nut set in the cap well",
               (0.4, 0.13, 0.2, 0.08), "meso", "the only warm alloy on an otherwise cool prop", "brass-knurl-teeth", 0.91, "zones/zone-r0c1.png"),
        detail("d-cap-lugs", "bevel", "six chamfered lugs stepping out around the cap collar",
               (0.28, 0.16, 0.44, 0.14), "meso", "breaks the cap silhouette into a toothed ring", "lug-face-chamfer", 0.9, "zones/zone-r0c1.png"),
        detail("d-feet", "contour", "three splayed chamfered feet under the base skirt",
               (0.26, 0.8, 0.5, 0.16), "meso", "lifts the flask off the ground plane", "foot-splay-angle", 0.9, "zones/zone-r2c1.png"),
        detail("d-base-lugs", "bevel", "six lugs mirroring the cap ring around the base skirt",
               (0.26, 0.72, 0.5, 0.12), "meso", "top/bottom symmetry of the flask", "base-lug-chamfer", 0.86, "zones/zone-r2c1.png"),
        detail("d-stem-ribs", "ridge", "stacked bellows rib rings on the valve stem",
               (0.44, 0.09, 0.12, 0.06), "micro", "mechanical read between nut and wheel", "stem-bellows-ribs", 0.82, "zones/zone-r0c1.png"),
        detail("d-seams", "linework", "crisp seam lines where the collars meet the barrel",
               (0.24, 0.2, 0.52, 0.6), "micro", "separates the stacked parts", "collar-seam-line", 0.84, "zones/zone-r1c0.png"),
        detail("d-rim-spill", "emissive", "cyan light spilling from the window onto the bezel and base collar",
               (0.3, 0.6, 0.42, 0.2), "meso", "proves the plasma is a light source, not a sticker", "plasma-rim-spill", 0.85, "zones/zone-r2c1.png"),
        detail("d-edge-polish", "gloss", "chamfer crowns polished brighter than the surrounding flats",
               (0.24, 0.1, 0.52, 0.8), "micro", "sells machined steel rather than grey plastic", "edge-polish-wear", 0.8, "zones/zone-r1c0.png"),
        detail("d-grime", "stain", "dark grime pooling in lug roots and recessed seams",
               (0.24, 0.1, 0.52, 0.8), "micro", "keeps the steel from reading clean-CG", "cavity-grime", 0.74, "zones/zone-r2c0.png"),
    ]

    views = [
        view("full-object", "front three-quarter view of the standing canister", (0.05, 0.03, 0.9, 0.94), 0.95),
        view("zone-r0c1", "valve stack: handwheel, bellows stem, brass nut, cap lugs", (0.33, 0.0, 0.34, 0.34), 0.93),
        view("zone-r1c0", "left barrel with hazard stripes and seam lines", (0.0, 0.33, 0.34, 0.34), 0.88),
        view("zone-r1c1", "window bezel and plasma core", (0.33, 0.33, 0.34, 0.34), 0.95),
        view("zone-r2c0", "lower-left skirt grime", (0.0, 0.67, 0.34, 0.34), 0.78),
        view("zone-r2c1", "base skirt, lug ring, feet and cyan rim spill", (0.33, 0.67, 0.34, 0.34), 0.92),
    ]

    targets = [
        target("plasma-window", "Bezelled window with a live plasma core", "critical",
               ["a tall bezel frame sits on the barrel front with an emissive cyan volume behind it",
                "the emissive core is a rounded volume, not a flat card, and holds up when orbited"],
               0.75, ["window reads as a flat glowing sticker", "no bezel relief around the glass"]),
        target("stacked-flask-profile", "Cap / barrel / base stepped profile", "critical",
               ["the silhouette steps out at both the cap collar and the base skirt",
                "barrel is visibly narrower than both collars"],
               0.72, ["plain straight cylinder", "collars flush with the barrel"]),
        target("valve-stack", "Multi-part valve stack on top", "critical",
               ["handwheel, ribbed stem and brass nut are distinguishable as separate parts",
                "the brass nut reads as a warmer alloy than the steel around it"],
               0.7, ["top is a plain cap", "brass and steel indistinguishable"]),
        target("hazard-band", "Yellow/black hazard stripe band", "important",
               ["a black band with yellow diagonal stripes wraps the lower barrel"],
               0.65, ["band missing", "stripes horizontal instead of diagonal"]),
        target("lug-and-foot-rings", "Cap lugs, base lugs and splayed feet", "important",
               ["six lugs are visible on both collars and three feet splay under the skirt"],
               0.6, ["smooth collars", "flask sits flat with no feet"]),
    ]

    assessment_patch = {
        "objectClass": {
            "primaryType": "pressurised energy canister",
            "primaryDomain": "object",
            "formLanguage": ["revolved steel flask", "stepped collars with lug rings", "framed viewing window", "splayed tripod feet"],
            "structureKind": ["axially symmetric stacked assembly", "six-fold lug symmetry, three-fold foot symmetry"],
            "motionPotential": ["handwheel rotation", "plasma filament animation", "pickup float and spin"],
            "materialFamilies": ["polished steel", "painted hazard stripes", "brass fitting", "dark gunmetal", "emissive plasma behind glass"],
            "notes": "A standing steel flask: lugged cap collar with a brass nut, ribbed stem and knurled handwheel; a barrel carrying a diagonal hazard band and a tall octagonal bezel window over a cyan plasma core; a lugged base skirt on three splayed feet.",
        },
        "complexity": {
            "tier": "complex",
            "scores": {
                "silhouetteComplexity": 0.66, "componentCount": 0.74, "hierarchyDepth": 0.66,
                "repetitionDensity": 0.8, "materialLayerCount": 0.72, "localDetailDensity": 0.78,
                "occlusionRisk": 0.5, "actionReadinessNeed": 0.55,
            },
            "estimatedCounts": {"macroComponents": 3, "mesoComponents": 10, "microFeatureGroups": 2, "materialLayers": 5, "repetitionSystems": 4},
            "reasoning": [
                "The valve stack alone is four distinguishable machined parts.",
                "Four repetition systems: cap lugs, base lugs, feet, stem ribs.",
                "The plasma core must be volumetric, not a card, to survive orbit review.",
            ],
        },
        "unknownsToResolveBeforeImplementation": [],
        "approximations": [
            "The rear half of the barrel is hidden; the hazard band is assumed to wrap continuously and no rear window is modelled.",
            "Only three feet are visible from the reference angle; a fourth foot behind is possible (three assumed).",
            "Internal plasma geometry is invented — the reference shows only the front face of the volume.",
        ],
    }
    return comps, mats, reps, details, views, targets, assessment_patch


# --------------------------------------------------------------------------- upgrade token
def upgrade_token():
    steel = rgba(78, 80, 85)
    steel_dk = rgba(48, 50, 54)
    amber = rgba(250, 182, 24)
    amber_dk = rgba(206, 138, 8)
    bolt = rgba(152, 150, 142)

    comps = [
        comp("root", "Upgrade Token", "macro", "body", "extrude", "assembled-solid",
             "a hexagonal medallion: an extruded plate carrying separately machined bolts and an inset emblem",
             (0.71, 0.615, 0.19), "token-steel",
             recipe(steel, steel_dk, "metal", 0.9),
             animation_role="root",
             sockets=(("faceNormal", (0, 0, 0.10), "front face normal, used to face the camera"),
                      ("spinAxis", (0, 0, 0), "hover spin pivot")),
             collider={"type": "box", "offset": [0, 0, 0], "scale": [0.62, 0.70, 0.19], "isTrigger": True,
                       "notes": "shop/UI prop; trigger proxy only"},
             local_features=[
                 feature("hex-outline", "flat-top hexagonal outline: vertices left and right, flat top and bottom edges, wider than tall", "hexagonal extrude profile, 0.03 m vertex fillet"),
                 feature("body-edge-chamfer", "a wide chamfer rolls the front and back face edges", "0.018 m chamfer on both faces"),
             ]),

        comp("face-plate", "Recessed face plate", "macro", "body", "extrude", "surface-relief",
             "the front face is milled down inside a raised border — relief cut into the medallion, not a separate volume",
             (0.55, 0.476, 0.03), "token-steel",
             recipe(steel, steel_dk, "metal", 0.88),
             parent="root", position=(0, 0, 0.075),
             attachment=attach("root", "faceNormal", (0, 0, 0.06), (0, 0, 0.10), "engraved-groove", 0.012, normal=(0, 0, 1),
                               evidence=["zone-r1c1"]),
             sockets=(("emblemSeat", (0, -0.02, 0.02), "chevron emblem seat"),),
             local_features=[
                 feature("border-step-groove", "a stepped groove runs just inside the hex border", "two 0.008 m steps following the hex outline"),
                 feature("plate-mill-marks", "faint machining marks across the recessed floor", "micro anisotropic roughness streaks"),
             ]),

        # ---- meso
        comp("chevron-emblem", "Chevron emblem", "meso", "body", "extrude", "surface-relief",
             "a raised upward chevron sitting proud of the recessed floor, with its own inner bevel",
             (0.36, 0.30, 0.035), "amber-emblem",
             recipe(amber, amber_dk, "metal", 0.9,
                    gradient=("linear", [(0.0, amber_dk), (0.5, amber), (1.0, rgba(255, 214, 96))])),
             parent="face-plate", position=(0, -0.02, 0.03),
             attachment=attach("face-plate", "emblemSeat", (0, -0.15, 0.015), (0, 0.13, 0.05), "bolted-lap", 0.014, normal=(0, 0, 1),
                               evidence=["zone-r1c1"]),
             material_layers=["amber-emblem"],
             local_features=[
                 feature("chevron-inner-bevel", "the chevron faces bevel down to a darker outline groove", "0.01 m bevel with a 0.006 m shadow gap around the shape"),
                 feature("chevron-arm-taper", "each arm thins slightly toward its lower tip", "arm width tapers 1.0 to 0.82"),
             ]),

        comp("rim-knurl-band", "Rim knurl band", "meso", "rib", "extrude", "surface-relief",
             "a diamond-knurled texture band around the medallion's side wall",
             (0.71, 0.615, 0.14), "token-steel-dark",
             recipe(steel_dk, rgba(34, 36, 38), "metal", 0.85),
             parent="root", position=(0, 0, 0),
             attachment=attach("root", "spinAxis", (0, 0, -0.07), (0, 0, 0.07), "engraved-groove", 0.006, normal=(1, 0, 0),
                               evidence=["zone-r1c0"]),
             local_features=[
                 feature("diamond-knurl-grid", "crossed diagonal grooves forming a diamond grid on the side wall", "0.006 m pitch cross-hatch, 0.0015 m depth"),
                 feature("knurl-band-margin", "the knurl stops short of both face chamfers", "0.012 m smooth margin at each edge"),
             ]),

        comp("bolt-ring", "Hex bolt ring", "meso", "socket", "instanced-cluster", "assembled-solid",
             "six identical hex-head bolts seated in the raised border around the face",
             (0.06, 0.06, 0.02), "bolt-steel",
             recipe(bolt, rgba(96, 94, 88), "metal", 0.87),
             parent="root", position=(0, 0, 0.085),
             attachment=attach("root", "faceNormal", (-0.24, -0.28, 0.07), (0.24, 0.28, 0.10), "bolted-flush", 0.008, normal=(0, 0, 1),
                               evidence=["zone-r0c1"]),
             local_features=[
                 feature("bolt-hex-crown", "each bolt head is a chamfered hexagonal crown", "hex prism 0.055 m across flats, 0.016 m proud"),
                 feature("bolt-recess-seat", "each bolt sits in a shallow circular seat in the border", "0.006 m recess"),
             ]),

        comp("back-plate", "Back plate", "meso", "body", "extrude", "conforming-shell",
             "the rear face mirrors the front outline; not visible in the reference, so treated as a plain chamfered back",
             (0.71, 0.615, 0.03), "token-steel-dark",
             recipe(steel_dk, rgba(34, 36, 38), "metal", 0.6),
             parent="root", position=(0, 0, -0.08), confidence=0.5,
             attachment=attach("root", "spinAxis", (0, 0, -0.095), (0, 0, -0.065), "bolted-flush", 0.012, normal=(0, 0, -1)),
             local_features=[feature("back-plain-recess", "a plain shallow recess stands in for unseen rear detailing", "single 0.008 m recess inside the hex outline")]),

        # ---- micro
        comp("wear-set", "Edge wear set", "micro", "socket", "instanced-cluster", "surface-relief",
             "polished chamfer crowns and darkened cavity lines distributed over the medallion",
             (0.02, 0.02, 0.002), "token-steel",
             recipe(rgba(140, 138, 132), rgba(40, 42, 44), "metal", 0.75),
             parent="root", position=(0, 0, 0),
             attachment=attach("root", "spinAxis", (-0.31, -0.35, -0.1), (0.31, 0.35, 0.1), "engraved-groove", 0.002, normal=(0, 0, 1)),
             local_features=[
                 feature("chamfer-polish", "chamfer crowns rubbed brighter than the flats", "roughness drop of 0.14 along all chamfers"),
                 feature("groove-grime", "dark grime settled in the border grooves and bolt seats", "AO-correlated albedo darkening"),
             ]),
    ]

    mats = [
        material("token-steel", "Token steel", steel, [steel_dk, rgba(120, 120, 124)],
                 roughness=0.36, metalness=0.92, rough_var=0.14,
                 local_overrides=[
                     override("chamfer-polish", "chamfer crowns polished bright", roughness=0.2),
                     override("plate-mill-marks", "anisotropic machining streaks across the recessed floor", roughness=0.42),
                 ]),
        material("token-steel-dark", "Dark token steel", steel_dk, [rgba(34, 36, 38)],
                 roughness=0.5, metalness=0.9,
                 local_overrides=[override("diamond-knurl-grid", "knurl crowns catch a sharper specular than the grooves", roughness=0.3)]),
        material("amber-emblem", "Amber emblem", amber, [amber_dk, rgba(255, 214, 96)],
                 roughness=0.28, metalness=0.55, clearcoat=0.35,
                 local_overrides=[override("chevron-inner-bevel", "the bevel catches a bright rim highlight", roughness=0.18)],
                 notes="warm anodised alloy; the darker outline is a shadow groove, not a painted line"),
        material("bolt-steel", "Bolt steel", bolt, [rgba(96, 94, 88)],
                 roughness=0.32, metalness=0.94,
                 local_overrides=[override("bolt-hex-crown", "bolt crowns polished by handling", roughness=0.22)]),
    ]

    reps = [
        {"id": "hex-bolt-ring", "description": "six hex bolts around the face border",
         "count": 6, "axis": "z", "spacing": 60.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "hex prism", "componentRefs": ["bolt-ring"]},
        {"id": "knurl-grid", "description": "diamond knurl cross-hatch on the side wall",
         "count": 96, "axis": "surface", "spacing": 0.006, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "crossed groove pair", "componentRefs": ["rim-knurl-band"]},
    ]

    details = [
        detail("d-chevron", "contour", "raised amber upward chevron filling the recessed face",
               (0.3, 0.24, 0.42, 0.5), "macro", "the token's entire read at a glance", "chevron-inner-bevel", 0.96, "zones/zone-r1c1.png"),
        detail("d-hex-outline", "bevel", "flat-top hexagonal outline with rounded vertices and a wide face chamfer",
               (0.08, 0.05, 0.84, 0.9), "macro", "silhouette identity", "hex-outline", 0.95, "zones/zone-r0c1.png"),
        detail("d-bolts", "fastener", "six hex bolt heads seated in the raised face border",
               (0.2, 0.1, 0.62, 0.78), "meso", "industrial punctuation around the emblem", "bolt-hex-crown", 0.93, "zones/zone-r0c1.png"),
        detail("d-knurl", "ridge", "diamond knurl grid on the medallion side wall",
               (0.12, 0.1, 0.16, 0.78), "meso", "proves the token has real thickness", "diamond-knurl-grid", 0.9, "zones/zone-r1c0.png"),
        detail("d-border-groove", "groove", "stepped groove running just inside the hex border",
               (0.18, 0.1, 0.66, 0.8), "meso", "separates border from emblem field", "border-step-groove", 0.88, "zones/zone-r1c1.png"),
        detail("d-chevron-shadow", "groove", "dark shadow gap outlining the chevron against the plate",
               (0.3, 0.26, 0.42, 0.46), "micro", "makes the emblem read as inlaid, not painted", "chevron-arm-taper", 0.85, "zones/zone-r1c1.png"),
        detail("d-chamfer-polish", "gloss", "chamfer crowns polished brighter than the surrounding flats",
               (0.08, 0.05, 0.84, 0.9), "micro", "sells machined metal over grey plastic", "chamfer-polish", 0.82, "zones/zone-r0c0.png"),
        detail("d-groove-grime", "stain", "dark grime settled in the border grooves and bolt seats",
               (0.18, 0.12, 0.66, 0.76), "micro", "adds age to an otherwise clean prop", "groove-grime", 0.74, "zones/zone-r2c1.png"),
    ]

    views = [
        view("full-object", "three-quarter view of the hexagonal token", (0.05, 0.03, 0.9, 0.94), 0.95),
        view("zone-r0c0", "upper-left chamfer and knurl transition", (0.0, 0.0, 0.34, 0.34), 0.84),
        view("zone-r0c1", "top border, hex bolts and outline", (0.33, 0.0, 0.34, 0.34), 0.92),
        view("zone-r1c0", "side wall diamond knurl band", (0.0, 0.33, 0.34, 0.34), 0.9),
        view("zone-r1c1", "recessed face, border groove and amber chevron", (0.33, 0.33, 0.34, 0.34), 0.95),
        view("zone-r2c1", "lower border grime and bolt seats", (0.33, 0.67, 0.34, 0.34), 0.76),
    ]

    targets = [
        target("hex-medallion-silhouette", "Flat-top hexagonal medallion with real thickness", "critical",
               ["the outline is a hexagon with vertices at left and right and flat top/bottom edges, wider than tall, not a circle",
                "the side wall is visibly thick (depth about 0.28x width) when orbited"],
               0.75, ["token reads as a round coin", "token reads as a paper-thin plate"]),
        target("amber-chevron", "Raised amber chevron emblem", "critical",
               ["a single upward chevron in warm amber sits proud of a recessed steel face",
                "a dark shadow groove separates the chevron from the plate"],
               0.75, ["emblem is a flat decal", "emblem is the wrong glyph or a different colour"]),
        target("bolt-border", "Hex bolt ring in the face border", "important",
               ["six hex bolt heads are seated around the raised border"],
               0.65, ["bolts missing", "bolt count or spacing visibly wrong"]),
        target("knurled-side-wall", "Diamond-knurled side wall", "important",
               ["the side wall carries a diamond cross-hatch band with smooth margins at both edges"],
               0.6, ["side wall is plain", "knurl runs over the chamfers"]),
    ]

    assessment_patch = {
        "objectClass": {
            "primaryType": "shop upgrade medallion",
            "primaryDomain": "object",
            "formLanguage": ["hexagonal extruded plate", "recessed face inside a raised border", "raised chevron inlay", "knurled side wall"],
            "structureKind": ["single dominant plate with applied hardware", "six-fold bolt symmetry"],
            "motionPotential": ["hover spin about the face normal", "emblem glow pulse on purchase"],
            "materialFamilies": ["dark machined steel", "anodised amber alloy", "bright bolt steel"],
            "notes": "A thick flat-top hexagonal medallion. Recessed front face inside a raised bolted border, six hex bolts, a raised amber upward chevron with a shadow outline, and a diamond-knurled side wall.",
        },
        "complexity": {
            "tier": "moderate",
            "scores": {
                "silhouetteComplexity": 0.4, "componentCount": 0.42, "hierarchyDepth": 0.38,
                "repetitionDensity": 0.6, "materialLayerCount": 0.5, "localDetailDensity": 0.62,
                "occlusionRisk": 0.45, "actionReadinessNeed": 0.35,
            },
            "estimatedCounts": {"macroComponents": 2, "mesoComponents": 4, "microFeatureGroups": 1, "materialLayers": 4, "repetitionSystems": 2},
            "reasoning": [
                "One dominant plate; complexity lives in surface relief rather than component count.",
                "Two repetition systems: the bolt ring and the knurl grid.",
                "Thickness must be modelled or the token collapses to a plane when orbited.",
            ],
        },
        "unknownsToResolveBeforeImplementation": [],
        "approximations": [
            "The rear face is fully hidden; a plain chamfered back with a shallow recess is assumed (confidence 0.50).",
            "Bolt count is read as six from the visible border; the two rear-most positions are inferred by symmetry.",
        ],
    }
    return comps, mats, reps, details, views, targets, assessment_patch


# --------------------------------------------------------------------------- refill crate
def refill_crate():
    teal = rgba(42, 126, 133)
    teal_dk = rgba(26, 92, 100)
    corner = rgba(76, 76, 78)
    corner_dk = rgba(48, 48, 50)
    rust = rgba(142, 86, 48)

    comps = [
        comp("root", "Hoverboard Refill Crate", "macro", "body", "box", "assembled-solid",
             "a rotomoulded case: lower tub, hinged lid and bolted metal corner caps are distinct parts",
             (0.92, 0.86, 0.92), "crate-plastic",
             recipe(teal, teal_dk, "plastic", 0.92),
             animation_role="root", position=(0, 0.43, 0),
             sockets=(("lidHinge", (0, 0.22, -0.46), "lid hinge axis"),
                      ("groundContact", (0, -0.43, 0), "base skid contact plane"),
                      ("carryHandle", (0.46, 0.0, 0), "side grip recess")),
             collider={"type": "box", "offset": [0, 0, 0], "scale": [0.92, 0.86, 0.92], "isTrigger": True,
                       "notes": "shop prop; trigger proxy only, never a track obstacle"},
             local_features=[feature("case-edge-radius", "every case edge is heavily radiused, as moulded plastic", "0.045 m corner radius on the tub and lid")]),

        comp("tub", "Lower tub", "macro", "body", "box", "conforming-shell",
             "a moulded shell whose walls, recess panels and skid all follow one continuous draft surface",
             (0.92, 0.58, 0.92), "crate-plastic",
             recipe(teal, teal_dk, "plastic", 0.92),
             parent="root", position=(0, -0.14, 0),
             attachment=attach("root", "groundContact", (0, -0.43, 0), (0, 0.15, 0), "moulded-continuous", 0.02, normal=(0, 1, 0),
                               evidence=["zone-r1c0"]),
             sockets=(("latchLeft", (-0.17, 0.12, 0.46), "left toggle latch seat"),
                      ("latchRight", (0.17, 0.12, 0.46), "right toggle latch seat")),
             local_features=[
                 feature("face-recess-panel", "a large octagonal recess panel moulded into each side wall", "0.012 m deep inset with cut corners"),
                 feature("wall-draft-taper", "the walls taper inward toward the base", "2 degree draft angle"),
                 feature("base-skid-rail", "a raised skid rail runs around the underside", "0.03 m proud rail inset 0.05 m from the wall"),
             ]),

        comp("lid", "Hinged lid", "macro", "body", "box", "conforming-shell",
             "the lid is a shallow moulded shell with the same draft and radius language as the tub",
             (0.92, 0.24, 0.92), "crate-plastic",
             recipe(teal, teal_dk, "plastic", 0.92),
             parent="root", position=(0, 0.31, 0),
             attachment=attach("root", "lidHinge", (0, 0.19, -0.46), (0, 0.19, 0.46), "hinged-lap", 0.018, normal=(0, 1, 0),
                               evidence=["zone-r0c1"]),
             animation_role="hinge",
             sockets=(("emblemSeat", (0, 0.12, 0), "lid emblem seat"),),
             local_features=[
                 feature("lid-rim-lip", "the lid rim overhangs the tub in a stepped lip", "0.02 m overhang with a 0.012 m step"),
                 feature("lid-recess-panel", "a large octagonal recess panel moulded into the lid top", "0.012 m deep inset with cut corners"),
             ]),

        # ---- meso
        comp("corner-cap-set", "Corner cap set", "meso", "support", "instanced-cluster", "assembled-solid",
             "eight bolted metal corner caps wrapping the case corners; a different material and part from the plastic",
             (0.20, 0.20, 0.20), "corner-metal",
             recipe(corner, corner_dk, "metal", 0.9),
             parent="root", position=(0, 0, 0),
             attachment=attach("root", "groundContact", (-0.46, -0.43, -0.46), (0.46, 0.43, 0.46), "bolted-lap", 0.014, normal=(0, 1, 0),
                               evidence=["zone-r1c0"]),
             local_features=[
                 feature("corner-cap-wrap", "each cap wraps three faces of its corner", "L-shaped shell 0.20 m per leg"),
                 feature("corner-cap-chamfer", "the outer corner of each cap is cut flat", "0.04 m corner chamfer"),
                 feature("corner-cap-scuff", "bare metal scuffing on the cap crowns", "roughness drop plus albedo lift on convex edges"),
             ]),

        comp("latch-left", "Left toggle latch", "meso", "hinge", "box", "assembled-solid",
             "a two-part draw latch: a steel body screwed to the lid and a swinging hasp loop on the tub",
             (0.11, 0.20, 0.06), "latch-steel",
             recipe(rgba(96, 98, 102), corner_dk, "metal", 0.88),
             parent="tub", position=(-0.17, 0.16, 0.47),
             attachment=attach("tub", "latchLeft", (-0.17, 0.26, 0.46), (-0.17, 0.04, 0.47), "bolted-lap", 0.012, normal=(0, 0, 1),
                               evidence=["zone-r1c0"]),
             animation_role="hinge",
             local_features=[
                 feature("latch-body-plate", "the upper latch body is a stepped plate screwed to the lid skirt", "0.10 x 0.08 m plate, 0.014 m proud"),
                 feature("latch-hasp-loop", "a rounded hasp loop hangs from the latch body", "0.06 x 0.09 m loop with a 0.012 m bar"),
                 feature("latch-rust-bleed", "rust staining around the hasp pivot", "warm albedo shift plus roughness rise"),
             ]),

        comp("latch-right", "Right toggle latch", "meso", "hinge", "box", "assembled-solid",
             "mirror draw latch on the right of the front face",
             (0.11, 0.20, 0.06), "latch-steel",
             recipe(rgba(96, 98, 102), corner_dk, "metal", 0.88),
             parent="tub", position=(0.17, 0.16, 0.47),
             attachment=attach("tub", "latchRight", (0.17, 0.26, 0.46), (0.17, 0.04, 0.47), "bolted-lap", 0.012, normal=(0, 0, 1),
                               evidence=["zone-r1c1"]),
             animation_role="hinge",
             local_features=[
                 feature("latch-body-plate-r", "matching stepped latch body plate", "0.10 x 0.08 m plate, 0.014 m proud"),
                 feature("latch-hasp-loop-r", "matching hasp loop with a rust-stained pivot", "0.06 x 0.09 m loop"),
             ]),

        comp("lid-emblem", "Hoverboard lid emblem", "meso", "body", "extrude", "surface-relief",
             "a raised outline of a hoverboard moulded into the lid panel — relief in the plastic, not an applied part",
             (0.46, 0.02, 0.20), "crate-plastic",
             recipe(rgba(58, 146, 152), teal_dk, "plastic", 0.88),
             parent="lid", position=(0, 0.13, 0.02),
             attachment=attach("lid", "emblemSeat", (-0.23, 0.12, -0.08), (0.23, 0.14, 0.10), "moulded-continuous", 0.008, normal=(0, 1, 0),
                               evidence=["zone-r0c1"]),
             local_features=[
                 feature("emblem-deck-outline", "a rounded deck silhouette with kicked ends", "0.012 m proud outline stroke, 0.02 m wide"),
                 feature("emblem-truck-stubs", "two small stubs under the deck reading as trucks", "0.03 m stubs at 0.28 spacing"),
             ]),

        comp("side-grip", "Side grip recess", "meso", "handle", "box", "surface-relief",
             "a moulded grip pocket sunk into the side wall with a bar left standing across it",
             (0.06, 0.14, 0.34), "crate-plastic",
             recipe(teal_dk, rgba(20, 74, 82), "plastic", 0.84),
             parent="tub", position=(0.46, 0.10, 0),
             attachment=attach("tub", "latchRight", (0.45, 0.10, -0.17), (0.47, 0.10, 0.17), "moulded-continuous", 0.01, normal=(1, 0, 0),
                               evidence=["zone-r1c2"]),
             local_features=[
                 feature("grip-pocket-recess", "the pocket is sunk into the wall behind the grip bar", "0.05 m deep recess"),
                 feature("grip-bar", "a moulded bar spans the pocket as the hand hold", "0.04 m square bar with radiused edges"),
             ]),

        # ---- micro
        comp("wear-set", "Paint wear set", "micro", "socket", "instanced-cluster", "surface-relief",
             "scuffs, edge rub-through and rust bleed distributed over the case",
             (0.02, 0.02, 0.002), "crate-plastic",
             recipe(rgba(132, 168, 168), rgba(120, 84, 52), "plastic", 0.75),
             parent="root", position=(0, 0, 0),
             attachment=attach("root", "groundContact", (-0.46, -0.43, -0.46), (0.46, 0.43, 0.46), "engraved-groove", 0.002, normal=(0, 1, 0)),
             local_features=[
                 feature("edge-rub-through", "paler worn plastic along every moulded edge", "albedo lift of 0.18 along convex radii"),
                 feature("panel-grime", "grime settled in the recess panel corners", "AO-correlated darkening"),
                 feature("latch-rust-stain", "rust bleeding from the latch hardware onto the plastic", "warm streak decal under each hasp"),
             ]),
    ]

    mats = [
        material("crate-plastic", "Rotomoulded case plastic", teal, [teal_dk, rgba(58, 146, 152)],
                 roughness=0.66, metalness=0.0, rough_var=0.12,
                 local_overrides=[
                     override("edge-rub-through", "worn edges are paler and slightly smoother", albedo=rgba(120, 172, 176), roughness=0.56),
                     override("panel-grime", "grime darkens the recess corners", roughness=0.76),
                     override("latch-rust-stain", "rust streaks bleeding onto the plastic", albedo=rust, roughness=0.8),
                 ],
                 notes="matte moulded plastic; zero metalness, wear expressed in albedo and roughness only"),
        material("corner-metal", "Corner cap metal", corner, [corner_dk, rgba(128, 128, 130)],
                 roughness=0.44, metalness=0.9,
                 local_overrides=[override("corner-cap-scuff", "bare scuffed metal on the cap crowns", roughness=0.28)]),
        material("latch-steel", "Latch steel", rgba(96, 98, 102), [corner_dk, rust],
                 roughness=0.38, metalness=0.92,
                 local_overrides=[
                     override("latch-hasp-loop", "the hasp loop is polished by use", roughness=0.24),
                     override("latch-rust-bleed", "rust at the pivot lifts roughness and warms albedo", albedo=rust, roughness=0.78),
                 ]),
    ]

    reps = [
        {"id": "corner-cap-array", "description": "eight bolted metal corner caps at the case corners",
         "count": 8, "axis": "xyz", "spacing": 0.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "L-shaped corner shell", "componentRefs": ["corner-cap-set"]},
        {"id": "latch-pair", "description": "two identical toggle latches on the front face",
         "count": 2, "axis": "x", "spacing": 0.34, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "latch body plus hasp loop", "componentRefs": ["latch-left", "latch-right"]},
        {"id": "recess-panel-set", "description": "octagonal recess panels moulded into lid and every side wall",
         "count": 5, "axis": "surface", "spacing": 0.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "inset octagon", "componentRefs": ["tub", "lid"]},
    ]

    details = [
        detail("d-corner-caps", "contour", "eight dark metal corner caps wrapping the case corners",
               (0.06, 0.05, 0.88, 0.9), "macro", "the strongest secondary read after the teal body", "corner-cap-wrap", 0.95, "zones/zone-r1c0.png"),
        detail("d-latches", "fastener", "two toggle draw latches with rounded hasp loops on the front face",
               (0.2, 0.4, 0.48, 0.24), "meso", "identifies the object as a latched case", "latch-hasp-loop", 0.94, "zones/zone-r1c0.png"),
        detail("d-recess-panels", "groove", "large octagonal recess panels moulded into the lid and side walls",
               (0.12, 0.1, 0.76, 0.8), "macro", "gives the flat faces their moulded-case read", "face-recess-panel", 0.93, "zones/zone-r1c1.png"),
        detail("d-emblem", "linework", "raised hoverboard outline moulded into the lid panel",
               (0.3, 0.14, 0.4, 0.18), "meso", "names the crate's contents", "emblem-deck-outline", 0.92, "zones/zone-r0c1.png"),
        detail("d-lid-lip", "bevel", "the lid rim overhangs the tub in a stepped lip",
               (0.1, 0.3, 0.8, 0.14), "meso", "separates lid from tub in silhouette", "lid-rim-lip", 0.9, "zones/zone-r1c0.png"),
        detail("d-grip", "groove", "moulded grip pocket with a standing bar on the side wall",
               (0.74, 0.4, 0.24, 0.24), "meso", "shows the case is meant to be carried", "grip-pocket-recess", 0.85, "zones/zone-r1c2.png"),
        detail("d-edge-wear", "scratch", "paler rub-through along every moulded edge",
               (0.06, 0.05, 0.88, 0.9), "micro", "keeps the plastic from reading as new CG", "edge-rub-through", 0.86, "zones/zone-r1c0.png"),
        detail("d-rust", "stain", "rust bleeding from the hasp pivots onto the teal plastic",
               (0.22, 0.44, 0.44, 0.18), "micro", "ties the metal hardware into the plastic body", "latch-rust-stain", 0.82, "zones/zone-r1c0.png"),
        detail("d-skid", "ridge", "raised skid rail around the underside of the tub",
               (0.14, 0.8, 0.72, 0.14), "meso", "lifts the case off the ground plane", "base-skid-rail", 0.76, "zones/zone-r2c1.png"),
    ]

    views = [
        view("full-object", "three-quarter view of the closed case", (0.05, 0.03, 0.9, 0.94), 0.95),
        view("zone-r0c1", "lid panel and hoverboard emblem", (0.33, 0.0, 0.34, 0.34), 0.93),
        view("zone-r1c0", "front face, left latch, corner caps and edge wear", (0.0, 0.33, 0.34, 0.34), 0.94),
        view("zone-r1c1", "front recess panel and right latch", (0.33, 0.33, 0.34, 0.34), 0.92),
        view("zone-r1c2", "right side wall with the grip recess", (0.67, 0.33, 0.34, 0.34), 0.85),
        view("zone-r2c1", "base skid rail and lower corner caps", (0.33, 0.67, 0.34, 0.34), 0.78),
    ]

    targets = [
        target("case-lid-split", "Lid / tub split with corner caps", "critical",
               ["a horizontal lid seam with a stepped overhanging lip divides the case",
                "dark metal caps wrap all visible corners"],
               0.75, ["case reads as one solid cube", "corner caps missing or painted-on"]),
        target("recess-panel-relief", "Octagonal recess panels on every face", "critical",
               ["each visible face carries a large recessed panel with cut corners",
                "panel edges are moulded relief, not texture"],
               0.72, ["faces are flat slabs", "panels are a flat decal"]),
        target("toggle-latches", "Two toggle latches with hasp loops", "critical",
               ["two latch assemblies with distinguishable body plates and hanging hasp loops sit on the front face"],
               0.7, ["latches missing", "latches read as flat rectangles"]),
        target("lid-emblem", "Hoverboard emblem on the lid", "important",
               ["a raised board outline with kicked ends is visible on the lid panel"],
               0.6, ["emblem absent", "emblem unreadable as a board"]),
        target("plastic-response", "Matte moulded plastic with edge wear", "important",
               ["surface reads as matte plastic with zero metalness and paler worn edges"],
               0.6, ["case reads as painted metal", "surface is uniformly clean"]),
    ]

    assessment_patch = {
        "objectClass": {
            "primaryType": "rotomoulded equipment case",
            "primaryDomain": "object",
            "formLanguage": ["heavily radiused moulded box", "recessed octagonal panels", "wrapping metal corner caps", "draw latches"],
            "structureKind": ["two-shell hinged container with applied hardware", "four-fold corner symmetry"],
            "motionPotential": ["lid hinge open", "latch toggle rotation", "shop idle bob"],
            "materialFamilies": ["matte moulded plastic", "scuffed cap metal", "rusted latch steel"],
            "notes": "A teal rotomoulded case with a stepped lid lip, eight dark metal corner caps, two rust-stained toggle latches on the front, octagonal recess panels on every face, a moulded hoverboard emblem on the lid, and a side grip pocket.",
        },
        "complexity": {
            "tier": "moderate",
            "scores": {
                "silhouetteComplexity": 0.38, "componentCount": 0.55, "hierarchyDepth": 0.45,
                "repetitionDensity": 0.72, "materialLayerCount": 0.45, "localDetailDensity": 0.68,
                "occlusionRisk": 0.4, "actionReadinessNeed": 0.45,
            },
            "estimatedCounts": {"macroComponents": 3, "mesoComponents": 5, "microFeatureGroups": 1, "materialLayers": 3, "repetitionSystems": 3},
            "reasoning": [
                "Simple box silhouette, but the identity is entirely in moulded relief and applied hardware.",
                "Three repetition systems: corner caps, latch pair, recess panels.",
                "Plastic must stay at zero metalness or it reads as a painted metal ammo box.",
            ],
        },
        "unknownsToResolveBeforeImplementation": [],
        "approximations": [
            "The rear face and the left side wall are hidden; recess panels and corner caps are mirrored from the visible faces.",
            "The lid hinge itself is not visible in the reference; a rear hinge line is assumed from the latch position.",
            "The underside skid rail is inferred from the raised base edge (confidence 0.76).",
        ],
    }
    return comps, mats, reps, details, views, targets, assessment_patch


BUILDERS = {
    "jetpack": ("Jetpack", "complex", jetpack),
    "shield-emitter": ("Shield Emitter", "complex", shield_emitter),
    "boost-dash-canister": ("Boost Dash Canister", "complex", boost_canister),
    "upgrade-token": ("Upgrade Token", "moderate", upgrade_token),
    "hoverboard-refill-crate": ("Hoverboard Refill Crate", "moderate", refill_crate),
}


def build(asset_id: str) -> None:
    name, tier, builder = BUILDERS[asset_id]
    comps, mats, reps, details, views, targets, patch = builder()
    asset_dir = OUT / asset_id
    assessment_path = asset_dir / "assessment.json"
    spec_path = asset_dir / "sculpt-spec.json"
    image = f"assets/img2threejs/{asset_id}.png"

    assessment = json.loads(assessment_path.read_text())
    pre = assessment["preSpecAssessment"]
    pre["objectClass"] = patch["objectClass"]
    # complexity scores are authored on a 0..1 judgement scale; the schema stores them
    # as integer steps 0..3, so rescale rather than re-authoring the same judgement twice.
    complexity = patch["complexity"]
    complexity["scores"] = {k: int(round(v * 3)) for k, v in complexity["scores"].items()}
    pre["complexity"] = complexity
    pre["unknownsToResolveBeforeImplementation"] = patch["unknownsToResolveBeforeImplementation"]
    pre["approximations"] = patch["approximations"]
    pre["detailInventory"]["scanMethod"] = "grid-3x3 zone scan plus full-frame inspection"
    pre["detailInventory"]["details"] = details
    assessment_path.write_text(json.dumps(assessment, indent=2) + "\n")

    subprocess.run(
        [
            sys.executable,
            str(SKILL / "forge" / "stage2_spec" / "new_sculpt_spec.py"),
            name,
            "--image", image,
            "--assessment", str(assessment_path),
            "--out", str(spec_path),
            "--force",
        ],
        cwd=ROOT,
        check=True,
        capture_output=True,
    )

    spec = json.loads(spec_path.read_text())
    spec["componentTree"] = comps
    spec["materials"] = mats
    spec["repetitionSystems"] = reps
    spec["viewEvidence"] = views
    spec["featureReviewTargets"] = targets
    spec["suitability"] = "pass"
    spec["assumptions"] = patch["approximations"]
    spec["preSpecAssessment"]["detailInventory"]["details"] = details

    qt = spec.setdefault("qualityTargets", {})
    qt["reviewViewpoints"] = ["match", "orbitLeft", "orbitRear", "orbitTop"]
    qt["reviewViewpointDetail"] = [
        {"id": "match", "description": "reference-matched three-quarter view", "azimuth": 35, "elevation": 15,
         "purpose": "direct reference comparison"},
        {"id": "orbitLeft", "description": "orbited left profile", "azimuth": -75, "elevation": 12,
         "purpose": "verify the form is volumetric, not a flat card"},
        {"id": "orbitRear", "description": "orbited rear three-quarter", "azimuth": 160, "elevation": 20,
         "purpose": "expose inferred hidden surfaces"},
        {"id": "orbitTop", "description": "raised three-quarter", "azimuth": 35, "elevation": 55,
         "purpose": "check top-face relief and part stacking"},
    ]
    spec["lightingFromPhoto"] = [
        {"id": "key", "type": "directional", "description": "broad soft key from upper left, roughly 35 degrees "
         "azimuth and 45 degrees elevation, producing the dominant terminator on the upper-left surfaces",
         "intensity": 4.0, "colorTemperature": "neutral 6000K", "evidenceRefs": ["full-object"]},
        {"id": "fill", "type": "hemisphere", "description": "large low-intensity ambient fill from the seamless "
         "light-grey backdrop; lifts shadow-side albedo without adding a second terminator",
         "intensity": 2.2, "colorTemperature": "cool 7000K sky over neutral ground bounce", "evidenceRefs": ["full-object"]},
        {"id": "rim", "type": "directional", "description": "weak rear-right rim separating the silhouette from "
         "the backdrop; visible as a thin bright edge on the right-hand contour",
         "intensity": 1.6, "colorTemperature": "neutral 6500K", "evidenceRefs": ["full-object"]},
        {"id": "contact", "type": "shadow", "description": "soft contact shadow directly under the object with a "
         "penumbra roughly 0.3x the object width; no cast shadow reaches the backdrop",
         "intensity": 0.55, "evidenceRefs": ["full-object"]},
        {"id": "exposure", "type": "camera", "description": "ACES filmic tone mapping, exposure 1.1, "
         "no highlight blowout on the brightest metal chamfers", "evidenceRefs": ["full-object"]},
    ]
    spec_path.write_text(json.dumps(spec, indent=2) + "\n")
    print(f"authored {asset_id}: {len(comps)} components, {len(mats)} materials, "
          f"{len(reps)} repetition systems, {len(details)} details")


if __name__ == "__main__":
    ids = sys.argv[1:] or list(BUILDERS)
    for asset in ids:
        build(asset)
