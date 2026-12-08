# AGENTS — guidance for AI agents

Read this before changing anything in this repo. Project overview and
quickstart: [README.md](README.md).

## Source of truth: `docs/`

- [docs/game-design.md](docs/game-design.md) — premise, phases, entities &
  collisions, the god, controls, HUD, visual style.
- [docs/physics.md](docs/physics.md) — density model + constant tables,
  flight model, real vertical motion, camera dead zone.
- [docs/architecture.md](docs/architecture.md) — stack, layout, scenes,
  engine-agnostic sim layer, sound, conventions, verification.

These docs describe **how the game works now** — never as a changelog.
History belongs in commit messages.

### Keeping the docs alive (mandatory)

Update the relevant doc **in the same change** as the code whenever you
touch:

- physics, tuning constants, formulas (`src/config.js`, `src/sim/*`) →
  `docs/physics.md`; keep its constant tables exactly in sync with the code.
- gameplay, phases, entities, controls, HUD, visual style →
  `docs/game-design.md`.
- stack, structure, scenes, audio, UI wiring, tests, verification →
  `docs/architecture.md`.
- add a new doc → list it here and in the README index.

Rewrite the affected passages in place; do not append history, do not let
stale statements survive (if you find one while working, fix it).

## Workflow

1. `npm test` — headless sim suite (`sim.test.mjs`); extend it in the same
   change when touching physics or the world.
2. `npm run build` — must stay green.
3. Browser verification: headless Chromium via `playwright-core`
   (`executablePath` under `~/.cache/ms-playwright/chromium_headless_shell-*`,
   args `["--no-sandbox"]`) against the dev server (usually :5173 — **do not
   kill the user's dev server**). Check desktop 1280×800 **and** mobile
   portrait + landscape, plus a 60 fps pass per phase.
4. Debug hooks on `window`: `__game` (Phaser game —
   `.scene.getScene("Flight")`, `.canvas`), `__err` (uncaught errors),
   `__sfx`. The embedded/in-app browser throttles rAF burstily, so put state
   on `window` and poll it with short evals.
5. CI (`.github/workflows/ci.yml`) runs the suite and the build on every push
   to `main` and on pull requests; `pages.yml` publishes `dist/` to GitHub
   Pages and a `v*` tag cuts a release (`release.yml`) carrying the built site
   and a single-file `play.html` in a zip.

## Conventions

- No extensive comments; brief current-state descriptions only, never
  changelog-style ones.
- Phaser 3.90 is pinned; the renderer is **Canvas** (`Phaser.CANVAS`) —
  software-GL WebGL runs ~33 fps, Canvas holds 60.
- The sim layer (`src/sim/*`) must stay engine-agnostic: no Phaser or DOM
  imports there.
- Use relative paths from the repo root in tools, commands and docs.
- Commit messages describe what changed and why; docs never do.
