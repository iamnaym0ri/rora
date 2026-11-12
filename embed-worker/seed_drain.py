"""Pexels seed-image drain for the embed worker (owner decision, 12 Nov 2026).

The `scrapper` service fetches Pexels images into verse_seed_assets every night and wakes the worker
(POST /process). From 9 Sep 2026 the worker refused those jobs (legal release L-01, "source_permission_review_required")
and on 6 Oct the claiming loop was removed, so 1,341 approved images waited in `queued` and the aesthetics feed got no
new post. The owner decided on 12 Nov 2026 to restore the processing (embeddings and aesthetic matching for vector
matching), WITHOUT safety screening, because the images come from a licensed source; and to release the whole backlog.

This module holds the parts that need no database, model or network, so the CI proof can run them with the
standard library only:

  * should_process(moderation_status): only an APPROVED image is processed. An image an earlier scanner or a person
    put into review or blocked is never released by skipping the screening.
  * failure_action(attempt_count, max_retries): requeue with a bounded delay, or give up after the last attempt.
  * SeedDrainer: one background thread that, when woken (worker startup, every /process call), claims and runs seed
    jobs until none is due, then sleeps until the next wake. It never touches user media.
"""

import logging
import threading
import time
from typing import Any, Callable, Dict, List, Optional, Tuple

logger = logging.getLogger("embed_worker.seed_drain")

PROCESSABLE = ("approved",)


def should_process(moderation_status: Optional[str]) -> bool:
    return str(moderation_status or "").strip().lower() in PROCESSABLE


def failure_action(attempt_count: int, max_retries: int) -> Tuple[str, Optional[int]]:
    attempt = max(1, int(attempt_count or 1))
    if attempt >= max(1, int(max_retries or 1)):
        return "error", None
    return "requeue", max(15, min(300, 30 * attempt))


class SeedDrainer:
    """claim_fn(limit) -> rows; run_fn(row) -> str outcome; fail_fn(row, error) records a failed attempt."""

    def __init__(self, claim_fn: Callable[[int], List[Any]], run_fn: Callable[[Any], str],
                 fail_fn: Callable[[Any, BaseException], None], *, batch: int = 8,
                 before_drain: Optional[Callable[[], None]] = None, clock: Callable[[], float] = time.monotonic):
        self._claim = claim_fn
        self._run = run_fn
        self._fail = fail_fn
        self._batch = max(1, int(batch))
        self._before = before_drain
        self._clock = clock
        self._event = threading.Event()
        self._lock = threading.Lock()
        self._thread: Optional[threading.Thread] = None
        self._stopping = False
        self.stats: Dict[str, Any] = {"runs": 0, "claimed": 0, "done": 0, "skipped": 0, "failed": 0,
                                      "last_wake": None, "last_drain_seconds": None}

    def drain(self, max_seconds: Optional[float] = None) -> Dict[str, int]:
        """Claim and run batches until none is due (or the time budget ends). Returns this drain's counts."""
        started = self._clock()
        counts = {"claimed": 0, "done": 0, "skipped": 0, "failed": 0}
        if self._before:
            try:
                self._before()
            except Exception:  # the reaper is best effort
                logger.warning("Seed drain pre-step failed", exc_info=True)
        while not self._stopping:
            if max_seconds is not None and (self._clock() - started) >= max_seconds:
                break
            rows = self._claim(self._batch) or []
            if not rows:
                break
            counts["claimed"] += len(rows)
            for row in rows:
                try:
                    outcome = self._run(row)
                    counts["skipped" if outcome == "skipped" else "done"] += 1
                except Exception as error:  # one image never stops the drain
                    counts["failed"] += 1
                    try:
                        self._fail(row, error)
                    except Exception:
                        logger.error("Seed failure could not be recorded", exc_info=True)
        with self._lock:
            self.stats["runs"] += 1
            for key in ("claimed", "done", "skipped", "failed"):
                self.stats[key] += counts[key]
            self.stats["last_drain_seconds"] = round(self._clock() - started, 1)
        if counts["claimed"]:
            logger.info("Seed drain finished", extra={"extra": dict(counts)})
        return counts

    def _loop(self) -> None:
        while not self._stopping:
            self._event.wait()
            self._event.clear()
            if self._stopping:
                break
            try:
                self.drain()
            except Exception:
                logger.error("Seed drain failed; it runs again on the next wake", exc_info=True)

    def wake(self, reason: Optional[str] = None) -> None:
        with self._lock:
            self.stats["last_wake"] = reason
            if self._thread is None or not self._thread.is_alive():
                self._thread = threading.Thread(target=self._loop, name="seed-drain", daemon=True)
                self._thread.start()
        self._event.set()

    def stop(self) -> None:
        self._stopping = True
        self._event.set()
