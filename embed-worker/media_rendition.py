"""Bounded screening renditions for Vision, and honest frame accounting.

Vision is sent a rendition, not the upload: EXIF orientation applied, flattened
to RGB, at most 2048 px on the long edge (1024 px for animation frames), JPEG.
A rendition is bound to the original's sha256 by the caller; RENDITION_VERSION
names the recipe so a stored answer is only reused for the same recipe.

THE REQUEST BUDGET IS THE WHOLE REQUEST
───────────────────────────────────────
Vision's JSON request limit applies to the request, not to each image. The
budget here (8 MiB by default) is measured on the serialized JSON body —
base64, field names and all — and batches of up to 16 images are packed under
it. A single rendition that cannot fit is shrunk until it does; nothing is cut.

ANIMATION
─────────
`framesTotal` comes from the decoder (`n_frames`), never from how many samples
were taken. Every frame up to the declared limit is screened; above the limit
the object is held for a person (`coverage_incomplete`). A first-frame read is
never called complete. Identical frames are screened once and the answer is
applied to each of them — still every frame, fewer billable units.

Decoding failures raise DecodeError; the caller turns that into review.
"""

from __future__ import annotations

import base64
import hashlib
import io
import json
import os
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Tuple


def _int_env(name: str, default: int, low: int, high: int) -> int:
    try:
        value = int(str(os.environ.get(name, "")).strip() or default)
    except ValueError:
        value = default
    return max(low, min(high, value))


RENDITION_VERSION = "r1-jpeg-2048-anim1024-q85"
MAX_LONG_EDGE = 2048
ANIMATION_LONG_EDGE = 1024
JPEG_QUALITY = 85
MAX_BATCH_IMAGES = 16
#: Vision documents 10 MB per JSON request; 8 MiB leaves headroom.
REQUEST_BUDGET_BYTES = _int_env("RORA_VISION_REQUEST_BUDGET_BYTES", 8 * 1024 * 1024, 64 * 1024, 8 * 1024 * 1024)
ANIMATED_FRAME_LIMIT = _int_env("RORA_ANIMATED_FRAME_LIMIT", 64, 1, 256)
#: Decompression-bomb guard: a canvas above this is not decoded at all.
MAX_PIXELS = _int_env("RORA_RENDITION_MAX_PIXELS", 64_000_000, 1_000_000, 200_000_000)
FEATURE = {"type": "SAFE_SEARCH_DETECTION", "model": "builtin/stable"}


class DecodeError(Exception):
    """The bytes could not be decoded into something screenable."""


@dataclass(frozen=True)
class Rendition:
    frame_index: int
    jpeg: bytes
    width: int
    height: int

    @property
    def sha256(self) -> str:
        return hashlib.sha256(self.jpeg).hexdigest()


@dataclass(frozen=True)
class ImageInspection:
    format: Optional[str]
    frames_total: int
    width: int
    height: int

    @property
    def animated(self) -> bool:
        return self.frames_total > 1


def _pil():
    from PIL import Image, ImageOps  # lazy: the worker module imports without Pillow
    return Image, ImageOps


def _open(data: bytes):
    Image, _ = _pil()
    try:
        image = Image.open(io.BytesIO(data))
        width, height = image.size
    except Exception as exc:  # noqa: BLE001 - every decoder failure is the same answer
        raise DecodeError(f"unreadable:{type(exc).__name__}") from exc
    if width <= 0 or height <= 0:
        raise DecodeError("empty_canvas")
    if width * height > MAX_PIXELS:
        raise DecodeError("too_many_pixels")
    return image


def inspect_image(data: bytes) -> ImageInspection:
    image = _open(data)
    try:
        frames = int(getattr(image, "n_frames", 1) or 1)
    except Exception as exc:  # noqa: BLE001
        raise DecodeError(f"frame_count_unreadable:{type(exc).__name__}") from exc
    return ImageInspection(image.format, max(1, frames), image.size[0], image.size[1])


def _flatten(frame):
    Image, _ = _pil()
    if frame.mode in ("RGBA", "LA") or (frame.mode == "P" and "transparency" in frame.info):
        rgba = frame.convert("RGBA")
        canvas = Image.new("RGB", rgba.size, (255, 255, 255))
        canvas.paste(rgba, mask=rgba.split()[-1])
        return canvas
    return frame.convert("RGB")


def _encode(frame, long_edge: int, quality: int, max_bytes: int) -> Tuple[bytes, int, int]:
    """JPEG under `max_bytes`, shrinking quality then size; never cropping."""
    Image, _ = _pil()
    edge = long_edge
    for _ in range(8):
        candidate = frame.copy()
        candidate.thumbnail((edge, edge), Image.LANCZOS)
        for q in (quality, 75, 65, 55):
            buffer = io.BytesIO()
            candidate.save(buffer, format="JPEG", quality=q, optimize=True)
            payload = buffer.getvalue()
            if len(payload) <= max_bytes:
                return payload, candidate.size[0], candidate.size[1]
        edge = max(256, int(edge * 0.75))
    raise DecodeError("rendition_over_budget")


def single_image_max_bytes(budget: int = REQUEST_BUDGET_BYTES) -> int:
    """Largest raw JPEG whose request, alone, still fits the budget."""
    return max(16 * 1024, (budget - 512) * 3 // 4 - 64)


def render(data: bytes, *, frame_limit: int = ANIMATED_FRAME_LIMIT,
           budget: int = REQUEST_BUDGET_BYTES) -> Tuple[ImageInspection, Optional[List[Rendition]]]:
    """Inspect, then render every frame. `None` renditions means over the frame limit."""
    _, ImageOps = _pil()
    inspection = inspect_image(data)
    if inspection.frames_total > frame_limit:
        return inspection, None
    image = _open(data)
    per_image = single_image_max_bytes(budget)
    renditions: List[Rendition] = []
    try:
        if not inspection.animated:
            try:
                oriented = ImageOps.exif_transpose(image)
            except Exception:  # noqa: BLE001 - a broken EXIF block is not a reason to skip the image
                oriented = image
            jpeg, w, h = _encode(_flatten(oriented), MAX_LONG_EDGE, JPEG_QUALITY, per_image)
            renditions.append(Rendition(0, jpeg, w, h))
        else:
            for index in range(inspection.frames_total):
                image.seek(index)
                jpeg, w, h = _encode(_flatten(image), ANIMATION_LONG_EDGE, JPEG_QUALITY, per_image)
                renditions.append(Rendition(index, jpeg, w, h))
    except DecodeError:
        raise
    except Exception as exc:  # noqa: BLE001 - truncated frame, bad palette, decoder bug
        raise DecodeError(f"frame_decode_failed:{type(exc).__name__}") from exc
    return inspection, renditions


def unique_renditions(renditions: Sequence[Rendition]) -> Tuple[List[Rendition], Dict[int, str]]:
    """Distinct renditions by digest, and frame index → digest for every frame."""
    seen: Dict[str, Rendition] = {}
    by_frame: Dict[int, str] = {}
    for rendition in renditions:
        digest = rendition.sha256
        by_frame[rendition.frame_index] = digest
        seen.setdefault(digest, rendition)
    return list(seen.values()), by_frame


def request_body(renditions: Sequence[Rendition]) -> bytes:
    """The exact bytes sent to images:annotate."""
    return json.dumps({"requests": [
        {"image": {"content": base64.b64encode(r.jpeg).decode("ascii")}, "features": [FEATURE]}
        for r in renditions
    ]}, separators=(",", ":")).encode("ascii")


_ENVELOPE = len(b'{"requests":[]}')
_ITEM_FIXED = len(json.dumps({"image": {"content": ""}, "features": [FEATURE]}, separators=(",", ":")))


def item_size(rendition: Rendition) -> int:
    """Serialized size of one request entry: base64 length plus fixed JSON."""
    return _ITEM_FIXED + 4 * ((len(rendition.jpeg) + 2) // 3)


def batch_size(renditions: Sequence[Rendition]) -> int:
    """Exactly len(request_body(renditions)), without building it."""
    return _ENVELOPE + sum(item_size(r) for r in renditions) + max(0, len(renditions) - 1)


def plan_batches(renditions: Sequence[Rendition], *, budget: int = REQUEST_BUDGET_BYTES,
                 max_images: int = MAX_BATCH_IMAGES) -> List[List[Rendition]]:
    """Greedy packing: each batch's serialized request is within the budget."""
    batches: List[List[Rendition]] = []
    current: List[Rendition] = []
    current_size = _ENVELOPE
    for rendition in renditions:
        size = item_size(rendition)
        if _ENVELOPE + size > budget:
            raise DecodeError("rendition_over_budget")
        grown = current_size + size + (1 if current else 0)
        if current and (len(current) + 1 > max_images or grown > budget):
            batches.append(current)
            current, current_size = [rendition], _ENVELOPE + size
        else:
            current.append(rendition)
            current_size = grown
    if current:
        batches.append(current)
    return batches
