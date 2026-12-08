# Game design

How HOOMAN-1 plays, looks and feels. For the numbers behind the feel see
[physics.md](physics.md); for the code layout see [architecture.md](architecture.md).

## 1. Premise

Fly a cartoon NAŠA rocket from the launch pad to deep space and survive —
dodge the monsters, and once deep space has proven you, **fight back**: an
upgrade token transforms the rocket into a **battleship** with shield levels
and lasers. The score weighs flown distance, flown time and risk-reward
bonuses (score = km + s + ★ from energy orbs, near-miss grazes and laser
kills). Birds and
clouds guard the lower sky — **in the sky only, never over the ground**;
at 100 km a human-like white-bearded **god on a cloud** judges you
(lightning bolts or a blessing); in deep space you thread a **field of
aliens** that drifts like debris but **hunts at every speed** — and wakes
its quirks when you float still. Vertical motion is **real**: the world scroll *is* the
ship's vertical speed — climbing streams the world down, falling streams
it up, hovering freezes it — and altitude integrates it, so cutting the
throttle on Earth drops you toward the ground and sinking onto it at
speed is a crash landing. The mission ends when the hearts run out. Best
time, best distance, best score and the **leaderboard** (top 8 named
flights) are kept in `localStorage`.

## 2. Phases

Only three: `title`, `launch`, `over`. The god is an **event inside `launch`**,
never a separate phase — the flight never freezes.

| Phase | What happens |
|---|---|
| `title` | splash card over the launch complex **under a drifting cloud sky**; `Space`/`R` starts the flight with a **real 5-second T-minus countdown** (animated digits + progress bar); liftoff is impossible until T-0 |
| `launch` | the whole flight: climb, dodge birds/clouds/aliens, cross the atmosphere into space, meet the god, keep climbing into deep space — and, once the upgrade token arrives, fight back as a battleship. HUD phase chip shows the live altitude (`ASCENT — 42 KM`, `DEEP SPACE — SURVIVE!`, `BATTLESHIP — FIGHT BACK!` once upgraded) |
| `over` | GAME OVER / NEW BEST card with flown distance, score (km + s + ★), earned mission **medals**, a **next-target** cue and the bests, plus the **leaderboard**: the top 8 flights under names, and once per run a name entry (the fresh entry reads red, the last name prefills) — the field only takes the keyboard while you are typing in it, so `Space`/`R` always fly again and `Esc` lets go of it |

### Liftoff and crash rules

The rocket stands **on the launch table beside its service tower** and
launches from there. Pad friction and hold-down clamps lock it in place
during the countdown and keep it **vertical** afterwards — a docked rocket
cannot slide or lean, and it only releases straight up once the **spooled**
thrust (the engines spin up from their ready state over ~0.5 s of burn, and
holding burn through the countdown pre-spools them so thrust answers the
roar at T-0) beats gravity — the release kicks a **billow of steam** rolling
sideways across the launch table — clearing the tower as it climbs while the
**crew access arm drops off** (it tumbles onto the table, settles and fades —
a crash-landing re-dock puts a fresh one back on the tower, with the engines
reset to their ready spool); in flight the hull only banks into the strafe.
After release the pad is gone —
but the sky is not forgiving:
sink onto the ground with speed and it is a **crash landing** (one heart, the
ship is reflown from the pad; a shield bounces it off instead, and the camera
cuts back to the pad framing under the flash). The only other way out is the
last heart — and it goes out with a bang: the ship **explodes like a bomb** —
a white-hot fireball (a bright core spreading over yellow, orange and red), a
shockwave ring racing ahead of it, secondary pops keeping the blast alive,
sparks thrown on an arc and dark smoke billowing up, all under a warm flash
and a hard shake and a layered saturated boom with secondary blast pops — the hull disappears, and the
GAME OVER card comes up **only after the explosion has played out** (~1.4 s) —
and the wreck is answered: as the card lands a **sad laugh** plays — a
comical descending `tu-du-du-tu` brassy sting ending in a sagging wobble
through the same cathedral reverb; leaving the card cuts it.

## 3. Entities & collisions

The ship is a **silhouette of five circles** (nose cone, mid body, tail, both
fins) rotated with its hull, so **any part of the ship touching anything is a
collision** — clipping the tip or a fin hurts like a mid-body hit. Entities
are circles on squared distances against those: bird (damage), alien
(damage), lightning bolt (damage column), cloud (soft obstacle, no damage).
The ship and every entity draw — and collide — at a **view scale**
(`viewScale`): on a phone the whole sky shrinks together, so clouds never
swallow the screen and a touch hurts like it looks.
**A bird or alien the ship touches dies on impact** — its cry (a squawk, an
alien squeal) and a burst in its place (a spray of feathers for birds, a
splatter of green blood for aliens) — and the hurt still lands. 3 hearts; hit →
2 s invulnerability pulse + shake; a shield absorbs one hit (the battleship's
own shield levels answer first — see below). Cloud contact gives
a **one-time shove impulse** (160/60 px/s · viewScale away from the puff
centre) plus a capped climb penalty (≤ 180 px/s of scroll lost) while
inside — never a continuous pin. Birds flap faster in the ship's airflow
(climb rate) and **veer off** when the ship closes inside ~150 px · viewScale
— but **birds belong to the
sky only**: their whole world is the **sky band** between the view top and
`SKY_CLEAR` (400 px) above the ground line, which clears the launch complex —
near the floor a bird panics upward and one that slips past is removed, so no
bird ever appears over the green, the brown or the tower. **While a flock is
on screen the sky is never silent**: ambient chirps rise from it now and
then, randomized calls answering each other. Aliens
drift in from above **like debris in a field** — a slow sink, a gentle bob,
a whisper of lateral sway — and **hunt at every speed**: the steer toward
the ship scales with the ship's own (from rest to a 456 px/s cruise:
hunters 120 → 325 px/s, zigs 60 → 174, drifters 40 → 108, bigs 25 → 71 at
full scale), so the field converges on whoever flies through it — a
straight-line dash is never a free pass, only active dodging keeps hearts
safe. Every interaction rate — the field's sink, drift, bob, sway and hunt,
the birds' evade veer and panic flap and the clouds' shove and climb penalty
alike — scales with the **view scale**, so a phone's sky crosses, veers,
shoves and hunts in proportion to its smaller screen and shrunken ship. They **chatter**:
dry 80s-console pulses whose rate follows the movement, so a diving hunter
barks fast and a heavy drifter moans slow, and the field sounds like what it
is doing. **A floating
ship wakes the field's quirks** (the wake fading out over 120 px/s of ship
speed): `drift` crossers sweep across lanes (40–75 px/s at full scale), `zig` swoopers
zigzag fast and wide, `big` stays heavy and slow (under half the sink) and
`hunter` unlocks telegraphed lunge bursts as pressure builds —
stalling is neither safe nor possible. A ship that camps gets aliens
**from the sides too** (the chance growing with how still it is), and a
ship on the move gets its side spawns **head-on** — into its own motion —
so parking or ploughing straight through is never free; the whole mission
is to **not get touched** — until the battleship upgrade lets you shoot
your way out. And the field **heats up the longer the run**:
the field heats up the longer the run: after a short grace, field pressure
ramps without limit — the hunt multiplies with it (once hot, hunters out-fly
the ship's own ceiling, so kiting through the field dies), arrivals thicken,
flanking widens, the hunter share ramps from 15 % to 40 % and the big share
grows from 10 % to 28 %, all inside the 24-alien cap — deep space gets
gradually harder the longer you survive, and free travel stops being free.
Above 18 km, comic **energy orbs** (`score` orbs with streak multipliers up
to ×4, `shield` orbs from 50 km, `repair` orbs when below 3 hearts from 24 km,
rare `heart` boost orbs at 3 hearts from 45 km raising health to the max
of `MAX_HEARTS` = 4, and `power` orbs from 50 km once the battleship's pool
runs below full) offer risk-reward flight lines (and holding **boost**
magnetically pulls nearby orbs toward the ship), while skimming close past
birds, UFOs, satellites, debris, aliens, active bolts or falling meteors
without touching earns a **near-miss graze** (+10). Deep space also weaves in
periodic mini-events: a fast sparkling **Golden Comet** (`+50` bonus and `6 s`
shield on touch) and warned **Meteor Showers** (3–4 parallel rocky fireballs
after pressure builds past `0.45`). Atmosphere and space carry cosmic visitors
across realistic altitudes: stratospheric **weather balloons** (14–48 km, pop
on touch for `+25` bonus), omnidirectional **UFOs** (from 24 km upward across
high sky and deep space, entering from any screen edge — including bottom —
above 45 km; hazard + grazeable with retro warble), and a 15-second post-God
**orbital debris belt** of tumbling **satellites** and **space debris**
(`ORBIT_DEBRIS_DUR`) before the deep-space alien swarm wakes. Spawn
rate also ramps with altitude, **but spawning pauses while the rocket is
re-docked after a crash** — the countdown, though, runs under a lived-in
sky: clouds are on screen before the count begins (the title screen
carries them too) and keep drifting through it, while birds hold until
**T-1** and then arrive. The low sky is busy: birds arrive in **flocks of
2–4** and the **launch sky (ground up to 8 km) carries a cloudier deck** —
faster arrivals and a higher cap — thinning to the steady deck above, so
the climb through the atmosphere is full of life. Birds and clouds share
one entry rule: hovering crosses the
**sky band** from the sides, a climb streams them in from above the view top
— and either way the band's floor is the sky line above the launch complex,
so a view filled by the ground strip simply spawns nothing and no cloud or
bird ever sits on the ground; a cloud streamed down onto the floor dissolves
instead of settling there. The populations stay capped (12 birds, 10
clouds — 16 in the launch deck, 24 aliens), so density stays bounded and
neither a long hover nor a long wait ever becomes an endless crowd. The
launch-site furniture is solid too: the
**flag pole and the tower legs bounce the ship**, and the launch table
bounces shallow side skims (a touchdown on its top remains a crash landing),
with a thud and a whisper of shake. All entities enter from beyond a screen
edge (view-relative, camera-aware) and leave past the opposite one — nothing
pops in or out mid-screen. Particles are Phaser emitters: strafe/retro gas
cones, cloud poofs, explosion debris (with gravity), the bird's feather
spray, the alien's green blood goo and the crushed side's leak stream — plus
the **pad steam** that billows sideways across the launch table when the
hold-downs release (two waves of the smoke and gas emitters out of the flame
trench). The burning engine wears an additive **exhaust glow** at the nozzle
whose scale and alpha ride the spooled throttle, and a boost at real speed
streams thin white/yellow **speed streaks** past the hull — plain lines on
the effects layer, keyed to speed so they read as motion and never as noise.

### Hull damage

The three hearts are a damage model and the hull shows it: **three hearts
pristine**, **two hearts bold scratches** (heavy ink nicks and soot
smudges), **one heart a crushed side added over the same scratches** —
picked once, left or right: a jagged bite out of
the plating with exposed ribs, a bent and cracked fin, scorch trailing aft
and the side thruster pod cracked. The crushed side's thruster **leaks,
gently**: escaping gas pulls subtly away from the damaged side
(`DMG_LEAK` 20 px/s²) with mild torque (`DMG_TORQUE` 0.45 rad/s²) while that
side's turn thrust keeps 72 % power with mild sputter — still clearly damaged,
yet readily controllable —
and grey leak gas (plus intermittent electric sparks) streams from the cracked pod the whole time, while a red
**losing-control warning** (banner, cockpit alarm, floating popup, red-rimmed
phase chip and `#dmgTag` badge on wider screens) alerts the pilot. The scars
sit in the same hull-local space on both ships, so a damaged battleship
shows the same bites, ribs and leaking pod.

### Battleship upgrade

After `BSHIP_AT` (30 s) of post-god space flight — about 15 s into the
monster phase — a distinctive gold **upgrade token** (a bigger orb
with a battleship glyph and a pulsing beacon ring) arrives inside the view.
One waits at a time: the token **holds its place on screen** — it cancels
the world stream and bobs gently inside the view, so it can never be
missed to the scroll, and the boost magnet pulls it in like any orb.
Flying into it **transforms the ship into a battleship** for
the rest of the run (a gold flash, a sparkle burst, a rising power arpeggio,
a toast and the hull label re-lettered `NAŠA‑X`, +75 bonus): armored steel
hull, twin nose cannons, twin engines — and two new systems sharing **one
power pool** (`POWER_MAX` = 100):

- **Shields, 3 levels — the pilot's switch.** The upgrade raises all three
  switched on. Raised shields drain the pool (`SHIELD_DRAIN` 1.5 power/s
  **per level**); dropping them (`E`, tapping the power meter, or shaking
  the phone in gyro mode) stops the drain but leaves the hull unprotected —
  protection is a running cost the pilot chooses when to pay. Each absorbed
  hit costs one level and `SHIELD_HIT_COST` (12) power, with the same 1.2 s
  invulnerability the bubble shield gives. A crash landing is absorbed (and
  bounced) the same way. The battleship's raised levels answer before any
  timed bubble shield; at 0 power all remaining levels collapse. The HUD
  pips dim while the shields are down, and the ring visual only draws while
  they are raised.
- **Lasers, hold to fire.** Holding `Space` (or the touch `FIRE` button)
  fires green bolts along the ship's nose every `FIRE_CD` (0.22 s) at
  `LASER_COST` (3) power a shot — a bright synthesized pew per bolt, a
  muzzle spark, a light haptic. Bolts fly straight along the nose at
  `LASER_SPEED` (900 px/s ·
  viewScale) for `LASER_LIFE` (0.9 s) — no gravity, no world stream, no
  ship-speed inheritance — and hit **monsters only** (never the
  ship, orbs or anything else) and die with their target: normal monsters
  die in one hit, bigs soak two (the first flashes them white). A kill
  pays `KILL_BONUS` (+20) with a popup and counts toward the hunter medal.
- **Power drops.** A green bolt-icon orb refills `POWER_REFILL` (40) power
  **and raises one shield level** (capped at 3). It rolls into the space
  orb mix (~30 %) only while the battleship's pool is below full, from
  50 km up — so a re-ascent after a crash can refuel too. There is no
  passive regen: at 0 power the guns go silent and the shields stay down
  (a sagging power-down sound and a popup mark the moment) until a drop
  lands.

Docked on the pad the systems idle — no drain, no gunfire. The timed
bubble shield (orb, comet, blessing) coexists unchanged on top of the
levels. Two medals join the over card: ⚔ battleship (upgraded) and
💥 monster hunter (≥ 10 laser kills).

## 4. The god (event at 100 km, once per run)

Human-like old man: face with eyes, nose, mustache and beard, halo, cloud
throne, lightning bolt in a raised hand — drawn at the view scale, so his
throne stays proportionate to the ship on a phone. He **descends to 16 % of
the view — or below the top HUD band when the view is too short for that —**
straight above the ship and **follows it** — the throne eases horizontally
onto the rocket, so wherever the ship roams the god keeps its place above it
while the flight continues around him:

- **Divine ceiling** a throne-width (`god.y + 300 · viewScale`) below him:
  above it the climb bleeds off (exponential damping) and the ship eases
  back — a **soft press, never a slam** — so the ship always keeps a clear
  distance under the throne instead of hovering at the god; the flight stays
  under your control either way.
- Speech bubble under the cloud throne (ink border + upward tail), lines
  cycling every 1.5 s ("MORTAL CHILD…", "THIS SKY IS MINE.", "BEHOLD:",
  "DODGE MY BOLTS!").
- **The storm always comes — and only once the speech is done**: the moment
  "DODGE MY BOLTS!" is out, the volley starts — six shots at 6.0 / 6.7 / 7.4 /
  8.1 / 8.8 / 9.5 s, each with a 0.7 s warning column pinned at the top of
  the view (accompanied by a distant thunder rumble), then falling at 800 px/s, aimed with lead on the ship, each with
  a divine zap (a diving sawtooth crack).
- **Half the visits also carry a blessing**: once the volley is loose the
  "BE BLESSED, SMALL ONE." line pops and an 8 s shield lands with a white
  camera flash.
- **A cathedral pipe-organ score** swells as he descends toward the ship —
  multi-rank Baroque organ chords, pedal bass, upper-manual melody, cathedral
  bells and timpani through reverb, lifting to a major fanfare when blessed —
  and holds through the storm and the departure, fading out only once he has
  **completely left the screen**.
- When the act is done (10.7 s, or 11.7 s on a blessed visit) he **departs
  upward and fades** while the flight simply continues; the score never
  stops counting for him. The alien field stays silent while he holds the
  stage and wakes only ~3 s after he is gone, so the storm is his solo
  moment.

## 5. Controls

| Key | Action |
|---|---|
| `←` `→` / `A` `D` | rotate freely 360° (even upside down) |
| `↑` / `W` | main engine (nose direction) |
| `↓` / `S` | retro (bleeds lateral slip & forward speed, shoves aft) |
| `Shift` | boost — 1.7× thrust **and ×1.35 speed cap**, so a boosted climb out-runs a plain one even at the old ceiling |
| `Space` / `Enter` | start / restart (`Space` / `R` on over); **hold `Space` in flight to fire the battleship's lasers** |
| `E` | toggle the battleship shields (the power meter is tappable too) |
| `P` / `Esc` | pause (launch phase; auto-pauses on tab hide) |
| `M` | mute sound effects (music has its own toggle) |
| `N` | toggle music (keeps engine & SFX) |
| `H` | help card |
| `R` | restart |

Touch devices fly the same model through an on-screen pad (`src/ui/controls.js`)
and the sky itself: round buttons anchored to the bottom corners — left/right
thumb clusters on wide screens (`↺` `↻` rotate on the left, `BST` `▼` `▲` on
the right) collapsing to one evenly spaced row on portrait phones — plus a
`FIRE` button floating above the engine button once the ship is a
battleship (out of the pad row, so the five flight buttons keep their fit
on a 320 px phone) — and a
finger held in the sky turns the ship along the shortest 360° arc toward it
and fires the main engine once aimed roughly toward the point (`FLY_ZONE` dead
band around the ship). The sky pointer is touch / pen only, so a
mouse keeps the keyboard scheme and never steers by accident. The pad appears
when the device reports a coarse pointer or the first touch arrives;
multi-touch works (buttons and the sky pointer together, thrust + strafe
together) and a held button releases on pointer cancel or
capture loss; the sky pointer ends on release or cancel, one at a time, showing a
translucent target reticle at the held point.
Tapping the title or game-over card starts / restarts a run
(the leaderboard block on the over card belongs to the name form, not to
tap-to-restart),
six utility buttons (pause, sound, music, help, restart — plus gyro on
touch devices) sit under the
hearts for mouse and touch users, and touch devices trigger subtle vibration
haptics on liftoff, pickups and hits when `navigator.vibrate` is available.
Keyboard and touch states merge into one input
each frame, so both schemes are always equivalent.

### Gyro steering (touch devices)

Tilt flight engages on its own on pure-touch devices (no mouse or
trackpad): the **first run start enables the gyro**, calibrating the
neutral pose from the hold at the tap, with a one-time toast — picking the
phone up and launching is enough. The **G** utility button (shown on touch
devices only) switches the whole flight to the device's gyroscope
(`src/ui/gyro.js`) as a **tilt stick**, the scheme racing and flight games
share: the neutral is however the phone is held when the mode engages, and
the tilt away from it is the stick.

- **Turn the phone like a steering wheel to steer** — clockwise turns the
  hull right. The stick holds a **turn rate**, not a push: 3° of wheel is
  the dead zone, 30° the full rate, on an expo curve so a slight turn
  rotates gentler than proportional; back at the neutral, the hull stops
  turning.
- **Tip the phone forward to thrust** — the throttle opens 5° forward of
  the neutral and is full 25° further, pulled in when the neutral is
  already near upright so full thrust always sits within reach. **Tip it
  well back to brake** — the retro fires only 12° behind the neutral, so a
  tired grip that sags never brakes by itself.
- Both axes are read independently from world gravity in the **screen
  frame**, so turning never bends the throttle and tipping never bends the
  turn, in portrait and landscape alike.
- A **shake toggles the battleship shields** (a sharp jolt well above
  gravity, one toggle per shake with a cooldown); the axes hold while the
  jolt lasts, so the shake never kicks the ship.
- Every filter is **time-based** — a light low-pass against hand tremor —
  so all sensor rates fly the same. Inside the dead zones the neutral eases
  after a drifting grip, and the calibration window opens with the first
  sensor sample, so even a slow sensor calibrates.

A **stick indicator at the bottom of the screen** shows the hold: the dot
over the dead zones the input ignores, beside the turn / thrust / retro
bars the flight input reads — a bad hold is visible at a glance,
"HOLD STILL…" covers the calibration window and "NO SIGNAL" a sensor that
stopped delivering. The neutral recalibrates on every auto-enabled run
start (the hold at the tap) and on each G re-enable; sensor silence
relaxes the axes to neutral. iOS asks for sensor permission on the
enabling tap; where the sensors are missing or blocked (insecure origin) a
toast says so once and the pad stays. While gyro mode is on, the pad's
rotate/thrust/retro buttons yield to the tilt — **FIRE and BST stay on
screen** — and the sky-finger steering rests; switching G off brings the
regular on-screen controls back. The keys take over from the stick while
held, so hybrid devices lose nothing.

## 6. HUD

DOM layer over the canvas, on **one scale**: custom-property tokens
(`--gutter`, `--gap`, `--bw`, `--rad`, `--shadow` and the chip/telemetry
font sizes in `index.html`) give every panel the same ink border, corner
radius, shadow and padding, and two flex stacks place them — the left column
(mission chip, phase label, telemetry) and the right column (hearts, power
meter, shield tag, util buttons). The mission chip carries the ship's **meatball
insignia** as inline SVG beside `HOOMAN-1`; the phase label shows the
**live altitude** (and `SYSTEMS HOLD` / `IGNITION` prompts while docked on the
pad, adapting for touch devices) and dresses for the regime — neutral white on the pad
and while paused, a dark navy chip with yellow text in deep space (alt ≥
`GOD_ALT`), a green-tinted battle chip once upgraded there, a golden chip
with a warm glow while the god holds the stage —
and never wraps: long localized lines clip to an ellipsis so they never
reach the score box; the top-center box carries the **score** — the flown
kilometres plus flown seconds, counting up from liftoff — with the best
score under it; a centered pause banner appears while paused (tappable to
resume), and non-blocking milestone banners celebrate 15 km, 50 km, 100 km
and deep-space Sectors 1–4; the controls hint bar is bottom, the help card bottom-right,
raised above the title and game-over cards so H shows it crisp over the
dim veil.
The **telemetry panel** (left column, under the chip) reads ALT (km),
SPD, V/S and HS in km/s on the game scale (1 km = 60 px), and **G** — the
ship's **proper acceleration in g**: an accelerometer's truth, so it reads
the pad's 1 g under the hold-down clamps (engines firing against them
included), the launch load (~2.3 g), the drag hold of freefall (~1 g in
the low sky, thinning with the air aloft), and the weightlessness of a
vacuum coast (0.0 g). V/S is the ship's **signed vertical
speed** (climb positive, freefall negative) and HS the signed lateral speed —
both with signed center-origin bars; values never
print `-0.0`. The panel is a four-column grid (label, gauge, right-aligned
value, unit): rows without a gauge leave the gauge cell empty, so every
number and unit sits in one shared column.
The **power meter** (`#powerTag`, right column under the hearts) appears
only on the battleship: a ⚡ chip with the shared pool as a green fill bar
(red below a quarter) and **three pips — one per shield level** — bumping
when a level changes and dimming while the shields are switched down. The
chip is **tappable: it toggles the shields** (the mouse-and-touch twin of
the `E` key). It is essential combat state with no other readout,
so unlike the shield chip it survives every phone breakpoint (compact at
≤480 px).
"press SPACE to launch" is a high-contrast chip under the title card (on
touch devices it reads "tap anywhere to launch"). The score only counts
after liftoff. A hurt and a crash landing pulse a soft red edge vignette
across the stage (~350 ms in and out); a shield absorbing the hit keeps
its white flash instead.

The HUD rescales at ≤900 px with one compact token set (smaller gutter,
gap, border and fonts), the keyboard hint bar is replaced by the touch pad,
and at ≤480 px the mission chip yields space to the score box and
the top band is a single compact row plus a telemetry strip: the phase chip
stays narrow of the score box, the five stats read as one horizontal strip
under it (label above value+unit, the bars dropped), the best-score line and
the shield chip are dropped — the ship draws its own shield bubble — the
power meter stays (compact), and the
utility buttons lie flat under the hearts. The band takes well under a sixth
of a portrait screen and no two panels ever overlap.
Short landscape screens drop the telemetry strip and keep the game-over
leaderboard scrollable inside the card. `touch-action:
none`, `100dvh` and safe-area insets keep the stage inside mobile browser
chrome without pinch/scroll gestures fighting the controls. The camera
frames the ship below the whole top band — the DOM publishes the bottom of
the panels that reach into the ship's column (`hudTopBottom`) — so the
flight never hides behind a panel on any screen.

The interface speaks the browser's language: a `cs*` locale gets Czech,
every other browser English — picked once at boot, no in-game switch.
Every string follows it (phase chip, telemetry labels, key hints, help
card, title and game-over cards, the god's speech) and the numbers take
the locale's decimal comma, so both languages always read the same facts;
the ship's name, the unit symbols and the key caps stay as they are.

## 7. Visual style

Comic-book style: thick dark ink outlines (`#2b1d0e`), flat saturated fills,
one bundled comic typeface (`Balsamiq Sans` via `@fontsource/balsamiq-sans`,
falling back to `--comic`/`FONT` system comic faces) shared by the DOM HUD,
the canvas text and the overlays, puffy clouds drawn
as one unified comic ink silhouette with a flat light blue-grey underside
shade, chunky shapes. Sky gradient stops by altitude
(`SKY` in `config.js`) and is blitted from one cached screen-fixed gradient
texture whose rows are dithered when painted, so the smooth ramp never shows
quantisation bands, repainted only when the altitude-quantised colour pair or
the viewport changes, stars fade in over 45→85 km — most white, ~15 % warm
and ~10 % cool tinted, with an occasional meteor streaking across the
deep-space sky while the stars are out — and the ground with its
**launch complex** — Czech pad flag, launch table with a flame trench and the
lattice **service tower** (decks, view-scaled crew arm, pulsing top-deck beacon) — **fades out**
over the last stretch as it recedes. The **rocket** is a joyful curved retro-cartoon capsule: cream-white hull with cool-sky highlight and warm shading, cherry-red **ogive nose cone** with glossy highlight and sunny-yellow collar + antenna orb, curved dark-grey **nozzle bell** with 3-layer flame, swept curved red fins, a brass-bezeled cockpit **porthole** of plain blue glass with a soft glint, and the **meatball insignia lettered NAŠA** (`drawMeatball`): blue sphere, white stars, red chevron wing, white orbital ellipse, and white NAŠA lettering. The mission chip carries the same meatball as
inline SVG, lettered the same way. The **battleship** keeps the same
silhouette extents (so collisions, camera margins and the pad rest stay
valid) but wears armored steel plating with plate lines and rivets, an
angular red ram nose under a yellow collar, **twin laser cannons** flanking
the nose, angular steel fins with red stripes, twin nozzle bells with twin
3-layer flames, and a steel-bezeled porthole of the same plain blue glass — the hull label re-letters to `NAŠA‑X`. Its **raised
shield levels** draw as one breathing blue ring per remaining level with a
white node orbiting for each, the pips reading the same as the HUD's
(switched down, the rings vanish and the pips dim). **Laser
bolts** are two-pass green tracers (a wide glow over a white core, the
house energy-beam style) with a bright tip, and a monster's first laser hit
flashes it white for a beat. Aliens are one body ellipse with their
type accents drawn inside it: hunters wear small white fin spikes along the
top, angry brows and a lunge telegraph ring when charging, zigs a yellow zigzag stripe across the body, drifters lighter spots (a
white 35 % overlay) and bigs their white horns — everything scaled with the
body. Energy orbs draw as pulsing comic spheres with inner star, shield,
repair, heart or power-bolt symbols; the upgrade token is a bigger gold
orb with a white battleship glyph and a slow pulsing beacon ring.
starlight sparkles on orb/comet/balloon pickups, Mach shock-cone nose glow at high atmospheric boost speeds, soft multi-layer parallax Earth hills and distant high-altitude clouds, ultra-soft radial deep-space nebula glow and a tiny far-distance ringed planet without hard ink outlines, bird flock plumage variants (sparrow, gull, eagle) and monster eye-blink / wide lunge expressions. Graphics
layers are depth-ordered (sky < entities < exhaust glow < ship < particles <
countdown/bubble text); the puff, fireball, smoke, sparkle and exhaust-glow textures
are generated at runtime. A
wreck is a **fire bomb**: the fireball is a churn of additive flame sprites —
a white-hot core with flickering lobes riding its rim — that races out, holds
its heat and cools to embers, a bright shockwave ring runs ahead of it,
secondary pops keep it cooking, and additive sparks and fire scatter while
dark smoke rolls in afterwards. The game-over card sits over a quiet star
field that drifts slowly sideways, nearer stars faster.

Hit feedback is a **soft sine pulse** on ship alpha plus camera shake —
never a square-wave strobe. Shield break, blessing and wrecks use the
camera flash. Flame and engine sound exist **only while the main engine burns** (boost
raises both): coasting, hovering on inertia and freefall are flameless and
engine-silent — the only atmosphere sound without thrust is the faint
airspeed wind, while strafing and retro add a soft cold-gas RCS hiss.
An 80s/90s synthesized soundtrack adapts to every regime (`pad` groove on the
launchpad, upbeat cartoon-arcade `earth` melody in the sky, rich Baroque
`god` cathedral organ, and thematic sci-fi `space` synthwave that builds with
field pressure), with quiet wind-and-birdsong launchpad ambience on the title screen and a soft cosmic drone behind the game-over starfield after the `tu-du-du-tu` laugh settles. The burn carries an **additive exhaust glow** blooming at the
nozzle — a runtime-generated radial texture, white-hot core cooling to
orange (the Canvas renderer never tints, so the colour lives in the
texture), drawn under the ship layer — its scale and alpha riding the same
spooled throttle with a small flicker, while boost ignition gives a brief
micro-shake + speed-line dash and sustained boost at real speed lays thin
white/yellow **speed streaks** along the flight path beside the hull, keyed
to speed and gone when slow. The shield is a blue ring bubble around the hull:
a thin white shimmer ring breathes counter to the main ring and three white
sparkles orbit the rim inside the bubble. The battleship answers with its
own synthesized voice: a bright diving sawtooth **laser pew** (a slightly
different pitch every shot, so held fire never drones), a rising power
arpeggio over a saturated punch for the **transformation**, a short
crystalline ping per **absorbed shield hit**, and a sagging two-tone
**power-down** when the pool runs dry. Nothing snaps: flame length eases with throttle
and settles cold — the glow rides the same eased throttle — the god's speech
bubble pops on each new line, lost hearts bump and the
shield tag pops in as CSS events, the camera's dead-zone follow eases, and
title and flight share one pad framing, so starting never re-frames.
