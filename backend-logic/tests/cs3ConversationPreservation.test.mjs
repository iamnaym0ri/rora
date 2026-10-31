// CS-3 (PS-SAFE-API-908): the API half of the conversation preservation (migration PLATFORM_SWEEP 18, proved on
// Postgres in cs3ConversationPreservation.pgproof.mjs): a Verse DM upload names its thread in the match evidence,
// the essential known-content recovery job also retries failed preservations, and the owner's opener reads the
// export. Fixtures only.
import { describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-key";
const h = vi.hoisted(() => ({ order: [], recoverFails: false, retryFails: false }));
vi.mock("../mediaArch/knownContent/matchHandling.js", async (importOriginal) => ({
  ...(await importOriginal()),
  recoverKnownContentMatches: async () => { h.order.push("recover"); if (h.recoverFails) throw Object.assign(new Error("recover"), { code: "recover_failed" }); },
}));
vi.mock("../moderationArch/childSafety/conversationPreservation.js", async (importOriginal) => ({
  ...(await importOriginal()),
  retryConversationPreservations: async (...args) => { h.order.push("retry"); if (h.retryFails) throw Object.assign(new Error("retry"), { code: "retry_failed" }); return { applied: true }; },
}));

const { describeSurface } = await import("../mediaArch/knownContent/matchHandling.js");
const { essentialJobs } = await import("../roraArch/services/accountLifecycleScheduler.js");
const real = await vi.importActual("../moderationArch/childSafety/conversationPreservation.js");
const { openPreservedConversation, openPreservedMessage } = await import("../moderationArch/childSafety/preservedConversationText.js");
const quiet = { warn() {}, error: vi.fn(), info() {} };

describe("the match evidence names the conversation", () => {
  test("a Main thread id, a Verse DM thread id (send and staged Look Into folders); nothing for other surfaces", () => {
    const uuid = "0f9a8b7c-1234-4abc-9def-0123456789ab";
    expect(describeSurface({ folder: "main/messages/42/7/staged-v1/x" }).conversationId).toBe("42");
    expect(describeSurface({ folder: `verse/aesthetics/dm/${uuid}` }).conversationId).toBe(uuid);
    expect(describeSurface({ folder: `verse-dm/aesthetics/predefined/${uuid.toUpperCase()}/90/7/staged-v1/x` }).conversationId).toBe(uuid);
    expect(describeSurface({ folder: `verse/aesthetics/chat/${uuid}` }).conversationId).toBeNull();
    expect(describeSurface({ folder: "verse/12/posts/7" }).conversationId).toBeNull();
    expect(describeSurface({ folder: "users/7/pfp" }).conversationId).toBeNull();
  });
});

describe("the retry runs in the essential known-content recovery job", () => {
  const job = () => essentialJobs().find((j) => j.name === "known_content_recovery");
  test("both always run; the first failure is the job's answer; no counts out", async () => {
    h.order = []; h.recoverFails = false; h.retryFails = false;
    expect(await job().run()).toEqual({});
    expect(h.order).toEqual(["recover", "retry"]);
    h.order = []; h.recoverFails = true; h.retryFails = true;
    await expect(job().run()).rejects.toMatchObject({ code: "recover_failed" });
    expect(h.order).toEqual(["recover", "retry"]);
    h.order = []; h.recoverFails = false;
    await expect(job().run()).rejects.toMatchObject({ code: "retry_failed" });
  });

  test("the retry: before migration 18 a no-op; a stuck preservation fails the job (counts only in the log); an unavailable database is a failure", async () => {
    const rpc = (answer) => ({ rpc: async (name, args) => { expect(name).toBe("retry_child_safety_conversation_preservations_v1"); expect(args).toEqual({ p_limit: 20 }); return answer; } });
    expect(await real.retryConversationPreservations({ db: rpc({ data: null, error: { code: "PGRST202" } }), log: quiet })).toEqual({ applied: false });
    expect(await real.retryConversationPreservations({ db: rpc({ data: [{ retried: 1, resolved: 1, open_failures: 0, stuck: 0 }], error: null }), log: quiet })).toEqual({ applied: true });
    await expect(real.retryConversationPreservations({ db: rpc({ data: [{ retried: 1, resolved: 0, open_failures: 1, stuck: 1 }], error: null }), log: quiet }))
      .rejects.toMatchObject({ code: "child_safety_preservation_stuck" });
    expect(quiet.error).toHaveBeenCalledWith({ context: "childSafety.conversationPreservation", stuck: 1 }, expect.any(String));
    await expect(real.retryConversationPreservations({ db: rpc({ data: null, error: { code: "08006" } }), log: quiet }))
      .rejects.toMatchObject({ code: "child_safety_preservation_retry_unavailable" });
  });
});

describe("the owner's opener", () => {
  const row = (over = {}) => ({ preservation_id: "p1", trigger_kind: "child_safety_report", conversation_kind: "main", conversation_id: "1",
    message_table: "main_messages", message_id: "5", sender_user_id: 28, sent_at: "2026-10-20T12:00:00Z", body: "plain text", body_enc: null,
    envelope_context: "main_messages:5:body", attachment_count: 0, is_anchor: true, ...over });
  test("a stored (unsealed) body, an attachment marker, an empty body", () => {
    expect(openPreservedMessage(row())).toMatchObject({ text: "plain text", textSource: "stored", isAnchor: true });
    expect(openPreservedMessage(row({ body: "[attachment]", attachment_count: 1 }))).toMatchObject({ textSource: "marker", attachmentCount: 1 });
    expect(openPreservedMessage(row({ body: "" }))).toMatchObject({ text: "", textSource: "none" });
  });
  test("refuses an envelope bound to another row, an unknown table, and rows of two preservations", () => {
    expect(() => openPreservedMessage(row({ envelope_context: "main_messages:6:body" }))).toThrow(/envelope context mismatch/);
    expect(() => openPreservedMessage(row({ message_table: "rora_posts" }))).toThrow(/not a preserved message row/);
    expect(() => openPreservedConversation([row(), row({ preservation_id: "p2", message_id: "6", envelope_context: "main_messages:6:body" })])).toThrow(/more than one preservation/);
    expect(openPreservedConversation([])).toEqual({ conversation: null, messages: [] });
  });
});
