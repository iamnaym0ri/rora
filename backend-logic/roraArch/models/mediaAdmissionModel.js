// media_admissions access for the API (IMPLEMENTATION-CONTRACTS §3.1).
// Service-role only; RLS denies every other role. Reads are tolerant of a schema
// without the table (no admission → no additive owner field); writes are not.
import { supabase } from "../../shared/db.js";
import { isMissingSchemaObject } from "../../shared/schemaCapabilities.js";
import { mediaError } from "../../shared/mediaErrors.js";
import { createHash, randomUUID } from "node:crypto";

const OPEN_STATES = new Set(["checking", "awaiting_review"]);

const COLUMNS = "id, subject_type, subject_id, revision, owner_user_id, state, hold_reason, human_decision, admitted_at, decided_at, released_at, pending_target";

/** The newest admission per subject id, as a Map(subjectId → row). */
export async function latestAdmissions(subjectType, subjectIds, { db = supabase } = {}) {
  const ids = [...new Set((subjectIds || []).map(String).filter(Boolean))];
  const out = new Map();
  if (!ids.length) return out;
  const { data, error } = await db.from("media_admissions").select(COLUMNS)
    .eq("subject_type", subjectType).in("subject_id", ids)
    .order("admitted_at", { ascending: false });
  if (error) {
    if (isMissingSchemaObject(error)) return out;
    throw error;
  }
  for (const row of data || []) {
    if (!out.has(String(row.subject_id))) out.set(String(row.subject_id), row);
  }
  return out;
}

export async function latestAdmission(subjectType, subjectId, options) {
  return (await latestAdmissions(subjectType, [subjectId], options)).get(String(subjectId)) || null;
}

/**
 * Admit media for a slot-replacement surface (profile picture/banner/background,
 * group avatar). The live field is NOT changed: `pending_target` names what the
 * database's release path installs (contract §3.4). The same revision admitted
 * twice is the same admission (unique subject_type, subject_id, revision).
 */
export async function admitSlotMedia({ subjectType, subjectId, ownerUserId, admission, pendingTarget }, { db = supabase } = {}) {
  const first = await insertSlotAdmission({ subjectType, subjectId, ownerUserId, admission, pendingTarget, db });
  if (OPEN_STATES.has(first.state)) return first;
  // The same bytes were admitted to this slot before and that admission is
  // finished (released, refused, superseded, cancelled): picking them again is
  // a new submission. Its revision is salted so it is a new ledger row; the
  // worker and release compare revisions by equality, never recompute them.
  const salted = { ...admission, revision: createHash("sha256").update(`${admission.revision}:${randomUUID()}`).digest("hex") };
  return insertSlotAdmission({ subjectType, subjectId, ownerUserId, admission: salted, pendingTarget, db });
}

async function insertSlotAdmission({ subjectType, subjectId, ownerUserId, admission, pendingTarget, db }) {
  const row = {
    subject_type: subjectType,
    subject_id: String(subjectId),
    revision: admission.revision,
    owner_user_id: Number(ownerUserId),
    state: admission.hold ? "awaiting_review" : "checking",
    required_capabilities: admission.requiredCapabilities,
    objects: admission.objects,
    hold_reason: admission.hold?.reason || null,
    pending_target: pendingTarget,
  };
  const { data, error } = await db.from("media_admissions").insert(row).select(COLUMNS).single();
  if (!error) return data;
  // A subject type this schema does not admit (CHECK) or a refused ledger write
  // (RMS02): fail closed — the slot keeps its live value, nothing is published.
  if (String(error.code) === "23514" || String(error.code) === "RMS02") {
    throw mediaError("media_uploads_paused", { reason: "admission_subject_unsupported", cause: error });
  }
  // The API's role may not write the ledger (grant missing): same, fail closed.
  if (String(error.code) === "42501" || isMissingSchemaObject(error)) {
    throw mediaError("media_uploads_paused", { reason: "admission_write_unavailable", cause: error });
  }
  if (String(error.code) === "23505") {
    const { data: existing, error: readError } = await db.from("media_admissions").select(COLUMNS)
      .eq("subject_type", subjectType).eq("subject_id", String(subjectId)).eq("revision", admission.revision).maybeSingle();
    if (readError) throw readError;
    if (existing) return existing;
  }
  throw error;
}

/** Pending (not yet released or refused) slot admissions owned by a user. */
export async function pendingSlotAdmissions(subjectType, subjectIds, { db = supabase } = {}) {
  const latest = await latestAdmissions(subjectType, subjectIds, { db });
  return new Map([...latest].filter(([, row]) => row.state === "checking" || row.state === "awaiting_review"));
}
