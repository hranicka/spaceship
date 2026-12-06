# HOOMAN-1 — cartoon spaceship survival game

A comic-style Phaser 3 arcade flight: launch a cartoon NAŠE rocket from
the pad, climb through birds and clouds, meet a god on a cloud at 100 km,
and survive an alien field in deep space that drifts like debris while you
fly and wakes up when you float still — and **pursues a little at every
speed**. Hull damage shows on the ship: scratches, then a crushed, leaking
side that pushes you sideways. Vertical motion is real — cut the throttle
and you fall; the score weighs flown distance **and** flown time. No
external assets: all art is vector-drawn, all sound synthesized in-page.

**Stack:** Phaser 3.90 (pinned) + Vite, Canvas renderer, DOM HUD.

## Quickstart

```sh
npm install
npm run dev       # http://localhost:5173
npm test          # headless simulation suite (physics + world)
npm run build     # emits dist/
```

## Controls

| Key | Action |
|---|---|
| `←` `→` / `A` `D` | strafe (hull banks into it) |
| `↑` / `W` | main engine |
| `↓` / `S` | retro brake / dive |
| `Shift` | boost — 1.7× thrust and a higher speed cap |
| `Space` | start / restart |
| `P` / `M` / `H` / `R` | pause / mute / help / restart |

Touch devices get an on-screen pad (shown on coarse pointers / first touch).

## Docs

| Doc | Contents |
|---|---|
| [docs/game-design.md](docs/game-design.md) | premise, phases, entities, the god, controls, HUD, visual style |
| [docs/physics.md](docs/physics.md) | density model, flight model, real vertical motion, design rationale, camera dead zone |
| [docs/architecture.md](docs/architecture.md) | stack, layout, scenes, sim layer, sound, conventions, verification |
| [AGENTS.md](AGENTS.md) | guidance for AI agents working in this repo, incl. the doc keep-alive rules |

Repo: https://github.com/hranicka/spaceship