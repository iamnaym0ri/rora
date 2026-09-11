import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  enabled: false,
  model: {
    getRecommendationVerseFleet: vi.fn(async () => []),
    getPredefinedVerseRows: vi.fn(async () => []),
    getUserRecommendationContext: vi.fn(async () => ({
      memberships: [],
      ownedVerses: [],
      likes: [],
      likedVerseIds: [],
      verseRows: [],
      recipeInstances: [],
    })),
    getUserRecommendationEvents: vi.fn(async () => []),
    getRecipeInstancesByVerseIds: vi.fn(async () => []),
    getCandidateMetricRows: vi.fn(async () => ({ memberships: [], likes: [], posts: [] })),
  },
  blocks: {
    getBidirectionalBlockedIds: vi.fn(async () => []),
  },
}));

vi.mock("../verseArch/controlPlane/supportPolicyStore.js", () => ({
  loadSupportPolicy: vi.fn(async () => ({
    recommendation_engine: { platformEnabled: mocks.enabled },
  })),
}));
vi.mock("../roraArch/models/recommendationV2Model.js", () => mocks.model);
vi.mock("../roraArch/models/blockModel.js", () => mocks.blocks);

const { buildRecommendationV2 } = await import("../roraArch/services/recommendationV2Service.js");
const { getSupportPolicyRuntimeEffect } = await import("../verseArch/controlPlane/roraSupportCatalog.js");

describe("support policy runtime truth", () => {
  beforeEach(() => {
    mocks.enabled = false;
    vi.clearAllMocks();
  });

  test("recommendation_engine is the sole declared runtime control and disables Recommendation V2 before scoring", async () => {
    expect(getSupportPolicyRuntimeEffect("recommendation_engine")).toMatchObject({
      runtimeControllable: true,
      runtimeEffect: "runtime_confirmed",
    });
    expect(getSupportPolicyRuntimeEffect("content_delivery")).toMatchObject({
      runtimeControllable: false,
      runtimeEffect: "catalog_policy_only",
    });

    const result = await buildRecommendationV2({ userId: 123 });

    expect(result.recommendations).toEqual([]);
    expect(result.meta).toMatchObject({
      engineAvailable: false,
      shortageReason: "platform_policy_disabled",
    });
    expect(mocks.model.getRecipeInstancesByVerseIds).not.toHaveBeenCalled();
    expect(mocks.model.getCandidateMetricRows).not.toHaveBeenCalled();
  });
});
