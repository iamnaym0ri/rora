"""Where provider answers and in-flight video operations live (contract §3.8).

`media_screening_results` is keyed by
(sha256, capability, provider, model, rendition_version, owner_user_id).

* A Video Intelligence operation name is written here the moment Google returns
  it, BEFORE anything polls it. A restarted worker reads it back and resumes
  polling; it never submits a second billable operation for the same bytes.
* A row is reserved before submitting, so two workers holding the same bytes do
  not both submit: the second finds the reservation and waits.
* Raw signals are stored only for complete answers. Failed rows carry the error
  and the submission count, never partial signals.
* Reuse is only for the same owner (no cross-user existence or timing oracle),
  only for `completed` rows, and only for 30 days. The decision is always
  recomputed under the current mapping, so a threshold change needs no purge.

Three implementations share one interface:

  PgScreeningStore         the table, once its migration is applied
  JobResultScreeningStore  fallback while the table is absent: the same rows
                           inside the claimed job's `result.screening`
  InMemoryScreeningStore   tests (and a "restart" is a new adapter on the same store)
"""

from __future__ import annotations

import json
import threading
import time
from datetime import datetime
from typing import Any, Callable, Dict, NamedTuple, Optional, Tuple

REUSE_TTL_SECONDS = 30 * 24 * 3600


class ScreeningKey(NamedTuple):
    sha256: str
    capability: str
    provider: str
    model: str
    rendition_version: str
    owner_user_id: int

    def token(self) -> str:
        return "|".join(str(part) for part in self)


def _epoch(value: Any) -> Optional[float]:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, datetime):
        return value.timestamp()
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


def _row(status, operation_name=None, signals=None, coverage=None, submitted_at=None,
         completed_at=None, error=None) -> Dict[str, Any]:
    return {"status": status, "operationName": operation_name, "signals": signals, "coverage": coverage,
            "submittedAt": _epoch(submitted_at), "completedAt": _epoch(completed_at), "error": error or {}}


def reusable(row: Optional[Dict[str, Any]], now: Optional[float] = None) -> bool:
    if not row or row.get("status") != "completed" or row.get("signals") is None:
        return False
    completed = row.get("completedAt")
    return completed is None or (now or time.time()) - completed <= REUSE_TTL_SECONDS


class ScreeningStore:
    """Interface. Every method is safe to call from several threads."""

    def get(self, key: ScreeningKey) -> Optional[Dict[str, Any]]:
        raise NotImplementedError

    def reserve(self, key: ScreeningKey, now: float) -> Tuple[Dict[str, Any], bool]:
        """Insert a pending reservation; (row, True) when this caller owns it."""
        raise NotImplementedError

    def set_operation(self, key: ScreeningKey, operation_name: str, submissions: int, now: float) -> None:
        raise NotImplementedError

    def complete(self, key: ScreeningKey, signals: Any, coverage: Any, now: float) -> None:
        raise NotImplementedError

    def fail(self, key: ScreeningKey, error: Dict[str, Any], now: float) -> None:
        raise NotImplementedError

    def requeue(self, key: ScreeningKey, error: Dict[str, Any], now: float) -> None:
        """Back to a pending reservation with no operation, keeping the count."""
        raise NotImplementedError


class InMemoryScreeningStore(ScreeningStore):
    def __init__(self):
        self.rows: Dict[ScreeningKey, Dict[str, Any]] = {}
        self.writes = []
        self._lock = threading.Lock()

    def get(self, key):
        with self._lock:
            row = self.rows.get(key)
            return json.loads(json.dumps(row)) if row else None

    def reserve(self, key, now):
        with self._lock:
            row = self.rows.get(key)
            if row and not (row["status"] == "failed" or (row["status"] == "completed" and not reusable(row, now))):
                return json.loads(json.dumps(row)), False
            submissions = (row or {}).get("error", {}).get("submissions", 0) if row and row["status"] == "failed" else 0
            self.rows[key] = _row("pending", submitted_at=now, error={"submissions": submissions})
            self.writes.append(("reserve", key))
            return json.loads(json.dumps(self.rows[key])), True

    def set_operation(self, key, operation_name, submissions, now):
        with self._lock:
            row = self.rows.setdefault(key, _row("pending", submitted_at=now))
            row.update(operationName=operation_name, submittedAt=now,
                       error={**row.get("error", {}), "submissions": submissions})
            self.writes.append(("set_operation", key))

    def complete(self, key, signals, coverage, now):
        with self._lock:
            row = self.rows.get(key) or _row("pending", submitted_at=now)
            row.update(status="completed", signals=signals, coverage=coverage, completedAt=now,
                       error={"submissions": row.get("error", {}).get("submissions", 0)})
            self.rows[key] = row
            self.writes.append(("complete", key))

    def fail(self, key, error, now):
        with self._lock:
            row = self.rows.get(key) or _row("pending", submitted_at=now)
            row.update(status="failed", signals=None, completedAt=now,
                       error={**error, "submissions": row.get("error", {}).get("submissions", 0)})
            self.rows[key] = row
            self.writes.append(("fail", key))

    def requeue(self, key, error, now):
        with self._lock:
            row = self.rows.get(key) or _row("pending", submitted_at=now)
            row.update(status="pending", operationName=None, signals=None, submittedAt=now,
                       error={**error, "submissions": row.get("error", {}).get("submissions", 0)})
            self.rows[key] = row
            self.writes.append(("requeue", key))


_COLUMNS = "status, operation_name, signals, coverage, submitted_at, completed_at, error"
_KEY_WHERE = ("sha256=%s AND capability=%s AND provider=%s AND model=%s "
              "AND rendition_version=%s AND owner_user_id=%s")


class PgScreeningStore(ScreeningStore):
    """`public.media_screening_results` through the worker's own connections."""

    def __init__(self, connect: Callable):
        self._connect = connect

    def _execute(self, sql, args, fetch=True):
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(sql, args)
            return cur.fetchone() if fetch and cur.description else None

    def get(self, key):
        row = self._execute(f"SELECT {_COLUMNS} FROM public.media_screening_results WHERE {_KEY_WHERE}", tuple(key))
        return _row(*row) if row else None

    def reserve(self, key, now):
        row = self._execute(f"""
            INSERT INTO public.media_screening_results
              (sha256, capability, provider, model, rendition_version, owner_user_id,
               status, operation_name, signals, coverage, submitted_at, completed_at, error)
            VALUES (%s,%s,%s,%s,%s,%s,'pending',NULL,NULL,NULL,now(),NULL,'{{"submissions":0}}'::jsonb)
            ON CONFLICT (sha256, capability, provider, model, rendition_version, owner_user_id) DO UPDATE
               SET status='pending', operation_name=NULL, signals=NULL, coverage=NULL,
                   submitted_at=now(), completed_at=NULL,
                   error=jsonb_build_object('submissions',
                         CASE WHEN media_screening_results.status='failed'
                              THEN coalesce((media_screening_results.error->>'submissions')::int, 0) ELSE 0 END)
             WHERE media_screening_results.status='failed'
                OR (media_screening_results.status='completed'
                    AND media_screening_results.completed_at < now() - interval '30 days')
            RETURNING {_COLUMNS}""", tuple(key))
        if row:
            return _row(*row), True
        return self.get(key), False

    def set_operation(self, key, operation_name, submissions, now):
        self._execute(f"""
            UPDATE public.media_screening_results
               SET operation_name=%s, submitted_at=now(),
                   error=coalesce(error,'{{}}'::jsonb) || jsonb_build_object('submissions', %s::int)
             WHERE {_KEY_WHERE} AND status='pending'""", (operation_name, submissions) + tuple(key), fetch=False)

    def complete(self, key, signals, coverage, now):
        self._execute("""
            INSERT INTO public.media_screening_results
              (sha256, capability, provider, model, rendition_version, owner_user_id,
               status, operation_name, signals, coverage, submitted_at, completed_at, error)
            VALUES (%s,%s,%s,%s,%s,%s,'completed',NULL,%s::jsonb,%s::jsonb,now(),now(),'{}'::jsonb)
            ON CONFLICT (sha256, capability, provider, model, rendition_version, owner_user_id) DO UPDATE
               SET status='completed', signals=EXCLUDED.signals, coverage=EXCLUDED.coverage,
                   completed_at=now(),
                   error=jsonb_build_object('submissions',
                         coalesce((media_screening_results.error->>'submissions')::int, 0))""",
                      tuple(key) + (json.dumps(signals), json.dumps(coverage)), fetch=False)

    def fail(self, key, error, now):
        self._execute(f"""
            UPDATE public.media_screening_results
               SET status='failed', signals=NULL, completed_at=now(),
                   error=%s::jsonb || jsonb_build_object('submissions',
                         coalesce((error->>'submissions')::int, 0))
             WHERE {_KEY_WHERE}""", (json.dumps(error),) + tuple(key), fetch=False)

    def requeue(self, key, error, now):
        self._execute(f"""
            UPDATE public.media_screening_results
               SET status='pending', operation_name=NULL, signals=NULL, submitted_at=now(), completed_at=NULL,
                   error=%s::jsonb || jsonb_build_object('submissions',
                         coalesce((error->>'submissions')::int, 0))
             WHERE {_KEY_WHERE}""", (json.dumps(error),) + tuple(key), fetch=False)


class JobResultScreeningStore(ScreeningStore):
    """Fallback before the table exists: rows live in `moderation_media_jobs.result.screening`.

    Per job, so there is no reuse across subjects, but an operation name still
    survives a restart and a retry of the same job never resubmits.
    """

    def __init__(self, connect: Callable, job_id: int):
        self._connect = connect
        self._job_id = int(job_id)
        self._lock = threading.Lock()

    def _read(self) -> Dict[str, Any]:
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute("SELECT result->'screening' FROM public.moderation_media_jobs WHERE id=%s", (self._job_id,))
            row = cur.fetchone()
        return (row[0] if row and isinstance(row[0], dict) else {}) or {}

    def _write(self, key: ScreeningKey, row: Dict[str, Any]) -> None:
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute("""
                UPDATE public.moderation_media_jobs
                   SET result = jsonb_set(coalesce(result, '{}'::jsonb), '{screening}',
                                coalesce(result->'screening', '{}'::jsonb) || jsonb_build_object(%s::text, %s::jsonb), true),
                       updated_at = now()
                 WHERE id=%s""", (key.token(), json.dumps(row), self._job_id))

    def get(self, key):
        return self._read().get(key.token())

    def reserve(self, key, now):
        with self._lock:
            row = self.get(key)
            if row and not (row.get("status") == "failed" or (row.get("status") == "completed" and not reusable(row, now))):
                return row, False
            submissions = (row or {}).get("error", {}).get("submissions", 0) if row and row.get("status") == "failed" else 0
            fresh = _row("pending", submitted_at=now, error={"submissions": submissions})
            self._write(key, fresh)
            return fresh, True

    def _update(self, key, now, **changes):
        with self._lock:
            row = self.get(key) or _row("pending", submitted_at=now)
            row.update(changes)
            self._write(key, row)

    def set_operation(self, key, operation_name, submissions, now):
        row = self.get(key) or {}
        self._update(key, now, operationName=operation_name, submittedAt=now,
                     error={**(row.get("error") or {}), "submissions": submissions})

    def complete(self, key, signals, coverage, now):
        row = self.get(key) or {}
        self._update(key, now, status="completed", signals=signals, coverage=coverage, completedAt=now,
                     error={"submissions": (row.get("error") or {}).get("submissions", 0)})

    def fail(self, key, error, now):
        row = self.get(key) or {}
        self._update(key, now, status="failed", signals=None, completedAt=now,
                     error={**error, "submissions": (row.get("error") or {}).get("submissions", 0)})

    def requeue(self, key, error, now):
        row = self.get(key) or {}
        self._update(key, now, status="pending", operationName=None, signals=None, submittedAt=now,
                     error={**error, "submissions": (row.get("error") or {}).get("submissions", 0)})
