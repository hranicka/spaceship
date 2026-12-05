# Physics & camera

The simulation model: one altitude state, density-driven constants, real
vertical motion, and the platformer dead-zone camera. All constants live in
`src/config.js` and `src/sim/physics.js` — **when a value changes, update the
tables here in the same commit** (see [AGENTS.md](../AGENTS.md)).

## 1. One altitude, everything driven by it

There is a single continuous flight: **altitude (km) is the only world state**.
`density = clamp(1 − alt/100, 0, 1)` scales every physical and visual property:

| Quantity | Ground (density 1) | Space (density 0) |
|---|---|---|
| Gravity | 380 px/s² | 0 (weightless coast) |
| Air drag | `exp(−2·density·dt)` | none (frictionless) |
| Main engine | 1300 px/s² (`420 + 880·d`, fast liftoff) | 420 px/s² (heavy ship) |
| Speed cap | 800 px/s (`420 + 380·d`; **×1.35 with Shift**) | 420 px/s (×1.35 with Shift) |
| Side thrusters (RCS) | 420 px/s² | 420 px/s² (works in vacuum) |
| Retro shove | 0.6× engine, nose-aft | same ratio |
| Hull attitude | banks into the strafe | same bank (atmosphere-independent) |
| Sky | daylight blue | star-field black |
| Stars | hidden below 45 km | fade in 45→85 km, stream with climb |
| Birds | below 4 km — real bird altitudes, in the sky band above the launch complex (`SKY_CLEAR`) | never |
| Clouds | below 12 km — the cloud deck, sky band only | never |
| Aliens | never | from 100 km, dropping in from above — debris while the ship flies, awake movers (each type its own way) when it floats still, and from the sides too while it camps; silent while the god holds the stage, waking ~3 s after he departs |

Scale: **1 km = 60 px** (`KM_PX`); the god judges at **100 km** (`GOD_ALT`).
The freefall terminal speed is drag-limited (~190 px/s ≈ −3.1 km/s on the
telemetry): at this scale real 9.8 m/s² is not representable, the
drag-limited terminal is its analogue.

## 2. Real vertical motion

The **ground is derived, not stored**: `groundY = shipY + 76 + alt·60 px` —
the gap below the ship *is* the altitude, so background, V/S and ALT always
agree. The world scroll **is the ship's vertical speed**:

```
climb = −R.vy − cloudSlow        // px/s, + = world streams down
alt  += climb·dt / KM_PX         // km
V/S  = −R.vy / 60                // km/s, signed (telemetry)
```

Climbing streams the world downward and raises altitude; falling streams it
upward and drops altitude; hovering freezes the scroll — stars hold still
while birds and clouds drift across the view from the sides, like a calm
day. A cloud penalty slows the climb from inside. Sinking onto the
ground with speed is a **crash landing** (one heart, reflown from the pad).

## 3. Flight model

- **Side fly**: `←→`/`AD` **strafe the ship sideways in screen space** (gas
  cones leave the nozzle opposite the push) while the **hull banks into the
  push** (up to ~28°, `bank = clamp(vx/420)·0.5`) and the nose follows the
  bank, so burning while strafing curves the thrust like a racing craft. The
  reaction control is atmosphere-independent: **space flies sideways exactly
  like Earth**. There is no attitude control — the ship flies free in every
  direction and the camera keeps it framed. `↑`/`W` fires the main engine
  **along the nose**; `Shift` = 1.7× boost.
- **Retro**: `↓`/`S` fires front nozzles: an exponential air-brake
  (`2.2/s`) that bleeds **climb (only while climbing) and lateral drift** —
  never overshooting or locking — plus a strong nose-aft shove (0.6× engine).
  The shove is unopposed while the ship sinks, so retro **dives deep**: V/S
  goes strongly negative and altitude falls with it.
- **Earth vs space physics** come from the density table above: on Earth
  gravity is real — cut the throttle and the ship accelerates downward
  toward a drag-limited freefall. In vacuum it coasts on pure inertia
  (verified: a vacuum coast preserves velocity exactly).
- **No assists anywhere**: lateral motion is pure inertia in every phase —
  air drag bleeds speed in atmosphere, vacuum keeps it exactly, and nothing
  steers the ship back to any column: where you leave it is where it drifts
  (the camera's dead zone keeps it framed either way). There is
  **no vertical assist in any phase** either — falling is the player's job.
- **Free flight, no walls anywhere**: the ship strafes and climbs on pure
  inertia in every direction; entity spawns and culling are view-relative on
  both axes and the sky, stars and ground are drawn relative to the camera,
  so the view never runs out of world.
- **Launch-site solids**: the flag pole and the tower legs are solid — the
  ship bounces off them (restitution 0.35, a thud and a whisper of shake).
  The launch table belongs to the same solid family, but because the ground
  recedes with altitude a full touchdown on it stays the crash landing's
  business (only shallow side skims bounce). Nothing else is solid: the sky
  has no walls.
- **Hull damage at the last heart**: the crushed side's thruster leaks — the
  escaping gas acts like a small thruster firing on that side, so a constant
  `DMG_LEAK` (50 px/s²) pushes the ship **away from the damaged side** — and
  that side's strafe fires at `DMG_SIDE_POWER` (×0.35) with
  `DMG_SIDE_JITTER` (±90 px/s²) misfire flicker; air drag caps the leak in
  atmosphere, vacuum lets it build up to the speed cap.
- **Speed cap per axis**: lateral and vertical never compete for one budget
  (a soft cap: overshoot decays at `1.6/s` toward the limit), so a climb at
  the cap never bleeds lateral inertia and sideways motion coasts exactly
  like everything else in vacuum. **Shift lifts the ceiling** (`BOOST_CAP`,
  ×1.35), so boost keeps paying off after the plain cap is reached — a
  boosted climb out-climbs a plain one at steady state, not just while
  accelerating.

## 4. Camera — platformer dead zone

`stepCamera` in `FlightScene` keeps the ship framed the way platformers keep
the player: a **dead zone** around the screen centre
(`CAM` in `config.js`: x 30–70 %, y 30–66 % of the viewport).

- **Inside the zone** the camera holds still — small movements never pan the
  view, the ship roams freely within it.
- **Outside the zone** the camera glides after the ship toward the position
  that re-frames it at the zone edge: an exponential ease
  (`1 − e^(−k·dt)`, k = 5/s lateral, k = max(4.5, 3600/H)/s vertical — the
  viewport scaling keeps the steady-state lag `|v|/k` of a sustained climb or
  dive on screen at any size). Approaching a corner is just both axes easing
  at once: **no wall, no snap**, and the flight itself is never touched —
  the ship's world position and velocity integrate undisturbed.
- A small **velocity lead** (≤ 30 px) shifts the lateral zone so the view
  looks where the ship is heading.
- **Docked on the pad the camera holds the pad framing** (`padCamY`): the
  rocket rests exactly on the dead zone's bottom edge, so title and flight
  frame the launch site identically and **liftoff never pans** — the camera
  stays put until the ship climbs out of the zone.
- A **crash landing cuts the camera** back to the pad framing under the
  flash/shake/boom — the pad is thousands of px up after a long climb, and
  the cut is hidden by the effects.

The background follows the camera: the sky gradient and the stars are drawn
screen-fixed (offset by scroll), the ground is a world object whose fade keys
off its screen position, and entity spawns/culling use the view span
(`vx0/vx1`, `vy0/vy1`).