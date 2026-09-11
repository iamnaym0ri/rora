/**
 * Legal Policy Contract
 * Canonical document versions and helpers for legal-consent status.
 */

export const LEGAL_TERMS_VERSION = "2026-03-12";
export const LEGAL_PRIVACY_VERSION = "2026-09-05";

function asStringOrNull(value) {
  if (value === null || value === undefined) return null;
  const next = String(value || "").trim();
  return next || null;
}

export function normalizeLegalSection(settings = {}) {
  const incoming = settings?.legal && typeof settings.legal === "object"
    ? settings.legal
    : {};

  return {
    acceptedTermsVersion: asStringOrNull(incoming.acceptedTermsVersion),
    acceptedTermsAt: asStringOrNull(incoming.acceptedTermsAt),
    acceptedPrivacyVersion: asStringOrNull(incoming.acceptedPrivacyVersion),
    acceptedPrivacyAt: asStringOrNull(incoming.acceptedPrivacyAt),
  };
}

export function buildLegalAcceptancePatch(nowIso = null) {
  const acceptedAt = asStringOrNull(nowIso) || new Date().toISOString();
  return {
    legal: {
      acceptedTermsVersion: LEGAL_TERMS_VERSION,
      acceptedTermsAt: acceptedAt,
      acceptedPrivacyVersion: LEGAL_PRIVACY_VERSION,
      acceptedPrivacyAt: acceptedAt,
    },
  };
}

export function buildLegalStatusFromSettings(settings = {}) {
  const legal = normalizeLegalSection(settings);
  const termsCurrent = legal.acceptedTermsVersion === LEGAL_TERMS_VERSION;
  const privacyCurrent = legal.acceptedPrivacyVersion === LEGAL_PRIVACY_VERSION;

  return {
    requiredVersions: {
      terms: LEGAL_TERMS_VERSION,
      privacy: LEGAL_PRIVACY_VERSION,
    },
    acceptedTerms: {
      version: legal.acceptedTermsVersion,
      acceptedAt: legal.acceptedTermsAt,
      isCurrent: termsCurrent,
    },
    acceptedPrivacy: {
      version: legal.acceptedPrivacyVersion,
      acceptedAt: legal.acceptedPrivacyAt,
      isCurrent: privacyCurrent,
    },
    acceptedAll: termsCurrent && privacyCurrent,
  };
}
