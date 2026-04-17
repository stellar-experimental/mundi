// data.js — Fetches real Stellar validator data from radar.withobsrvr.com
// Exposes: window.StellarData.load() -> Promise<{validators, organizations, network}>

(function () {
  const API = "https://radar.withobsrvr.com/api/v1";

  // Derive a tier (1-3) from trust metrics + transitive quorum set membership
  function deriveTier(node, transitiveQSet) {
    const inTransitiveQuorum = transitiveQSet.has(node.publicKey);
    const trust = parseFloat(node.trustCentralityScore) || 0;

    if (inTransitiveQuorum) return 1;          // Top-tier / core
    if (trust >= 10 || node.isFullValidator) return 2; // Trusted
    return 3;                                   // Community
  }

  // Build adjacency from quorum sets — these represent real SCP communication paths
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
    const resp = await fetch(API);
    if (!resp.ok) throw new Error(`API returned ${resp.status}`);
    const data = await resp.json();

    const transitiveQSet = new Set(data.transitiveQuorumSet || []);

    // Filter to active validators with geo data
    const rawNodes = (data.nodes || []).filter(n =>
      n.isValidator && n.active && n.geoData &&
      n.geoData.latitude != null && n.geoData.longitude != null
    );

    // Build org lookup
    const orgMap = new Map();
    (data.organizations || []).forEach(org => {
      orgMap.set(org.id, org);
    });

    // Map to our validator format
    const validators = rawNodes.map(n => {
      const org = n.organizationId ? orgMap.get(n.organizationId) : null;
      const tier = deriveTier(n, transitiveQSet);
      return {
        publicKey: n.publicKey,
        name: n.name || n.alias || n.publicKey.slice(0, 12) + "…",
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

    // Sort: tier 1 first, then by trust rank
    validators.sort((a, b) => a.tier - b.tier || (a.trustRank || 999) - (b.trustRank || 999));

    // Build quorum-based edges for message simulation
    const quorumEdges = buildQuorumAdjacency(validators);

    // Organization summaries
    const organizations = (data.organizations || []).map(org => ({
      id: org.id,
      name: org.name,
      url: org.url,
      validators: org.validators || [],
      subQuorum30d: org.subQuorum30DaysAvailability,
      homeDomain: org.homeDomain,
    }));

    // Network-level stats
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

  window.StellarData = { load };
})();
