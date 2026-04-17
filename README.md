# Mundi — Stellar Validator Observatory

A real-time 3D globe visualization of the [Stellar](https://stellar.org) validator network. Shows every active validator at its real geographic location, with live SCP consensus messages flowing between them.

**Live:** [mundi-stellar-9a2d428edfdc.herokuapp.com](https://mundi-stellar-9a2d428edfdc.herokuapp.com/)

## Features

- **Live 3D globe** — Three.js wireframe globe with real continent geometry, atmospheric glow, and starfield
- **Real validator data** — All active pubnet validators plotted at their real coordinates, color-coded by tier
- **Real SCP messages** — Connects to the Stellar overlay network as a watcher peer and streams actual SCP consensus messages (nominate, prepare, confirm, externalize) to the browser via WebSocket
- **Network dashboard** — Ledger number (real-time from Horizon SSE), validator/org counts, ledger capacity, quorum intersection, blocking/splitting set sizes, liveness
- **Interactive** — Drag to rotate, hover for validator details (name, org, country, version, uptime, trust rank)
- **Arc rate slider** — Control how many SCP arcs render per second (5–60)
- **Graceful fallback** — Works without the overlay bridge; falls back to Horizon ledger-close events on real quorum edges

## Quick start

```sh
npm install
npm start
```

Open [http://localhost:8742](http://localhost:8742). The server connects to the Stellar overlay network, fetches validator topology from Radar, and serves the UI.

For static-only mode (no overlay, Horizon fallback):

```sh
npx serve .
```

## Data sources

### Stellar overlay network (via `server.js`)
- Real-time SCP messages (nominate, prepare, confirm, externalize) from validator peers
- Connects as a watcher to top-ranked validators using [@stellarbeat/js-stellar-node-connector](https://github.com/stellarbeat/js-stellar-node-connector)
- Forwarded to browser via WebSocket

### Horizon (`horizon.stellar.org`)
- **Ledger stream** via SSE — real-time ledger number updates every ~5s
- **Ledger capacity** — from `/fee_stats` endpoint, refreshed every 30s

### Obsrvr Radar (`radar.withobsrvr.com/api/v1`)
- Validator metadata (public key, name, organization, geographic coordinates, ISP)
- Trust metrics (trust centrality, page rank, trust rank)
- Quorum set configuration (which validators are in each other's quorum sets)
- Network health (quorum intersection, blocking/splitting set sizes, liveness)
- Refreshed every 60s

### How tiers are derived

| Tier | Label | Criteria |
|------|-------|----------|
| 1 | Core | Member of the network's transitive quorum set |
| 2 | Trusted | Trust centrality score >= 10, or full validator |
| 3 | Community | All other active validators |

### How SCP arcs work

The Node.js server connects to the Stellar overlay network as a non-validating watcher peer. It receives real SCP messages and forwards them to the browser via WebSocket. Each message contains the validator's public key and ledger slot. The browser maps public keys to globe nodes and fires arcs along real quorum set edges. The arc rate is capped by a user-adjustable slider (default 20/sec).

## Architecture

```
server.js       Node.js server — overlay bridge (WebSocket) + static file server
index.html      Main page — layout, CSS, UI logic, starfield, clock, stats
globe.js        Three.js 3D globe — rendering, arcs, interaction
data.js         API layer — Radar REST, Horizon SSE, overlay WebSocket client
land-dots.js    Baked continent dot coordinates (from world-atlas, public domain)
Procfile        Heroku deployment config
```

## Deployment

Deployed on Heroku (persistent dyno for overlay connections):

```sh
heroku create mundi-stellar --team=sdf
git push heroku main
```

## Tech stack

- [Three.js](https://threejs.org/) r160 (via CDN) — 3D rendering
- [@stellarbeat/js-stellar-node-connector](https://github.com/stellarbeat/js-stellar-node-connector) — Stellar overlay network connection
- [ws](https://github.com/websockets/ws) — WebSocket server
- Vanilla HTML / CSS / JS frontend — no framework, no build step
- [Inter](https://rsms.me/inter/) + [JetBrains Mono](https://www.jetbrains.com/lp/mono/) — typography

## License

MIT
