"""Synthetic, benign media for proofs and the operator's setup check.

Everything here is generated: flat colours, gradients, drawn shapes. No real
photograph, no person, nothing a classifier should score as anything.

    mjpeg_avi(...)        a real, decodable Motion-JPEG AVI (ffmpeg reads it;
                          Video Intelligence lists .AVI as supported)
    mp4_with_duration()   an MP4/QuickTime container whose mvhd states a
                          duration (for the container parser; no tracks)
    webm(...)             a Matroska/WebM skeleton with or without Info/Duration
                          and with sized or unknown-size clusters
    animated_gif / animated_webp / jpeg_with_orientation / noisy_jpeg
"""

from __future__ import annotations

import io
import random
import struct
from typing import Optional, Sequence


# ── stills and animations (Pillow) ───────────────────────────────────────────

def _pil():
    from PIL import Image, ImageDraw
    return Image, ImageDraw


def gradient_frame(width: int, height: int, seed: int):
    Image, ImageDraw = _pil()
    image = Image.new("RGB", (width, height), ((seed * 37) % 255, (seed * 91) % 255, (seed * 53) % 255))
    draw = ImageDraw.Draw(image)
    for x in range(0, width, max(1, width // 16)):
        draw.line([(x, 0), (x, height)], fill=((x + seed * 13) % 255, 120, 200), width=2)
    draw.ellipse([width // 4, height // 4, 3 * width // 4, 3 * height // 4], outline=(255, 255, 255), width=3)
    return image


def jpeg(width: int = 320, height: int = 240, seed: int = 1, quality: int = 85) -> bytes:
    buffer = io.BytesIO()
    gradient_frame(width, height, seed).save(buffer, "JPEG", quality=quality)
    return buffer.getvalue()


def noisy_jpeg(width: int, height: int, seed: int = 7, quality: int = 95) -> bytes:
    """Random noise compresses badly: the worst case for a size budget."""
    Image, _ = _pil()
    rng = random.Random(seed)
    image = Image.frombytes("RGB", (width, height), bytes(rng.getrandbits(8) for _ in range(width * height * 3)))
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=quality)
    return buffer.getvalue()


def jpeg_with_orientation(width: int, height: int, orientation: int) -> bytes:
    Image, _ = _pil()
    image = gradient_frame(width, height, 3)
    exif = Image.Exif()
    exif[0x0112] = orientation
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", exif=exif.tobytes())
    return buffer.getvalue()


def animated_gif(frames: int, size: int = 64, distinct: Optional[int] = None) -> bytes:
    """`distinct` < frames repeats the first `distinct` frames cyclically."""
    images = [gradient_frame(size, size, (i % (distinct or frames)) + 1) for i in range(frames)]
    buffer = io.BytesIO()
    images[0].save(buffer, "GIF", save_all=True, append_images=images[1:], duration=80, loop=0, disposal=1)
    return buffer.getvalue()


def animated_webp(frames: int, size: int = 64) -> bytes:
    images = [gradient_frame(size, size, i + 1) for i in range(frames)]
    buffer = io.BytesIO()
    images[0].save(buffer, "WEBP", save_all=True, append_images=images[1:], duration=80, loop=0, lossless=True)
    return buffer.getvalue()


# ── Motion-JPEG AVI (decodable) ──────────────────────────────────────────────

def _chunk(fourcc: bytes, payload: bytes) -> bytes:
    pad = b"\x00" if len(payload) % 2 else b""
    return fourcc + struct.pack("<I", len(payload)) + payload + pad


def _list(kind: bytes, payload: bytes) -> bytes:
    return b"LIST" + struct.pack("<I", len(payload) + 4) + kind + payload


def mjpeg_avi(frames: Optional[Sequence[bytes]] = None, *, fps: int = 2, seconds: int = 3,
              width: int = 160, height: int = 120) -> bytes:
    """A small benign Motion-JPEG AVI: `fps * seconds` gradient frames."""
    if frames is None:
        frames = [jpeg(width, height, seed=i + 1, quality=70) for i in range(fps * seconds)]
    count = len(frames)
    micro = int(1_000_000 / fps)
    largest = max(len(f) for f in frames)
    avih = struct.pack("<10I4I", micro, largest * fps, 0, 0x10, count, 0, 1, largest, width, height, 0, 0, 0, 0)
    strh = struct.pack("<4s4sIHHIIIIIIIIhhhh", b"vids", b"MJPG", 0, 0, 0, 0, 1, fps, 0, count, largest,
                       0xFFFFFFFF, 0, 0, 0, width, height)
    strf = struct.pack("<IiiHH4sIiiII", 40, width, height, 1, 24, b"MJPG", width * height * 3, 0, 0, 0, 0)
    hdrl = _list(b"hdrl", _chunk(b"avih", avih) + _list(b"strl", _chunk(b"strh", strh) + _chunk(b"strf", strf)))
    movi_payload = b""
    index = b""
    offset = 4  # relative to the 'movi' fourcc
    for frame in frames:
        chunk = _chunk(b"00dc", frame)
        index += struct.pack("<4sIII", b"00dc", 0x10, offset, len(frame))
        movi_payload += chunk
        offset += len(chunk)
    movi = _list(b"movi", movi_payload)
    body = b"AVI " + hdrl + movi + _chunk(b"idx1", index)
    return b"RIFF" + struct.pack("<I", len(body)) + body


# ── MP4 / QuickTime container with a stated duration ────────────────────────

def _box(kind: bytes, payload: bytes) -> bytes:
    return struct.pack(">I", 8 + len(payload)) + kind + payload


def mp4_with_duration(duration_ms: int, *, version: int = 0, timescale: int = 1000,
                      moov_last: bool = False, brand: bytes = b"isom") -> bytes:
    ticks = int(duration_ms * timescale / 1000)
    if version == 1:
        mvhd = bytes([1, 0, 0, 0]) + struct.pack(">QQIQ", 0, 0, timescale, ticks) + b"\x00" * 80
    else:
        mvhd = bytes([0, 0, 0, 0]) + struct.pack(">IIII", 0, 0, timescale, ticks) + b"\x00" * 80
    ftyp = _box(b"ftyp", brand + struct.pack(">I", 0) + brand + b"mp41")
    moov = _box(b"moov", _box(b"mvhd", mvhd))
    mdat = _box(b"mdat", b"\x00" * 64)
    return ftyp + (mdat + moov if moov_last else moov + mdat)


# ── Matroska / WebM skeleton ─────────────────────────────────────────────────

def _ebml_id(value: int) -> bytes:
    length = (value.bit_length() + 7) // 8
    return value.to_bytes(length, "big")


def _ebml_size(size: Optional[int]) -> bytes:
    if size is None:
        return b"\x01\xff\xff\xff\xff\xff\xff\xff"  # unknown size
    for length in range(1, 9):
        if size < (1 << (7 * length)) - 1:
            return (size | (1 << (7 * length))).to_bytes(length, "big")
    raise ValueError("too large")


def _element(element_id: int, payload: bytes, unknown: bool = False) -> bytes:
    return _ebml_id(element_id) + _ebml_size(None if unknown else len(payload)) + payload


def webm(*, duration_ms: Optional[float] = None, block_times_ms: Sequence[int] = (0, 500, 1000),
         cluster_ms: int = 0, unknown_size: bool = False, timescale_ns: int = 1_000_000) -> bytes:
    header = _element(0x1A45DFA3, _element(0x4282, b"webm"))
    info = _element(0x2AD7B1, timescale_ns.to_bytes(3, "big"))
    if duration_ms is not None:
        info += _element(0x4489, struct.pack(">d", duration_ms * 1_000_000 / timescale_ns))
    blocks = b"".join(_element(0xA3, b"\x81" + struct.pack(">h", t - cluster_ms) + b"\x80" + b"\x00" * 8)
                      for t in block_times_ms)
    cluster = _element(0x1F43B675, _element(0xE7, cluster_ms.to_bytes(2, "big")) + blocks, unknown=unknown_size)
    segment_payload = _element(0x1549A966, info) + cluster
    segment = _element(0x18538067, segment_payload, unknown=unknown_size)
    return header + segment
