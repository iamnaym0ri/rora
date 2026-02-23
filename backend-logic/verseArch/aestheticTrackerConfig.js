export const TRACKER_CONFIG = {
  version: 1,
  freshnessMs: 1000 * 60 * 20, // 20 min snapshot freshness window
  staleSoftMs: 1000 * 60 * 45, // show stale indicator after this
  historyMaxPoints: 24,
  minReadyInteractions: 12,
  minReadyTasteKeys: 2,
  minReadyConfidence: 0.28,
  identity: {
    topN: 4,
    blendMaxItems: 3,
    blendMinShare: 0.18,
    blendMaxGapFromPrimary: 0.16,
    confidencePrimaryWeight: 0.72,
    confidenceMarginWeight: 0.48,
  },
  evolution: {
    stableDelta: 0.08,
    changingDelta: 0.2,
  },
  distinctiveness: {
    populationSampleLimit: 220,
    nearestNeighborK: 8,
  },
  recommendations: {
    populationScanLimit: 260,
    similarUsers: 6,
    nearbyUsers: 6,
    contrastUsers: 4,
    nearbyMinSimilarity: 0.35,
    nearbyMaxSimilarity: 0.7,
    nearbyTargetSimilarity: 0.55,
    boards: 8,
    posts: 10,
    postTasteWeight: 0.82,
    postPopularityWeight: 0.18,
  },
  chatRouting: {
    globalAliases: ["aesthetic-global", "aesthetics-global", "global"],
    fallbackSuffix: "global",
    assignedSuffix: "global",
    minConfidence: 0.36,
    minInteractions: 10,
    minClarityToSwitch: 0.08,
    stickyConfidenceFloor: 0.3,
  },
};
