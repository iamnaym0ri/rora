// RORA CONTROL PLANE — Phase 2. The barrel.
//
// One import surface for the whole control-plane core, so a consumer — a route,
// a contract test, Phase 3's observer — does not need to know which of eleven
// modules owns which concept.
//
//     scope.js                what an operation may affect
//     actor.js                who is asking
//     risk.js                 how careful to be
//     availability.js         whether it can be done, and if not why
//     systemRegistry.js       what exists, and what it rests on
//     capabilityRegistry.js   what classes of authority exist
//     authority.js            actor × capability × scope → decision
//     operationRegistry.js    what commands exist
//     runState.js             what a run got to, and what it may have done
//     evidence.js             the join key across five evidence stores
//     operationEngine.js      the lifecycle that uses all of the above
//
//     observation.js          Phase 3's publish shape and health fold
//     observerContract.js     what the resident observer is allowed to be
//     intelligence.js         provider-independent tiers; no execution path
//     recommendation.js       a suggestion, and nothing more
//
//     automationContract.js   Phase 5: what automation IS, and what it may
//                             never become. The closed condition vocabulary and
//                             the eligibility gate live here.

export * from "./scope.js";
export * from "./actor.js";
export * from "./risk.js";
export * from "./availability.js";
export * from "./runState.js";
export * from "./evidence.js";

export {
  AUTHORITY_BOUNDARY,
  CONTROLLABILITY,
  OBSERVATION_MECHANISM,
  SOURCE_STATUS,
  STATE_LOCATION,
  SYSTEM_DOMAIN,
  SYSTEM_KIND,
  UnknownSystemError,
  commonDependencies,
  dependenciesOf,
  dependencyClosure,
  dependentClosure,
  dependentsOf,
  findCycles,
  getSystem,
  hasSystem,
  listObservationSources,
  listSystems,
  projectSystem,
  systemIds,
} from "./systemRegistry.js";

export {
  GRANT_SOURCE,
  READ_SENSITIVITY,
  UnknownCapabilityError,
  capabilitiesForSystem,
  getCapability,
  hasCapability,
  listCapabilities,
  projectCapability,
  requiresUnimplementedGrant,
} from "./capabilityRegistry.js";

export {
  capabilitiesFor,
  grantedScopesFor,
  resolveCapability,
  verseBoundaryComparison,
  verseMoatRegression,
} from "./authority.js";

export {
  GENERIC_INVOCATION,
  MIGRATION_STATUS,
  UnknownOperationError,
  getOperation,
  hasOperation,
  listOperations,
  migrationBacklog,
  operationsForSystem,
  projectOperation,
  riskCompatibilityTriples,
} from "./operationRegistry.js";

export {
  ControlPlaneError,
  discoverOperations,
  executeOperation,
  operationAvailability,
  previewOperation,
} from "./operationEngine.js";

export {
  COLLECTION_MECHANISM,
  CONFIDENCE,
  HEALTH_STATE,
  HEALTH_TEXT,
  OBSERVATION_KIND,
  ObservationError,
  correlateUnhealthy,
  deriveHealth,
  health,
  makeObservation,
} from "./observation.js";

export {
  OBSERVER_FORBIDDEN_VERBS,
  OBSERVER_IDENTITY,
  OBSERVER_VERBS,
  ObserverAuthorityError,
  assertObserverMayInvoke,
  authenticateObserver,
  describeObserverContract,
  isObserver,
  observerReadOnlyProof,
} from "./observerContract.js";

export {
  ANALYSIS_SCHEMA,
  ANALYSIS_SEVERITY,
  DETERMINISTIC_QUESTIONS,
  INTELLIGENCE_TIER,
  IntelligenceError,
  PROVIDER_ENV_VAR,
  TIER_ENV_VAR,
  assertNoExecutableDirective,
  describeIntelligenceContract,
  intelligenceConfiguration,
  parseIntelligenceOutput,
  resolveIntelligenceTier,
  shouldEscalate,
} from "./intelligence.js";

export {
  AUTOMATION_CLASS,
  AUTOMATION_FORBIDDEN,
  AUTOMATION_IDENTITY,
  AUTOMATION_VERBS,
  AutomationContractError,
  CONDITION_KIND,
  CONDITION_KINDS,
  CONDITION_SPEC,
  DECISION,
  POLICY_MODE,
  POLICY_MODE_TEXT,
  authenticateAutomation,
  classifyOperation,
  describeAutomationContract,
  evaluateAutomationEligibility,
} from "./automationContract.js";

export {
  RECOMMENDATION_STATUS,
  RecommendationError,
  assertRecommendationCannotExecute,
  makeRecommendation,
  transitionRecommendation,
} from "./recommendation.js";
