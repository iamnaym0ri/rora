// PS-AGE-API-031: Google Play's revoked-app-approval list, client half. Plain JS
// so the backend's tests can prove the digest the intent binds is built from
// the same text on both sides (backend: accountAgeSignalService.js).
//
// Play Console > Age signals > Revoked app approvals downloads a CSV listing
// installIDs (Play keeps each revocation listed for 90 days). Either that CSV
// (a header with an installID column) or a plain list, one id per line.

export const PLAY_INSTALL_ID = /^[A-Za-z0-9._:-]{1,128}$/;
export const MAX_REVOCATIONS_PER_SUBMIT = 5000;

function cells(line) {
  const out = []; let cur = ""; let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

/** { installIds (unique, valid), invalid (count), rows (data rows read), source ("csv" | "list" | null) } */
export function parseRevocationList(text) {
  const lines = String(text ?? "").replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { installIds: [], invalid: 0, rows: 0, source: null };
  const header = cells(lines[0]).map((c) => c.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const column = header.indexOf("installid");
  const source = column >= 0 ? "csv" : "list";
  const values = column >= 0 ? lines.slice(1).map((l) => cells(l)[column] ?? "") : lines.map((l) => l.trim());
  const ids = new Set(); let invalid = 0;
  for (const value of values) { if (PLAY_INSTALL_ID.test(value)) ids.add(value); else invalid += 1; }
  return { installIds: [...ids], invalid, rows: values.length, source };
}

export function installIdsDigestInput(installIds) {
  return [...new Set((installIds || []).filter((id) => typeof id === "string" && PLAY_INSTALL_ID.test(id)))].sort().join("\n");
}

export async function installIdsDigest(installIds) {
  const bytes = new TextEncoder().encode(installIdsDigestInput(installIds));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
