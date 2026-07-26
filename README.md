# Endless Subway Surfers

A three-lane endless runner in the browser. Dodge trains, cars and barriers, hoover up
coins, trigger power-ups, and spend what you collect on characters and gear.

Built with Three.js + TypeScript + Vite. **Everything you see is generated in code** —
there is not a single image, model or audio file in this repository. Meshes are built
from primitives, textures are painted to a `<canvas>` at load time, and all sound is
synthesised with WebAudio.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Then open <http://localhost:5180>.

```bash
npm run build
```

## Controls

| Action | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Switch lane | ← → or A D | Swipe left/right | D-pad / left stick |
| Jump | ↑ W Space | Swipe up or tap | A / up |
| Roll (fast-fall in the air) | ↓ S | Swipe down | B / down |
| Deploy hoverboard | H | Double swipe down | X |
| Dash boost | Shift or B | — | Y / RT |
| Pause | Esc or P | — | Start |

## Gameplay

**Speed** ramps from 13.5 to 34 m/s over about 4 km on an ease-out curve.

**Score** is distance × multiplier. The multiplier grows one step every 350 m you run
clean, resets when you take a hit, and stacks with any active x2/x3 pickup (capped at
x10). Near-misses and coins pay a bonus at the current multiplier.

**Obstacles** each declare the action that clears them, which is what lets the generator
check its own work:

| Obstacle | How you clear it |
| --- | --- |
| Parked train | Change lane, or ramp onto the roof and run along it |
| Moving / oncoming train | Change lane, on the clock |
| Low barrier, overhead beam | Roll |
| High barrier | Jump |
| Car | Jump onto the roof, or change lane |
| Van, switch box | Change lane |
| Cone, trash bags | Jump or change lane (the dash boost smashes straight through) |
| Ramp | Ride it — it launches you high enough to reach a train roof |

**Abilities** all run on independent timers and can overlap:

| Ability | Source | Effect |
| --- | --- | --- |
| Hoverboard | Consumable, bought in the shop | 20 s; absorbs one crash, +8% speed |
| Coin magnet | Crate | 15 s; pulls coins in from 6.5 m |
| Jetpack | Crate | 9.5 s; flies over everything, immune to obstacles |
| Shield | Crate | Absorbs one crash |
| Score x2 / x3 | Crate | 12 s multiplier |
| Dash boost | Boost meter, filled by coins | 3.2 s; invulnerable, smashes small obstacles |

**Progress** (coins, high score, owned skins, gear levels, settings) is stored in
`localStorage` under `ss_save_v1`, with a version field so future schema changes migrate
rather than wipe.

## Shop

Eight characters — Jake (free) through Phantom (30 000) — plus hoverboard refills and
three upgrade tracks that extend the magnet, jetpack and boost durations. Every skin is
**cosmetic only**; nothing sold here changes the gameplay numbers.

A skin is pure data (a palette, an accessory list and a material style). `HumanRig` reads
that and rebuilds itself, so all eight share one rig and one build path.

## How it is put together

```
src/
  core/       Game state machine, input (keyboard/touch/gamepad), math helpers
  render/     Renderer + post FX, canvas-painted texture generators, material cache
  entities/   Procedural humanoid rig, pose curves, player, obstacles, pickups
  world/      Track scrolling, chunk generation + solvability check, city environment
  systems/    Abilities, collision, score, difficulty, particles, WebAudio synth
  shop/       Skin definitions
  ui/         HUD, shop screen, styles
  save/       Versioned localStorage
```

A few things worth knowing if you go poking around:

- **The player never moves in Z.** The world scrolls past them, so float precision stays
  constant no matter how long the run lasts.
- **Every chunk is validated before it ships.** `isSolvable()` in `ChunkFactory.ts` walks
  the layout in 0.5 m slices and rejects anything with no survivable line, or with a jump
  and a roll demanded in the same lane inside 5 m. The generator re-rolls up to 12 times,
  then falls back to a guaranteed-clear chunk.
- **Nothing allocates during a run.** Obstacles, crates, coins and particles all come from
  pools; coins are one `InstancedMesh` and every particle effect shares one additive
  `Points` cloud.
- **All tunables live in `src/config/GameConfig.ts`.**
- **Quality auto-scales.** If the frame time average stays above ~23 ms, the renderer drops
  a tier (shadow resolution, post-processing, particle counts) and tells you.

## Dev handles

`window.__game` is exposed for poking at a running build from the console:

```js
__game.abilities.activate('jetpack')   // grant any ability
__game.track.soak(5000)                // stress the generator: {generated, unsolvable}
__game.stage.frameStats                // {avg, p95} frame time in ms
__game.storage.data                    // the live save object
```

Turn on the frame-time readout from Settings → Show FPS.
