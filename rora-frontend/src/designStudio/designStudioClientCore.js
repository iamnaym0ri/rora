function versePath(verseId, suffix) {
  const value = Number(verseId);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new TypeError("A positive Verse id is required");
  }
  return `/verses/${value}/design-studio/${suffix}`;
}

export function createDesignStudioClient(axiosClient) {
  if (!axiosClient) throw new TypeError("An authenticated Axios client is required");
  return Object.freeze({
    async bootstrap(verseId, { signal } = {}) {
      const response = await axiosClient.get(versePath(verseId, "bootstrap"), { signal });
      return response.data;
    },
    async listTargets(verseId, { surfaceKey, cursor = null, limit = 50, signal } = {}) {
      const response = await axiosClient.get(versePath(verseId, "targets"), {
        signal,
        params: {
          surfaceKey,
          limit,
          ...(cursor ? { cursor } : {}),
        },
      });
      return response.data;
    },
    async dryRun(verseId, { binding, expectedRevision, operations, signal } = {}) {
      const response = await axiosClient.post(
        versePath(verseId, "dry-run"),
        { binding, expectedRevision, operations },
        { signal },
      );
      return response.data;
    },
    async apply(
      verseId,
      { binding, expectedRevision, operations, idempotencyKey, signal } = {},
    ) {
      const response = await axiosClient.post(
        versePath(verseId, "apply"),
        { binding, expectedRevision, operations, idempotencyKey },
        { signal },
      );
      return response.data;
    },
  });
}
