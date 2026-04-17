# Quasar — Stellar Validator Observatory

A real-time 3D globe visualization of the [Stellar](https://stellar.org) validator network, powered by live data from [Obsrvr Radar](https://radar.withobsrvr.com/).

## Features

- **Live 3D globe** — Three.js-powered globe with real continent geometry, atmospheric glow, and starfield backdrop
- **Real validator data** — All active Stellar pubnet validators plotted at their real geographic coordinates
- **Multi-hue tier system** — Cyan (Tier 1 / Core), Violet (Tier 2 / Trusted), Amber (Tier 3 / Community), derived from transitive quorum set membership and trust centrality scores
- **SCP message arcs** — Animated arcs between validators that follow real quorum set relationships (actual SCP communication paths)
- **Network health dashboard** — Quorum intersection status, minimum blocking/splitting set sizes, liveness
- **Interactive** — Drag to rotate, hover for validator details (name, org, country, version, uptime, trust rank)
- **Tweaks panel** — Switch between Dots / Wireframe / Topographic globe styles, adjust message rate, toggle arcs
- **Real-time data** — Ledger number, TPS, and capacity from Horizon SSE stream; validator topology from Obsrvr Radar. No fake data.

## Quick start

No build step required. Serve the files with any static HTTP server:

```sh
# Python
python3 -m http.server 8742

# Node
npx serve .
```

Open [http://localhost:8742](http://localhost:8742) in your browser.

## Data sources

### Horizon (`horizon.stellar.org`)
- **Real-time ledger stream** via SSE — ledger number updates every ~5 seconds
- **TPS** — computed from actual `successful_transaction_count / close_time_delta` per ledger
- **Throughput sparkline** — real TPS history, seeded from last 30 ledgers
- **Ledger capacity** — from `/fee_stats` endpoint

### Obsrvr Radar (`radar.withobsrvr.com/api/v1`)
- Node metadata (public key, name, organization, geographic coordinates, ISP)
- Trust metrics (trust centrality score, page rank, trust rank)
- Quorum set configuration (which validators are in each other's quorum sets)
- Network statistics (active validators, top tier size, quorum intersection, blocking/splitting sets)

### How tiers are derived

| Tier | Label | Criteria |
|------|-------|----------|
| 1 | Core | Member of the network's transitive quorum set |
| 2 | Trusted | Trust centrality score >= 10, or full validator (validates + publishes history) |
| 3 | Community | All other active validators |

### How SCP arcs work

SCP message arcs fire on **real ledger close events** from Horizon SSE. The connections follow real quorum set edges (which validators list which others in their quorum configuration). The number of arcs per burst is proportional to the actual transaction count in that ledger.

## Architecture

```
index.html      Main page — layout, CSS, UI scaffold, starfield, clock, stats, tweaks
globe.js        Three.js 3D globe — rendering, arcs, interaction, style switching
data.js         API layer — Horizon SSE + Radar REST, TPS computation, quorum adjacency
land-dots.js    Baked continent dot coordinates (auto-generated from world-atlas)
```

## Tech stack

- [Three.js](https://threejs.org/) r160 (via CDN) — 3D rendering
- Vanilla HTML / CSS / JS — no framework, no build step
- [Inter](https://rsms.me/inter/) + [JetBrains Mono](https://www.jetbrains.com/lp/mono/) — typography (Google Fonts)

## License

MIT
