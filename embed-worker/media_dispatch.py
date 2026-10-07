"""Prompt, bounded draining of the media queue.

`POST /moderation/dispatch` only wakes this; it answers 202 at once. Two lanes
drain `moderation_media_jobs` in the background:

    image lane   up to RORA_MEDIA_IMAGE_CONCURRENCY (4) scans at a time
    video lane   up to RORA_MEDIA_VIDEO_CONCURRENCY (4) scans at a time

A video pass may keep polling its running operation for up to
RORA_VIDEO_INLINE_POLL_SECONDS (30) before handing it back (safety_providers);
that wait holds its slot, so the video lane is 4 wide: a burst of videos is
submitted at once instead of queuing behind each other's waits.

Each lane claims only as many jobs as it has free slots, through the claim
function the worker supplies — which is atomic and never hands out a second
job for a subject that already has one claimed, so the same subject is never
scanned twice at once. A finished scan frees its slot and wakes the lane, so a
burst drains without waiting for a tick.

A video operation still running answers `retry` with a delay; the lane
schedules its own wake-up for then. There is no idle polling: when nothing is
due the lanes sleep until the next dispatch, so a worker that is allowed to
sleep keeps sleeping (the 60 s recovery sweep stays the safety net, and it
respects `available_at`).
"""

from __future__ import annotations

import logging
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Dict, List, Optional

logger = logging.getLogger("embed_worker.media_dispatch")


def _int_env(name: str, default: int, low: int, high: int) -> int:
    try:
        value = int(str(os.environ.get(name, "")).strip() or default)
    except ValueError:
        value = default
    return max(low, min(high, value))


class Lane:
    def __init__(self, name: str, concurrency: int):
        self.name = name
        self.concurrency = concurrency
        self.inflight = 0
        self.event = threading.Event()
        self.next_due: Optional[float] = None
        self.executor = ThreadPoolExecutor(max_workers=concurrency, thread_name_prefix=f"media-{name}")
        self.thread: Optional[threading.Thread] = None
        self.claimed = 0
        self.finished = 0
        self.errors = 0
        self.max_inflight = 0
        self.claim_failures = 0


class MediaDispatcher:
    """claim_fn(lane_name, limit) -> rows; run_fn(row) -> outcome dict (may carry retryAfterSeconds)."""

    def __init__(self, claim_fn: Callable[[str, int], List[Any]], run_fn: Callable[[Any], Dict[str, Any]], *,
                 image_concurrency: Optional[int] = None, video_concurrency: Optional[int] = None,
                 clock: Callable[[], float] = time.monotonic):
        self._claim = claim_fn
        self._run = run_fn
        self._clock = clock
        self._lock = threading.Lock()
        self._stopping = False
        self._started = False
        self.lanes = {
            "image": Lane("image", image_concurrency or _int_env("RORA_MEDIA_IMAGE_CONCURRENCY", 4, 1, 16)),
            "video": Lane("video", video_concurrency or _int_env("RORA_MEDIA_VIDEO_CONCURRENCY", 4, 1, 8)),
        }
        self.last_wake: Optional[str] = None

    # ── lifecycle ───────────────────────────────────────────────────────────

    def start(self) -> None:
        with self._lock:
            if self._started:
                return
            self._started = True
            self._stopping = False
            for lane in self.lanes.values():
                lane.thread = threading.Thread(target=self._loop, args=(lane,), daemon=True,
                                               name=f"media-dispatch-{lane.name}")
                lane.thread.start()

    def stop(self, timeout: float = 10.0) -> None:
        """Stop claiming; let running scans finish (a 'restart' in proofs)."""
        with self._lock:
            self._stopping = True
        for lane in self.lanes.values():
            lane.event.set()
        for lane in self.lanes.values():
            if lane.thread:
                lane.thread.join(timeout)
            lane.executor.shutdown(wait=True)

    def wake(self, reason: Optional[str] = None, lane: Optional[str] = None) -> None:
        self.start()
        self.last_wake = reason
        for name, current in self.lanes.items():
            if lane is None or lane == name:
                current.event.set()

    def schedule(self, lane_name: str, delay_seconds: float) -> None:
        lane = self.lanes.get(lane_name)
        if lane is None:
            return
        due = self._clock() + max(0.0, float(delay_seconds))
        with self._lock:
            if lane.next_due is None or due < lane.next_due:
                lane.next_due = due
        lane.event.set()

    def idle(self) -> bool:
        with self._lock:
            return all(lane.inflight == 0 for lane in self.lanes.values())

    def stats(self) -> Dict[str, Any]:
        with self._lock:
            return {name: {"concurrency": lane.concurrency, "inflight": lane.inflight, "claimed": lane.claimed,
                           "finished": lane.finished, "errors": lane.errors, "maxInflight": lane.max_inflight,
                           "nextDueIn": None if lane.next_due is None else round(lane.next_due - self._clock(), 3)}
                    for name, lane in self.lanes.items()}

    # ── the lane loop ───────────────────────────────────────────────────────

    def _loop(self, lane: Lane) -> None:
        while True:
            with self._lock:
                if self._stopping:
                    return
                timeout = None if lane.next_due is None else max(0.0, lane.next_due - self._clock())
            lane.event.wait(timeout)
            lane.event.clear()
            with self._lock:
                if self._stopping:
                    return
                if lane.next_due is not None and self._clock() >= lane.next_due:
                    lane.next_due = None
            self._drain(lane)

    def _drain(self, lane: Lane) -> None:
        while True:
            with self._lock:
                if self._stopping:
                    return
                free = lane.concurrency - lane.inflight
            if free <= 0:
                return  # a finishing scan sets the event
            try:
                rows = self._claim(lane.name, free) or []
                lane.claim_failures = 0
            except Exception as exc:  # noqa: BLE001 - a claim outage must not kill the lane
                lane.claim_failures += 1
                logger.error("Media claim failed", extra={"extra": {"lane": lane.name, "error_type": type(exc).__name__,
                                                                    "consecutive": lane.claim_failures}})
                # Back off, then stop: the next dispatch or sweep wakes the lane
                # again, so a database outage does not become a tight loop.
                if lane.claim_failures <= 6:
                    self.schedule(lane.name, min(60.0, 5.0 * 2 ** (lane.claim_failures - 1)))
                return
            if not rows:
                return
            with self._lock:
                lane.inflight += len(rows)
                lane.claimed += len(rows)
                lane.max_inflight = max(lane.max_inflight, lane.inflight)
            for row in rows:
                lane.executor.submit(self._execute, lane, row)

    def _execute(self, lane: Lane, row: Any) -> None:
        try:
            outcome = self._run(row) or {}
            delay = outcome.get("retryAfterSeconds")
            if delay is not None:
                self.schedule(lane.name, float(delay))
        except Exception as exc:  # noqa: BLE001
            with self._lock:
                lane.errors += 1
            logger.error("Media scan crashed", extra={"extra": {"lane": lane.name, "error_type": type(exc).__name__}})
        finally:
            with self._lock:
                lane.inflight -= 1
                lane.finished += 1
            lane.event.set()
