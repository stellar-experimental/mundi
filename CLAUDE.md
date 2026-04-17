# CLAUDE.md

## Project overview

Quasar — a real-time 3D globe visualization of the Stellar validator network. Pure HTML/CSS/JS (no build step, no framework). Serves as a static site.

## Architecture

- `index.html` — Main page: layout, CSS, UI logic, starfield, clock, stats, tweaks panel
- `globe.js` — Three.js 3D globe renderer: continent dots, validator nodes, message arcs, drag-to-rotate, hover tooltips, style switching
- `data.js` — API layer: fetches from `https://radar.withobsrvr.com/api/v1`, parses nodes/orgs/network stats, derives tiers, builds quorum adjacency
- `land-dots.js` — Auto-generated lat/lon pairs for continent dot rendering (from world-atlas land-110m, public domain). Do not edit by hand.

## Data source

All data comes from the Obsrvr Radar API (`radar.withobsrvr.com/api/v1`). Key endpoints:
- `GET /api/v1` — Full network snapshot (~900KB): nodes, organizations, statistics, transitive quorum set
- `GET /api/v1/nodes` — All nodes with geoData, quorumSets, trust scores
- `GET /api/v1/organizations` — Organization metadata

## Key design decisions

- **Tier derivation**: Tier 1 = in transitive quorum set; Tier 2 = high trust centrality or full validator; Tier 3 = community
- **Message simulation**: SCP message arcs follow real quorum set edges (truthful communication paths), only timing is simulated
- **Refresh**: Data refreshes every 60 seconds. Single API call per refresh.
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
