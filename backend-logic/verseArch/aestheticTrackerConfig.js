export const TRACKER_CONFIG = {
  version: 2,
  freshnessMs: 1000 * 60 * 20, // 20 min snapshot freshness window
  staleSoftMs: 1000 * 60 * 45, // show stale indicator after this
  historyMaxPoints: 36,
  minReadyInteractions: 18,
  minReadyTasteKeys: 2,
  minReadyConfidence: 0.34,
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
    boards: 10,
    posts: 12,
    postTasteWeight: 0.82,
    postPopularityWeight: 0.18,
  },
  chatRouting: {
    globalAliases: ["aesthetic-global", "aesthetics-global", "global"],
    fallbackSuffix: "global",
    assignedSuffix: "global",
    minConfidence: 0.38,
    // NOTE: this can never bind. Room assignment requires the core layer to be
    // `ready`, and readiness itself demands v2.core.minReadyInteractions (18).
    // A member with 15 interactions is refused a room by readiness before this
    // number is ever consulted, so raising it has an effect and lowering it does
    // not. Kept at 14 as a floor rather than deleted: if readiness is ever
    // loosened, this is the gate that should still hold.
    minInteractions: 14,
    minClarityToSwitch: 0.08,
    stickyConfidenceFloor: 0.3,
    allowLatelyFallback: true,
    latelyMinConfidence: 0.44,
    latelyMinInteractions: 8,
  },
  v2: {
    time: {
      defaultTimeZone: "UTC",
      coreCadenceHours: 48,
      latelyCadenceHours: 24,
      // Release 2.2.18a (owner: "lately ... shows what you're into currently"): the lately window is the last 4 days,
      // with a 12-hour half-life (was 10 days / 30 hours, which followed an evening of something new in 5 of 24
      // simulated members; now 23 of 24, after about 12 interactions, and returns after).
      shortWindowDays: 4,
      shortEventLimit: 240,
      coreTimelineMaxPoints: 32,
      latelyTimelineMaxPoints: 18,
    },
    core: {
      // Release 2.2.18a (owner: "a core should take time to form ... hours of data"): the core reads its long-term
      // state (trackerCoreLongTerm.js), and forms only once that state spans minReadyActiveHours distinct active hours
      // over minReadyActiveDays days and minReadyInteractions interactions (production: 22-41 interactions per active
      // hour). Was 18 interactions, reached inside the first hour.
      minReadyInteractions: 150,
      minReadyActiveHours: 8,
      minReadyActiveDays: 3,
      longTerm: {
        // The long-term sum halves every halfLifeDays: weeks of history stand behind the core.
        halfLifeDays: 21,
      },
      minReadyTasteKeys: 2,
      minReadyConfidence: 0.34,
      stableDelta: 0.07,
      changingDelta: 0.17,
      driftHintMin: 0.14,
      // Release 2.2.18 (owner item 2, "core logic too sensitive to change"): the core's hysteresis
      // (aestheticTrackerEngine.js resolveCoreHysteresis). A ready core is kept while it is still in the taste vector,
      // unless a challenger leads it by at least driftFlipGuardClarity (a share of the vector), at a confidence of at
      // least driftFlipGuardConfidence, on flipConfirmRecomputes consecutive recomputes spanning at least
      // flipConfirmMinHours. Before 2.2.18 these two guards were declared and never read.
      driftFlipGuardClarity: 0.07,
      driftFlipGuardConfidence: 0.35,
      flipConfirmRecomputes: 3,
      flipConfirmMinHours: 72,
      // 2.2.18a: "drifting toward X" (the core's evolving status and its inbox item) is shown only once the lately layer
      // has pulled toward the same other aesthetic for driftConfirmHours; one evening of something else is not drift.
      driftConfirmHours: 24,
      // A ready core stays ready until its confidence falls under this (it becomes ready at minReadyConfidence), so a
      // confidence hovering at the gate no longer flips the core between ready and forming on every recompute.
      stayReadyConfidence: 0.25,
    },
    lately: {
      minReadyInteractions: 5,
      minReadyTasteKeys: 1,
      minReadyConfidence: 0.2,
      stableDelta: 0.14,
      changingDelta: 0.34,
      recencyHalfLifeHours: 12,
      minimumSignalWeight: 0.025,
      dailyMinEvents: 1,
    },
    relationship: {
      alignedMinSimilarity: 0.62,
      driftingMinSimilarity: 0.4,
      divergingMaxSimilarity: 0.28,
    },
    widget: {
      prioritizeCoreMilestones: true,
      coreMilestoneTtlMs: 1000 * 60 * 60 * 18,
    },
    details: {
      representativeImages: 3,
      insightCards: 5,
      latelyRecentPosts: 4,
      corePeopleLimit: 3,
      latelyPeopleLimit: 3,
      coreBoardsLimit: 6,
      latelyBoardsLimit: 6,
      corePostsLimit: 8,
      latelyPostsLimit: 8,
      creatorsLimit: 6,
    },
    // Release 2.2.17 (owner item 12): how the embedding path sharpens its similarities (trackerEmbeddingTaste.js).
    embedding: {
      temperature: 0.9,
      topK: 12,
    },
    events: {
      view: 0.08,
      open: 0.12,
      explore_pick: 0.18,
      like: 0.26,
      save: 0.3,
      comment: 0.22,
      search_submit: 0.16,
      dwell: 0.1,
      hide: -0.22,
      default: 0.09,
    },
  },
};
