"""Video duration, so provider coverage can be checked against the whole clip.

Video Intelligence reports the segment it analysed and the frames it scored.
Whether that covers the clip can only be judged against the clip's own length,
so the worker reads it here — without adding a mandatory ffmpeg dependency to
the image:

  1. ffprobe, only if it is already on PATH. Bounded: a private temp file,
     `-protocol_whitelist file`, one thread, a 10 s wall clock, CPU and
     address-space rlimits, no network protocols, no stdin.
  2. A pure-Python reader of the containers Rora accepts:
       MP4 / QuickTime  `moov/mvhd` (falls back to `mvex/mehd` for fragmented files)
       WebM / Matroska  `Segment/Info/Duration`, else the last block timestamp
                        (MediaRecorder output often omits Duration)
       AVI              `avih` frame count × microseconds per frame

When neither yields a duration the result says `durationUnknown: true`; the
caller then requires the provider's own segment to be covered end to end and
records that it had nothing better to compare against. A guess is never
presented as a measurement.
"""

from __future__ import annotations

import json
import os
import shutil
import struct
import subprocess
import tempfile
from typing import Any, Dict, Optional, Tuple

FFPROBE_TIMEOUT_SECONDS = 10


# ── MP4 / QuickTime ──────────────────────────────────────────────────────────

def _boxes(data: bytes, start: int, end: int):
    position = start
    while position + 8 <= end:
        size, kind = struct.unpack(">I4s", data[position:position + 8])
        header = 8
        if size == 1:
            if position + 16 > end:
                return
            size = struct.unpack(">Q", data[position + 8:position + 16])[0]
            header = 16
        elif size == 0:
            size = end - position
        if size < header or position + size > end:
            return
        yield kind, position + header, position + size
        position += size


def _mp4_duration_ms(data: bytes) -> Optional[int]:
    for kind, body, end in _boxes(data, 0, len(data)):
        if kind != b"moov":
            continue
        fragment = None
        for inner, ibody, iend in _boxes(data, body, end):
            if inner == b"mvhd" and iend - ibody >= 20:
                version = data[ibody]
                if version == 1 and iend - ibody >= 32:
                    timescale, duration = struct.unpack(">IQ", data[ibody + 20:ibody + 32])
                else:
                    timescale, duration = struct.unpack(">II", data[ibody + 12:ibody + 20])
                if timescale and duration and duration not in (0xFFFFFFFF, 0xFFFFFFFFFFFFFFFF):
                    return int(duration * 1000 / timescale)
            if inner == b"mvex":
                for leaf, lbody, lend in _boxes(data, ibody, iend):
                    if leaf == b"mehd" and lend - lbody >= 8:
                        fragment = (data[lbody], lbody)
        # mehd is in the movie timescale, which mvhd carries even when its own
        # duration is zero.
        if fragment:
            for inner, ibody, iend in _boxes(data, body, end):
                if inner == b"mvhd" and iend - ibody >= 20:
                    version = data[ibody]
                    timescale = struct.unpack(">I", data[ibody + (20 if version == 1 else 12):ibody + (24 if version == 1 else 16)])[0]
                    mversion, mbody = fragment
                    value = struct.unpack(">Q" if mversion == 1 else ">I",
                                          data[mbody + 4:mbody + (12 if mversion == 1 else 8)])[0]
                    if timescale and value:
                        return int(value * 1000 / timescale)
    return None


# ── Matroska / WebM ──────────────────────────────────────────────────────────

_EBML = 0x1A45DFA3
_SEGMENT = 0x18538067
_INFO = 0x1549A966
_TIMESCALE = 0x2AD7B1
_DURATION = 0x4489
_CLUSTER = 0x1F43B675
_TIMECODE = 0xE7
_SIMPLEBLOCK = 0xA3
_BLOCKGROUP = 0xA0
_BLOCK = 0xA1
_LEVEL1 = {0x114D9B74, _INFO, 0x1654AE6B, _CLUSTER, 0x1C53BB6B, 0x1043A770, 0x1941A469, 0x1254C367}


def _vint(data: bytes, position: int, keep_marker: bool) -> Tuple[Optional[int], int, bool]:
    if position >= len(data):
        return None, 0, False
    first = data[position]
    length = 1
    mask = 0x80
    while length <= 8 and not first & mask:
        mask >>= 1
        length += 1
    if length > 8 or position + length > len(data):
        return None, 0, False
    value = first if keep_marker else first & (mask - 1)
    for i in range(1, length):
        value = (value << 8) | data[position + i]
    unknown = not keep_marker and value == (1 << (7 * length)) - 1
    return value, length, unknown


def _elements(data: bytes, start: int, end: int):
    """(id, body_start, body_end, unknown_size) for each child element."""
    position = start
    while position < end:
        element, id_len, _ = _vint(data, position, True)
        if element is None:
            return
        size, size_len, unknown = _vint(data, position + id_len, False)
        if size is None:
            return
        body = position + id_len + size_len
        if unknown:
            yield element, body, None, True
            return
        if body + size > end:
            yield element, body, end, False  # truncated: read what is there
            return
        yield element, body, body + size, False
        position = body + size


def _uint(data: bytes, start: int, end: int) -> int:
    value = 0
    for byte in data[start:end]:
        value = (value << 8) | byte
    return value


def _webm_duration_ms(data: bytes) -> Tuple[Optional[int], Optional[str]]:
    timescale_ns = 1_000_000
    declared = None
    last_block = None
    for element, body, end, _unknown in _elements(data, 0, len(data)):
        if element != _SEGMENT:
            continue
        end = end or len(data)
        position = body
        while position < end:
            child, id_len, _ = _vint(data, position, True)
            if child is None:
                break
            size, size_len, unknown = _vint(data, position + id_len, False)
            if size is None:
                break
            cbody = position + id_len + size_len
            cend = end if unknown else min(end, cbody + size)
            if child == _INFO:
                for leaf, lbody, lend, _u in _elements(data, cbody, cend):
                    lend = lend or cend
                    if leaf == _TIMESCALE:
                        timescale_ns = _uint(data, lbody, lend) or timescale_ns
                    elif leaf == _DURATION and lend - lbody in (4, 8):
                        declared = struct.unpack(">f" if lend - lbody == 4 else ">d", data[lbody:lend])[0]
            elif child == _CLUSTER:
                cluster_time = 0
                inner = cbody
                while inner < cend:
                    leaf, lid_len, _ = _vint(data, inner, True)
                    if leaf is None or (unknown and leaf in _LEVEL1):
                        break
                    lsize, lsize_len, lunknown = _vint(data, inner + lid_len, False)
                    if lsize is None or lunknown:
                        break
                    lbody = inner + lid_len + lsize_len
                    lend = min(cend, lbody + lsize)
                    if leaf == _TIMECODE:
                        cluster_time = _uint(data, lbody, lend)
                    elif leaf in (_SIMPLEBLOCK, _BLOCKGROUP):
                        block = lbody
                        if leaf == _BLOCKGROUP:
                            block = None
                            for g, gbody, gend, _u in _elements(data, lbody, lend):
                                if g == _BLOCK:
                                    block = gbody
                                    break
                        if block is not None:
                            _track, track_len, _ = _vint(data, block, False)
                            if track_len and block + track_len + 2 <= len(data):
                                relative = struct.unpack(">h", data[block + track_len:block + track_len + 2])[0]
                                stamp = cluster_time + relative
                                last_block = stamp if last_block is None else max(last_block, stamp)
                    inner = lend
                if unknown:
                    position = inner
                    continue
            if unknown and child != _CLUSTER:
                break
            position = cend
        break
    if declared and declared > 0:
        return int(declared * timescale_ns / 1_000_000), "webm_info_duration"
    if last_block is not None and last_block > 0:
        return int(last_block * timescale_ns / 1_000_000), "webm_last_block"
    return None, None


# ── AVI ──────────────────────────────────────────────────────────────────────

def _avi_duration_ms(data: bytes) -> Optional[int]:
    if len(data) < 12 or data[0:4] != b"RIFF" or data[8:12] != b"AVI ":
        return None
    index = data.find(b"avih", 12, 4096)
    if index < 0 or index + 8 + 20 > len(data):
        return None
    micro_per_frame, _max_bytes, _padding, _flags, total_frames = struct.unpack("<5I", data[index + 8:index + 28])
    if not micro_per_frame or not total_frames:
        return None
    return int(micro_per_frame * total_frames / 1000)


# ── ffprobe (only when already installed) ────────────────────────────────────

def _limit_child():  # pragma: no cover - runs in the child process
    import resource
    resource.setrlimit(resource.RLIMIT_CPU, (FFPROBE_TIMEOUT_SECONDS, FFPROBE_TIMEOUT_SECONDS))
    resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024, 512 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))


def _ffprobe_duration_ms(data: bytes, binary: str) -> Optional[int]:
    directory = tempfile.mkdtemp(prefix="rora-probe-")
    path = os.path.join(directory, "clip")
    try:
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "wb") as handle:
            handle.write(data)
        completed = subprocess.run(
            [binary, "-v", "error", "-protocol_whitelist", "file", "-threads", "1",
             "-show_entries", "format=duration", "-of", "json", path],
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            timeout=FFPROBE_TIMEOUT_SECONDS, env={"PATH": "/usr/bin:/bin"},
            preexec_fn=_limit_child if os.name == "posix" else None, check=False)
        if completed.returncode != 0:
            return None
        value = json.loads(completed.stdout.decode("utf-8") or "{}").get("format", {}).get("duration")
        seconds = float(value)
        return int(seconds * 1000) if seconds > 0 else None
    except (OSError, ValueError, subprocess.SubprocessError, TypeError):
        return None
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass
        try:
            os.rmdir(directory)
        except OSError:
            pass


def probe_duration(data: bytes, mime: Optional[str] = None, *, use_ffprobe: bool = True) -> Dict[str, Any]:
    """`{durationMs, method, durationUnknown}`; never raises."""
    binary = shutil.which("ffprobe") if use_ffprobe else None
    if binary:
        duration = _ffprobe_duration_ms(data, binary)
        if duration:
            return {"durationMs": duration, "method": "ffprobe", "durationUnknown": False}
    try:
        head = data[:12]
        if head[4:8] in (b"ftyp", b"moov", b"mdat", b"free", b"wide", b"skip") or (mime or "").endswith(("mp4", "quicktime", "x-m4v")):
            duration = _mp4_duration_ms(data)
            if duration:
                return {"durationMs": duration, "method": "mp4_mvhd", "durationUnknown": False}
        if head[:4] == b"\x1a\x45\xdf\xa3":
            duration, method = _webm_duration_ms(data)
            if duration:
                return {"durationMs": duration, "method": method, "durationUnknown": False}
        if head[:4] == b"RIFF":
            duration = _avi_duration_ms(data)
            if duration:
                return {"durationMs": duration, "method": "avi_avih", "durationUnknown": False}
    except (struct.error, IndexError, ValueError, OverflowError):
        pass
    return {"durationMs": None, "method": None, "durationUnknown": True}
