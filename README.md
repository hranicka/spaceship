# HOOMAN-1 — cartoon spaceship survival game

A comic-style Phaser 3 arcade flight: launch a cartoon NAŠA rocket from
the pad, climb through birds and clouds, meet a god on a cloud at 100 km,
and survive an alien field in deep space that drifts like debris while you
fly and wakes up when you float still — and **pursues a little at every
speed**. Hull damage shows on the ship: scratches, then a crushed, leaking
side that pushes you sideways. Vertical motion is real — cut the throttle
and you fall; the score weighs flown distance **and** flown time. No
external assets: all art is vector-drawn, all sound synthesized in-page.

![Deep-space combat: the upgraded battleship fires lasers from behind its
shield ring while the alien field closes in](docs/screenshot.png)

**Stack:** Phaser 3.90 (pinned) + Vite, Canvas renderer, DOM HUD.

## Quickstart

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # headless suite (sim layer + locale)
npm run build      # emits dist/
npm run standalone # emits dist-standalone/play.html — the whole game in one file
```

## Controls

| Key | Action |
|---|---|
| `←` `→` / `A` `D` | rotate freely 360° |
| `↑` / `W` | main engine |
| `↓` / `S` | retro brake / dive |
| `Shift` | boost — 1.7× thrust and a higher speed cap |
| `Space` | start / restart · hold to fire lasers (battleship) |
| `E` | toggle battleship shields (or tap the power meter) |
| `P` / `M` / `H` / `R` | pause / mute / help / restart |

Touch devices get an on-screen pad (shown on coarse pointers / first touch)
and optional **gyro steering** via the G button — a tilt stick: turn the
phone like a wheel to steer, tip it forward to thrust and back to brake,
shake to toggle shields.
The interface follows the browser's language — a `cs*` locale gets Czech,
every other browser English.

## Origin

The game began as a capabilities test of a local small coding model
(Qwen 4 35B A3B): every commit up to and including `f99ac85` is its
output, built and reviewed agent-style. Since then the project has been
developed and maintained model-agnostically — whatever agent or human
picks up the work, under the rules in [AGENTS.md](AGENTS.md).

## Play & ship

The game lives on **GitHub Pages**: <https://hranicka.github.io/spaceship/>

Every push to `main` runs the suite and the build
(`.github/workflows/ci.yml`) and republishes the site (`pages.yml`). A `v*`
tag cuts a **release** (`release.yml`): the built site plus `play.html` — the
whole game in one file, openable in any browser with no server and no install
— zipped as `spaceship-<tag>.zip`.

## Docs

| Doc | Contents |
|---|---|
| [docs/game-design.md](docs/game-design.md) | premise, phases, entities, the god, controls, HUD, visual style |
| [docs/physics.md](docs/physics.md) | density model, flight model, real vertical motion, design rationale, camera dead zone |
| [docs/architecture.md](docs/architecture.md) | stack, layout, scenes, sim layer, sound, conventions, verification |
| [AGENTS.md](AGENTS.md) | guidance for AI agents working in this repo, incl. the doc keep-alive rules |

Repo: https://github.com/hranicka/spaceship
