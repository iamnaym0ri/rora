import { commonDependencies, listSystems, projectSystem } from "../controlPlaneArch/systemRegistry.js";
import { correlateUnhealthy, deriveHealth } from "../controlPlaneArch/observation.js";

export function latestObservationPerSource(observations) {
  const latest = new Map();
  for (const entry of observations) {
    const key = `${entry.systemId}\u0000${entry.sourceId}`;
    const previous = latest.get(key);
    if (!previous || new Date(entry.observedAt) > new Date(previous.observedAt)) latest.set(key, entry);
  }
  return [...latest.values()];
}

export function buildHealthSnapshot({ observations = [], now = new Date() } = {}) {
  const latest = latestObservationPerSource(observations);
  const bySystem = new Map();
  for (const entry of latest) {
    if (!bySystem.has(entry.systemId)) bySystem.set(entry.systemId, []);
    bySystem.get(entry.systemId).push(entry);
  }
  const systems = listSystems().map((system) => ({
    system: projectSystem(system),
    health: deriveHealth({ systemId: system.systemId, observations: bySystem.get(system.systemId) || [], now }),
    observations: bySystem.get(system.systemId) || [],
  }));
  const health = systems.map((entry) => entry.health);
  const counts = {};
  for (const entry of health) counts[entry.state] = (counts[entry.state] || 0) + 1;
  return Object.freeze({
    generatedAt: new Date(now).toISOString(),
    systems,
    counts,
    correlation: correlateUnhealthy(health, { commonDependencies }),
  });
}
