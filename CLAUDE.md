# CLAUDE.md

## Project overview

Quasar — a real-time 3D globe visualization of the Stellar validator network. Pure HTML/CSS/JS (no build step, no framework). Serves as a static site.

## Architecture

- `index.html` — Main page: layout, CSS, UI logic, starfield, clock, stats, tweaks panel
- `globe.js` — Three.js 3D globe renderer: continent dots, validator nodes, message arcs, drag-to-rotate, hover tooltips, style switching
- `data.js` — API layer: Horizon SSE streaming + Radar REST. Ledger events, TPS computation, fee stats, validator topology, tier derivation, quorum adjacency
- `land-dots.js` — Auto-generated lat/lon pairs for continent dot rendering (from world-atlas land-110m, public domain). Do not edit by hand.

## Data sources

Two live APIs, no fake/simulated data:

### Horizon (`horizon.stellar.org`)
- **SSE ledger stream** (`/ledgers?cursor=now`) — real-time ledger close events every ~5s
- **TPS** — computed from actual `successful_transaction_count / close_time_delta`
- **Sparkline** — real TPS history, seeded from last 30 ledgers on load
- **Fee stats** (`/fee_stats`) — ledger capacity usage, refreshed every 30s

### Obsrvr Radar (`radar.withobsrvr.com/api/v1`)
- **Validator topology** — nodes with geoData, quorum sets, trust scores
- **Organizations** — org metadata linked to validators
- **Network health** — quorum intersection, blocking/splitting set sizes
- Refreshed every 60s

## Key design decisions

- **Tier derivation**: Tier 1 = in transitive quorum set; Tier 2 = high trust centrality or full validator; Tier 3 = community
- **SCP arcs**: Fire on real ledger close events along real quorum set edges. Arc count proportional to actual transaction volume. Connections are real; timing is event-driven from Horizon.
- **No fake data**: Every number on screen comes from a live API. Nothing is fabricated or simulated.
- **No build step**: Drop into any static file server and it works

## Running locally

```sh
python3 -m http.server 8742
# or
npx serve .
```

Then open `http://localhost:8742`.

## Conventions

- Commit frequently after each logical unit of work
- No npm/node dependencies — vanilla JS only, CDN for Three.js
- Skip GPG signing on commits (`git -c commit.gpgsign=false commit`)
