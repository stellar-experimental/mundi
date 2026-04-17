# CLAUDE.md

## Project overview

Mundi — a real-time 3D globe visualization of the Stellar validator network. Node.js server connects to the Stellar overlay network for live SCP messages, serves a Three.js frontend via WebSocket.

## Architecture

- `server.js` — Node.js server: connects to Stellar overlay as watcher peer, receives real SCP messages, forwards via WebSocket, serves static files
- `index.html` — Main page: layout, CSS, UI logic, starfield, clock, stats, arc rate slider
- `globe.js` — Three.js 3D globe: wireframe style, continent dots, validator nodes, message arcs, drag-to-rotate, hover tooltips, auto-rotation toward densest validator cluster
- `data.js` — API layer: Radar REST (validator topology), Horizon SSE (ledger stream), Horizon fee_stats (capacity), WebSocket client (SCP overlay messages)
- `land-dots.js` — Auto-generated lat/lon pairs for continent dot rendering (from world-atlas land-110m, public domain). Do not edit by hand.
- `Procfile` — Heroku deployment (web dyno runs `node server.js`)

## Data sources

Three live sources, no fake/simulated data:

### Stellar overlay network (via `server.js`)
- Connects as watcher peer to top-ranked validators using `@stellarbeat/js-stellar-node-connector`
- Receives real SCP messages: nominate, prepare, confirm, externalize
- Forwards to browser clients via WebSocket
- Validator IPs fetched from Radar API at startup
- Auto-reconnects on disconnect

### Horizon (`horizon.stellar.org`)
- **SSE ledger stream** (`/ledgers?cursor=now`) — real-time ledger close events every ~5s
- **Fee stats** (`/fee_stats`) — ledger capacity usage, refreshed every 30s

### Obsrvr Radar (`radar.withobsrvr.com/api/v1`)
- **Validator topology** — nodes with geoData, quorum sets, trust scores
- **Organizations** — org metadata linked to validators
- **Network health** — quorum intersection, blocking/splitting set sizes
- Refreshed every 60s

## Key design decisions

- **Tier derivation**: Tier 1 = in transitive quorum set; Tier 2 = high trust centrality or full validator; Tier 3 = community
- **SCP arcs**: Driven by real overlay messages. All SCP types (nominate, prepare, confirm, externalize) trigger arcs. Rate capped by user-adjustable slider (default 20/s).
- **Graceful fallback**: Without overlay bridge (static-file mode), falls back to Horizon ledger-close events on real quorum edges
- **No fake data**: Every number on screen comes from a live API
- **Globe orientation**: Auto-computes initial rotation to face the longitude with the most validators

## Running locally

```sh
npm install
npm start          # Full stack: overlay bridge + static files on :8742
```

Or static-only (Horizon fallback, no SCP overlay):
```sh
npx serve .
```

## Deployment

Heroku (sdf team), persistent dyno for overlay connections:
```sh
git push heroku main
```

## Conventions

- Commit frequently after each logical unit of work
- Skip GPG signing on commits (`git -c commit.gpgsign=false commit`)
- Frontend is vanilla JS (no framework, no build step). Three.js via CDN.
- Server dependencies: `@stellarbeat/js-stellar-node-connector`, `@stellar/stellar-base`, `ws`
