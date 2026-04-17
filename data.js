// data.js — Fetches real Stellar data from radar.withobsrvr.com + horizon.stellar.org
// Exposes:
//   window.StellarData.load()          -> Promise<{validators, organizations, network, quorumEdges}>
//   window.StellarData.streamLedgers(cb) -> EventSource (real-time ledger close events)
//   window.StellarData.fetchFeeStats() -> Promise<{capacityUsage, lastLedger, ...}>

(function () {
  const RADAR_API = "https://radar.withobsrvr.com/api/v1";
  const HORIZON = "https://horizon.stellar.org";

  // ============== Radar: validator topology ==============

  function deriveTier(node, transitiveQSet) {
    const inTransitiveQuorum = transitiveQSet.has(node.publicKey);
    const trust = parseFloat(node.trustCentralityScore) || 0;
    if (inTransitiveQuorum) return 1;
    if (trust >= 10 || node.isFullValidator) return 2;
    return 3;
  }

  function buildQuorumAdjacency(validators) {
    const keyToIdx = new Map();
    validators.forEach((v, i) => keyToIdx.set(v.publicKey, i));
    const edges = [];
    validators.forEach((v, i) => {
      if (!v.quorumSet) return;
      const peers = extractQuorumPeers(v.quorumSet);
      peers.forEach(peerKey => {
        const j = keyToIdx.get(peerKey);
        if (j !== undefined && j !== i) {
          edges.push([i, j]);
        }
      });
    });
    return edges;
  }

  function extractQuorumPeers(qs) {
    const peers = [];
    if (qs.validators) peers.push(...qs.validators);
    if (qs.innerQuorumSets) {
      qs.innerQuorumSets.forEach(inner => {
        peers.push(...extractQuorumPeers(inner));
      });
    }
    return peers;
  }

  async function load() {
    const resp = await fetch(RADAR_API);
    if (!resp.ok) throw new Error("Radar API returned " + resp.status);
    const data = await resp.json();

    const transitiveQSet = new Set(data.transitiveQuorumSet || []);

    const rawNodes = (data.nodes || []).filter(n =>
      n.isValidator && n.active && n.geoData &&
      n.geoData.latitude != null && n.geoData.longitude != null
    );

    const orgMap = new Map();
    (data.organizations || []).forEach(org => {
      orgMap.set(org.id, org);
    });

    const validators = rawNodes.map(n => {
      const org = n.organizationId ? orgMap.get(n.organizationId) : null;
      const tier = deriveTier(n, transitiveQSet);
      return {
        publicKey: n.publicKey,
        name: n.name || n.alias || n.publicKey.slice(0, 12) + "\u2026",
        org: org ? org.name : (n.homeDomain || "Independent"),
        orgId: n.organizationId,
        tier,
        lat: n.geoData.latitude,
        lon: n.geoData.longitude,
        country: n.geoData.countryName || "",
        countryCode: n.geoData.countryCode || "",
        isp: n.isp || "",
        city: n.geoData.countryName || "",
        active: n.active,
        isValidating: n.isValidating,
        isFullValidator: n.isFullValidator,
        versionStr: n.versionStr || "",
        uptime24h: n.statistics ? n.statistics.validating24HoursPercentage : null,
        uptime30d: n.statistics ? n.statistics.validating30DaysPercentage : null,
        trustRank: n.trustRank,
        index: n.index,
        quorumSet: n.quorumSet,
      };
    });

    validators.sort((a, b) => a.tier - b.tier || (a.trustRank || 999) - (b.trustRank || 999));

    const quorumEdges = buildQuorumAdjacency(validators);

    const organizations = (data.organizations || []).map(org => ({
      id: org.id,
      name: org.name,
      url: org.url,
      validators: org.validators || [],
      subQuorum30d: org.subQuorum30DaysAvailability,
      homeDomain: org.homeDomain,
    }));

    const stats = data.statistics || {};
    const network = {
      name: data.name,
      latestLedger: data.latestLedger,
      time: data.time,
      stellarCoreVersion: data.stellarCoreVersion,
      nrOfActiveValidators: stats.nrOfActiveValidators,
      nrOfActiveFullValidators: stats.nrOfActiveFullValidators,
      nrOfActiveOrganizations: stats.nrOfActiveOrganizations,
      topTierSize: stats.topTierSize,
      topTierOrgsSize: stats.topTierOrgsSize,
      hasQuorumIntersection: stats.hasQuorumIntersection,
      hasTransitiveQuorumSet: stats.hasTransitiveQuorumSet,
      minBlockingSetSize: stats.minBlockingSetSize,
      minSplittingSetSize: stats.minSplittingSetSize,
    };

    return { validators, organizations, network, quorumEdges };
  }

  // ============== Horizon: real-time ledger stream ==============

  // Fetch recent ledgers to seed the TPS sparkline with real history
  async function fetchRecentLedgers(count) {
    const resp = await fetch(HORIZON + "/ledgers?order=desc&limit=" + count);
    if (!resp.ok) return [];
    const data = await resp.json();
    const records = (data._embedded && data._embedded.records) || [];
    // Reverse to chronological order
    return records.reverse().map(parseLedger);
  }

  // Subscribe to real-time ledger close events via SSE
  function streamLedgers(onLedger) {
    const url = HORIZON + "/ledgers?cursor=now&order=asc";
    const es = new EventSource(url);

    es.onmessage = function (event) {
      try {
        const raw = JSON.parse(event.data);
        onLedger(parseLedger(raw));
      } catch (e) {
        console.warn("Ledger parse error:", e);
      }
    };

    es.onerror = function () {
      // EventSource auto-reconnects; just log
      console.warn("Horizon SSE reconnecting...");
    };

    return es;
  }

  function parseLedger(raw) {
    return {
      sequence: raw.sequence,
      closedAt: raw.closed_at,
      txCount: raw.successful_transaction_count || 0,
      failedTxCount: raw.failed_transaction_count || 0,
      opCount: raw.operation_count || 0,
      totalTxSetOps: raw.tx_set_operation_count || 0,
      protocolVersion: raw.protocol_version,
      baseFee: raw.base_fee_in_stroops,
    };
  }

  // Fetch fee stats (includes ledger capacity usage)
  async function fetchFeeStats() {
    const resp = await fetch(HORIZON + "/fee_stats");
    if (!resp.ok) return null;
    const data = await resp.json();
    return {
      lastLedger: data.last_ledger,
      capacityUsage: parseFloat(data.ledger_capacity_usage) || 0,
      baseFee: data.last_ledger_base_fee,
      feeP50: data.fee_charged ? data.fee_charged.p50 : null,
      feeP99: data.fee_charged ? data.fee_charged.p99 : null,
      maxFeeMode: data.max_fee ? data.max_fee.mode : null,
    };
  }

  // Compute TPS between two consecutive ledger events
  function computeTps(prevLedger, currLedger) {
    if (!prevLedger || !currLedger) return 0;
    var prevTime = new Date(prevLedger.closedAt).getTime();
    var currTime = new Date(currLedger.closedAt).getTime();
    var deltaSec = (currTime - prevTime) / 1000;
    if (deltaSec <= 0) return 0;
    return currLedger.txCount / deltaSec;
  }

  // ============== SCP overlay WebSocket ==============

  // Connect to the local server's WebSocket bridge for real SCP messages.
  // Falls back gracefully if the server isn't running (static-file mode).
  function connectSCPStream(callbacks) {
    var protocol = location.protocol === "https:" ? "wss:" : "ws:";
    var url = protocol + "//" + location.host;
    var ws;

    function connect() {
      ws = new WebSocket(url);

      ws.onopen = function () {
        console.log("[scp] WebSocket connected to overlay bridge");
        if (callbacks.onConnect) callbacks.onConnect();
      };

      ws.onmessage = function (event) {
        try {
          var msg = JSON.parse(event.data);
          if (msg.type === "scp" && callbacks.onSCP) {
            callbacks.onSCP(msg);
          } else if (msg.type === "overlay_status" && callbacks.onStatus) {
            callbacks.onStatus(msg);
          }
        } catch (e) {}
      };

      ws.onclose = function () {
        console.log("[scp] WebSocket disconnected, retrying in 5s...");
        if (callbacks.onDisconnect) callbacks.onDisconnect();
        setTimeout(connect, 5000);
      };

      ws.onerror = function () {
        // Suppress errors — onclose will fire and retry
      };
    }

    connect();
    return { get ws() { return ws; } };
  }

  window.StellarData = {
    load: load,
    streamLedgers: streamLedgers,
    fetchRecentLedgers: fetchRecentLedgers,
    fetchFeeStats: fetchFeeStats,
    computeTps: computeTps,
    connectSCPStream: connectSCPStream,
  };
})();
