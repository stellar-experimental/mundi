// server.js — Mundi SCP overlay bridge
// Connects to Stellar overlay network, listens for real SCP messages,
// forwards them to browser clients via WebSocket, and serves static files.

const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");
const { xdr, StrKey, Keypair } = require("@stellar/stellar-base");
const { createNode } = require("@stellarbeat/js-stellar-node-connector");

const PORT = parseInt(process.env.PORT || "8742", 10);
const RADAR_API = "https://radar.withobsrvr.com/api/v1";
const HORIZON = "https://horizon.stellar.org";
const MAX_OVERLAY_PEERS = 3;

// ============== Static file server ==============

const MIME = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
};

function serveStatic(req, res) {
  let filePath = req.url === "/" ? "/index.html" : req.url;
  filePath = path.join(__dirname, filePath.split("?")[0]);
  const ext = path.extname(filePath);
  const mime = MIME[ext] || "application/octet-stream";

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": mime });
    res.end(data);
  });
}

const httpServer = http.createServer(serveStatic);

// ============== WebSocket server ==============

const wss = new WebSocketServer({ server: httpServer });
const wsClients = new Set();

wss.on("connection", (ws) => {
  wsClients.add(ws);
  console.log(`[ws] client connected (${wsClients.size} total)`);

  // Send connection count of overlay peers
  ws.send(JSON.stringify({
    type: "overlay_status",
    connectedPeers: overlayConnections.filter((c) => c.connected).length,
    totalPeers: overlayConnections.length,
  }));

  ws.on("close", () => {
    wsClients.delete(ws);
    console.log(`[ws] client disconnected (${wsClients.size} total)`);
  });
});

function broadcast(msg) {
  const data = JSON.stringify(msg);
  for (const ws of wsClients) {
    if (ws.readyState === 1) ws.send(data);
  }
}

// ============== Overlay connection ==============

const overlayConnections = [];
let scpMessageCount = 0;

async function fetchOverlayInfo() {
  // Get current overlay version from Horizon
  const horizonResp = await fetch(HORIZON);
  const horizonData = await horizonResp.json();
  const protocolVersion = horizonData.current_protocol_version || 25;

  // Get validator and watcher IPs from Radar
  const radarResp = await fetch(RADAR_API + "/nodes");
  const nodes = await radarResp.json();

  // Get transitive quorum set (tier 1) to AVOID connecting to them
  const radarRoot = await fetch(RADAR_API);
  const rootData = await radarRoot.json();
  const tier1Keys = new Set(rootData.transitiveQuorumSet || []);

  // Separate nodes into candidates we prefer vs avoid
  const activeWithIp = nodes.filter(
    (n) => n.active && n.ip && n.port && !n.connectivityError
  );

  // Prefer non-tier-1 validators and active watchers.
  // SCP messages propagate via gossip, so any well-connected peer
  // relays messages from ALL validators — no need to connect to tier 1.
  const preferred = activeWithIp.filter(
    (n) => !tier1Keys.has(n.publicKey) && (n.isValidator || n.isFullValidator)
  );
  const fallback = activeWithIp.filter(
    (n) => tier1Keys.has(n.publicKey)
  );

  // Sort preferred by: full validators first, then by trust rank
  preferred.sort((a, b) => {
    if (a.isFullValidator !== b.isFullValidator) return b.isFullValidator ? 1 : -1;
    return (a.trustRank || 999) - (b.trustRank || 999);
  });

  // Spread across different organizations
  const selectedPeers = [];
  const usedOrgs = new Set();
  for (const n of preferred) {
    if (selectedPeers.length >= MAX_OVERLAY_PEERS * 2) break;
    const orgKey = n.organizationId || n.publicKey;
    if (usedOrgs.has(orgKey)) continue;
    usedOrgs.add(orgKey);
    selectedPeers.push(n);
  }

  // If we don't have enough, add tier 1 as last resort (one per org)
  if (selectedPeers.length < MAX_OVERLAY_PEERS) {
    for (const n of fallback) {
      if (selectedPeers.length >= MAX_OVERLAY_PEERS * 2) break;
      const orgKey = n.organizationId || n.publicKey;
      if (usedOrgs.has(orgKey)) continue;
      usedOrgs.add(orgKey);
      selectedPeers.push(n);
    }
  }

  const allCandidates = selectedPeers.length > 0 ? selectedPeers : activeWithIp.slice(0, 6);
  const overlayVersion = Math.max(...allCandidates.map((n) => n.overlayVersion || 35));
  const overlayMinVersion = Math.min(
    ...allCandidates.filter((n) => n.overlayMinVersion).map((n) => n.overlayMinVersion)
  ) || (overlayVersion - 1);

  console.log(
    `[overlay] peer selection: ${selectedPeers.length} candidates ` +
    `(${selectedPeers.filter((n) => tier1Keys.has(n.publicKey)).length} tier-1, ` +
    `${selectedPeers.filter((n) => !tier1Keys.has(n.publicKey)).length} tier-2/3), ` +
    `${usedOrgs.size} distinct orgs`
  );

  return {
    protocolVersion,
    overlayVersion,
    overlayMinVersion,
    peers: allCandidates.map((n) => ({
      ip: n.ip,
      port: n.port || 11625,
      name: n.name || n.publicKey.slice(0, 12),
      publicKey: n.publicKey,
      tier1: tier1Keys.has(n.publicKey),
    })),
  };
}

function parseSCPMessage(stellarMessage) {
  try {
    const msgType = stellarMessage.switch();
    if (msgType.value !== xdr.MessageType.scpMessage().value) return null;

    const envelope = stellarMessage.envelope();
    const statement = envelope.statement();

    const validatorKey = StrKey.encodeEd25519PublicKey(
      statement.nodeId().value()
    );
    const slot = statement.slotIndex().toString();
    const pledgeType = statement.pledges().switch();

    let type;
    if (pledgeType.value === xdr.ScpStatementType.scpStExternalize().value) {
      type = "externalize";
    } else if (pledgeType.value === xdr.ScpStatementType.scpStConfirm().value) {
      type = "confirm";
    } else if (pledgeType.value === xdr.ScpStatementType.scpStPrepare().value) {
      type = "prepare";
    } else if (pledgeType.value === xdr.ScpStatementType.scpStNominate().value) {
      type = "nominate";
    } else {
      return null;
    }

    return { type, validator: validatorKey, slot };
  } catch (e) {
    return null;
  }
}

async function connectToOverlay() {
  console.log("[overlay] fetching network info...");
  const info = await fetchOverlayInfo();
  console.log(
    `[overlay] protocol=${info.protocolVersion} overlay=${info.overlayVersion} peers=${info.peers.length}`
  );

  const nodeConfig = {
    network: "Public Global Stellar Network ; September 2015",
    nodeInfo: {
      ledgerVersion: info.protocolVersion,
      overlayVersion: info.overlayVersion,
      overlayMinVersion: info.overlayMinVersion,
      versionString: "mundi/0.1",
    },
    listeningPort: 11625,
    receiveSCPMessages: true,
    receiveTransactionMessages: false,
    peerFloodReadingCapacity: 200,
    flowControlSendMoreBatchSize: 40,
    peerFloodReadingCapacityBytes: 300000,
    flowControlSendMoreBatchSizeBytes: 100000,
  };

  const node = createNode(nodeConfig);
  let connectedCount = 0;

  for (const peer of info.peers) {
    if (connectedCount >= MAX_OVERLAY_PEERS) break;

    try {
      var tierLabel = peer.tier1 ? "tier-1" : "tier-2/3";
      console.log(`[overlay] connecting to ${peer.name} [${tierLabel}] (${peer.ip}:${peer.port})...`);
      const connection = node.connectTo(peer.ip, peer.port);

      const connState = {
        peer,
        connection,
        connected: false,
      };
      overlayConnections.push(connState);

      connection.on("connect", (publicKey) => {
        connState.connected = true;
        connectedCount++;
        console.log(`[overlay] connected to ${peer.name} (${publicKey.slice(0, 12)}...)`);
        broadcast({
          type: "overlay_status",
          connectedPeers: overlayConnections.filter((c) => c.connected).length,
          totalPeers: overlayConnections.length,
        });
      });

      connection.on("data", (stellarMessageWork) => {
        const msg = parseSCPMessage(stellarMessageWork.stellarMessage);
        if (msg) {
          scpMessageCount++;
          broadcast({
            type: "scp",
            scpType: msg.type,
            validator: msg.validator,
            slot: msg.slot,
            timestamp: Date.now(),
          });
        }
        // CRITICAL: must call done() for flow control
        stellarMessageWork.done();
      });

      connection.on("error", (err) => {
        console.warn(`[overlay] error from ${peer.name}:`, err.message);
      });

      connection.on("close", () => {
        connState.connected = false;
        console.log(`[overlay] disconnected from ${peer.name}`);
        broadcast({
          type: "overlay_status",
          connectedPeers: overlayConnections.filter((c) => c.connected).length,
          totalPeers: overlayConnections.length,
        });

        // Attempt reconnect after 10s
        setTimeout(() => {
          console.log(`[overlay] reconnecting to ${peer.name}...`);
          try {
            const newConn = node.connectTo(peer.ip, peer.port);
            connState.connection = newConn;
            // Re-attach handlers
            newConn.on("connect", (pk) => {
              connState.connected = true;
              console.log(`[overlay] reconnected to ${peer.name}`);
              broadcast({
                type: "overlay_status",
                connectedPeers: overlayConnections.filter((c) => c.connected).length,
                totalPeers: overlayConnections.length,
              });
            });
            newConn.on("data", (smw) => {
              const m = parseSCPMessage(smw.stellarMessage);
              if (m) {
                scpMessageCount++;
                broadcast({ type: "scp", scpType: m.type, validator: m.validator, slot: m.slot, timestamp: Date.now() });
              }
              smw.done();
            });
            newConn.on("error", (e) => console.warn(`[overlay] error from ${peer.name}:`, e.message));
            newConn.on("close", () => { connState.connected = false; });
          } catch (e) {
            console.warn(`[overlay] reconnect failed for ${peer.name}:`, e.message);
          }
        }, 10000);
      });

      connection.on("timeout", () => {
        console.warn(`[overlay] timeout from ${peer.name}`);
        connection.destroy();
      });
    } catch (e) {
      console.warn(`[overlay] failed to connect to ${peer.name}:`, e.message);
    }
  }

  // Log SCP message rate every 10s
  setInterval(() => {
    if (scpMessageCount > 0) {
      console.log(`[scp] ${scpMessageCount} messages in last 10s (${(scpMessageCount / 10).toFixed(1)}/s)`);
      scpMessageCount = 0;
    }
  }, 10000);
}

// ============== Start ==============

httpServer.listen(PORT, () => {
  console.log(`[mundi] http://localhost:${PORT}`);
  connectToOverlay().catch((err) => {
    console.error("[overlay] failed to start:", err.message);
    console.log("[mundi] running without overlay (browser will fall back to Horizon-based arcs)");
  });
});
