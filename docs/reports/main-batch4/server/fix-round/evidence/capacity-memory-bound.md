# B4-S21-R2b — worker memory budget for 50 MB

Pillow is not installed on the server host or in any cached image. Measuring the real render path would need a dependency install, which this task's gates do not allow. So the image lane uses a **conservative complete allocation bound** derived from unchanged source (`embed-worker/media_rendition.py`, blob `0711ab3c…`) and Pillow's own C source. The video lane is **measured** with the real worker code.

## Image job (static, worst case: RGBA at the pixel cap)

P = `RORA_RENDITION_MAX_PIXELS`. The default is 64,000,000, and `_open` refuses anything above it (line 54/100). Pillow stores RGBA, RGB (padded), CMYK, I and F at 4 bytes per pixel (`src/libImaging/Storage.c`: RGB has `pixelsize = 4`), and L at 1 byte per pixel.

| Live at once inside `_flatten` (lines 117–119), called from `render` line 162 | Bytes |
| --- | --- |
| `data`: the fetched original (≤ 50,000,000), plus a possible `BytesIO` copy (line 94) | 2 × 50,000,000 |
| `image`: the decoded original, still referenced by `render` (line 153) | 4P |
| `oriented`: `exif_transpose` returns a new image even without rotation (line 159) | 4P |
| `rgba = frame.convert("RGBA")`: a copy even when the mode is already RGBA (line 117) | 4P |
| `canvas = Image.new("RGB", …)`: RGB padded to 4 bytes (line 118) | 4P |
| `rgba.split()`: `ImagingSplit` allocates **all** bands before `[-1]` keeps alpha (`Bands.c`) (line 119) | 4 × 1P |
| **Peak** | **20P + 100,000,000** |

The phases do not exceed that peak:
- `_encode` (line 129) copies the flattened canvas after the bands and the RGBA copy are freed: 16P.
- The thumbnail and the JPEG are bounded by 2048 px and 8 MiB.
- The animated path holds no `oriented` copy: 4P + 4P + 4P + 4P = 16P per frame, sequentially.
- libjpeg's progressive coefficient buffers are at most 6P, and they are live only while decoding `image`, when nothing else is (data + 10P).

At P = 64,000,000: **1,380,000,000 bytes = 1316 MiB per image job.** At today's 12 MiB cap the same bound is 1,305,165,824 bytes (1245 MiB). The 50 MB change adds 71 MiB per image job; the 20P renderer term is pre-existing.

## Video job (measured)

- **Submit phase:** real `_fetch_bytes` plus `submit` on loopback ([capacity-aligned.txt](capacity-aligned.txt)). One job peaks at 266 MiB RSS against a 27 MiB baseline, so **239 MiB per job**. Four aligned jobs measure 207 MiB per job.
- **Probe phase** (`video_probe._ffprobe_duration_ms`, before the submit): `data` plus the temp file is 2 × 47.7 MiB, and ffprobe on the exact 50,000,000-byte clip peaked at 100.5 MiB for its whole container ([ffprobe-peak.txt](ffprobe-peak.txt)). That is about 148 MiB, below the submit phase. ffprobe also keeps its 512 MiB address-space limit.

Budget figure: **240 MiB per video job.**

## Required headroom (C-8.3 P3)

**Required = 1.25 × (V × 240 MiB + I × (20 × P + 100,000,000 B))**, above the worker's normal 24-hour peak, which already includes its embedding models.

| Video / image slots, at P = 64,000,000 | Sum | Required headroom |
| --- | --- | --- |
| 4 / 4 (defaults) | 6224 MiB | **7.6 GiB** |
| 2 / 2 | 3112 MiB | **3.8 GiB** |
| 2 / 1 | 1796 MiB | **2.2 GiB** |
| 1 / 1 | 1556 MiB | **1.9 GiB** — stop below this |

**Optional lever (owner decision):** `RORA_RENDITION_MAX_PIXELS=24000000` lowers the image job to 553 MiB, so 1/1 needs 0.97 GiB and 2/2 needs 1.94 GiB. The cost is that images above 24 MP (many 48/50 MP phone photos) are then held for review instead of screened.
