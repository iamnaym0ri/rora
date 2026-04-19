-- Migration 052: Backer ads-disabled preference column.
-- Permanent ad-toggle privilege for verified backers: stores whether a backer
-- has chosen to suppress ads. Gating on the privilege itself happens in code
-- against the existing `is_backer` entitlement. The preference persists whether
-- or not ads are live yet; ad surfaces just consult it when rendering.

ALTER TABLE rora
  ADD COLUMN IF NOT EXISTS backer_ads_disabled boolean NOT NULL DEFAULT false;
