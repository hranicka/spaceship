# Architecture

Stack, layout and the rules the code lives by. For gameplay see
[game-design.md](game-design.md), for the simulation model
[physics.md](physics.md).

## 1. Stack & build

- **Phaser 3.90 (pinned) + Vite.** `npm run dev` serves on :5173,
  `npm run build` emits `dist/`, `npm run preview` serves the build.
- **Canvas renderer** (`Phaser.CANVAS`): software-GL WebGL ran ~33 fps on the
  test hardware; Canvas holds 60 fps everywhere. The game is immediate-mode
  2D vector art drawn into a few `Phaser.GameObjects.Graphics` each frame —
  the curves stroke and fill from load-time templates and pooled per-frame
  point buffers (`beginFrame()`), so the redraw itself allocates nothing.
- The **HUD and overlays are DOM** (`index.html` + `src/ui/hud.js`); the
  canvas draws the world.
- **Every sound is synthesized in-page** (Web Audio, `src/audio/sfx.js`) —
  no external media assets; the comic typeface (`@fontsource/balsamiq-sans`)
  is bundled locally via Vite and base64-inlined into `dist-standalone/play.html`
  by `scripts/standalone.mjs`.
- Phaser `Scale.RESIZE` fills the window; the loop clamps dt to ≤ 33 ms.

## 2. Layout

```
index.html            DOM stage: HUD, overlays, touch pad markup
src/
  main.js             Phaser game boot (Canvas, scenes, debug hooks)
  config.js           shared tuning + palette (constants, SKY, camZone, FONT…)
  state.js            meta state: best time / distance / score + named
                      leaderboard (localStorage)
  sim/
    physics.js        rocket integration — engine-agnostic
    world.js          star field, entity pool, spawns/culling — engine-agnostic
    combat.js         battleship power pool, shield levels, fire gating — engine-agnostic
  scenes/
    TitleScene.js     splash over the pad
    FlightScene.js    the whole flight: run state, camera, god, rendering
    OverScene.js      game-over card
  render/art.js       all vector drawing (hills, soft nebulae & subtle space backdrop, stars, ground + launch complex, joyful cartoon rocket + battleship hull + Mach glow, shield bubbles & level rings, laser bolts, visitors, satellites, debris, comets, meteors, god)
  render/sky.js       cached screen-fixed sky-gradient texture
  audio/
    music.js          80s/90s Web Audio music engine (pad, earth, god organ, space synthwave)
    sfx.js            synthesized engine + event sounds + cathedral reverb
  ui/
    hud.js            run state -> DOM HUD bridge, overlays, and the top-band
                      measure the camera frames against (hudTopBottom)
    actions.js        one action bus (start/pause/mute/music/help/restart/shield/gyro)
    controls.js       on-screen pad + hold-the-sky touch state
    gyro.js           tilt-stick steering + shake detection (pure tilt /
                      stick / shake helpers, neutral calibrated from the
                      first sample, sensor listeners attach on enable, iOS
                      permission flow)
    i18n.js           language tables (en / cs), t() lookups, locale numbers,
                      the boot-time browser-locale pick
sim.test.mjs          headless suite: sim layer + locale parity (npm test)
```

## 3. Scenes & run state

`FlightScene` owns everything about a run in one plain object (`this.run`):
phase (`launch`, plus the internal `dying` state — the ship goes up as a
fire bomb and the card waits for the blast to settle — and `over`), countdown, time,
distance, altitude, hearts, shield, god state, the
rocket `R`, the derived `groundY`, the crushed side `dmgSide` (picked
once when the last heart lands) and the battleship combat object `c`
(`sim/combat.js`: power pool, shield levels, fire cooldown) plus the laser
`kills` counter. Everything the renderer draws is derived
from `run` per frame — the hull-damage view included — so a restart always
opens on one pristine pad state. It also owns the `World` instance,
the launch-site solids (flag pole + tower legs + table side skims bounce)
and the dropped crew-arm debris, plus
the camera offset (`this.camOff`, fed to `cameras.main.setScroll`; docked it
holds the shared pad framing `padCamY`, so title and flight start from one
identical frame). It also measures the **view scale and the framing margins**
(the ship's size, the bottom of the top HUD band, the touch pad) once and on
every resize, so the camera, the ship drawing and the pad framing all follow
the viewport. A viewport change that moves the view scale also rescales the
spawned field in one step (`World.rescale`), so a rotation never leaves the
sky at mixed scales. Per
frame: input merge (keyboard + touch) → `stepLaunch` (physics, streaming,
god, collisions, altitude) → `stepCamera` (dead-zone follow) → `render`
(all vector layers) → `updateHud` (DOM bridge). In deep space an occasional
meteor — scene-level timer, one tiny state object per streak — is drawn on
the sky layer right after the stars. The world step runs
through the countdown too (`stepSky`, gated by `env.cd`), so the sky is
alive before liftoff: clouds seeded on screen at scene start, birds from
T-1, stratospheric weather balloons (14–48 km), omnidirectional UFOs (24+ km),
a 15 s post-God orbital belt of satellites and space debris (`debrisPhase`), and
run pressure scaling the alien field.
Heart damage adds a brief `0.045 s` arcade hit-stop freeze for tactile impact.

`Title` carries a cloud-only sky — a `World` with birds off, seeded on
screen — so the launch site waits under clouds; `Over` is the result card;
both hand off to `Flight` (and toggle help with `H`) via the shared action bus.

## 4. Engine-agnostic sim layer

`src/sim/physics.js`, `src/sim/world.js` and `src/sim/combat.js` import
**no Phaser and no DOM** — just `config.js`. Entity and ship sizes **and movement rates** scale with the
view (`viewScale` through the same config), so the headless suite covers
desktop and phone geometry alike. That is what makes the flight model, the exponential
thin-shell atmosphere, the engine spool, the G telemetry, speed caps, retro
behaviour and world streaming testable headless:
`npm test` runs `sim.test.mjs` (density shape — monotone, exact ends, real-
atmosphere checkpoints; climb-to-100-km; caps; fall-is-real; spool ramp and
spin-down; G regimes — static hold, flight peak, mid-ascent dip, space burn,
weightless coast, freefall terminal at the ground and aloft; the 90 km
re-entry dive; retro
brake/dive; lateral brake; strafe in both media;
pad-idle quietness; population caps; the sky-band rule for birds and clouds;
the countdown sky (clouds through the count, birds from T-1) and the seeded
opening sky; the floating-ship monster wake (hunters, drifters, zigs and
side entries), the hunt against a cruiser (the dive, a head-on connection,
speed-scaled seek, head-on side spawns); field pressure (grace, ramp, hunt
past the ship's ceiling, density, cap, flanking);
impact deaths; the ship-silhouette collision (nose tip, cone, both fins);
the view scale (the scaled silhouette, the scaled cloud puffs, the alien
radii and the sink/drift speed bounds, the resize rescale of the whole
field); orb magnet pull under boost, bird tint variants, Golden Comet and
Meteor Shower spawns/rescaling, weather balloons, omnidirectional UFOs,
orbital belt satellites and space debris, `MAX_HEARTS = 4` heart orb drop,
bolt `onBoltStrike`, free 360° unbounded rotation and damping;
the subtle hull-damage leak and torque; the battleship combat pool —
upgrade, per-level drain, pad idle, shot cost and cooldown, collapse at
zero, hit absorption, refills — laser flight along the attitude, expiry,
kills vs two-hit bigs, pass-through of ship and orbs, rescaling, monster
hit points, the upgrade-token gate (one at a time, pickup, view-anchored
persistence through a fast climb) and the power-drop roll; the shield
toggle — free when down, draining and absorbing when up; the analog flight
axes — a commanded turn rate and a proportional throttle; and the gyro's
pure tilt model, stick map and shake detector). When
touching physics, extend the suite in
the same change. World spawns also pause on a re-docked ship (`env.spawn`),
run through the countdown via `env.cd` and scale with field pressure via
`env.pressure`, while bird/cloud/alien populations stay capped, so the pad
never accumulates traffic and deep space stays readable.

## 5. Sound

Brown-noise engine rumble + 44–60 Hz sub (pitch follows throttle) +
band-passed jet crackle — all three scale **strictly with the throttle**, so
coasting, freefall, the pad and the title screen are engine-silent — plus
band-passed wind driven by airspeed alone and gated by atmospheric density
(silence in vacuum) and a high-passed cold-gas hiss while firing RCS (strafe
or retro), all routed through a master dynamics compressor. A **cathedral reverb bus** (a synthesized impulse response) sits behind the big
sounds: the collision blast and the ship's death boom — layered with a
wave-shaped shockwave punch, roaring brown-noise fireball, seismic sub-boom
and staggered secondary pops — are thrown into it, so they echo and roll
long after the flash. Events: countdown beeps (with a higher T-0 tone),
ignition (also on liftoff), the collision blast, **ambient birdsong** (a few
randomized chirps while a flock is on screen), **monster chatter** (a dry
80s-console square pulse whose rate follows each creature's movement, nearest
and fastest loudest), bird squawk and monster squeal (impact deaths), cloud
poof, distant thunder rumble paired with the god's diving bolt zap on drop, the ship's death boom, blessing chime,
shield-break shimmer, boost dash whoosh, caution alarm,
balloon pop, UFO warble, structure thud (launch-site solids), the
battleship's voice — a pitch-varied diving sawtooth laser pew per shot, a
rising power arpeggio over a saturated punch for the transformation, a
short crystalline ping per absorbed shield hit and a sagging two-tone
power-down when the pool runs dry — plus gentle
title-screen wind/birdsong and game-over cosmic drone ambience.
**The 80s/90s soundtrack** (`src/audio/music.js`) drives four thematic modes
through a look-ahead scheduler: `pad` (launchpad bass & hi-hat groove), `earth`
(upbeat 8-bar C-major cartoon-arcade lead, octave bass, stabs and drums with
high-altitude chimes), `god` (multi-rank Baroque cathedral organ, pedal bass,
tubular bells and timpani, shifting to major on blessing) and `space` (seamless
16-bar A-minor sci-fi synthwave rotating across 3 arrangement passes with
rolling bass, cosmic pads, gated snare and pressure-driven starlight
arpeggios), ducking briefly under heavy blasts.
**The wreck is answered by a comical sad-laugh (`tu-du-du-tu`)**: four
descending muted-brass saw/sub notes shaped by a vocal wah filter and ending
in a sagging wobble on its own bus through the same cathedral reverb, raised as
the game-over card lands and cut when the card is left. Sound and music
ride **separate buses**: the sound toggle (`M`) gates only the effect bus
(and its reverb send) — engine, wind, one-shots, the laugh — while the
music toggle (`N`) gates the soundtrack and the ambient drones; neither
touches the other. AudioContext created on the first user gesture
(key or pointer), and resumed if the browser suspended it. Pausing suspends
the graph and freezes the music/chorale schedulers without losing phase. The
moment the ship is destroyed the loop mix fades under its boom and stays
silent — no engine or wind layer re-inflates over a wreck, and no god is
summoned for one. **On failure the flight graph suspends — total silence,
loops and one-shots alike** — and the card resumes it for the laugh; the
next gesture resumes it, so a fresh run always starts from a clean, quiet
state; restart rebuilds the run, world and HUD from scratch.

## 6. UI wiring

UI actions (start / pause / mute / help / restart / shield / gyro on-off)
flow through `src/ui/actions.js`, so keyboard handlers, utility buttons,
the tappable power meter, the shake detector and overlay taps share one
handler per scene; subscribers unsubscribe on scene shutdown.
The UI language is picked once at boot from the browser's locale
(`src/ui/i18n.js`): any `cs*` tag gets Czech, everything else English. Both
dictionaries hold the same keys — the suite checks parity — static DOM text
carries `data-i18n` / `data-i18n-title` / `data-i18n-aria` / `data-i18n-ph`
attributes that `applyLang` fills once, dynamic strings, the game-over
titles and the touch-device hint overrides go through `t()` (titles travel
as keys through the Over scene), and
numbers follow the locale decimal comma (`num`, `fmtTime`).
Touch controls (`src/ui/controls.js`) expose a plain state object — the pad
buttons (including `FIRE`, shown by the `body.battleship` class only once
upgraded) plus the held point in the sky for touch-to-fly — merged with the
keyboard state each frame (`Space` doubles as the fire key in flight, `E`
toggles the shields); both
schemes are always equivalent, and the
flight scene turns the held point into burn and strafe toward the finger.
The **G** utility button switches to gyro steering (`src/ui/gyro.js`), a
**tilt stick**: both axes come from the **world gravity vector resolved in
the screen frame** and stay independent — steer is its component along the
screen's right axis (the steering-wheel angle, clockwise positive), pitch
the ratio of its out-of-screen to up-the-screen components (the tip from
vertical) — so turning never bends the throttle and tipping never bends the
turn, in portrait and landscape alike (the screen angle remaps the device
frame). The neutral is the hold at the moment the mode engages, averaged
over a window that opens with the **first sensor sample** (a slow sensor
still calibrates) and easing after a grip that drifts inside the dead
zones. The flight input reads the stick as an analog **turn rate** (3°
dead zone, full at 30° of wheel, expo curve) and an analog **throttle**
(opening 5° forward of the neutral, full 25° further) plus the retro (from
12° behind it); all filtering is time-based, so every sensor rate flies
the same, and the axes hold while a **shake** — detected on
`devicemotion` — lasts and emits the shield action. `body.gyro` yields the
pad's steer/thrust buttons (FIRE and BST stay), and the sky-finger rests
while the stick flies. On pure-touch devices (no fine pointer) the first
run start self-serves the enable from the tap gesture and the neutral
recalibrates on every later auto-enabled start; an explicit G tap wins for
the session. Enabling counts as real only after a live sensor sample
arrives within a grace window — a sensorless or insecure-origin device
keeps the pad, toasted once; sensor silence relaxes the axes to neutral. A
**canvas stick indicator at the bottom of the screen** (`#gyroHud`, drawn
by `hud.js`) mirrors the hold live — the dot over the dead zones, beside
the turn and thrust bars — so a bad hold is diagnosable at a glance. The
sensor listeners attach only on enable (iOS permission prompted on the
tap); the pure tilt, stick and shake helpers are exported for the headless
suite.
`src/ui/hud.js` bridges run state to the DOM once per frame — writing only
the values that changed, so a static HUD costs no layout per frame —
drives the battleship power meter (`#powerTag`: quantized pool fill, three
shield pips, low-power red state) and the battle phase-chip regime,
flashes the hurt's red edge vignette (`hitFlash`), toggles the centered pause
banner and milestone toasts, clears held touch inputs when opening overlays, and owns the overlays
(title card, help, game-over card with distance/score/bests and
the leaderboard: the name field stops propagation so typing never reaches
Phaser's key capture, tap-to-restart ignores the board block, and the field
holds the keyboard only while it is focused — `Esc` or a saved name hands it
back to the card).
The sky is one cached canvas texture — a two-pixel-wide strip stretched
over the view, repainted only when the altitude-quantised colour pair or the
viewport changes — so a repaint fills thousands of pixels instead of millions
and the 0.5 km colour steps stay free. Each repaint writes the rows in JS:
the true float ramp plus a bit-reversed 16-step ordered-dither threshold, so
the 8-bit steps become a one-to-three-row texture on every engine instead of
horizontal bands (no reliance on an engine that dithers canvas gradients).
The per-frame canvas cost is the blit plus the live layers, not a
full-screen repaint. The DOM also publishes the bottom of the top HUD band
inside the ship's column (`hudTopBottom`); `FlightScene` caches it on resize
and feeds it, with the view scale and the touch pad, to the camera margins —
the ship never flies behind a panel.

## 7. Conventions

- **No extensive comments.** Brief current-state descriptions only; never
  changelog comments — the commit message carries the history.
- **Nothing snaps**: every visual transition eases (flame, bubble, hearts,
  shield tag, camera dead-zone follow), and title and flight share one pad
  framing, so the start never jumps.
- Docs live in `docs/` and describe **how things work now**, not how they
  got that way. The keep-alive rules are in [AGENTS.md](../AGENTS.md).

## 8. Verification

- `npm test` — headless sim suite; `npm run build` — must stay green.
- Browser checks run against the dev server with headless Chromium
  (`playwright-core`, `--no-sandbox`). The embedded/in-app browser throttles
  rAF burstily, so run state lives on `window` and is polled with short
  evals. Debug hooks: `__game` (the Phaser game; `.scene.getScene("Flight")`,
  `.canvas`), `__err` (uncaught errors), `__sfx`.
- Check desktop (1280×800) **and** mobile portrait + landscape, plus a 60 fps
  pass per phase (title, countdown, climb, god, space).
