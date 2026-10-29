// PS-SAFE-API-010 (iMac review of bd51af75): a root reveal applies to the
// exact item it was pressed on: the subject, the admission and its revision.
// Navigating to another item, or the item changing revision, shows the blurred
// copy again until root reveals THAT item; the server audits every reveal.
export function revealScopeKey({ subjectType, subjectId, admissionId = null, revision = null } = {}) {
  return JSON.stringify([String(subjectType ?? ""), String(subjectId ?? ""), String(admissionId ?? ""), revision == null ? "" : String(revision)]);
}

export function revealApplies(revealedFor, currentKey) {
  return typeof revealedFor === "string" && revealedFor === currentKey;
}
