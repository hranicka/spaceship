# HOOMAN-1 — Cartoon Space Survival Game (Simpsons Style)

**Stack:** Phaser 3.90 (pinned) + Vite. `npm run dev` serves on :5173,
`npm run build` emits `dist/`. Canvas rendering, particles and camera FX are
Phaser's; the HUD and overlays are DOM (`index.html`); every sound is
synthesized in-page (Web Audio). No external assets.

## 1. Premise

Fly a cartoon NASA rocket from the pad to deep space and survive —
**the score is flight time** ("race for time"). Birds and clouds guard the
lower sky; at 100 km a human-like white-bearded **god on a cloud** judges you
(lightning bolts or a blessing); in deep space **aliens** hunt you. Once the
ship has cleared the pad, **touching the ground again fails the mission**.
Best time is kept in `localStorage` (`hooman-besttime`).

## 2. One altitude, everything driven by it

There is a single continuous flight: **altitude (km) is the only world state**.
`density = clamp(1 − alt/100, 0, 1)` scales every physical and visual property:

| Quantity | Ground (density 1) | Space (density 0) |
|---|---|---|
| Gravity | 380 px/s² | 0 (weightless coast) |
| Air drag | `exp(−2·density·dt)` | none (frictionless) |
| Main engine | 1150 px/s² | 300 px/s² (heavy ship) |
| Speed cap | 620 px/s | 300 px/s |
| Side thrusters | 240 px/s² | 110 px/s² |
| Reverse thrust | 0.55× engine, aft | same ratio |
| Rotation | fast (15 rad/s²) | gentle (6 rad/s²) |
| Sky | daylight blue | star-field black |
| Stars | hidden below 45 km | fade in 45→85 km, scroll with climb |
| Birds | below 80 km (flocks thicken above 25 km) | never |
| Clouds | below 40 km | never |
| Aliens | never | from 100 km, dropping in from above |

The **ground is derived, not stored**: `groundY = shipY + 76 + alt·60 px`.
Climbing streams the world downward; falling reverts the climb and the screen
travels back up toward the pad — the same code path in every regime.

## 3. Phases

Only three: `title`, `launch`, `over`. The god is an **event inside `launch`**,
never a separate phase — the flight never freezes.

| Phase | What happens |
|---|---|
| `title` | splash card over the pad scene; `Space` starts the flight with a **real 5-second T-minus countdown** (animated digits + progress bar); liftoff is impossible until T-0 |
| `launch` | the whole flight: climb, dodge birds/clouds/aliens, cross the atmosphere into space, meet the god, dive or climb back. HUD phase chip shows the live altitude (`ASCENT — 42 KM`, `DEEP SPACE — SURVIVE!`) |
| `over` | GAME OVER / MISSION FAILED / NEW BEST card with flight time and best; `Space`/`R` restarts |

Liftoff rules on the pad: pad friction locks the ship in place during the
countdown; burning with the nose tilted (< ~37° from vertical) or nose-down
**wrecks** the ship (explosion, heart lost, fresh 5 s countdown). A hop that
touches down again before the play box takes over (`alt > 0.4 km`) re-docks on
the pad when upright and gentle, and wrecks when tilted or fast.

## 4. Flight model (orientational, racing-style)

- **Rotate then burn**: `←→`/`AD` rotate the ship **and automatically fire the
  side thrusters** — visible gas cones puff from the nozzle opposite the burn;
  `↑`/`W` fires the main engine **along the nose**; `Shift` = 1.7× boost.
- **Reverse thrust**: `↓`/`S` fires nose-aft thrusters that push along
  **−nose** — it brakes a climb and can shove the ship backwards. There is no
  velocity-braking "retro" anymore; thrust is always axial.
- **Earth vs space physics** come from the density table above: on Earth the
  ship keeps inertia and sinks when you cut the throttle; in vacuum it coasts
  forever and only thrusters change its motion.
- **Central play box**: once airborne (`alt > 0.4 km`) the ship is held inside
  a centered box — x within 30–70 % of the width, y within 22–78 % of the
  height — with **hard walls**. Lateral walls clamp position **and absorb the
  velocity into the wall**, so screen motion and the HS telemetry always agree.
  Vertical walls clamp position but **keep the velocity streaming**: a climb
  keeps feeding altitude while the ship rides the box ceiling, and a fall
  streams altitude back down. That is what makes grounding reachable.
- **Grounding ends the mission**: after liftoff, altitude reaching 0 is
  `MISSION FAILED` (explosion + game-over card). There is no soft landing.
- The ship sprite points along `rocket.ang`; flame grows with the burn.
- Hit feedback is a **soft sine pulse** on ship alpha plus camera shake —
  never a square-wave strobe. Shield break, blessing and wrecks use the
  engine's camera flash.

## 5. Entities & collisions

Circle collisions on squared distances: bird (damage), alien (damage),
lightning bolt (damage), cloud (soft obstacle, no damage). 3 hearts; hit →
2 s invulnerability pulse + shake; shield absorbs one hit. Cloud contact gives
a **one-time shove impulse** (160/60 px/s away from the puff centre) plus a
capped climb penalty (≤ 180 px/s of scroll lost) while inside — never a
continuous pin. Aliens drop in from above and react to the ship: `drift`
(sine sway), `zig` (square-wave), `hunter` (steers toward your column),
`big` (slow, horned); spawn rate ramps with altitude. Particles are Phaser
emitters: RCS gas cones, cloud poofs and explosion debris (with gravity).

## 6. The god (event at 100 km, once per run)

Human-like old man: face with eyes, nose, mustache and beard, halo, cloud
throne, lightning bolt in a raised hand. He **descends to 30 % of the screen
height** and stays there for ~5 s while the flight continues around him:

- **Divine ceiling** at `god.y + 170`: above it the ship's climb is zeroed and
  it is eased back down — **the ship can never stay over the god**, yet stays
  fully manageable the whole time (side thrusts and reverse remain available).
- Speech bubble under the cloud throne (ink border + upward tail), lines
  cycling every 1.5 s ("MORTAL CHILD…", "THIS SKY IS MINE.", "BEHOLD:",
  "DODGE MY BOLTS!" / "BE BLESSED, SMALL ONE.").
- Random plan: **bolts** — three shots at 2.2 / 3.0 / 3.8 s, each with a 0.7 s
  warning column, then falling at 800 px/s, aimed with lead on the ship; or
  **bless** — an 8 s shield at 2.2 s with a white camera flash.
- At 5.2 s he **departs upward and fades** while the climb simply continues;
  the mission clock never stops for him.

## 7. Controls

| Key | Action |
|---|---|
| `←` `→` / `A` `D` | rotate + automatic side thrusters |
| `↑` / `W` | main engine (nose direction) |
| `↓` / `S` | reverse thrust (nose-aft) |
| `Shift` | boost |
| `Space` | start / restart |
| `P` | pause (launch phase) |
| `M` | mute |
| `H` | help card |
| `R` | restart |

## 8. HUD

DOM layer over the canvas: mission chip + phase label with **live altitude**
(top-left), big **mission clock** `T+12.3s` with best time (top-center), three
hearts + shield tag (top-right), controls hint bar (bottom), help card
(bottom-right) — all on one consistent scale with a shared gutter and 4px ink
borders. The **telemetry panel** (top-left, under the chip) reads ALT (km),
SPD, V/S and HS in km/s on the game scale (1 km = 60 px), V/S positive =
climbing, with signed center-origin bars; values never print `-0.0`.
"press SPACE to launch" is a high-contrast chip under the title card. The
clock only runs after liftoff.

## 9. Sound (contained, synthesized)

Brown-noise engine rumble + 44 Hz sub + band-passed wind, mixed against
atmospheric density (silence in vacuum). Events: countdown beeps, ignition,
hit, cloud poof, thunder (bolts / impacts), blessing chime, game-over slide.
Mute toggle; AudioContext created on first user gesture.

## 10. Visual style

Simpsons-like: thick dark ink outlines (`#2b1d0e`), flat saturated fills,
comic font, puffy clouds, chunky shapes. Sky gradient stops by altitude
(`SKY` in `config.js`), stars fade in over 45→85 km. Rocket: white body, red
nose & fins, porthole, and the **authentic NASA "meatball" insignia**
(`drawMeatball`): blue sphere (a planet), white stars (space), red chevron
wing (aeronautics, tip past the rim), white orbital ellipse (space travel),
white NASA lettering — sphere-centered per NASA brand guidelines. Graphics
layers are depth-ordered (sky < entities < ship < particles < countdown/bubble
text); the puff texture is generated at runtime.

## 11. Technical notes

- Phaser `Scale.RESIZE` fills the window; fixed-dt clamp (≤ 33 ms) loop.
- The sim layer (`src/sim/physics.js`, `src/sim/world.js`) is **engine-agnostic**
  — no Phaser or DOM imports — so the flight model and world streaming are
  testable headless: `node sim.test.mjs` (density model, climb, caps, reverse
  thrust, collision sanity).
- Scenes: `Title`, `Flight`, `Over`. `FlightScene` owns the run state and the
  `World`; `src/ui/hud.js` bridges run state to the DOM HUD each frame.
- Debug hooks on `window`: `__game` (Phaser game), `__err` (uncaught errors).
- Browser verification pattern: the embedded tab throttles rAF burstily, so
  state lives on `window` and is polled with short evals.
