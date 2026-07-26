# Image prompts for game assets (ChatGPT → img2threejs)

Every prompt below is written for the same pipeline as `assets/img2threejs/magnetic-powerup.png`:
one isolated object, neutral studio background, 3/4 view, no text — the shape the
image-to-3D stage needs.

## How to use

1. Paste the **Standing style block** once as the first message in a fresh ChatGPT chat.
2. Then paste one **asset prompt** per image request.
3. Save the result as `assets/img2threejs/<kebab-name>.png`.

Dimensions in the prompts are the real collision extents from
[GameConfig.ts](src/config/GameConfig.ts) and [Obstacles.ts](src/entities/Obstacles.ts) —
they keep proportions correct so the converted mesh drops in at scale 1.

---

## Standing style block

```text
You are generating reference images for a stylized 3D game asset pipeline. For every
request that follows, produce ONE image with these fixed rules:

RENDER STYLE
- Stylized realism, AAA mobile-game asset: chunky readable forms, wide bevels and
  chamfers on every hard edge, slight exaggeration of proportions, clean panel lines.
- Physically based materials: correct roughness/metalness, subtle edge wear, light
  cavity dirt. No hyper-photoreal grime, no cartoon outlines, no cel shading.
- Colors saturated but not neon; values well separated so the silhouette reads at
  thumbnail size.

CAMERA + FRAMING
- Single object, centered, fully inside frame with ~8% margin. Nothing cropped.
- Three-quarter view: yaw about 35 degrees, pitch about 15 degrees above the object.
- Straight perspective lens, ~40mm equivalent, no fisheye, no dutch tilt.
- Square 1:1 aspect, high resolution.

LIGHTING + BACKGROUND
- Soft three-point studio lighting: broad key from upper left, fill from lower right,
  faint rim from behind. Everything readable — no crushed blacks, no blown highlights.
- Seamless flat light-grey background (#f0f0f0). Only a soft contact shadow directly
  under the object.
- No depth of field, no motion blur, no bloom, no lens flare, no vignette.

FORBIDDEN
- No text, letters, numbers, logos, watermarks or UI.
- No ground props, no environment, no other objects, no people (unless the prompt is a
  character), no turnaround sheets, no multiple views, no collage, no grid.
```

---

## 1. Obstacles

### 1.1 Subway train car — silver (parked)

```text
A stylized subway train car, single carriage, 2.1 m wide x 3.4 m tall x 18 m long,
shown three-quarter from the front-left so the full length recedes into the frame.
Brushed silver-white painted steel body (#b9c3cc) with a horizontal dark blue accent
stripe along the window line, riveted panel seams, wide corrugated ribs along the
lower flank. Dark charcoal skirt (#25262b) hiding the bogies, chunky steel wheels
just visible. Row of large rounded rectangular windows with dark tinted glass
(#0d1b26), pale off-white front cab face (#e8e9ec) with two red tail lamps. Roof is
flat and walkable with low ventilation grilles and two boxy air-conditioning units.
Slight edge wear on the roof and door frames.
```

### 1.2 Subway train car — yellow (moving)

```text
Same stylized subway carriage as the silver one but 14 m long and painted warm
mustard yellow (#d9b13f) with a black stripe under the windows and a black cab face.
Three-quarter front-left view. Dark charcoal underskirt, tinted windows, two red
tail lamps, flat walkable roof with vents and two AC boxes. Chipped paint at the
door edges and roof corners.
```

### 1.3 Subway train car — red (oncoming)

```text
Same stylized subway carriage, 14 m long, painted deep brick red (#a8493f), shown
three-quarter from the FRONT so the cab face dominates. Two large warm-white
headlamps (#fff3d0) glowing, a chrome cow-catcher style bumper strip low on the nose,
a single wide destination window with dark tinted glass, and a hazard-striped lower
edge. Dark charcoal skirt, roof vents visible in perspective.
```

### 1.4 City car

```text
A stylized compact city hatchback, 1.9 m wide x 1.6 m tall x 4.1 m long, three-quarter
front-left view. Deep red painted steel body (#b4342c) with rounded chunky proportions,
short overhangs, wide fenders, fat low-profile tyres on simple five-spoke rims. Dark
tinted glass (#1d2830), chrome door handles and window trim, warm-white headlights
(#fff0cc), flat roof that a runner could land on. Clean bodywork with soft ambient
occlusion in the panel gaps.
```

### 1.5 Delivery van

```text
A stylized delivery van, 2.0 m wide x 2.4 m tall x 4.7 m long, three-quarter front-left
view. Off-white painted panels (#dedee2) with a boxy tall cargo body, rounded cab nose,
sliding side door with a recessed track, twin rear doors hinted at the back. Dark grey
bumpers and mirrors, tinted windscreen, warm headlamps, black steel wheels. No branding
or lettering anywhere on the panels.
```

### 1.6 Low roll-under barrier

```text
A stylized construction barrier, 2.04 m wide x 0.68 m tall, three-quarter front view.
Yellow and black diagonal hazard-striped horizontal panel (#f2c400 / #1c1c1e) in a
tubular steel frame, mounted on two dark grey A-frame legs (#3a3a3e) with rubber feet.
A second rusted sheet-metal panel below the striped one. Scuffed paint, chipped stripe
edges, light rust bloom at the weld points.
```

### 1.7 High jump-over barrier

```text
A stylized low construction barricade, 2.04 m wide x 1.24 m tall, three-quarter front
view. Yellow and black diagonal hazard-striped board (#f2c400 / #1c1c1e) in a welded
steel tube frame with two splayed dark grey legs and heavy rubber feet, plus a rusted
metal kick-plate along the bottom. Worn stripes, dented tube corners.
```

### 1.8 Overhead beam

```text
A stylized overhead maintenance gantry beam: a single horizontal I-beam 2.24 m wide and
0.5 m deep painted burnt orange with off-white hazard chevrons (#e04a2f / #f2e6d8),
carried on two square rusted steel posts 2.4 m tall. Three-quarter front view, the whole
gantry visible including both feet. Peeling paint, rust streaks running down from the
bolted flange plates.
```

### 1.9 Traffic cone

```text
A stylized traffic cone, 0.56 m wide at the base and 0.68 m tall, three-quarter view.
Bright orange soft plastic body (#f05a1e) with one wide off-white reflective band
(#f2f2f2) near the top, chunky square dark grey rubber base (#27272a) with a moulded
grip pattern. Slightly worn, scuffed at the base rim, dusty at the tip.
```

### 1.10 Trash bag pile

```text
A stylized pile of three tied refuse sacks, 1.1 m wide x 0.68 m tall, three-quarter
view. Matte dark charcoal plastic (#24262c) with soft creased folds, taut bulges where
the contents press out, tied gathered necks with short knotted ears. Rounded blobby
silhouette, slight sheen on the fold ridges.
```

### 1.11 Track switch box

```text
A stylized trackside signal relay cabinet, 1.2 m wide x 1.5 m tall x 0.9 m deep,
three-quarter front view. Faded olive-green painted steel body (#5c6b58) with a bolted
access door, recessed hinges, a latch handle, and vertical vent louvres. Rusted sheet
metal roof cap overhanging the sides, a small round green indicator lamp glowing
(#35d07f) beside the door, thick conduit pipes leaving the base. Rust runs under the
roof lip, paint chipped at the door corners.
```

### 1.12 Launch ramp

```text
A stylized wedge-shaped launch ramp, 2.1 m wide x 1.4 m tall x 1.9 m deep, three-quarter
front view. Steel plate deck angled up towards the viewer with a diamond-plate tread
pattern, painted blue with off-white hazard chevrons pointing up the slope
(#2f6fb2 / #dbe4ec). Chunky welded tube side rails, a boxed support truss underneath,
heavy flat feet. Scuffed tyre marks worn along the middle of the deck.
```

---

## 2. Pickups and power-ups

Crate colors come from [Pickups.ts](src/entities/Pickups.ts).

### 2.1 Coin

```text
A stylized game coin, thick disc 0.6 m across and 0.12 m deep, floating, three-quarter
view tilted so both the face and the rim are visible. Polished gold (#ffc632) with a
warm inner emissive glow, deep beveled rim with a milled edge, raised concentric ring
on the face and an embossed abstract lightning-bolt-free geometric emblem in the centre.
No letters or numbers. Bright specular highlight along the top rim.
```

### 2.2 Power-up crate — magnet (pink)

```text
A stylized floating power-up crate, cube 0.9 m per side with heavily chamfered corners,
three-quarter view. Dark gunmetal shell (#2a2c33) split into armour plates with a
glowing core seam running around the middle, corner brackets held by hex bolts, four
short landing skids. The core glow and the emblem panel on the front face are hot pink
(#ff4d6d); the front panel carries an embossed horseshoe-magnet icon. Soft emissive
bloom-free glow spilling onto the surrounding plates.
```

### 2.3 Power-up crate — jetpack (blue)

```text
Same stylized dark gunmetal power-up crate, cube 0.9 m with chamfered corners,
three-quarter view. Glowing seam and front emblem panel in bright sky blue (#3ba7ff);
the front panel carries an embossed jetpack icon — twin thruster cylinders with a
flame notch. Hex bolts, corner brackets, landing skids as before.
```

### 2.4 Power-up crate — shield (green)

```text
Same stylized dark gunmetal power-up crate, cube 0.9 m with chamfered corners,
three-quarter view. Glowing seam and front emblem panel in emerald green (#35d07f);
the front panel carries an embossed heater-shield icon with a raised centre spine.
```

### 2.5 Power-up crate — score x2 (amber)

```text
Same stylized dark gunmetal power-up crate, cube 0.9 m with chamfered corners,
three-quarter view. Glowing seam and front emblem panel in warm amber (#ffc93c); the
front panel carries an embossed multiplier symbol — a bold geometric cross/star glyph,
no letters or digits.
```

### 2.6 Power-up crate — score x3 (violet)

```text
Same stylized dark gunmetal power-up crate, cube 0.9 m with chamfered corners,
three-quarter view. Glowing seam and front emblem panel in electric violet (#c86bff);
the front panel carries an embossed triple-chevron glyph stacked vertically. No letters
or digits.
```

### 2.7 Hoverboard

```text
A stylized hoverboard, 1.4 m long x 0.5 m wide x 0.14 m thick, floating level, seen
three-quarter from front-left and slightly above. Rounded surfboard-like deck with a
grippy dark textured top pad, glossy teal painted underside with white geometric racing
graphics, thick chamfered rim. Four recessed circular repulsor pods in the underside
glowing cyan, small vent slots along the flanks, a chrome kicktail bumper at the rear.
```

### 2.8 Jetpack

```text
A stylized backpack jetpack, 0.7 m wide x 0.9 m tall x 0.35 m deep, three-quarter rear
view. Two chunky rounded fuel cylinders painted safety orange (#f05a1e) with white
banding, mounted on a dark gunmetal spine plate with padded black shoulder straps and a
chest clip. Twin downward-angled thruster nozzles with heat-blued metal lips and a faint
blue emissive glow inside, hex-bolted collars, small pressure gauge blister on the side.
```

### 2.9 Shield emitter

```text
A stylized shield generator device, a 0.5 m disc-shaped puck floating upright,
three-quarter view. Dark gunmetal housing with three radial armour fins, a central
lens ring glowing emerald green (#35d07f), concentric energy grooves in the face, hex
bolts around the rim. Faint green emissive rim light on the fin edges.
```

### 2.10 Boost / dash canister

```text
A stylized speed-boost canister, cylinder 0.35 m across x 0.7 m tall, floating upright,
three-quarter view. Polished steel body with a wrapped hazard band, a transparent
window strip showing churning bright cyan energy inside, heavy screw-cap top with a
pressure valve, chunky base collar with three stubby feet. Cyan emissive light spilling
from the window onto the steel.
```

---

## 3. Characters

Eight shop skins from [Skins.ts](src/shop/Skins.ts). All are for a runner rig, so ask for
a neutral A-pose full-body shot — that converts far better than an action pose.

**Append this to each character prompt:**

```text
Full body, head to feet, standing in a relaxed A-pose, arms slightly away from the body,
feet shoulder-width apart, facing three-quarter left, head level and looking forward.
Stylized game character proportions: about 7 heads tall, slightly oversized hands, feet
and head, simplified facial features, no facial hair detail. Clean seamless light-grey
background, soft studio lighting, contact shadow only. No text, no logos, no props in
the hands, no background.
```

### 3.1 Jake — standard runner

```text
A stylized male teenage endless-runner character. Warm mid-brown skin (#c98d63), short
dark-brown hair (#2b2019) under a backwards yellow baseball cap. Golden-yellow tee
(#e4b23c) with a red trim collar (#d9403a), mid-blue cargo joggers (#3f6ea8) cuffed at
the ankle, chunky off-white high-top sneakers (#e8e8ea) with red laces. Cloth materials,
matte fabric, subtle fold shading.
```

### 3.2 Nova — hoodie

```text
A stylized young runner in an oversized hoodie, hood up over the head so the face is
shadowed but visible. Deep charcoal-purple hoodie with a lighter drawstring, black
tapered joggers, white chunky sneakers, and large over-ear headphones worn over the
hood in a bright magenta accent. Matte fleece cloth material with soft folds.
```

### 3.3 Rev — skater

```text
A stylized skater runner. Sleeveless graphite tee, baggy olive shorts over knee-length
socks, worn skate shoes. Bright lime skate helmet with a matte shell and chunky vents,
compact grey backpack with orange straps. Scuffed knees and shoe toes, canvas and
cotton materials.
```

### 3.4 Rin — courier

```text
A stylized bike-courier runner. Cropped weatherproof jacket in teal with reflective
piping on the sleeves, black tights with a utility strap on one thigh, low-cut trail
shoes. A large square courier backpack in dark slate on the back, and a burnt-orange
scarf wrapped once around the neck with a short tail. Technical nylon material, slight
sheen.
```

### 3.5 Volt — neon

```text
A stylized futuristic runner in a fitted black bodysuit with electric-cyan glowing
piping running down the arms, sides and shins, and a cropped magenta bomber jacket over
it. A wraparound visor across the eyes with a cyan emissive lens. Matte suit fabric,
glossy jacket, emissive strips reading as thin bright lines.
```

### 3.6 Unit 7 — hazmat

```text
A stylized hazmat-suited runner. Full sealed suit in safety yellow with grey rubber
seams, cuffs and boots, a chest-mounted control panel with small indicator lights. A
white rounded helmet with a wide amber visor, and a compact grey air-supply backpack
with two short hose runs to the helmet. Rubberised matte material, slight sheen on the
visor.
```

### 3.7 Chrome — robot

```text
A stylized humanoid robot runner. Polished chrome body panels over dark carbon joints,
segmented forearms and shins, exposed piston details at the knees and elbows. A smooth
domed chrome helmet-head with a single dark visor band and a thin whip antenna rising
from the left temple. High metalness, low roughness, crisp environment reflections.
```

### 3.8 Phantom — shadow runner

```text
A stylized shadowy runner. Matte near-black layered outfit with a deep hood pulled up,
face in darkness with two faint violet eye glows, a long tattered scarf trailing to one
side, wrapped forearms and soft-soled boots. Deep violet rim light along the hood and
shoulders separating the silhouette from the background. Light-absorbing matte cloth.
```

---

## 4. Environment

### 4.1 Rail track section

```text
A stylized section of subway track, 4 m wide x 6 m long, three-quarter view from above
at 30 degrees. Two polished steel rails on weathered dark timber sleepers set in coarse
grey ballast gravel (#4a4a4d), rail fastening clips and base plates on every sleeper,
rust-brown rail webs with mirror-polished running surfaces. Loose gravel scattered
between the sleepers.
```

### 4.2 Catenary pole with lamp

```text
A stylized trackside catenary mast, 0.3 m square x 6 m tall, shown three-quarter from
the front with the full pole in frame. Dark grey galvanised lattice steel column on a
concrete footing with anchor bolts, a horizontal cantilever arm near the top carrying a
tensioned contact wire stub, and a downward-angled industrial lamp head with a ribbed
aluminium shade and a warm-white emissive lens. Rust streaks at the bolted joints.
```

### 4.3 Station platform edge

```text
A stylized subway platform edge section, 3 m wide x 6 m long x 1 m tall, three-quarter
view. Cast concrete slab with a chipped nosing, a wide painted yellow safety line
(#f2c400) inset along the edge, tactile studded paving strip behind it, and a grimy
tiled riser face below with a dark skirting band. Grubby concrete, worn paint, subtle
stains under the lip.
```

### 4.4 Tunnel mouth

```text
A stylized subway tunnel portal, 9 m wide x 6 m tall, seen straight on and slightly
from the left. Arched concrete horseshoe opening with a heavy keystone rib, segmented
liner rings receding inside, a maintenance walkway ledge with pipe railing along the
right wall, thick cable bundles clipped to the wall, and two cyan emissive strip lights
running back into the dark. Damp streaks and efflorescence on the concrete.
```

### 4.5 City block building

```text
A stylized background city building block, 12 m wide x 30 m tall x 12 m deep,
three-quarter view, whole building in frame. Simple boxy massing with a setback at the
top third, flat tan concrete facade with a regular grid of recessed dark windows, a
darker banded ground floor with a canopy, and rooftop clutter — a water tank on a
lattice frame, two HVAC boxes, a stair bulkhead and a slim antenna mast. Low detail
density, readable at distance.
```

### 4.6 Rooftop water tank

```text
A stylized rooftop water tank, 2.5 m across x 4 m tall including the frame,
three-quarter view. Weathered timber-stave cylinder with three steel hoop bands and a
conical roof cap, sitting on a riveted steel lattice frame with cross-bracing and flat
feet. Rusted hoops, greyed silvered wood, a vertical pipe running down one side.
```

### 4.7 Overhead sign gantry

```text
A stylized trackside sign gantry, 4 m wide x 3.5 m tall, three-quarter view. Two square
steel posts carrying a horizontal truss, with a blank dark blue enamel sign panel hung
below and a small caged inspection lamp at one end. No text or symbols on the panel.
Galvanised metal with chipped paint and rust at the bolt flanges.
```

### 4.8 Trackside pipe rack

```text
A stylized trackside utility pipe rack, 1.5 m deep x 2 m tall x 6 m long, three-quarter
view. Steel bracket frames bolted to a low concrete wall, carrying four parallel pipes
of different diameters — two painted safety yellow, one rusted bare steel, one wrapped
in grey insulation with foil tape seams — plus a bundled cable tray above. Rust bleed
and dust on every surface.
```

---

## 5. Shop and UI props

### 5.1 Coin stack (shop icon)

```text
A stylized stack of five gold coins slightly fanned, total 0.8 m across, three-quarter
view from above at 30 degrees. Polished warm gold (#ffc632) with milled rims, deep
bevels and an embossed concentric emblem on the top face. No letters or numbers. Warm
inner glow and a bright rim highlight.
```

### 5.2 Upgrade token

```text
A stylized upgrade token, a hexagonal medallion 0.6 m across x 0.1 m thick, floating
upright, three-quarter view. Dark gunmetal body with a raised chevron-arrow emblem
pointing up, filled with emissive amber (#ffc93c), knurled rim, four hex bolts at
alternating corners. Slight edge wear on the raised chevron.
```

### 5.3 Hoverboard refill crate

```text
A stylized supply crate, 1 m cube with heavy chamfers, three-quarter view. Scuffed teal
painted steel with dark corner brackets, latched lid with two toggle clasps, moulded
grip recesses on the sides, a small hoverboard silhouette embossed on the lid in relief.
Chipped paint on the corners, light rust in the latch cavities.
```

---

## Notes for the conversion step

- Ask ChatGPT for **one asset per image**. Multi-object sheets break the img2threejs
  intake stage (`suitability` drops to `conditional`).
- If a result comes back cropped or on a busy background, re-prompt with
  *"regenerate: full object inside frame with margin, seamless flat light-grey
  background, nothing cropped"* rather than editing.
- Trains at 14–18 m are long; if the perspective compresses them too hard, add
  *"orthographic-leaning long lens, minimal perspective convergence"* to that prompt.
- Character A-pose beats an action pose for rigging — the running pose comes from
  [Poses.ts](src/entities/Poses.ts) at runtime.
