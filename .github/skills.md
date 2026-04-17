# Skills & Capabilities

## What this project does

Quasar is a browser-based visualization tool for the Stellar blockchain's validator network. It renders a 3D globe showing where validators are located geographically and animates the SCP (Stellar Consensus Protocol) message flow between them.

## Core capabilities

### Real-time network monitoring
- Fetches live validator data from the Obsrvr Radar API every 60 seconds
- Displays current ledger number, active validator count, organization count
- Shows network health metrics (quorum intersection, blocking/splitting set resilience, liveness)

### 3D globe visualization
- Three.js-powered 3D globe with real continent geometry
- Three rendering styles: Dot matrix, Wireframe, Topographic
- Atmospheric glow and starfield backdrop
- Drag-to-rotate interaction
- Auto-rotation when idle

### Validator node display
- Each active validator plotted at its real geographic coordinates
- Color-coded by tier: Cyan (Core), Violet (Trusted), Amber (Community)
- Hover tooltips showing name, organization, country, version, uptime, trust rank
- Glow pulse effect when a validator sends or receives a message

### SCP message simulation
- Animated arcs between validators following real quorum set edges
- Traveling pulse dots along arc paths
- Configurable message rate (0.2x to 3x)
- Live message stream log in the right panel

### Tweaks panel
- Globe style switching (Dots / Wireframe / Topographic)
- Message rate slider
- Arc visibility toggle

## Technical skills used

- **Three.js**: 3D scene, camera, raycasting, shaders, sprites, buffer geometry
- **Web APIs**: Fetch API, Canvas 2D (starfield), requestAnimationFrame
- **Data processing**: Quorum set graph traversal, tier derivation from trust metrics
- **CSS**: Grid layout, backdrop-filter, custom properties, responsive breakpoints
- **Typography**: Inter (UI) + JetBrains Mono (data/monospace)
