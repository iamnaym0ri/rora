# Embed Worker JSON Logging UUID Fix

Date: 2026-03-27

## Fixed

- `embed-worker/rora_embed_worker.py` now normalizes structured log payloads before `json.dumps`.
- `uuid.UUID` values in `record.extra` are converted to strings, which fixes the repeated `TypeError: Object of type UUID is not JSON serializable` failures seen in seed-job logging.
- The same normalization path now also safely handles nested dictionaries, lists, tuples, sets, `datetime`/`date`, bytes, and other non-JSON-native values by converting them into JSON-safe representations.

## Partially Fixed

- This change fixes the formatter-side serialization failure that was preventing structured log emission for seed job messages.
- It does not address the separate `Vision API call failed` 403 responses shown in the provided logs, because those are upstream request/auth issues rather than logger failures.

## Deferred

- No changes were made to individual log call sites because a formatter-level fix covers current seed-job UUID payloads and preserves existing logging call contracts with a smaller diff.

## Audit Mismatch

- None identified for this task.

## File Evidence

- `embed-worker/rora_embed_worker.py`: added log-value normalization in `JsonFormatter` and applied it before JSON encoding.

## Verification

- `python -m py_compile embed-worker/rora_embed_worker.py`
- Inline Python check executed the formatter implementation from `embed-worker/rora_embed_worker.py` against a log record containing nested `uuid.UUID` and `datetime` values and confirmed it emitted valid JSON without raising.
