// PS-FUNC-API-066 (composer-stage-2026-11-01.1): who may stage a file into a Verse post or native room composer.
// Before multipart bytes are buffered the Verse coordinates come from the route params or query only (the kernel
// runtime context reads those first). The same rule as createAestheticPost: a self-verse instance must name its
// verseType; a predefined Verse defaults to "aesthetics". The account must be active and hold a persona
// (subaccount) in that Verse. Room/channel write policy, blocks and every publication check stay with Send/Create,
// which consume the stage only after their complete authority boundary.
import { supabaseAdmin } from "../../shared/supabaseAdmin.js";
import { buildVerseRuntimeContext, ensureSubaccount } from "../shared/verseRuntimeContext.js";

const fail = (status, code) => Object.assign(new Error(code), { status, code, attachmentBoundary: true });

/** The verseType a composer stage and its Create/Send agree on (the kernel's normalisation). */
export function composerVerseType(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === "aesthetic" ? "aesthetics" : normalized;
}

export async function authorizeVerseComposer(req, { db = supabaseAdmin, subaccountFor = ensureSubaccount } = {}) {
  const ctx = buildVerseRuntimeContext(req);
  const userId = Number(ctx?.userId ?? req.user?.id ?? req.session?.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw fail(401, "unauthenticated");
  if (ctx.verseId != null && !ctx.verseType) throw fail(400, "invalid_attachment_identity");
  const verseType = composerVerseType(ctx.verseType || "aesthetics");
  const { data: hidden, error } = await db.rpc("account_is_hidden", { p_user_id: userId });
  if (error || hidden !== false) throw fail(403, "media_owner_unavailable");
  const sub = await subaccountFor({ ...ctx, userId, verseType });
  if (!sub) throw fail(403, "attachment_target_unavailable");
  return { userId, scope: { verseType } };
}

export async function authorizeMainComposer(req, { db = supabaseAdmin } = {}) {
  const userId = Number(req.session?.user?.id ?? req.user?.id);
  if (!Number.isSafeInteger(userId) || userId <= 0) throw fail(401, "unauthenticated");
  const { data: hidden, error } = await db.rpc("account_is_hidden", { p_user_id: userId });
  if (error || hidden !== false) throw fail(403, "media_owner_unavailable");
  return { userId, scope: {} };
}
