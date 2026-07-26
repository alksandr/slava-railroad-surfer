"""Author img2threejs assessments + sculpt specs for the road-obstacle batch.

These three are GAMEPLAY obstacles: `OBSTACLES.car`, `.van` and `.cone` call their
builders, so every dimension here is constrained by a collision contract that must not
move (half-extents, centreY, roof height, dodge action, breakable flag).

Helpers are imported from the batch-2 author rather than duplicated.

Usage: python3 artifacts/img2threejs-batch3/author.py [asset-id ...]
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKILL = Path.home() / ".codex" / "skills" / "img2threejs"
OUT = ROOT / "artifacts" / "img2threejs-batch3"
sys.path.insert(0, str(ROOT / "artifacts" / "img2threejs-batch2"))

from author import (  # noqa: E402
    attach, comp, detail, feature, material, override, recipe, rgba, target, view,
)

TYRE = rgba(24, 24, 26)
GLASS = rgba(30, 34, 38)
CHROME = rgba(196, 200, 206)


# --------------------------------------------------------------------------- city car
def city_car():
    """OBSTACLES.car — half [0.95, 0.78, 2.05], centreY 0.82, landable roof at 1.78."""
    red = rgba(178, 38, 34)
    red_dk = rgba(120, 22, 20)
    red_hi = rgba(214, 74, 62)
    lamp = rgba(255, 244, 214)

    comps = [
        comp("root", "City Car", "macro", "body", "box", "assembled-solid",
             "a car body is a smooth shell over a rigid floorpan with separately fitted glass, lamps and wheels",
             (1.90, 1.56, 4.10), "car-paint",
             recipe(red, red_dk, "metal", 0.9),
             animation_role="root", position=(0, 0.78, 0),
             sockets=(("roofLanding", (0, 1.78, 0), "player lands here — must match OBSTACLES.car.roof"),
                      ("headlampLeft", (-0.62, 0.72, 2.02), "left headlamp emitter"),
                      ("headlampRight", (0.62, 0.72, 2.02), "right headlamp emitter")),
             collider={"type": "box", "offset": [0, 0, 0], "scale": [1.90, 1.56, 4.10], "isTrigger": False,
                       "notes": "mirrors OBSTACLES.car half-extents exactly; the visual roof sits at 1.78"},
             local_features=[feature("stance-proportion", "cabin sits back over a long bonnet, roof crowned across its width", "roof arc 0.06 m higher at centreline than at the rails")]),

        comp("body-shell", "Body shell", "macro", "body", "curve-sweep", "continuous-sculpt",
             "the flank runs unbroken from front wing through the doors into the rear haunch; splitting it into boxes would flatten the shoulder crease and wheel arches",
             (1.86, 0.92, 4.05), "car-paint",
             recipe(red, red_dk, "metal", 0.9,
                    gradient=("linear", [(0.0, red_dk), (0.55, red), (1.0, red_hi)])),
             parent="root", position=(0, -0.10, 0),
             attachment=attach("root", "roofLanding", (0, -0.56, -2.02), (0, 0.36, 2.02),
                               "moulded-continuous", 0.04, normal=(0, 1, 0), evidence=["full-object"]),
             local_features=[
                 feature("shoulder-crease", "a crease line runs along the flank from the front wing to the tail lamp", "0.012 m radius ridge at y=+0.10 on both flanks"),
                 feature("wheel-arch-flare", "all four arches flare proud of the flank", "arch lip 0.035 m proud, radius 0.42 m"),
                 feature("rocker-skirt", "a sill skirt runs between the arches below the doors", "0.06 m proud panel from y=-0.42 to -0.30"),
             ],
             sockets=(("wheelFL", (-0.82, -0.42, 1.28), "front left hub"), ("wheelFR", (0.82, -0.42, 1.28), "front right hub"),
                      ("wheelRL", (-0.82, -0.42, -1.32), "rear left hub"), ("wheelRR", (0.82, -0.42, -1.32), "rear right hub"))),

        comp("greenhouse", "Greenhouse", "macro", "body", "curve-sweep", "continuous-sculpt",
             "the glasshouse is a single curved canopy from raked windscreen over the roof to the tailgate glass",
             (1.62, 0.52, 2.20), "car-glass",
             recipe(GLASS, rgba(58, 64, 70), "glass", 0.86),
             parent="body-shell", position=(0, 0.56, -0.28),
             attachment=attach("body-shell", "roofLanding", (0, 0.30, 0.86), (0, 0.30, -1.34),
                               "moulded-continuous", 0.03, normal=(0, 1, 0)),
             material_layers=["car-glass", "car-paint"],
             local_features=[
                 feature("windscreen-rake", "the windscreen lies back steeply into the roof", "62 degrees from vertical"),
                 feature("pillar-blackout", "B and C pillars are gloss black against the body colour", "0.10 m wide blacked panels"),
                 feature("window-chrome", "a bright trim strip follows the side window lower edge", "0.018 m chrome bead"),
             ]),

        # ---- meso
        comp("bonnet", "Bonnet", "meso", "body", "curve-sweep", "continuous-sculpt",
             "a shallow domed panel falling away toward the nose; a flat box would kill its highlight",
             (1.60, 0.16, 1.30), "car-paint",
             recipe(red, red_hi, "metal", 0.9),
             parent="body-shell", position=(0, 0.36, 1.28),
             attachment=attach("body-shell", "roofLanding", (0, 0.30, 0.62), (0, 0.24, 1.92),
                               "moulded-continuous", 0.02, normal=(0, 1, 0), evidence=["zone-r1c0"]),
             local_features=[feature("washer-nozzle", "a small washer jet sits on the bonnet近 the screen", "0.02 m dome, 2 instances")]),

        comp("front-bumper", "Front bumper", "meso", "body", "curve-sweep", "conforming-shell",
             "a moulded fascia wrapping the nose and following the body's curvature",
             (1.86, 0.52, 0.42), "car-paint",
             recipe(red, red_dk, "metal", 0.88),
             parent="body-shell", position=(0, -0.22, 1.98),
             attachment=attach("body-shell", "roofLanding", (-0.93, -0.48, 2.02), (0.93, 0.04, 2.02),
                               "bolted-lap", 0.03, normal=(0, 0, 1), evidence=["zone-r1c0"]),
             local_features=[
                 feature("lower-intake", "a wide dark intake aperture across the bumper", "0.90 x 0.20 m recess"),
                 feature("bumper-step", "the fascia steps out below the grille", "0.03 m step"),
             ]),

        comp("grille", "Radiator grille", "meso", "body", "box", "surface-relief",
             "a recessed mesh panel framed by a bright surround, cut into the nose rather than standing alone",
             (0.78, 0.20, 0.06), "car-mesh",
             recipe(rgba(26, 26, 28), rgba(52, 52, 56), "plastic", 0.88),
             parent="front-bumper", position=(0, 0.14, 0.20),
             attachment=attach("front-bumper", "headlampLeft", (-0.39, 0.04, 0.18), (0.39, 0.24, 0.20),
                               "socketed-collar", 0.02, normal=(0, 0, 1), evidence=["zone-r1c0"]),
             material_layers=["car-mesh", "car-chrome"],
             local_features=[
                 feature("grille-chrome-surround", "a bright band frames the whole grille aperture", "0.022 m chrome bead around the outline"),
                 feature("grille-honeycomb", "the aperture is filled with a dark honeycomb mesh", "instanced hex cells at 0.045 m pitch"),
             ]),

        comp("headlamp-left", "Left headlamp", "meso", "body", "lathe", "continuous-sculpt",
             "a round lens in a chromed reflector bowl; the bowl's curvature is what makes it read as a lamp",
             (0.34, 0.30, 0.24), "car-lamp",
             recipe(lamp, CHROME, "glass", 0.9),
             parent="body-shell", position=(-0.62, 0.10, 1.98), rotation=(0, 0.12, 0),
             attachment=attach("body-shell", "headlampLeft", (-0.62, 0.10, 1.88), (-0.62, 0.10, 2.04),
                               "socketed-collar", 0.025, normal=(0, 0, 1), evidence=["zone-r1c0"]),
             material_layers=["car-lamp", "car-chrome"],
             local_features=[feature("lamp-chrome-bezel", "a bright ring surrounds the lens", "0.02 m chrome torus at the lens rim")]),

        comp("headlamp-right", "Right headlamp", "meso", "body", "lathe", "continuous-sculpt",
             "mirror of the left lamp; same revolved bowl and bezel",
             (0.34, 0.30, 0.24), "car-lamp",
             recipe(lamp, CHROME, "glass", 0.9),
             parent="body-shell", position=(0.62, 0.10, 1.98), rotation=(0, -0.12, 0),
             attachment=attach("body-shell", "headlampRight", (0.62, 0.10, 1.88), (0.62, 0.10, 2.04),
                               "socketed-collar", 0.025, normal=(0, 0, 1)),
             material_layers=["car-lamp", "car-chrome"],
             local_features=[feature("lamp-chrome-bezel-r", "matching bright bezel ring", "0.02 m chrome torus")]),

        comp("fog-lamps", "Fog lamps", "meso", "socket", "instanced-cluster", "assembled-solid",
             "two small round lamps set low in the bumper, identical and mirrored",
             (0.12, 0.12, 0.08), "car-lamp",
             recipe(lamp, rgba(60, 60, 64), "glass", 0.82),
             parent="front-bumper", position=(0, -0.14, 0.18),
             attachment=attach("front-bumper", "headlampLeft", (-0.58, -0.14, 0.16), (0.58, -0.14, 0.20),
                               "socketed-collar", 0.012, normal=(0, 0, 1)),
             local_features=[feature("fog-recess", "each lamp sits in a dark recess in the fascia", "0.16 m recess ring, 2 instances")]),

        comp("door-front-left", "Front door", "meso", "body", "curve-sweep", "conforming-shell",
             "a door skin that follows the flank curvature exactly, separated only by shut lines",
             (0.06, 0.72, 1.02), "car-paint",
             recipe(red, red_dk, "metal", 0.86),
             parent="body-shell", position=(-0.92, 0.02, 0.28),
             attachment=attach("body-shell", "wheelFL", (-0.93, -0.34, 0.79), (-0.93, 0.38, -0.23),
                               "hinged-lap", 0.012, normal=(-1, 0, 0)),
             animation_role="hinge",
             local_features=[
                 feature("door-shut-line", "a shut line separates the door from the wing and the rear door", "0.008 m groove"),
                 feature("door-handle", "a bright pull handle sits on the upper door", "0.16 x 0.04 m chrome bar, 0.03 m proud"),
             ]),

        comp("mirror-left", "Left door mirror", "meso", "appendage", "box", "assembled-solid",
             "a body-colour shell on a short dark stalk, cantilevered off the door",
             (0.22, 0.12, 0.14), "car-paint",
             recipe(red, rgba(40, 40, 44), "metal", 0.84),
             parent="body-shell", position=(-1.00, 0.42, 0.86),
             attachment=attach("body-shell", "wheelFL", (-0.92, 0.42, 0.86), (-1.06, 0.42, 0.84),
                               "welded-stub", 0.02, normal=(-1, 0, 0)),
             local_features=[feature("mirror-glass", "the rearward face carries a dark glass", "0.16 x 0.09 m inset")]),

        comp("wheel-set", "Wheel set", "meso", "leg", "instanced-cluster", "assembled-solid",
             "four identical road wheels: tyre, alloy face and a hub, repeated at the four hubs",
             (0.62, 0.62, 0.26), "car-tyre",
             recipe(TYRE, rgba(58, 58, 62), "rubber", 0.92),
             parent="body-shell", position=(0, -0.42, 0),
             attachment=attach("body-shell", "wheelFL", (-0.82, -0.42, 1.28), (0.82, -0.42, -1.32),
                               "socketed-collar", 0.05, normal=(0, -1, 0)),
             material_layers=["car-tyre", "car-alloy"],
             animation_role="rotator",
             local_features=[
                 feature("tyre-sidewall", "a rounded sidewall shoulder with a flat tread band", "0.31 m outer radius, 0.115 m section"),
                 feature("alloy-spokes", "five tapered spokes radiate from the hub", "instanced spokes at 72 degrees"),
                 feature("brake-caliper", "a coloured caliper is visible behind the spokes", "0.10 x 0.06 m block at the 9 o'clock position"),
             ]),

        # ---- micro
        comp("bright-trim-set", "Bright trim set", "micro", "rib", "instanced-cluster", "assembled-solid",
             "the chrome family: window bead, grille surround, handles and lamp bezels share one polished material",
             (0.02, 0.02, 0.02), "car-chrome",
             recipe(CHROME, rgba(120, 126, 132), "metal", 0.88),
             parent="root", position=(0, 0, 0),
             attachment=attach("root", "roofLanding", (-0.95, -0.5, -2.0), (0.95, 0.8, 2.05),
                               "bolted-flush", 0.006, normal=(0, 1, 0)),
             local_features=[
                 feature("window-bead", "bright bead along the side glass lower edge", "0.018 m section following the window line"),
                 feature("handle-bar", "chrome door pulls on both doors", "2 instances per side"),
             ]),

        comp("shut-line-set", "Shut line set", "micro", "rib", "box", "surface-relief",
             "panel gaps cut into the shell: doors, bonnet and tailgate",
             (0.008, 0.9, 0.008), "car-paint",
             recipe(red_dk, rgba(70, 14, 12), "metal", 0.8),
             parent="body-shell", position=(0, 0, 0),
             attachment=attach("body-shell", "roofLanding", (-0.93, -0.4, -2.0), (0.93, 0.4, 2.0),
                               "engraved-groove", 0.004, normal=(0, 0, 1)),
             local_features=[
                 feature("bonnet-shut", "a gap around the bonnet outline", "0.008 m groove"),
                 feature("door-shut-rear", "a gap between front and rear doors", "0.008 m groove"),
                 feature("cavity-shadow", "shut lines read as dark cavity lines under any light", "AO darkening in the groove floor"),
             ]),
    ]

    mats = [
        material("car-paint", "Metallic body paint", red, [red_dk, red_hi],
                 roughness=0.22, metalness=0.55, rough_var=0.06, clearcoat=0.85,
                 local_overrides=[
                     override("shoulder-crease", "the crease catches a sharp specular streak", roughness=0.14),
                     override("cavity-shadow", "shut lines darken and roughen", roughness=0.5),
                 ],
                 notes="metallic basecoat under clearcoat: flake gives the mid-tone lift, clearcoat the sharp highlight"),
        material("car-glass", "Tinted glass", GLASS, [rgba(58, 64, 70), rgba(12, 14, 16)],
                 roughness=0.06, metalness=0.0, clearcoat=0.9,
                 local_overrides=[override("pillar-blackout", "pillars are opaque gloss black, not glass", roughness=0.18)]),
        material("car-chrome", "Bright trim", CHROME, [rgba(120, 126, 132), rgba(240, 244, 248)],
                 roughness=0.08, metalness=1.0,
                 notes="needs scene.environment to resolve; without an env map this renders black"),
        material("car-mesh", "Grille mesh", rgba(26, 26, 28), [rgba(52, 52, 56)],
                 roughness=0.62, metalness=0.35,
                 local_overrides=[override("grille-honeycomb", "cell walls catch light, cell floors stay in shadow", roughness=0.7)]),
        material("car-lamp", "Lamp lens", lamp, [rgba(255, 255, 255), CHROME],
                 roughness=0.05, metalness=0.0, emissive=lamp, emissive_intensity=1.4, clearcoat=1.0,
                 local_overrides=[override("lamp-chrome-bezel", "the bezel is polished metal, not lens", roughness=0.1)]),
        material("car-tyre", "Tyre rubber", TYRE, [rgba(58, 58, 62)],
                 roughness=0.92, metalness=0.0,
                 local_overrides=[override("tyre-sidewall", "sidewall slightly glossier than the tread", roughness=0.84)]),
        material("car-alloy", "Alloy wheel", rgba(168, 172, 178), [rgba(96, 100, 106)],
                 roughness=0.26, metalness=0.92,
                 local_overrides=[override("alloy-spokes", "spoke faces are machined brighter than the recesses", roughness=0.18)]),
    ]

    reps = [
        {"id": "road-wheels", "description": "four identical road wheels at the hub sockets",
         "count": 4, "axis": "xz", "spacing": 0.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "tyre torus plus alloy face", "componentRefs": ["wheel-set"]},
        {"id": "alloy-spoke-star", "description": "five spokes per wheel",
         "count": 5, "axis": "z", "spacing": 72.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "tapered spoke", "componentRefs": ["wheel-set"]},
        {"id": "grille-cells", "description": "honeycomb cells filling the grille aperture",
         "count": 60, "axis": "surface", "spacing": 0.045, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "hex cell", "componentRefs": ["grille"]},
    ]

    details = [
        detail("d-grille", "linework", "chrome-framed dark honeycomb grille across the nose",
               (0.10, 0.50, 0.34, 0.16), "meso", "the strongest front-end identity cue", "grille-honeycomb", 0.94, "zones/zone-r1c0.png"),
        detail("d-headlamps", "gloss", "twin round headlamps in chrome bezels, lit",
               (0.04, 0.44, 0.44, 0.18), "macro", "reads as a face; defines the front", "lamp-chrome-bezel", 0.95, "zones/zone-r1c0.png"),
        detail("d-paint", "gloss", "metallic red clearcoat with a sharp rolling highlight down the flank",
               (0.1, 0.2, 0.8, 0.6), "macro", "the single biggest material cue", "shoulder-crease", 0.93, "zones/zone-r1c1.png"),
        detail("d-arches", "contour", "flared wheel arches standing proud of the flank",
               (0.4, 0.45, 0.55, 0.35), "macro", "gives the car its stance", "wheel-arch-flare", 0.9, "zones/zone-r1c2.png"),
        detail("d-alloys", "ridge", "five-spoke silver alloys with a coloured brake caliper behind",
               (0.42, 0.55, 0.5, 0.32), "meso", "wheels read as machined, not black discs", "alloy-spokes", 0.92, "zones/zone-r2c1.png"),
        detail("d-window-chrome", "linework", "bright bead following the side window lower edge",
               (0.5, 0.22, 0.44, 0.16), "meso", "separates greenhouse from body", "window-bead", 0.88, "zones/zone-r0c2.png"),
        detail("d-handles", "fastener", "chrome pull handles on both doors",
               (0.6, 0.36, 0.3, 0.1), "micro", "scale cue on a large flat flank", "handle-bar", 0.86, "zones/zone-r1c2.png"),
        detail("d-shutlines", "groove", "panel gaps around bonnet and between the doors",
               (0.3, 0.25, 0.5, 0.4), "micro", "stops the shell reading as one moulded lump", "door-shut-line", 0.87, "zones/zone-r1c1.png"),
        detail("d-pillars", "decal", "gloss black B and C pillars against the red body",
               (0.55, 0.18, 0.3, 0.2), "meso", "the greenhouse reads as glass, not painted metal", "pillar-blackout", 0.85, "zones/zone-r0c2.png"),
        detail("d-fog", "emissive", "small round fog lamps low in the bumper",
               (0.06, 0.62, 0.35, 0.1), "micro", "completes the front fascia", "fog-recess", 0.82, "zones/zone-r2c0.png"),
        detail("d-skirt", "ridge", "rocker skirt running between the wheel arches",
               (0.35, 0.6, 0.5, 0.12), "meso", "visually lowers the car", "rocker-skirt", 0.8, "zones/zone-r2c1.png"),
        detail("d-mirror", "contour", "body-colour door mirror on a dark stalk",
               (0.55, 0.3, 0.16, 0.12), "micro", "silhouette break at the shoulder", "mirror-glass", 0.84, "zones/zone-r1c1.png"),
    ]

    views = [
        view("full-object", "three-quarter front-left view of the car", (0.02, 0.05, 0.96, 0.9), 0.95),
        view("zone-r0c2", "roofline, side glass and chrome bead", (0.67, 0.0, 0.34, 0.34), 0.86),
        view("zone-r1c0", "bonnet, grille and left headlamp", (0.0, 0.33, 0.34, 0.34), 0.94),
        view("zone-r1c1", "flank crease, shut lines and mirror", (0.33, 0.33, 0.34, 0.34), 0.9),
        view("zone-r1c2", "rear haunch, arch flare and door handle", (0.67, 0.33, 0.34, 0.34), 0.88),
        view("zone-r2c0", "lower bumper and fog lamp", (0.0, 0.67, 0.34, 0.34), 0.84),
        view("zone-r2c1", "front wheel, alloy spokes and caliper", (0.33, 0.67, 0.34, 0.34), 0.9),
    ]

    targets = [
        target("car-silhouette", "Hatchback silhouette and stance", "critical",
               ["a long bonnet leads to a cabin set back over the rear axle, with a crowned roof",
                "all four arches flare proud of the flank and the car sits on visible wheels"],
               0.72, ["reads as a rounded box on discs", "cabin centred instead of set back"]),
        target("front-face", "Grille, headlamps and bumper", "critical",
               ["a chrome-framed dark grille sits between two round lit headlamps",
                "a separate bumper fascia wraps below with its own intake"],
               0.72, ["flat front with painted-on lamps", "no grille aperture"]),
        target("greenhouse-glass", "Glazed cabin distinct from bodywork", "critical",
               ["windscreen, side glass and pillars read as glass and blackout, not body colour"],
               0.7, ["cabin painted the same as the body"]),
        target("wheel-detail", "Five-spoke alloys in black tyres", "important",
               ["each wheel shows a spoked alloy face inside a rubber tyre"],
               0.62, ["wheels are plain dark cylinders"]),
        target("paint-response", "Metallic clearcoat response", "important",
               ["the paint carries a sharp rolling highlight and a metallic mid-tone, not flat colour"],
               0.6, ["body reads as matte plastic"]),
    ]

    patch = {
        "objectClass": {
            "primaryType": "compact passenger hatchback",
            "primaryDomain": "object",
            "formLanguage": ["continuous swept body shell", "curved glasshouse canopy", "flared wheel arches", "moulded bumper fascias"],
            "structureKind": ["monocoque shell with fitted glass, lamps and wheels", "bilateral symmetry about the centreline"],
            "motionPotential": ["wheel rotation", "door hinge", "lamp emissive toggling"],
            "materialFamilies": ["metallic clearcoat paint", "tinted glass", "polished chrome", "dark grille mesh", "lamp lens", "tyre rubber", "machined alloy"],
            "notes": "Red five-door hatchback, three-quarter front-left. Chrome-framed honeycomb grille between twin round lit headlamps, flared arches on five-spoke alloys, chrome window bead and door pulls, gloss black pillars.",
        },
        "complexity": {
            "tier": "complex",
            "scores": {"silhouetteComplexity": 0.8, "componentCount": 0.78, "hierarchyDepth": 0.7,
                       "repetitionDensity": 0.66, "materialLayerCount": 0.85, "localDetailDensity": 0.8,
                       "occlusionRisk": 0.62, "actionReadinessNeed": 0.7},
            "estimatedCounts": {"macroComponents": 3, "mesoComponents": 9, "microFeatureGroups": 2, "materialLayers": 7, "repetitionSystems": 3},
            "reasoning": [
                "The body is a continuous swept surface — box stacking would destroy the arches and crease.",
                "Seven material families including clearcoat, glass and chrome.",
                "It is a gameplay obstacle with a landable roof, so the collision contract fixes every major dimension.",
            ],
        },
        "unknownsToResolveBeforeImplementation": [],
        "approximations": [
            "The entire rear (tailgate, tail lamps, rear bumper) is hidden in the single reference and is inferred by mirroring the front-end language.",
            "The cabin interior is visible only as dark shapes through the glass; it is modelled as an opaque dark volume.",
            "The underbody and suspension are not visible and are not modelled.",
            "Dimensions are dictated by OBSTACLES.car (half [0.95, 0.78, 2.05], roof 1.78), not by the reference's own proportions.",
        ],
    }
    return comps, mats, reps, details, views, targets, patch


# --------------------------------------------------------------------------- delivery van
def delivery_van():
    """OBSTACLES.van — half [1.0, 1.2, 2.35], centreY 1.2, roof 2.46."""
    white = rgba(226, 228, 231)
    white_dk = rgba(170, 174, 180)
    cladding = rgba(72, 74, 78)

    comps = [
        comp("root", "Delivery Van", "macro", "body", "box", "assembled-solid",
             "a high-roof panel van: one tall cargo box married to a stepped cab, with fitted glass, cladding and wheels",
             (2.00, 2.40, 4.70), "van-paint",
             recipe(white, white_dk, "metal", 0.9),
             animation_role="root", position=(0, 1.20, 0),
             sockets=(("roofTop", (0, 2.46, 0), "roof height — must match OBSTACLES.van.roof"),
                      ("headlampLeft", (-0.72, 0.62, 2.32), "left headlamp"),
                      ("headlampRight", (0.72, 0.62, 2.32), "right headlamp")),
             collider={"type": "box", "offset": [0, 0, 0], "scale": [2.00, 2.40, 4.70], "isTrigger": False,
                       "notes": "mirrors OBSTACLES.van half-extents exactly; not landable (action is lane change)"},
             local_features=[feature("cab-to-box-step", "the roof steps up from the cab to the tall cargo box", "0.22 m rise 1.1 m behind the screen")]),

        comp("cargo-box", "Cargo box", "macro", "body", "box", "conforming-shell",
             "a tall panelled shell whose sides, roof and rear share one draft and corner radius",
             (2.00, 1.90, 3.10), "van-paint",
             recipe(white, white_dk, "metal", 0.9),
             parent="root", position=(0, 0.22, -0.72),
             attachment=attach("root", "roofTop", (0, -0.73, -2.27), (0, 1.17, 0.83),
                               "moulded-continuous", 0.05, normal=(0, 1, 0)),
             local_features=[
                 feature("body-rib", "long horizontal ribs pressed into the flanks", "3 ribs, 0.02 m proud, running the box length"),
                 feature("roof-crown", "the roof crowns slightly across its width", "0.05 m rise at the centreline"),
                 feature("corner-radius", "vertical corners are strongly radiused", "0.12 m radius"),
             ],
             sockets=(("slidingDoor", (1.00, -0.10, 0.30), "side door track"),)),

        comp("cab", "Cab", "macro", "body", "curve-sweep", "continuous-sculpt",
             "the nose sweeps from the bumper up a short bonnet into a steeply raked screen in one continuous surface",
             (2.00, 1.55, 1.70), "van-paint",
             recipe(white, white_dk, "metal", 0.88),
             parent="root", position=(0, -0.32, 1.55),
             attachment=attach("root", "roofTop", (0, -1.10, 0.70), (0, 0.45, 2.35),
                               "moulded-continuous", 0.05, normal=(0, 0, 1), evidence=["zone-r1c0"]),
             local_features=[
                 feature("bonnet-louvres", "two louvred vent panels pressed into the short bonnet", "2 panels of 8 slats, 0.006 m deep"),
                 feature("screen-rake", "the windscreen lies back steeply", "58 degrees from vertical"),
             ]),

        # ---- meso
        comp("windscreen", "Windscreen", "meso", "body", "box", "conforming-shell",
             "a large single pane following the cab's rake and curvature",
             (1.76, 0.78, 0.10), "van-glass",
             recipe(GLASS, rgba(58, 64, 70), "glass", 0.9),
             parent="cab", position=(0, 0.46, 0.42), rotation=(-0.55, 0, 0),
             attachment=attach("cab", "headlampLeft", (-0.88, 0.20, 0.62), (0.88, 0.72, 0.22),
                               "socketed-collar", 0.02, normal=(0, 0, 1), evidence=["zone-r1c0"]),
             local_features=[feature("wiper-pair", "two long wipers park across the screen base", "0.72 m blades, 2 instances")]),

        comp("front-bumper", "Front bumper and valance", "meso", "body", "box", "conforming-shell",
             "an unpainted dark grey moulding wrapping the nose below the bonnet",
             (2.00, 0.52, 0.40), "van-cladding",
             recipe(cladding, rgba(48, 50, 54), "plastic", 0.9),
             parent="cab", position=(0, -0.60, 0.72),
             attachment=attach("cab", "headlampLeft", (-1.0, -0.86, 0.80), (1.0, -0.34, 0.80),
                               "bolted-lap", 0.03, normal=(0, 0, 1), evidence=["zone-r1c0"]),
             local_features=[
                 feature("bumper-grille", "a wide slatted intake across the lower bumper", "horizontal slats at 0.05 m pitch"),
                 feature("bumper-step-pad", "a step pad moulded into the bumper top", "0.30 x 0.12 m textured panel"),
             ]),

        comp("grille", "Front grille", "meso", "body", "box", "surface-relief",
             "a slatted aperture between the headlamps, recessed into the nose",
             (1.10, 0.22, 0.06), "van-cladding",
             recipe(rgba(30, 30, 32), cladding, "plastic", 0.88),
             parent="cab", position=(0, -0.30, 0.80),
             attachment=attach("cab", "headlampLeft", (-0.55, -0.41, 0.78), (0.55, -0.19, 0.80),
                               "socketed-collar", 0.018, normal=(0, 0, 1), evidence=["zone-r1c0"]),
             local_features=[feature("grille-slats", "horizontal bars fill the aperture", "5 bars at 0.045 m pitch")]),

        comp("headlamp-left", "Left headlamp", "meso", "body", "box", "conforming-shell",
             "a swept lamp unit wrapping from the nose into the wing, following the body surface",
             (0.46, 0.22, 0.26), "van-lamp",
             recipe(rgba(255, 246, 222), CHROME, "glass", 0.9),
             parent="cab", position=(-0.72, -0.16, 0.76),
             attachment=attach("cab", "headlampLeft", (-0.50, -0.16, 0.80), (-0.95, -0.16, 0.62),
                               "socketed-collar", 0.02, normal=(0, 0, 1), evidence=["zone-r1c0"]),
             local_features=[feature("lamp-swept-tail", "the lamp tapers back into the wing", "wedge narrowing to 0.10 m at the outboard end")]),

        comp("headlamp-right", "Right headlamp", "meso", "body", "box", "conforming-shell",
             "mirror of the left unit",
             (0.46, 0.22, 0.26), "van-lamp",
             recipe(rgba(255, 246, 222), CHROME, "glass", 0.9),
             parent="cab", position=(0.72, -0.16, 0.76),
             attachment=attach("cab", "headlampRight", (0.50, -0.16, 0.80), (0.95, -0.16, 0.62),
                               "socketed-collar", 0.02, normal=(0, 0, 1)),
             local_features=[feature("lamp-swept-tail-r", "matching taper into the wing", "wedge narrowing to 0.10 m")]),

        comp("mirror-left", "Left door mirror", "meso", "appendage", "box", "assembled-solid",
             "a large twin-glass commercial mirror on a black arm standing clear of the cab",
             (0.30, 0.34, 0.16), "van-cladding",
             recipe(rgba(38, 38, 42), cladding, "plastic", 0.9),
             parent="cab", position=(-1.06, 0.30, 0.10),
             attachment=attach("cab", "headlampLeft", (-0.94, 0.34, 0.16), (-1.14, 0.24, 0.06),
                               "welded-stub", 0.025, normal=(-1, 0, 0), evidence=["zone-r1c0"]),
             local_features=[
                 feature("mirror-arm", "a black arm cantilevers the head outboard", "0.16 m arm, 0.05 m section"),
                 feature("mirror-twin-glass", "a large upper glass over a small wide-angle lower glass", "0.22 x 0.18 m and 0.22 x 0.09 m"),
             ]),

        comp("side-cladding", "Side cladding strip", "meso", "rib", "box", "surface-relief",
             "a dark rubbing strip running the length of the flank, unpainted against the white body",
             (0.04, 0.18, 3.40), "van-cladding",
             recipe(cladding, rgba(48, 50, 54), "plastic", 0.88),
             parent="cargo-box", position=(1.00, -0.62, 0.10),
             attachment=attach("cargo-box", "slidingDoor", (1.00, -0.62, 1.80), (1.00, -0.62, -1.60),
                               "bolted-lap", 0.015, normal=(1, 0, 0)),
             local_features=[feature("cladding-scuff", "the strip is scuffed where it takes knocks", "roughness lift along the leading edge")]),

        comp("sliding-door", "Sliding side door", "meso", "hinge", "box", "conforming-shell",
             "a door panel flush with the flank, riding a track that runs back along the body",
             (0.05, 1.40, 1.25), "van-paint",
             recipe(white, white_dk, "metal", 0.86),
             parent="cargo-box", position=(1.00, 0.02, 0.55),
             attachment=attach("cargo-box", "slidingDoor", (1.00, -0.68, 1.18), (1.00, 0.72, -0.07),
                               "hinged-lap", 0.012, normal=(1, 0, 0)),
             animation_role="slider",
             local_features=[
                 feature("door-track", "a bright track runs back from the door along the flank", "0.02 m section, 0.9 m long"),
                 feature("door-handle-recess", "a recessed grab handle in the door face", "0.12 x 0.06 m recess"),
             ]),

        comp("wheel-set", "Wheel set", "meso", "leg", "instanced-cluster", "assembled-solid",
             "four commercial steel wheels: deep black tyre, plain steel dish, exposed nuts",
             (0.78, 0.78, 0.30), "van-tyre",
             recipe(TYRE, rgba(58, 58, 62), "rubber", 0.92),
             parent="root", position=(0, -0.86, 0),
             attachment=attach("root", "roofTop", (-0.92, -1.20, 1.45), (0.92, -0.52, -1.35),
                               "socketed-collar", 0.06, normal=(0, -1, 0)),
             material_layers=["van-tyre", "van-steel-wheel"],
             animation_role="rotator",
             local_features=[
                 feature("steel-dish", "a plain pressed steel wheel face, not an alloy", "0.30 m dish with a raised centre"),
                 feature("wheel-nut-ring", "exposed nuts ring the hub", "5 nuts on a 0.11 m radius"),
             ]),

        # ---- micro
        comp("panel-seam-set", "Panel seam set", "micro", "rib", "box", "surface-relief",
             "shut lines and pressed seams across the cargo box and cab",
             (0.008, 1.2, 0.008), "van-paint",
             recipe(white_dk, rgba(140, 144, 150), "metal", 0.82),
             parent="root", position=(0, 0, 0),
             attachment=attach("root", "roofTop", (-1.0, -1.2, -2.35), (1.0, 1.2, 2.35),
                               "engraved-groove", 0.004, normal=(0, 0, 1)),
             local_features=[
                 feature("box-rear-shut", "a vertical seam where the rear doors meet", "0.008 m groove on the centreline"),
                 feature("cab-door-shut", "a shut line around each cab door", "0.008 m groove"),
                 feature("seam-shadow", "seams read as dark lines under any light", "AO darkening in the groove"),
             ]),

        comp("marker-set", "Marker and trim set", "micro", "socket", "instanced-cluster", "assembled-solid",
             "small applied parts: tail lamp, door handles, aerial base and fuel flap",
             (0.10, 0.20, 0.04), "van-lamp",
             recipe(rgba(178, 40, 36), cladding, "plastic", 0.78),
             parent="cargo-box", position=(0, 0, -1.5),
             attachment=attach("cargo-box", "slidingDoor", (-1.0, -0.6, -1.55), (1.0, 0.4, -1.55),
                               "bolted-flush", 0.008, normal=(0, 0, -1)),
             local_features=[
                 feature("tail-lamp", "a tall red lamp cluster at the rear corner", "0.14 x 0.36 m, both sides"),
                 feature("cab-door-handle", "a dark grab handle on each cab door", "0.14 x 0.05 m"),
             ]),
    ]

    mats = [
        material("van-paint", "White fleet paint", white, [white_dk, rgba(248, 249, 250)],
                 roughness=0.3, metalness=0.25, clearcoat=0.55,
                 local_overrides=[
                     override("body-rib", "rib crowns catch a brighter highlight", roughness=0.22),
                     override("seam-shadow", "seams darken and roughen", roughness=0.55),
                 ],
                 notes="solid (non-metallic) white basecoat under clearcoat — flat colour, sharp highlight"),
        material("van-cladding", "Unpainted cladding", cladding, [rgba(48, 50, 54), rgba(96, 98, 102)],
                 roughness=0.78, metalness=0.0,
                 local_overrides=[override("cladding-scuff", "scuffed edges go paler and rougher", roughness=0.86)],
                 notes="textured black plastic: zero metalness, high roughness, no clearcoat"),
        material("van-glass", "Tinted glass", GLASS, [rgba(58, 64, 70)],
                 roughness=0.06, metalness=0.0, clearcoat=0.9),
        material("van-lamp", "Lamp lens", rgba(255, 246, 222), [rgba(178, 40, 36)],
                 roughness=0.08, metalness=0.0, emissive=rgba(255, 246, 222), emissive_intensity=1.2, clearcoat=1.0,
                 local_overrides=[override("tail-lamp", "the rear cluster is red, not white", albedo=rgba(178, 40, 36))]),
        material("van-tyre", "Tyre rubber", TYRE, [rgba(58, 58, 62)], roughness=0.92, metalness=0.0),
        material("van-steel-wheel", "Steel wheel", rgba(52, 54, 58), [rgba(96, 98, 102)],
                 roughness=0.55, metalness=0.8,
                 local_overrides=[override("steel-dish", "the pressed dish is duller than an alloy", roughness=0.6)]),
    ]

    reps = [
        {"id": "van-wheels", "description": "four steel road wheels",
         "count": 4, "axis": "xz", "spacing": 0.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "tyre torus plus steel dish", "componentRefs": ["wheel-set"]},
        {"id": "body-rib-set", "description": "horizontal ribs pressed along the cargo flanks",
         "count": 6, "axis": "y", "spacing": 0.34, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "long shallow ridge", "componentRefs": ["cargo-box"]},
        {"id": "grille-slat-set", "description": "horizontal bars in the front grille and bumper intake",
         "count": 10, "axis": "y", "spacing": 0.045, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "slat bar", "componentRefs": ["grille", "front-bumper"]},
        {"id": "wheel-nut-ring", "description": "exposed nuts around each hub",
         "count": 20, "axis": "z", "spacing": 72.0, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "hex nut", "componentRefs": ["wheel-set"]},
    ]

    details = [
        detail("d-proportion", "contour", "tall cargo box stepping up behind a low raked cab",
               (0.05, 0.1, 0.9, 0.8), "macro", "the van's whole read at distance", "cab-to-box-step", 0.95, "zones/zone-r0c1.png"),
        detail("d-cladding", "decal", "dark unpainted bumper and rubbing strip against the white body",
               (0.05, 0.55, 0.9, 0.3), "macro", "two-tone identity", "cladding-scuff", 0.93, "zones/zone-r2c0.png"),
        detail("d-mirror", "contour", "large twin-glass mirror on a black arm standing clear of the cab",
               (0.42, 0.36, 0.18, 0.18), "meso", "distinctive commercial-vehicle silhouette break", "mirror-twin-glass", 0.92, "zones/zone-r1c1.png"),
        detail("d-louvres", "groove", "two louvred vent panels pressed into the short bonnet",
               (0.12, 0.42, 0.34, 0.1), "micro", "confirms the stubby bonnet", "bonnet-louvres", 0.9, "zones/zone-r1c0.png"),
        detail("d-grille-slats", "linework", "horizontal slatted grille between the headlamps",
               (0.06, 0.55, 0.34, 0.12), "meso", "front-end identity", "grille-slats", 0.9, "zones/zone-r1c0.png"),
        detail("d-headlamp", "gloss", "swept headlamp wrapping from nose into wing",
               (0.04, 0.5, 0.3, 0.1), "meso", "shape reads as modern commercial", "lamp-swept-tail", 0.88, "zones/zone-r1c0.png"),
        detail("d-ribs", "ridge", "long horizontal ribs pressed into the cargo flanks",
               (0.5, 0.25, 0.45, 0.35), "meso", "stops the big flank reading as a blank slab", "body-rib", 0.87, "zones/zone-r1c2.png"),
        detail("d-slidingdoor", "linework", "sliding door shut line with its track running back along the flank",
               (0.5, 0.2, 0.4, 0.4), "meso", "identifies it as a panel van", "door-track", 0.86, "zones/zone-r1c2.png"),
        detail("d-steelwheels", "contour", "plain black steel wheels, not alloys",
               (0.35, 0.62, 0.5, 0.28), "meso", "commercial rather than passenger", "steel-dish", 0.9, "zones/zone-r2c1.png"),
        detail("d-wipers", "linework", "two long wipers parked across the screen base",
               (0.15, 0.35, 0.4, 0.1), "micro", "scale cue on a large screen", "wiper-pair", 0.82, "zones/zone-r1c0.png"),
        detail("d-taillamp", "emissive", "tall red lamp cluster at the rear corner",
               (0.86, 0.38, 0.12, 0.16), "micro", "the only saturated colour on the body", "tail-lamp", 0.8, "zones/zone-r1c2.png"),
        detail("d-seams", "groove", "shut lines around the cab doors and rear doors",
               (0.3, 0.2, 0.6, 0.5), "micro", "panel separation on a large white body", "cab-door-shut", 0.84, "zones/zone-r1c1.png"),
    ]

    views = [
        view("full-object", "three-quarter front-left view of the van", (0.02, 0.05, 0.96, 0.9), 0.95),
        view("zone-r0c1", "roofline and cab-to-box step", (0.33, 0.0, 0.34, 0.34), 0.9),
        view("zone-r1c0", "bonnet louvres, grille, headlamp and bumper", (0.0, 0.33, 0.34, 0.34), 0.94),
        view("zone-r1c1", "cab door, mirror and shut lines", (0.33, 0.33, 0.34, 0.34), 0.9),
        view("zone-r1c2", "cargo flank, ribs, sliding door and tail lamp", (0.67, 0.33, 0.34, 0.34), 0.88),
        view("zone-r2c0", "lower cladding and front valance", (0.0, 0.67, 0.34, 0.34), 0.86),
        view("zone-r2c1", "front wheel and steel dish", (0.33, 0.67, 0.34, 0.34), 0.88),
    ]

    targets = [
        target("van-massing", "Tall cargo box behind a low raked cab", "critical",
               ["the roof steps up behind the windscreen into a tall box that dominates the volume",
                "the cab nose is short and steeply raked, not a flat wall"],
               0.72, ["one uniform box", "cab and cargo the same height"]),
        target("two-tone-cladding", "Dark unpainted cladding against white body", "critical",
               ["bumper, valance and a flank rubbing strip are dark and matte against the white panels"],
               0.7, ["whole body one colour", "cladding painted rather than matte plastic"]),
        target("commercial-front", "Slatted grille, swept lamps, big mirrors", "critical",
               ["a slatted grille sits between two swept headlamps",
                "large twin-glass mirrors stand clear of the cab on arms"],
               0.7, ["mirrors missing", "car-style round lamps"]),
        target("flank-relief", "Ribs, sliding door and track", "important",
               ["horizontal ribs and a sliding-door shut line break up the cargo flank"],
               0.62, ["flank is a blank slab"]),
        target("steel-wheels", "Plain steel wheels", "important",
               ["wheels read as plain pressed steel dishes with exposed nuts, not alloys"],
               0.6, ["alloy spokes on a commercial van"]),
    ]

    patch = {
        "objectClass": {
            "primaryType": "high-roof panel van",
            "primaryDomain": "object",
            "formLanguage": ["tall ribbed cargo box", "short raked cab nose", "unpainted lower cladding", "cantilevered mirror arms"],
            "structureKind": ["box-on-cab commercial body", "bilateral symmetry about the centreline"],
            "motionPotential": ["wheel rotation", "sliding side door", "cab door hinge"],
            "materialFamilies": ["solid white clearcoat paint", "matte black plastic cladding", "tinted glass", "lamp lens", "tyre rubber", "pressed steel wheel"],
            "notes": "White high-roof panel van, three-quarter front-left. Dark grey bumper and rubbing strip, slatted grille between swept lamps, bonnet louvres, twin-glass mirrors on arms, ribbed flanks with a sliding door, plain steel wheels.",
        },
        "complexity": {
            "tier": "complex",
            "scores": {"silhouetteComplexity": 0.6, "componentCount": 0.75, "hierarchyDepth": 0.68,
                       "repetitionDensity": 0.72, "materialLayerCount": 0.75, "localDetailDensity": 0.72,
                       "occlusionRisk": 0.6, "actionReadinessNeed": 0.66},
            "estimatedCounts": {"macroComponents": 3, "mesoComponents": 9, "microFeatureGroups": 2, "materialLayers": 6, "repetitionSystems": 4},
            "reasoning": [
                "Simple massing but the identity is carried by cladding, ribs and applied hardware.",
                "Four repetition systems: wheels, ribs, grille slats, wheel nuts.",
                "Gameplay obstacle: the collision contract fixes the overall box.",
            ],
        },
        "unknownsToResolveBeforeImplementation": [],
        "approximations": [
            "The rear doors and rear lamps are hidden; they are inferred from the visible rear corner and the body's panel language.",
            "The far (right) flank is hidden and is mirrored from the near side, including the sliding door.",
            "The cab interior is modelled as an opaque dark volume behind the glass.",
            "Dimensions are dictated by OBSTACLES.van (half [1.0, 1.2, 2.35], roof 2.46), not by the reference's own proportions.",
        ],
    }
    return comps, mats, reps, details, views, targets, patch


# --------------------------------------------------------------------------- traffic cone
def traffic_cone():
    """OBSTACLES.cone — half [0.28, 0.34, 0.28], centreY 0.34, breakable by the dash boost."""
    orange = rgba(232, 92, 26)
    orange_dk = rgba(168, 58, 12)
    band = rgba(238, 236, 230)
    base_dk = rgba(38, 38, 41)

    comps = [
        comp("root", "Traffic Cone", "macro", "body", "lathe", "continuous-sculpt",
             "a moulded cone is one continuous revolved surface from base fillet to tip; a stack of cylinders would step the taper",
             (0.56, 0.68, 0.56), "cone-plastic",
             recipe(orange, orange_dk, "plastic", 0.92),
             animation_role="root", position=(0, 0.34, 0),
             sockets=(("tip", (0, 0.68, 0), "cone apex"), ("groundContact", (0, 0, 0), "base contact plane")),
             collider={"type": "box", "offset": [0, 0, 0], "scale": [0.56, 0.68, 0.56], "isTrigger": False,
                       "notes": "mirrors OBSTACLES.cone half-extents; breakable — the dash boost smashes it"},
             local_features=[
                 feature("taper-profile", "the wall tapers from a wide skirt to a small rounded tip", "base radius 0.13 to tip radius 0.022 over 0.62 m"),
                 feature("base-fillet", "the cone flares into the base slab with a soft fillet", "0.05 m fillet radius"),
                 feature("tip-aperture", "the apex is open — the moulding is hollow, with a visible rim and bore", "0.030 m outer rim, 0.018 m bore, wall 0.006 m"),
             ]),

        comp("base-slab", "Base slab", "macro", "support", "box", "assembled-solid",
             "a separately moulded square slab the cone stands on, with its own chamfer and grip pattern",
             (0.56, 0.06, 0.56), "cone-base",
             recipe(base_dk, rgba(60, 60, 64), "rubber", 0.9),
             parent="root", position=(0, -0.31, 0),
             attachment=attach("root", "groundContact", (0, -0.34, 0), (0, -0.28, 0),
                               "moulded-continuous", 0.02, normal=(0, 1, 0)),
             local_features=[
                 feature("base-chamfer", "the slab edges are chamfered all round", "0.012 m chamfer"),
                 feature("base-grip", "chevron grip ribs radiate across the slab top face", "angled ribs at 0.035 m pitch, mirrored about each edge"),
             ]),

        # ---- meso
        comp("reflective-band", "Reflective band", "meso", "rib", "lathe", "conforming-shell",
             "a sleeve wrapped around the cone, conforming to its taper rather than sitting flat",
             (0.36, 0.13, 0.36), "cone-band",
             recipe(band, rgba(190, 188, 182), "plastic", 0.9),
             parent="root", position=(0, 0.14, 0),
             attachment=attach("root", "tip", (0, 0.08, 0), (0, 0.21, 0),
                               "moulded-continuous", 0.01, normal=(0, 1, 0), evidence=["zone-r1c1"]),
             local_features=[
                 feature("band-edges", "the sleeve's top and bottom edges stand very slightly proud", "0.002 m lip"),
                 feature("band-retro", "the sleeve is retroreflective and reads brighter than the plastic", "low roughness, high backscatter"),
             ]),

        comp("tip-collar", "Open tip collar", "meso", "connector", "lathe", "continuous-sculpt",
             "the apex terminates in an open rim: a revolved lip around a bore, which is what makes it read as a hollow moulding",
             (0.06, 0.05, 0.06), "cone-plastic",
             recipe(orange_dk, orange, "plastic", 0.9),
             parent="root", position=(0, 0.33, 0),
             attachment=attach("root", "tip", (0, 0.30, 0), (0, 0.35, 0),
                               "moulded-continuous", 0.008, normal=(0, 1, 0), evidence=["zone-r0c1"]),
             local_features=[
                 feature("tip-bore", "an open bore runs down into the cone", "0.018 m radius aperture"),
                 feature("tip-rim-wear", "the rim is scuffed darker than the surrounding plastic", "albedo darkening at the lip"),
             ]),

        comp("mid-step-ring", "Mid step ring", "meso", "rib", "lathe", "continuous-sculpt",
             "a raised ring moulded around the lower cone where the wall thickness steps",
             (0.24, 0.05, 0.24), "cone-plastic",
             recipe(orange, orange_dk, "plastic", 0.88),
             parent="root", position=(0, -0.10, 0),
             attachment=attach("root", "groundContact", (0, -0.13, 0), (0, -0.07, 0),
                               "moulded-continuous", 0.01, normal=(0, 1, 0), evidence=["zone-r1c1"]),
             local_features=[feature("step-ring-shoulder", "the ring stands proud of the taper with a soft shoulder", "0.008 m proud, 0.02 m fillet")]),

        comp("skirt", "Base skirt", "meso", "rib", "lathe", "continuous-sculpt",
             "the flared foot of the cone where it meets the slab, a continuous curve not a step",
             (0.30, 0.08, 0.30), "cone-plastic",
             recipe(orange, orange_dk, "plastic", 0.9),
             parent="root", position=(0, -0.26, 0),
             attachment=attach("root", "groundContact", (0, -0.30, 0), (0, -0.22, 0),
                               "moulded-continuous", 0.015, normal=(0, 1, 0)),
             local_features=[feature("skirt-flare", "the wall flares out sharply into the slab", "radius growing 0.10 to 0.15 m over 0.08 m")]),

        # ---- micro
        comp("wear-set", "Wear set", "micro", "socket", "instanced-cluster", "surface-relief",
             "scuffs and grime picked up from being knocked about on a worksite",
             (0.02, 0.02, 0.002), "cone-plastic",
             recipe(rgba(200, 90, 40), rgba(70, 60, 55), "plastic", 0.78),
             parent="root", position=(0, 0, 0),
             attachment=attach("root", "groundContact", (-0.28, -0.34, -0.28), (0.28, 0.34, 0.28),
                               "engraved-groove", 0.002, normal=(0, 1, 0)),
             local_features=[
                 feature("scuff-marks", "pale scuffs where the cone has been scraped", "albedo lift along the taper"),
                 feature("base-grime", "dirt collected around the base fillet", "AO-correlated darkening"),
             ]),
    ]

    mats = [
        material("cone-plastic", "Cone plastic", orange, [orange_dk, rgba(248, 132, 60)],
                 roughness=0.58, metalness=0.0,
                 local_overrides=[
                     override("scuff-marks", "scuffs go paler and slightly smoother", albedo=rgba(240, 140, 90), roughness=0.5),
                     override("base-grime", "grime darkens the base fillet", roughness=0.72),
                 ],
                 notes="soft moulded PVC: zero metalness, mid roughness, slight sheen on the taper"),
        material("cone-band", "Reflective sleeve", band, [rgba(190, 188, 182)],
                 roughness=0.34, metalness=0.05,
                 local_overrides=[override("band-retro", "retroreflective sheeting reads brighter than its surroundings", roughness=0.28)]),
        material("cone-base", "Base rubber", base_dk, [rgba(60, 60, 64)],
                 roughness=0.86, metalness=0.0,
                 local_overrides=[override("base-grip", "grip ribs catch a slight highlight", roughness=0.8)]),
    ]

    reps = [
        {"id": "base-chevron-ribs", "description": "chevron grip ribs radiating across the base slab",
         "count": 48, "axis": "surface", "spacing": 0.035, "realization": "instanced-geometry", "buildsGeometry": True,
         "geometry": "angled rib", "componentRefs": ["base-slab"]},
    ]

    details = [
        detail("d-taper", "contour", "continuous taper from a wide skirt to a rounded tip",
               (0.2, 0.05, 0.6, 0.85), "macro", "the cone's entire silhouette", "taper-profile", 0.96, "zones/zone-r1c1.png"),
        detail("d-band", "decal", "wide off-white reflective sleeve around the upper cone",
               (0.25, 0.28, 0.5, 0.2), "macro", "the defining two-tone marking", "band-retro", 0.95, "zones/zone-r1c1.png"),
        detail("d-base", "contour", "square dark rubber slab the cone stands on",
               (0.1, 0.75, 0.8, 0.2), "macro", "footprint and stability read", "base-chamfer", 0.93, "zones/zone-r2c1.png"),
        detail("d-fillet", "bevel", "soft fillet where the cone flares into the slab",
               (0.2, 0.68, 0.6, 0.14), "meso", "stops the cone looking stuck onto a plate", "base-fillet", 0.88, "zones/zone-r2c1.png"),
        detail("d-tip", "hole", "the apex is an open bore ringed by a moulded rim",
               (0.44, 0.05, 0.14, 0.08), "meso", "reads as a hollow moulding rather than a solid cone", "tip-bore", 0.92, "zones/zone-r0c1.png"),
        detail("d-stepring", "ridge", "raised ring moulded around the lower cone",
               (0.3, 0.55, 0.42, 0.08), "meso", "breaks the long taper", "step-ring-shoulder", 0.88, "zones/zone-r1c1.png"),
        detail("d-scuff", "scratch", "pale scuffs and grime from site use",
               (0.2, 0.2, 0.6, 0.6), "micro", "keeps the plastic from reading as new CG", "scuff-marks", 0.78, "zones/zone-r1c0.png"),
        detail("d-grip", "ridge", "chevron grip ribs radiating across the base slab",
               (0.15, 0.62, 0.7, 0.26), "meso", "base reads as moulded rubber, not a painted box", "base-grip", 0.9, "zones/zone-r2c1.png"),
    ]

    views = [
        view("full-object", "three-quarter view of the cone", (0.05, 0.03, 0.9, 0.94), 0.95),
        view("zone-r0c1", "cone tip", (0.33, 0.0, 0.34, 0.34), 0.88),
        view("zone-r1c0", "left taper and scuffing", (0.0, 0.33, 0.34, 0.34), 0.84),
        view("zone-r1c1", "reflective band on the taper", (0.33, 0.33, 0.34, 0.34), 0.95),
        view("zone-r2c1", "base slab, fillet and grip", (0.33, 0.67, 0.34, 0.34), 0.9),
    ]

    targets = [
        target("cone-taper", "Continuous taper with a rounded tip", "critical",
               ["the wall tapers smoothly from skirt to tip with no visible steps",
                "the apex is rounded, and the taper holds up when orbited"],
               0.75, ["stacked cylinders", "sharp geometric point"]),
        target("reflective-band", "Single off-white reflective sleeve", "critical",
               ["exactly one wide pale band wraps the upper cone and conforms to the taper"],
               0.75, ["band missing", "band floats off the surface", "more than one band"]),
        target("open-apex", "Open hollow apex", "important",
               ["the tip terminates in a visible rim around an open bore, not a solid point"],
               0.6, ["solid rounded tip"]),
        target("base-slab", "Square dark base with a fillet", "important",
               ["a square dark slab under the cone, joined by a soft fillet rather than a hard step"],
               0.65, ["no base", "cone sits on a plain flat disc"]),
    ]

    patch = {
        "objectClass": {
            "primaryType": "traffic delineator cone",
            "primaryDomain": "object",
            "formLanguage": ["continuous revolved taper", "open hollow apex", "conforming reflective sleeve", "chevron-ribbed base slab"],
            "structureKind": ["single revolved body on a slab", "rotationally symmetric about the vertical axis"],
            "motionPotential": ["topple and roll when struck", "shatter into fragments under the dash boost"],
            "materialFamilies": ["moulded PVC", "retroreflective sheeting", "base rubber"],
            "notes": "Orange moulded cone with a single wide off-white reflective sleeve on the upper taper, an OPEN hollow apex ringed by a moulded rim, a raised step ring around the lower cone, and a square dark rubber base carrying radiating chevron grip ribs, joined by a soft fillet.",
        },
        "complexity": {
            "tier": "moderate",
            "scores": {"silhouetteComplexity": 0.3, "componentCount": 0.3, "hierarchyDepth": 0.28,
                       "repetitionDensity": 0.3, "materialLayerCount": 0.4, "localDetailDensity": 0.42,
                       "occlusionRisk": 0.2, "actionReadinessNeed": 0.55},
            "estimatedCounts": {"macroComponents": 2, "mesoComponents": 3, "microFeatureGroups": 1, "materialLayers": 3, "repetitionSystems": 1},
            "reasoning": [
                "A single revolved form; complexity is in the taper profile and the conforming band.",
                "Rotational symmetry means the hidden side is genuinely known, unlike the vehicles.",
                "Breakable in gameplay, so it needs fracture-ready grouping.",
            ],
        },
        "unknownsToResolveBeforeImplementation": [],
        "approximations": [
            "Only the near two faces of the base slab are visible; the chevron rib pattern is mirrored onto the far faces.",
            "The underside of the base slab is not visible and is assumed flat.",
            "Dimensions are dictated by OBSTACLES.cone (half [0.28, 0.34, 0.28]), not by the reference's own proportions.",
        ],
    }
    return comps, mats, reps, details, views, targets, patch


BUILDERS = {
    "city-car": ("City Car", city_car),
    "delivery-van": ("Delivery Van", delivery_van),
    "traffic-cone": ("Traffic Cone", traffic_cone),
}


def build(asset_id: str) -> None:
    name, builder = BUILDERS[asset_id]
    comps, mats, reps, details, views, targets, patch = builder()
    asset_dir = OUT / asset_id
    assessment_path = asset_dir / "assessment.json"
    spec_path = asset_dir / "sculpt-spec.json"

    assessment = json.loads(assessment_path.read_text())
    pre = assessment["preSpecAssessment"]
    pre["objectClass"] = patch["objectClass"]
    complexity = patch["complexity"]
    complexity["scores"] = {k: int(round(v * 3)) for k, v in complexity["scores"].items()}
    pre["complexity"] = complexity
    pre["unknownsToResolveBeforeImplementation"] = patch["unknownsToResolveBeforeImplementation"]
    pre["approximations"] = patch["approximations"]
    pre["detailInventory"]["scanMethod"] = "grid-3x3 zone scan plus full-frame inspection"
    pre["detailInventory"]["details"] = details
    assessment_path.write_text(json.dumps(assessment, indent=2) + "\n")

    subprocess.run(
        [sys.executable, str(SKILL / "forge" / "stage2_spec" / "new_sculpt_spec.py"), name,
         "--image", f"assets/img2threejs/{asset_id}.png",
         "--assessment", str(assessment_path), "--out", str(spec_path), "--force"],
        cwd=ROOT, check=True, capture_output=True,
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
        {"id": "match", "description": "reference-matched three-quarter front", "azimuth": 35, "elevation": 15,
         "purpose": "direct reference comparison"},
        {"id": "orbitLeft", "description": "orbited left profile", "azimuth": -75, "elevation": 12,
         "purpose": "verify the form is volumetric, not a flat card"},
        {"id": "orbitRear", "description": "orbited rear three-quarter", "azimuth": 160, "elevation": 20,
         "purpose": "expose the inferred rear, which the single reference never shows"},
        {"id": "orbitTop", "description": "raised three-quarter", "azimuth": 35, "elevation": 55,
         "purpose": "check the roof, which the player sees when landing on it"},
    ]
    spec["lightingFromPhoto"] = [
        {"id": "key", "type": "directional", "description": "broad soft key from upper left producing the dominant "
         "terminator across the bonnet and roof", "intensity": 4.0, "colorTemperature": "neutral 6000K",
         "evidenceRefs": ["full-object"]},
        {"id": "fill", "type": "hemisphere", "description": "large ambient fill from the seamless light-grey backdrop, "
         "lifting shadow-side panels without a second terminator", "intensity": 2.2,
         "colorTemperature": "cool 7000K", "evidenceRefs": ["full-object"]},
        {"id": "rim", "type": "directional", "description": "weak rear rim separating the silhouette from the backdrop",
         "intensity": 1.5, "colorTemperature": "neutral 6500K", "evidenceRefs": ["full-object"]},
        {"id": "contact", "type": "shadow", "description": "soft contact shadow under the object; no cast shadow "
         "reaches the backdrop", "intensity": 0.5, "evidenceRefs": ["full-object"]},
        {"id": "exposure", "type": "camera", "description": "ACES filmic tone mapping, exposure 1.1, no blowout on the "
         "brightest paint highlight", "evidenceRefs": ["full-object"]},
    ]
    spec_path.write_text(json.dumps(spec, indent=2) + "\n")
    print(f"authored {asset_id}: {len(comps)} components, {len(mats)} materials, "
          f"{len(reps)} repetition systems, {len(details)} details")


if __name__ == "__main__":
    for asset in sys.argv[1:] or list(BUILDERS):
        build(asset)
