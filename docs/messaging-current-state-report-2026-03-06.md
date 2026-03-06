# Rora Main Messaging Current-State Report

**Date:** 2026-03-06  
**Scope:** Full frontend + backend codebase check for Main Messaging UI/logic, Look Into cross-verse messaging, and VC foundation readiness.

## Executive Summary

Estimated readiness for real users: **~55% overall**

- Main DM core: **~75%**
- Look Into (cross-verse threading/reply): **~70%**
- Realtime delivery: **~35%**
- Voice call (VC): **~25%**
- Security/policy hardening + test coverage: **~30%**

## What Is Implemented Well

1. Main messaging surface is fully wired in active Main shell:
   - Contacts, threads, DM/group creation
   - Thread open + pagination
   - Optimistic sends
   - Attachments
   - Read-marking
2. Look Into foundation exists end-to-end:
   - Summaries per verse
   - Open full verse DM thread from Main
   - Send cross-verse replies from Main
   - Mark read from Main
   - Deep-link into verse messaging surface
3. Backend routing and service layering are in place under `/rora/main`.
4. Responsive messaging layout exists, including dedicated Look Into rail.

## Current Blockers / Gaps Before User Launch

1. Realtime auth model is not production-ready.
   - Frontend Supabase client is anon-key based with no per-user Supabase auth session/JWT handling.
   - This conflicts with secure RLS-based realtime expectations.
2. Realtime UX fallback logic can misreport status.
   - Idle timeout can trigger “Realtime not enabled” warning even when channel may still recover.
3. VC is scaffold-level only.
   - Token endpoint intentionally returns `provider_not_configured`.
   - No real provider room join/media flow yet.
4. VC webhook endpoint is stubbed.
   - Missing provider signature verification and robust event handling pipeline.
5. Verse thread ID type mismatch risk in call flow.
   - Frontend casts thread IDs with `Number(...)`; verse DM threads are UUID-like.
6. `GET /calls/active` access control gap.
   - Endpoint fetches active call by thread without explicit participant/membership guard at read path.
7. Main attachments parity is incomplete.
   - Main send flow stores attachments in `meta`; DB-level `main_messages.attachments` usage is not consistently populated by model insert path.
8. Cursor pagination correctness risk.
   - `since`/`before` logic uses `created_at` without robust ID tiebreaker; can skip/duplicate at same timestamp.
9. Look Into summary path has N+1 query patterns.
   - High risk of latency growth under larger thread/member counts.
10. Backend client key posture is fragile.
   - Core data client expects `SUPABASE_ANON_KEY`; this is risky for server-side privileged flows unless policy model is very strict and intentional.

## Testing / Validation Status

### Completed checks

1. Frontend build passes.
2. Backend syntax checks pass.
3. Backend `confidence.mjs` suite passes (11/11), but this is structural and not a deep messaging behavior test.

### Quality signals

1. Frontend lint currently fails (includes messaging section unused variable + unrelated existing lint issues).
2. No dedicated automated integration suite was found for:
   - Messaging realtime behavior
   - Look Into read/unread transitions
   - VC lifecycle

## Deep Agent Work Plan (Required)

## 1) Realtime + Auth Hardening

1. Implement authenticated per-user Supabase realtime session strategy.
2. Validate that realtime events only reach authorized members.
3. Remove/rework brittle idle fallback heuristics and add reliable channel health handling.

## 2) Database Verification (from parking lot checklist)

The deep agent should run a full DB truth verification (dashboard/SQL-level), especially:

1. Schema presence + types
   - `dm_members.last_read_at`
   - `dm_messages.attachments` (JSONB)
   - `main_messages.attachments` (JSONB)
2. RLS status for:
   - `main_message_threads`
   - `main_message_participants`
   - `main_messages`
   - `dm_threads`
   - `dm_members`
   - `dm_messages`
3. Policy correctness
   - Membership-scoped reads/writes
   - No broad anon/public message visibility unless explicitly intentional
4. Realtime publication inclusion
   - `public.main_messages`
   - `public.dm_messages`
5. Runtime delivery tests
   - Member gets instant inserts
   - Non-member gets no data leakage
6. Unread correctness
   - `last_read_at` updates correctly
   - Look Into unread counters track true state

Reference checklist file: `docs/parkingLot.md`.

## 3) Look Into Performance + Correctness Refactor

1. Replace N+1 summary/member fetch pattern with batched query or RPC strategy.
2. Add stable cursor semantics using `created_at + id` tie-breaks.
3. Add deterministic pagination behavior for both fresh and incremental fetch modes.

## 4) VC Productionization

1. Integrate real provider token minting + join flow.
2. Implement verified webhook ingestion (signature verification + idempotency + event mapping).
3. Fix verse thread ID handling for UUID-safe call scoping.
4. Enforce membership checks in active-call fetch endpoints.
5. Add frontend in-call experience (state transitions beyond Start/Join button notices).

## 5) Launch Reliability + Security

1. Standardize attachment persistence (`meta` vs dedicated `attachments` column) for Main messages.
2. Add endpoint-level rate limits and anti-abuse controls for send/call endpoints.
3. Add integration tests for:
   - Main DM send/read/unread
   - Look Into send/read/unread
   - Realtime member/non-member behavior
   - VC create/join/leave/end lifecycle
4. Add observability:
   - realtime fallback frequency
   - send failure/error rates
   - unread mismatch alerts

## Notes

1. This report is based on read-only analysis of current codebase implementation and non-destructive validation commands.
2. This local backend is a development backend; production backend may differ in data, policies, and runtime integrations.
3. DB deep verification items are intentionally delegated for the deep agent, per instruction.

