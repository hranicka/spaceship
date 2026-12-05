# HOOMAN-1 — Cartoon Space Survival Game (Simpsons Style)

**Stack:** Phaser 3.90 (pinned) + Vite. `npm run dev` serves on :5173,
`npm run build` emits `dist/`. Canvas rendering, particles and camera FX are
Phaser's; the HUD and overlays are DOM (`index.html`); every sound is
synthesized in-page (Web Audio). No external assets.

## 1. Premise

Fly a cartoon NASA rocket from the pad to deep space and survive —
**the score weighs both the flown distance and the flown time** (score =
km + s). Birds and clouds guard the lower sky; at 100 km a human-like
white-bearded **god on a cloud** judges you (lightning bolts or a blessing);
in deep space you thread a **drifting field of aliens**. Vertical motion is
**real**: the world scroll *is* the ship's vertical speed — climbing streams
the world down, falling streams it up, hovering freezes it — and altitude
integrates it, so cutting the throttle on Earth drops you toward the ground
and sinking onto it at speed is a crash landing. The mission ends when the
hearts run out. Best time, best distance and best score are kept in
`localStorage`.

## 2. One altitude, everything driven by it

There is a single continuous flight: **altitude (km) is the only world state**.
`density = clamp(1 − alt/100, 0, 1)` scales every physical and visual property:

| Quantity | Ground (density 1) | Space (density 0) |
|---|---|---|
| Gravity | 380 px/s² | 0 (weightless coast) |
| Air drag | `exp(−2·density·dt)` | none (frictionless) |
| Main engine | 1300 px/s² (fast liftoff) | 420 px/s² (heavy ship) |
| Speed cap | 800 px/s | 420 px/s |
| Side thrusters | 420 px/s² | 420 px/s² (RCS works in vacuum) |
| Reverse thrust | 0.55× engine, aft | same ratio |
| Hull attitude | banks into the strafe | same bank (atmosphere-independent) |
| Sky | daylight blue | star-field black |
| Stars | hidden below 45 km | fade in 45→85 km, scroll with climb |
| Birds | below 4 km — real bird altitudes (flocks thicken near the ground) | never |
| Clouds | below 12 km — the cloud deck | never |
| Aliens | never | from 100 km, dropping in from above |

The **ground is derived, not stored**: `groundY = shipY + 76 + alt·60 px` —
the gap below the ship *is* the altitude, so background, V/S and ALT always
agree. The world scroll **is the ship's vertical speed**: climbing streams
the world downward, falling streams it upward and drops altitude, hovering
freezes stars, birds and clouds in place — like reality. A cloud penalty
slows the climb from inside.

## 3. Phases

Only three: `title`, `launch`, `over`. The god is an **event inside `launch`**,
never a separate phase — the flight never freezes.

| Phase | What happens |
|---|---|
| `title` | splash card over the pad scene; `Space` starts the flight with a **real 5-second T-minus countdown** (animated digits + progress bar); liftoff is impossible until T-0 |
| `launch` | the whole flight: climb, dodge birds/clouds/aliens, cross the atmosphere into space, meet the god, keep climbing into deep space. HUD phase chip shows the live altitude (`ASCENT — 42 KM`, `DEEP SPACE — SURVIVE!`) |
| `over` | GAME OVER / NEW BEST card with flown distance, score (km + s) and the bests; `Space`/`R` restarts |

Liftoff rules on the pad: pad friction and hold-down clamps lock the ship in
place during the countdown and keep it **vertical** afterwards — a docked
rocket cannot slide or lean, and it only releases straight up once thrust
beats gravity (in flight the hull only banks into the strafe). After release
the pad is gone — but the sky is not forgiving: sink onto the ground with
speed and it is a **crash landing** (one heart, the ship is reflown from the
pad; a shield bounces it off instead). The only other way out is the last
heart.

## 4. Flight model (orientational, racing-style)

- **Side fly**: `←→`/`AD` **strafe the ship sideways in screen space** (gas
  cones leave the nozzle opposite the push) while the **hull banks into the
  push** and the nose follows the bank, so burning while strafing curves the
  thrust like a racing craft. The reaction-control thrusters are
  atmosphere-independent, so **space flies sideways exactly like Earth**.
  There is no attitude control: the climb is vertical by design, so pointing
  the nose elsewhere is obsolete. `↑`/`W` fires the main engine **along the
  nose**; `Shift` = 1.7× boost.
- **Retro**: `↓`/`S` fires front nozzles: an exponential air-brake that
  bleeds climb and lateral drift (a vacuum coast decays to a gentle aft
  drift) plus a strong nose-aft shove. The shove is unopposed while the ship
  sinks, so retro **dives deep**: V/S goes strongly negative and altitude
  falls with it.
- **Earth vs space physics** come from the density table above: on Earth
  gravity is real — cut the throttle and the ship accelerates downward
  toward a drag-limited freefall (sinking on screen, V/S goes negative).
  In vacuum it coasts on pure inertia.
- **Lateral station-keeping (atmosphere only)**: with no lateral input the
  flight computer eases the ship back to the **home column** (world centre)
  with a faint float, so it never parks off in the distance while the world
  streams past; thrust and strafe override it. There is **no vertical assist
  in any phase** — falling is the player's job, and the freefall terminal
  speed comes from air drag.
- **Free sideways flight**: there are no side walls in any phase — the ship
  strafes wherever it likes on pure inertia and the camera follows it
  one-to-one, so the world pans past instead of a wall stopping it. Entity
  spawns and culling are view-relative and the sky, stars and ground are
  drawn relative to the camera, so the pan never runs out of world. The
  speed cap is **per axis**: lateral and vertical never compete for one
  budget, so sideways inertia coasts exactly like everything else in vacuum.
  The only clamp is the vertical on-screen band (22–78 % of the height) —
  framing, not altitude: altitude is the integrated vertical speed and the
  ground gap shows it.
- **Real vertical motion**: the scroll rate *is* the ship's vertical speed
  (`climb = −vy − cloudSlow`) and altitude integrates it, so V/S, ALT and
  the background never disagree. Hover freezes the world; freefall streams
  it upward and drops altitude; throttle is how you climb, gravity is how
  you fall.
- **Camera**: follows the ship's lateral offset one-to-one with a small
  velocity lead on both axes, so the view shows where the ship is heading
  while it roams free; background layers are drawn relative to the camera so
  the lead and the pan never reveal an empty edge.
- **Losing the last heart ends the run**: the final hit blows the ship apart
  (debris, flash, shake, thunder) behind the game-over card. There is no
  mission-fail-by-grounding — the ground recedes at the climb rate and is
  unreachable once airborne.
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
continuous pin. Birds flap faster in the ship's airflow (climb rate) and
**veer off** when the ship closes inside ~150 px. Aliens drift in from above
**like debris in a field**: a slow sink, a gentle bob and a whisper of
lateral sway — static objects the ship flies around, with no pursuit, no
weaving and no wake-chasing; `drift`/`zig`/`hunter` differ only in sway
width, `big` is slow and horned. Spawn rate ramps with altitude. Particles
are Phaser emitters: strafe/retro gas cones, cloud poofs and explosion
debris (with gravity).

## 6. The god (event at 100 km, once per run)

Human-like old man: face with eyes, nose, mustache and beard, halo, cloud
throne, lightning bolt in a raised hand. He **descends to 16 % of the screen
height** and stays there for ~5 s while the flight continues around him:

- **Divine ceiling** a throne-width (`god.y + 300`) below him: above it the
  climb bleeds off (exponential damping) and the ship eases back — a **soft
  press, never a slam** — so the ship always keeps a clear distance under
  the throne instead of hovering at the god; the climb stays under your
  control either way.
- Speech bubble under the cloud throne (ink border + upward tail), lines
  cycling every 1.5 s ("MORTAL CHILD…", "THIS SKY IS MINE.", "BEHOLD:",
  "DODGE MY BOLTS!" / "BE BLESSED, SMALL ONE.").
- **The storm always comes**: three shots at 2.2 / 3.0 / 3.8 s, each with a
  0.7 s warning column, then falling at 800 px/s, aimed with lead on the
  ship; **half the visits also carry a blessing** — an 8 s shield with a
  white camera flash.
- At 5.2 s he **departs upward and fades** while the climb simply continues;
  the mission clock never stops for him.

## 7. Controls

| Key | Action |
|---|---|
| `←` `→` / `A` `D` | strafe sideways (hull banks into it) |
| `↑` / `W` | main engine (nose direction) |
| `↓` / `S` | retro (brakes climb/drift, dives aft) |
| `Shift` | boost |
| `Space` | start / restart |
| `P` | pause (launch phase) |
| `M` | mute |
| `H` | help card |
| `R` | restart |

Touch devices fly the same model through an on-screen pad (`src/ui/controls.js`):
round buttons in the bottom corners — `◀` `▶` strafe,
`▲` main engine, `▼` retro, `BST` boost. The pad appears when the device
reports a coarse pointer or the first touch arrives; multi-touch works
(thrust + rotate together) and a held button releases on pointer cancel or
capture loss. Tapping the title or game-over card starts / restarts a run,
and four utility buttons (pause, sound, help, restart) sit under the hearts
for mouse and touch users. Keyboard and touch states merge into one input
each frame, so both schemes are always equivalent.

## 8. HUD

DOM layer over the canvas: mission chip + phase label with **live altitude**
(top-left), big **mission clock** `T+12.3s` with best time (top-center), three
hearts + shield tag (top-right), controls hint bar (bottom), help card
(bottom-right) — all on one consistent scale with a shared gutter and 4px ink
borders. The **telemetry panel** (top-left, under the chip) reads ALT (km),
SPD, V/S and HS in km/s on the game scale (1 km = 60 px). V/S is the ship's
**signed vertical speed** (climb positive, freefall negative) and HS the
signed lateral speed — both with signed center-origin bars; values never
print `-0.0`.
"press SPACE to launch" is a high-contrast chip under the title card (on
touch devices it reads "tap anywhere to launch"). The clock only runs after
liftoff.

The HUD rescales at ≤900 px: compact chips, the phase chip moves under the
clock so long status lines never collide with it, the keyboard hint bar is
replaced by the touch pad, and at ≤420 px the mission chip yields space to
the clock. Short landscape screens drop the telemetry panel. `touch-action:
none`, `100dvh` and safe-area insets keep the stage inside mobile browser
chrome without pinch/scroll gestures fighting the controls.

## 9. Sound (contained, synthesized)

Brown-noise engine rumble + 44–60 Hz sub (pitch follows throttle) +
band-passed jet crackle + band-passed wind, mixed against atmospheric
density (silence in vacuum). Events: countdown beeps, ignition (also on
liftoff), hit, cloud poof, thunder (bolts / impacts), blessing chime,
game-over slide.
Mute toggle; AudioContext created on the first user gesture (key or pointer),
and resumed if the browser suspended it. **On failure the whole graph
suspends — total silence, loops and one-shots alike** — and the next gesture
resumes it, so a fresh run always starts from a clean, quiet state; restart
rebuilds the run, world and HUD from scratch.

## 10. Visual style

Simpsons-like: thick dark ink outlines (`#2b1d0e`), flat saturated fills,
one simple comic typeface (`--comic` in `index.html`, `FONT` in `config.js`)
shared by the DOM HUD, the canvas text and the overlays, puffy clouds,
chunky shapes. Sky gradient stops by altitude
(`SKY` in `config.js`), drawn as stacked colour bands so Canvas and WebGL
render it identically, stars fade in over 45→85 km, and the ground with its
pad **fades out** over the last stretch as it recedes. Birds, clouds and
aliens always enter from beyond a screen edge and leave past the opposite
one — nothing pops in or out mid-screen. Rocket: white body, red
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
- UI actions (start / pause / mute / help / restart) flow through
  `src/ui/actions.js`, so keyboard handlers, utility buttons and overlay
  taps share one handler per scene; subscribers unsubscribe on scene shutdown.
- Headless sim suite: `npm test` (`sim.test.mjs`).
- Nothing snaps: flame length eases with throttle, the god's speech bubble
  pops on each new line, lost hearts bump and the shield tag pops in as CSS
  events, the camera lead eases, and the title rocket idles with a breathing
  hover.
- Debug hooks on `window`: `__game` (Phaser game), `__err` (uncaught errors).
- Browser verification pattern: the embedded tab throttles rAF burstily, so
  state lives on `window` and is polled with short evals.
