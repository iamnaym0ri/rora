// PROTECTED CONVERSATIONS — the codec's promises, with synthetic keys.
//
// A sealed body opens only for its own row and table; each rollout mode
// writes exactly the columns it promises; markers are never sealed; an opened
// row never carries the envelope; a preview is bound to the recipient and the
// object it is about; the privileged read is the same codec plus an audit line.

import { describe, expect, test, vi } from "vitest";

const audit = vi.hoisted(() => ({ lines: [] }));
vi.mock("../shared/logger.js", () => ({ logger: { info: (o, m) => audit.lines.push({ ...o, m }), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { generateKeyMaterial, resetKeyringCache } from "../shared/protectedData.js";
import {
  activityPreviewFields, envelopePurpose, isContentMarker, messageColumns, mutationArguments, openActivityRow, openMessageRow,
  openMessageRows, openThreadRow, previewOf, protectedConversationsMode, revealForModeration, sealMessage, threadPreviewColumns,
} from "../roraArch/contracts/protectedConversations.js";

const env = { RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: generateKeyMaterial() };
resetKeyringCache();
const id = "0c1d2e3f-0000-4000-8000-00000000abcd";

describe("mode", () => {
  test("defaults to off, accepts the three modes, refuses anything else", () => {
    expect(protectedConversationsMode({})).toBe("off");
    expect(protectedConversationsMode({ RORA_PROTECTED_CONVERSATIONS: "Dual" })).toBe("dual");
    expect(protectedConversationsMode({ RORA_PROTECTED_CONVERSATIONS: "sealed" })).toBe("sealed");
    expect(() => protectedConversationsMode({ RORA_PROTECTED_CONVERSATIONS: "on" })).toThrow(expect.objectContaining({ code: "protected_conversations_mode_invalid" }));
  });
});

describe("columns per mode", () => {
  test("dm_messages: off writes plaintext, dual both, sealed the envelope with a NULL body", () => {
    expect(messageColumns({ table: "dm_messages", id, text: "hello", mode: "off", env })).toEqual({ content: "hello" });
    const dual = messageColumns({ table: "dm_messages", id, text: "hello", mode: "dual", env });
    expect(dual.content).toBe("hello"); expect(envelopePurpose(dual.content_enc)).toBe("dm_message");
    const sealed = messageColumns({ table: "dm_messages", id, text: "hello", mode: "sealed", env });
    expect(sealed.content).toBeNull(); expect(envelopePurpose(sealed.content_enc)).toBe("dm_message");
    expect(sealed.content_enc.includes("hello")).toBe(false);
  });

  test("NOT NULL bodies are emptied, not nulled, in sealed mode", () => {
    expect(messageColumns({ table: "verse_chat_messages", id, text: "hi", mode: "sealed", env }).content).toBe("");
    expect(messageColumns({ table: "main_messages", id: 7, text: "hi", mode: "sealed", env }).body).toBe("");
    expect(envelopePurpose(messageColumns({ table: "main_messages", id: 7, text: "hi", mode: "sealed", env }).body_enc)).toBe("main_message");
  });

  test("markers and empty text stay readable in every mode and carry no envelope", () => {
    expect(isContentMarker(" [attachment] ")).toBe(true);
    for (const mode of ["dual", "sealed"]) {
      expect(messageColumns({ table: "dm_messages", id, text: "[attachment]", mode, env })).toEqual({ content: "[attachment]", content_enc: null });
      expect(messageColumns({ table: "verse_chat_messages", id, text: "", mode, env })).toEqual({ content: "", content_enc: null });
      expect(messageColumns({ table: "dm_messages", id, text: null, mode, env })).toEqual({ content: null, content_enc: null });
    }
    expect(sealMessage({ table: "dm_messages", id, text: "[media]", env })).toBeNull();
  });

  test("the RPC argument pair is named after the field", () => {
    const dm = mutationArguments({ table: "dm_messages", id, text: "edited", mode: "sealed", env });
    expect(Object.keys(dm)).toEqual(["p_content", "p_content_enc"]); expect(dm.p_content).toBe("");
    const main = mutationArguments({ table: "main_messages", id: 3, text: "edited", mode: "dual", env });
    expect(Object.keys(main)).toEqual(["p_body", "p_body_enc"]); expect(main.p_body).toBe("edited");
    expect(mutationArguments({ table: "main_messages", id: 3, text: "edited", mode: "off", env })).toEqual({ p_body: "edited", p_body_enc: null });
  });

  test("a row needs its id before its content can be sealed", () => {
    expect(() => messageColumns({ table: "dm_messages", id: null, text: "x", mode: "sealed", env })).toThrow(expect.objectContaining({ code: "protected_conversations_context_unavailable" }));
    expect(() => messageColumns({ table: "posts", id, text: "x", mode: "sealed", env })).toThrow(expect.objectContaining({ code: "protected_conversations_table_unknown" }));
  });
});

describe("opening", () => {
  test("an opened row carries the body and never the envelope; other rows are returned as read", () => {
    const cols = messageColumns({ table: "dm_messages", id, text: "secret", mode: "sealed", env });
    const opened = openMessageRow({ table: "dm_messages", row: { id, thread_id: "t", ...cols }, env });
    expect(opened).toEqual({ id, thread_id: "t", content: "secret" });
    const legacy = { id, content: "plain" };
    expect(openMessageRow({ table: "dm_messages", row: legacy, env })).toBe(legacy);
    expect(openMessageRow({ table: "dm_messages", row: { id, content: "plain", content_enc: null }, env })).toEqual({ id, content: "plain" });
    expect(openMessageRow({ table: "dm_messages", row: null, env })).toBeNull();
    expect(openMessageRows({ table: "dm_messages", rows: [legacy, { id, ...cols }], env }).map((r) => r.content)).toEqual(["plain", "secret"]);
  });

  test("a body moved to another row or another table does not open", () => {
    const cols = messageColumns({ table: "dm_messages", id, text: "secret", mode: "sealed", env });
    expect(() => openMessageRow({ table: "dm_messages", row: { id: "0c1d2e3f-0000-4000-8000-00000000ffff", ...cols }, env })).toThrow(expect.objectContaining({ code: "protected_data_auth_failed" }));
    expect(() => openMessageRow({ table: "verse_chat_messages", row: { id, ...cols }, env })).toThrow(expect.objectContaining({ code: "protected_data_purpose_mismatch" }));
  });

  test("the preview follows the same rules on dm_threads", () => {
    const cols = threadPreviewColumns({ threadId: id, text: "first words", mode: "sealed", env });
    expect(cols).toEqual({ last_message_text: null, last_message_text_enc: expect.stringMatching(/^v1\.dm_thread_preview\.k1\./) });
    expect(openThreadRow({ row: { id, ...cols, last_message_at: "x" }, env })).toEqual({ id, last_message_text: "first words", last_message_at: "x" });
    expect(previewOf({ text: "a".repeat(300) })).toHaveLength(280);
    expect(previewOf({ text: "hello", hasMedia: true })).toBe("[media]");
    expect(previewOf({ text: "  " })).toBe("[media]");
  });
});

describe("activity previews", () => {
  const binding = { recipientSubAccId: 9, objectType: "dm_thread", objectId: id };
  test("dual keeps both, sealed keeps only the envelope; the reader restores the preview and drops the envelope", () => {
    expect(activityPreviewFields({ ...binding, text: "psst", mode: "off", env })).toEqual({ messagePreview: "psst" });
    const dual = activityPreviewFields({ ...binding, text: "psst", mode: "dual", env });
    expect(dual.messagePreview).toBe("psst"); expect(envelopePurpose(dual.messagePreviewEnc)).toBe("activity_preview");
    const sealed = activityPreviewFields({ ...binding, text: "psst", mode: "sealed", env });
    expect(sealed.messagePreview).toBeNull();
    const row = { id: 1, recipient_sub_acc_id: 9, object_type: "dm_thread", object_id: id, payload: { ...sealed, actor: { name: "A" } } };
    expect(openActivityRow({ row, env }).payload).toEqual({ messagePreview: "psst", actor: { name: "A" } });
    expect(activityPreviewFields({ ...binding, text: "[media]", mode: "sealed", env })).toEqual({ messagePreview: "[media]" });
  });

  test("a preview is bound to its recipient and object", () => {
    const sealed = activityPreviewFields({ ...binding, text: "psst", mode: "sealed", env });
    const other = { id: 1, recipient_sub_acc_id: 10, object_type: "dm_thread", object_id: id, payload: sealed };
    expect(() => openActivityRow({ row: other, env })).toThrow(expect.objectContaining({ code: "protected_data_auth_failed" }));
    const untouched = { id: 1, payload: { messagePreview: "plain" } };
    expect(openActivityRow({ row: untouched, env })).toBe(untouched);
  });
});

describe("privileged read", () => {
  test("opens with the same codec and writes an audit line naming the subject, never the content", () => {
    audit.lines = [];
    const cols = messageColumns({ table: "main_messages", id: 12, text: "reported words", mode: "sealed", env });
    const opened = revealForModeration({ table: "main_messages", row: { id: 12, ...cols }, reason: "moderation_subject", env });
    expect(opened.body).toBe("reported words"); expect("body_enc" in opened).toBe(false);
    expect(audit.lines).toHaveLength(1);
    expect(audit.lines[0]).toMatchObject({ table: "main_messages", subjectId: "12", reason: "moderation_subject" });
    expect(JSON.stringify(audit.lines[0]).includes("reported words")).toBe(false);
    audit.lines = [];
    revealForModeration({ table: "main_messages", row: { id: 13, body: "plain" }, reason: "x", env });
    expect(audit.lines).toHaveLength(0);
  });
});
