# Skills & Capabilities

## What this project does

Mundi is a real-time visualization of the Stellar blockchain's validator network. It connects to the Stellar overlay network as a watcher peer, receives actual SCP consensus messages, and renders them as animated arcs on a 3D globe showing validator locations worldwide.

## Core capabilities

### Real SCP overlay connection
- Node.js server connects to the Stellar peer-to-peer overlay network
- Receives real SCP messages: nominate, prepare, confirm, externalize
- Forwards to browser clients via WebSocket in real-time
- Connects to top-ranked validators, auto-reconnects on disconnect

### Real-time network monitoring
- Ledger number from Horizon SSE stream (updates every ~5s)
- Ledger capacity from Horizon fee stats
- Validator topology from Obsrvr Radar API (refreshed every 60s)
- Network health: quorum intersection, blocking/splitting set resilience, liveness

### 3D globe visualization
- Three.js wireframe globe with real continent geometry
- Atmospheric glow and starfield backdrop
- Drag-to-rotate interaction, auto-rotation when idle
- Initial orientation computed to show maximum validator density

### Validator node display
- Each active validator plotted at its real geographic coordinates
- Color-coded by tier: Cyan (Core), Violet (Trusted), Amber (Community)
- Hover tooltips showing name, organization, country, version, uptime, trust rank
- Glow pulse effect on SCP message activity

### SCP message arcs
- Arcs fire from real overlay SCP messages, not simulated
- All message types visualized (nominate, prepare, confirm, externalize)
- Traveling pulse dots along arc paths on real quorum set edges
- Adjustable arc rate slider (5–60 arcs/sec)
- Scrollable message log showing validator name, SCP type, and ledger slot

### Graceful degradation
- Without overlay bridge: falls back to Horizon ledger-close arcs on real quorum edges
- WebSocket auto-reconnects on disconnect
- Status indicator shows connection state (LIVE · SCP vs LIVE)

## Technical stack

- **Three.js**: 3D scene, camera, raycasting, shaders, sprites, buffer geometry
- **Stellar overlay**: `@stellarbeat/js-stellar-node-connector` for peer-to-peer SCP message streaming
- **WebSocket**: `ws` server bridging overlay to browser
- **Web APIs**: Fetch, EventSource (SSE), WebSocket client, Canvas 2D, requestAnimationFrame
- **Data processing**: Quorum set graph traversal, tier derivation from trust metrics, pubkey-to-index mapping
- **CSS**: Grid layout, backdrop-filter, custom properties
- **Typography**: Inter (UI) + JetBrains Mono (data/monospace)
- **Deployment**: Heroku (persistent dyno for overlay connections)
