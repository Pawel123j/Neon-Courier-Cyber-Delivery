# Neon Courier — Cyber Delivery

An offline-friendly, keyboard and touch arcade game about making three deliveries across a procedural night city. The game has no runtime dependencies, external assets, analytics, or network calls.

## Play

**Play in the browser:** https://pawel123j.github.io/Neon-Courier-Cyber-Delivery/

The site is published by `.github/workflows/pages.yml` on every push to `main` (GitHub Pages source: GitHub Actions). Pull requests run the same build without publishing.

To run it locally instead: requires Node.js 20 or newer.

```sh
npm run dev
```

Open the local address printed by the server (by default `http://localhost:4173`). Press **Start night shift** to begin.

The dev server serves the repository folder, so it only listens on this machine and never serves hidden files such as `.git/` or `.env`. To try the touch controls on a phone on the same network, run `HOST=0.0.0.0 npm run dev` and open the computer's network address on port 4173.

- **WASD** or **arrow keys** — ride
- **Shift** — boost (charge refills while not boosting)
- **E**, **Space**, or the nearby action button — pick up or deliver
- **P** or **Escape** — pause or resume
- **Restart shift** — begin a fresh run

Follow the mint marker to the pickup, then to the delivery point. Deliver all three packages before time expires and keep at least one integrity point. Each successful delivery repairs one point and refills boost. Best score is stored locally in this browser when storage is available.

## Build and checks

```sh
npm test
npm run build
npm run preview
```

`npm run build` copies the complete static game into `dist/`; `npm run preview` serves that directory. The game can be hosted as static files and makes no requests beyond the host. There is no service worker, so a browser must be able to load the files from its local server or host before play.

The rules and seeded traffic are implemented in `src/model.js`. `tests/model.test.mjs` covers objective progression, time and pause behavior, collisions, terminal states (a finished shift keeps its final score), deterministic setup and replay (same seed, inputs, and step count give the same state), clean restarts, and best-score storage failures. `tests/controls.test.mjs` runs `src/main.js` against a small in-test browser stand-in and checks that leaving the window or tab releases held keys and touch controls and pauses the shift. `tests/render.test.mjs` and `tests/render-determinism.test.mjs` check that the rider label stays on the map and that a game state always draws the same frame. `tests/audio.test.mjs` covers opt-in sound and its failure paths, `tests/layout.test.mjs` keeps the touch controls directly under the map, and `tests/serve.test.mjs` checks that the dev server stays on this machine and never serves hidden files, and `tests/pages.test.mjs` builds `dist/` and serves it only under `/Neon-Courier-Cyber-Delivery/`, as GitHub Pages does, to check that the page, styles, icon and every game module load from that path.

## Project notes

- All city art is drawn in Canvas from deterministic geometry at runtime.
- Sound is optional and synthesized with the browser audio API after the player enables it.
- The game is a compact arcade demo: traffic follows fixed lanes, and there is no account, online leaderboard, or persistent save beyond the local best score.

## Screenshots

The `screenshots/` directory contains captures taken from the production preview: ready screen, pickup range, pause state, mobile controls, and the completed three-delivery run.
