// Outreach drafts — the operator's client (Track A / A2a, R7).
//
// The capability answer comes from the SERVER (flag on AND this user on the
// server-side operator allowlist). A false or failed answer hides every
// outreach control. It is presentation only: every outreach route re-checks
// on the server, so this can never grant anything.

import { useEffect, useState } from "react";
import axios from "../../axios.jsx";

export async function fetchOutreachCapability() {
  try {
    const response = await axios.get("/verses/outreach-drafts/capability", { timeout: 8_000 });
    return response?.data?.enabled === true;
  } catch {
    return false;
  }
}

export function useOutreachCapability() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let live = true;
    void fetchOutreachCapability().then((value) => { if (live) setEnabled(value); });
    return () => { live = false; };
  }, []);
  return enabled;
}

export async function listOutreachDrafts() {
  const response = await axios.get("/verses/outreach-drafts", { timeout: 12_000 });
  return Array.isArray(response?.data?.drafts) ? response.data.drafts : [];
}

export async function discardOutreachDraft(draftId) {
  const response = await axios.post(`/verses/outreach-drafts/${encodeURIComponent(draftId)}/discard`, {}, { timeout: 12_000 });
  return response?.data?.draft || null;
}

/** The absolute link the operator sends: this site's own origin plus /p/:token. */
export function absolutePreviewUrl(previewPath) {
  if (!previewPath) return "";
  if (typeof window === "undefined") return previewPath;
  return `${window.location.origin}${previewPath}`;
}

export const OUTREACH_RECIPE_OPTIONS = Object.freeze([
  { key: "editorial_journal.reader", label: "Reader", note: "Long-form works by topic" },
  { key: "gallery_showcase.showcase_wall", label: "Showcase", note: "Visual work on a wall" },
  { key: "chat_community.channel_hub", label: "Channel Hub", note: "Organized named channels" },
]);

export const DRAFT_NAME_MAX = 40;
export const DRAFT_DESCRIPTION_MAX = 1000;

export function draftFormReady({ name, recipeKey, description }) {
  return String(name || "").trim().length >= 2
    && OUTREACH_RECIPE_OPTIONS.some((option) => option.key === recipeKey)
    && String(description || "").trim().length >= 20;
}

export function formatDraftDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(date);
}
