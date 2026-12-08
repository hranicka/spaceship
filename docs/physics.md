# Physics & camera

The simulation model: one altitude state, density-driven constants, real
vertical motion, and the platformer dead-zone camera. All constants live in
`src/config.js` and `src/sim/physics.js` — **when a value changes, update the
tables here in the same commit** (see [AGENTS.md](../AGENTS.md)).

## 1. One altitude, everything driven by it

There is a single continuous flight: **altitude (km) is the only world state**.
`density = e^(−alt/20 km) · (1 − alt/100)`, clamped to [0, 1], scales every
physical and visual property: an **exponential thin shell** (scale height
20 km) times a **Kármán fade** that forces exactly zero at the 100 km space
boundary. The air is thickest where the clouds are (12 km: 0.48), 25 km is
already 0.22, and by the stars fade in (45 km: 0.06) it is effectively
vacuum — the atmosphere is a shell, not a 100 km column.

| Quantity | Ground (density 1) | Space (density 0) |
|---|---|---|
| Gravity | 380 px/s² | 0 (weightless coast) |
| Air drag | `exp(−2·density·dt)` | none (frictionless) |
| Main engine | 1300 px/s² (`420 + 880·d`, fast liftoff) | 420 px/s² (heavy ship) |
| Speed cap | 800 px/s (`420 + 380·d`; **×1.35 with Shift**) | 420 px/s (×1.35 with Shift) |
| Rotation (RCS) | free 360° (`TURN_ACC` 19 rad/s², `TURN_MAX` 3.5 rad/s, `TURN_DAMP` 11/s, `TURN_RATE_EASE` 0.6 rad/s, ×1.45 counter-spin) | identical (works in vacuum) |
| Retro shove | 0.6× engine, nose-aft (2.2/s slip & forward bleed) | same ratio |
| Hull attitude | unbounded 360° (loops, flies upside down freely) | same 360° attitude |
| Sky | daylight blue | star-field black |
| Stars | hidden below 45 km | fade in 45→85 km, stream with climb |
| Birds | below 4 km — real bird altitudes, in the sky band above the launch complex (`SKY_CLEAR`) | never |
| Clouds | below 12 km — the cloud deck, sky band only | never |
| Weather balloons | 14–48 km (`BALLOON_MIN_ALT`..`BALLOON_MAX_ALT`); pop for +25 bonus | disappears above 48 km |
| UFOs | 24+ km (`UFO_MIN_ALT`), horizontal/top entry | 45+ km omnidirectional (including bottom!) |
| Orbital belt | never | 100 km for `ORBIT_DEBRIS_DUR` (15 s) post-God: **satellites** (cap 3) & **space debris** (cap 6) before aliens wake; lighter orbital traffic afterwards |
| Aliens | never | after orbital debris belt, dropping in from above — a hunt that scales with the ship's speed **and with field pressure** (the field converges on a cruiser too), every field speed scaling with the **view scale** so a phone's field crosses and hunts in proportion to its smaller screen, awake quirks when it floats still, side spawns head-on while it moves; drifters sweep lanes, zigs swoop wide, and hunters gain telegraphed lunges once pressure builds; silent while the god holds the stage, waking ~3 s after he departs |
| Energy orbs | from `ORB_LOW_ALT` (18 km): `score`, `repair` when hurt (`alt ≥ 24`), `heart` +1 boost up to `MAX_HEARTS = 4` (`alt ≥ 45`), `shield` (`alt ≥ 50`), `power` for a hungry battleship (`alt ≥ 50`, ~30 % roll) | all orb types, capped at `ORB_CAP` (5), pulled magnetically inside `ORB_MAGNET_R` (175 px · `viewScale`) at `ORB_MAGNET_ACC` (460 px/s²) while boosting |
| Upgrade token | never | after `BSHIP_AT` (30 s) of post-god space flight: one gold token waits on screen (view-anchored — cancels the world stream, clamped inside the view, never culled); pickup transforms the ship into the battleship |
| Space events | never | periodic **Golden Comet** (`+50` bonus + shield) and warned **Meteor Showers** (`warn >= 0.7 s` then 520–620 px/s rocky hazards once pressure ≥ 0.45) |

Scale: **1 km = 60 px** (`KM_PX`); the god judges at **100 km** (`GOD_ALT`,
the real Kármán line). The freefall terminal speed is drag-limited
(~190 px/s ≈ −3.1 km/s on the telemetry): at this scale real 9.8 m/s² is not
representable, the drag-limited terminal is its analogue. The terminal is
**density-independent** (gravity and drag scale together) — what density
changes is the *approach*: from low altitudes terminal is reached in about a
second, but a dive from 90 km takes ~90 s of gradually accelerating fall —
a slow, real re-entry feel. Above ~60 km cutting the throttle barely sinks
the ship at all: up there, coasting is free.

**View scale** (`viewScale` in `config.js`: `min(W, H) / 780`, floored at
0.62): small viewports draw **and collide** the ship and the sky entities
smaller, so a phone's sky reads like a desktop's instead of swallowing the
screen. The collision silhouette — and the interaction rates with it: the
birds' evade veer and the clouds' shove and climb penalty — scale with the
same factor, so a touch hurts like it looks, and the launch table meets the
ship's tail at every scale (`padGroundY`).

**Field pressure** is the deep-space progression: a scalar that grows with
flown time, `pressure = max(0, (t − 40 s) / 70 s)` (`PRESSURE_T0`,
`PRESSURE_TAU`), unbounded — the first 40 s (ascent and the god) stay calm,
after that the field heats up the longer the run. It scales the alien field
five ways: the hunt multiplies by `1 + 0.25·pressure` (at p ≈ 1.4 hunters
run a 420 px/s ship down — kiting through the field stops paying), the
arrival interval divides by `1 + 0.3·pressure` with its floor dropping to
`0.45 / (1 + 0.5·pressure)`, the side-spawn chance gains `0.3·min(1, p)`,
the hunter share ramps from `15%` to `40%` (unlocking telegraphed lunges at
`pressure ≥ 0.25`: a `0.35 s` ×0.75 coil followed by a `0.45 s` ×1.35 dash)
and the big share grows from `10%` to `28%` — all inside the `MON_CAP` (24)
alien population cap, so density stays bounded however hot the field runs.
Passing close past a bird, alien or active lightning bolt without touching
it triggers a one-time near-miss graze event (`onGraze`).

**Battleship tuning** (`src/config.js`; the pool math lives in
`src/sim/combat.js`, the bolts in `src/sim/world.js`). Guns and shields
share one power pool; monsters carry hit points (bigs 2, the rest 1) and
laser bolts hit monsters only:

| Constant | Value | Meaning |
|---|---|---|
| `BSHIP_AT` | 30 s | post-god space flight before the upgrade token is earned |
| `POWER_MAX` | 100 | the shared gun/shield pool |
| `LASER_COST` | 3 | power per shot |
| `FIRE_CD` | 0.22 s | minimum interval between shots (hold to fire) |
| `LASER_SPEED` | 900 px/s | bolt speed at full view scale (scales with `viewScale`) |
| `LASER_LIFE` | 0.9 s | bolt lifetime before it fizzes out |
| `SHIELD_LEVELS` | 3 | shield levels raised on upgrade |
| `SHIELD_DRAIN` | 1.5 power/s | drain **per raised level**, airborne only — the pilot toggles the shields (`E`, power-meter tap, shake) |
| `SHIELD_HIT_COST` | 12 | power per absorbed hit (also one level) |
| `POWER_REFILL` | 40 | power per power drop (also +1 shield level, capped) |
| `KILL_BONUS` | 20 | score per laser kill |

Bolts fly a plain straight line: `LASER_SPEED` along the ship's nose at
the spawn instant, no gravity, no ship-speed inheritance — a bolt is
screen-anchored (`par: 0`, it rides no world stream), so a fast climb or
fall never bends the shot off the nose line.

At 0 power the remaining shield levels collapse and gunfire stops; there
is no passive regen — only power drops refill the pool. Switched-down
shields neither drain nor absorb. Docked on the pad the systems idle (no
drain, no fire).

## 2. Real vertical motion

The **ground is derived, not stored**: `groundY = shipY + 26 + 50·viewScale +
alt·60 px` — the gap below the ship *is* the altitude, so background, V/S and
ALT always agree. The world scroll **is the ship's vertical speed**:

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

- **360° Free Flight**: `←→`/`AD` **rotate the ship freely 360°** (`TURN_ACC` 19 rad/s², `TURN_MAX` 3.5 rad/s, ×1.45 counter-spin, crisp `TURN_DAMP` 11/s when released) with zero angle limits — loops and upside-down thrusting work naturally. `↑`/`W` fires the main engine **along the nose** (`nx = sin(ang), ny = -cos(ang)`); `Shift` = 1.7× boost.
- **Analog axes**: `input.axisTurn` (−1..1) **commands a turn rate**: the hull takes the full `TURN_ACC` until it comes within `TURN_RATE_EASE` (0.6 rad/s) of `axisTurn · TURN_MAX`, then the torque eases in proportionally and the rate is held — half a stick holds half the top rate. The counter-spin bonus and the damage-side weakness apply as for the keys. `input.throttle` (0..1) scales the main engine force proportionally. The gyro tilt stick flies through both (`src/ui/gyro.js`: a 3° dead zone and the full rate at 30° of wheel; the throttle opens 5° forward of the neutral hold and is full 25° further, the retro fires from 12° behind it). The throttle axis is analog only while gyro mode is on; every other burn source (keys, pad, sky-finger) flies full throttle. The digital keys never pass through the analog axis — they keep their plain spin-up toward `TURN_MAX` — and take over from the stick while held; everything else (spool, caps) applies unchanged.
- **Retro**: `↓`/`S` fires front nozzles in hull space: an exponential brake (`2.2/s`) that bleeds perpendicular slip always and forward nose speed when moving forward, plus a strong nose-aft shove (`0.6×` engine along `(-nx, -ny)`), so retro dives or brakes at any angle.
- **The engines have weight**: thrust eases from a 0.55 ignition-ready spool
  to full over ~0.5 s of burn and spins back down when cut (time constant
  0.25 s, `SPOOL_START`/`SPOOL_TAU`). The spool gates the **main engine and
  the retro shove** — never the retro bleed, the brake players time. Holding
  burn through the countdown **pre-spools** the engines, so at T-0 thrust
  answers the roar that is already playing; engine sound and flame follow the
  spool too, so one story is told. A crash re-dock resets the spool to the
  ready state.
- **G telemetry**: the `G` row is the **proper acceleration** — every force
  but gravity (thrust, RCS, retro shove, the damage leak, drag) over 1 g
  (`G_UNIT`). An accelerometer's truth: **1 g docked on the pad** — the
  hold-down clamps carry the ship, so the hull accelerometer reads the
  clamps' hold, engines firing against them included — then ~2.3 g at
  liftoff, a dip **under 1 g mid-ascent** where thinning thrust meets
  still-thick air (drag eats the
  reading — honest, not a bug), ~1.1 g in a space burn, **0 g coasting**
  (weightlessness), and at freefall terminal the drag hold reads the air
  itself: ~1 g in the low sky — the skydiver's feeling — thinning with the
  density aloft (gravity and drag scale together while `G_UNIT` stays ground
  g, so the reading is the local density: ~0.5 g at 12 km, ~0.2 g at 25 km).
  The soft-cap correction and the retro bleed
  are not forces and stay out of the reading; the god's ceiling press lives
  outside the sim layer and is not counted either.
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
  **no vertical assist in any phase** either — below ~60 km falling is the
  player's job; above it, coasting holds.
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
- **Hull damage at the last heart**: the crushed side's thruster leaks
  gently — escaping gas adds a subtle constant `DMG_LEAK` (20 px/s²) force
  **away from the damaged side** along the hull normal plus a mild torque
  (`DMG_TORQUE` 0.45 rad/s²) — and turning toward the damaged side uses
  `DMG_SIDE_POWER` (×0.72) with mild `DMG_SIDE_JITTER` (±2.8 rad/s²) sputter,
  so the damage is palpable without rendering the ship uncontrollable; air
  drag caps the leak in atmosphere, vacuum lets it slowly build until
  countered.
- **Speed cap per axis**: lateral and vertical never compete for one budget
  (a soft cap: overshoot decays at `1.6/s` toward the limit), so a climb at
  the cap never bleeds lateral inertia and sideways motion coasts exactly
  like everything else in vacuum. **Shift lifts the ceiling** (`BOOST_CAP`,
  ×1.35), so boost keeps paying off after the plain cap is reached — a
  boosted climb out-climbs a plain one at steady state, not just while
  accelerating.

## 4. Why these models

The flight model is a scale analogue of real spaceflight, not a simulation —
every departure from the real physics is deliberate:

- **Drag is linear, not quadratic.** Real drag is `F ∝ ρv²`, but the two
  steady states the game is tuned around — the freefall terminal (190 px/s)
  and the ground thrust terminal (460 px/s) — pin the drag law uniquely to
  the linear form: with a rate `λ(v) = d·(a + b·v)`, the constraints
  `380 = 190·(a + 190b)` and `920 = 460·(a + 460b)` give `a = 2, b = 0`.
  Quadratic drag is only possible by redesigning both steady states (a real
  quadratic model at these speeds would cut the thrust envelope ~30 % or
  erase the boost payoff in atmosphere).
- **Gravity fades with the atmosphere — faster than reality.** Real gravity
  is inverse-square and at 100 km still ~97 % of surface g; here it ramps to
  exactly zero with the density. The fiction needs a weightless space to
  coast in (the deep-space dodger and the vacuum-coast test depend on it),
  and the 100 km boundary is the real Kármán line. The trade: gravity fades
  *earlier* than the real atmosphere would thin it.
- **Engine thrust falls with altitude (1300 → 420 px/s²), inverted from real
  rockets** — real engines gain ~10 % thrust in vacuum. The "heavy ship in
  space" reading is the fiction.
- **No orbital mechanics or gravity turn.** The world is a 1-D vertical
  shaft: horizontal motion is screen space, so "falling around the Earth"
  has no axis to live on. The bank-into-strafe hull already curves thrust
  like a racing craft — the arcade analogue of pitching over.
- **No fuel, mass or staging model for flight.** Thrust is constant per
  burn; the cartoon engine is inexhaustible — flying itself never becomes
  resource management (Tsiolkovsky's growing acceleration and staging are
  the real physics left on the table). The battleship's shared power pool
  is the one deliberate resource, and it is contained: it gates only guns
  and shields, never thrust, so the survival dodger stays a dodger at its
  core while deep-space combat adds a refill loop (power drops) on top.
- **Wind audio dies with the air.** The wind layer is gated by density, so
  above ~20 km the sky is quiet even under blue — no air, no wind.

## 5. Camera — velocity-lead spring camera

`stepCamera` in `FlightScene` keeps the rocket framed with generous visibility
ahead in every direction of motion:

- **Base anchor**: neutral hover sits well below center (`y ≈ 64 %` of viewport
  height, `65 %` on phones, horizontally centered).
- **Velocity look-ahead**: eased at `3.2/s` toward velocity direction —
  climbing shifts the anchor down toward `~74 %` height (leaving >480 px of open
  sky above on desktop), diving lifts it toward `~36 %` height, and lateral
  motion shifts horizontally up to `±16 %` opposite `vx`.
- **Smooth spring & safety rails**: exponential camera follow (`8.5/s`) with
  hard margin clamps (`SHIP_EXT`, `hudTop`, `ctlTop`) so the ship never hides
  behind HUD panels, touch controls, or viewport edges.
- **Docked pad framing** (`padCamY`): rests the rocket at `H * camZone(W, H).y1`
  on both title and flight scenes so liftoff begins cleanly without a jump.

The background follows the camera: the sky gradient and the stars are drawn
screen-fixed (offset by scroll), the ground is a world object whose fade keys
off its screen position, and entity spawns/culling use the view span
(`vx0/vx1`, `vy0/vy1`).
