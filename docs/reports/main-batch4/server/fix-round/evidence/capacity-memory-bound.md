# B4-S21-R2b — worker memory budget for 50 MB

The image lane is a **conservative complete allocation bound**, derived from unchanged source (`embed-worker/media_rendition.py`, blob `0711ab3c…`; `backend-logic/shared/imageUploadWorker.mjs` and `uploadBytes.js`) and Pillow's C source (`Storage.c`, `Bands.c`). The video lane is **measured** with the real worker code. Arithmetic only: no new harness and no runtime change.

## The dimension bound actually enforced

The worker's own guard (`_open`, lines 97–101) limits only the pixel count (`RORA_RENDITION_MAX_PIXELS`, default 64,000,000). With pixel count alone, height can equal P. Pillow then allocates a row-pointer array of `ysize × sizeof(void*)` per image (`Storage.c`), and iMac #266 showed that a 1 × 64,000,000 image breaks the budget: 8 × 8 × 64,000,000 = 4,096,000,000 bytes of row arrays alone.

The 50 MB activation admits images only through the API's decoder, and that decoder **already enforces a dimension bound**:
- Every message image (Main, ordinary Look Into and Hub) goes through `prepareMessageAttachmentBytes`, then `prepareBytes`, then `decode`, in the disposable `imageUploadWorker.mjs` process.
- It rejects `width > 8192`, `(pageHeight || height) > 8192`, more than 100 pages, and `width × height > 33,554,432`. `sharp` itself also gets `limitInputPixels: 33,554,432`.
- The **re-encoded** output is what is stored (`file.buffer = result`). Staging hashes and uploads that buffer (`stagedMediaUpload.js` lines 54–60), and the message profile caps it at 50,000,000 bytes.
- Legacy and operator image uploads use the same decoder through `prepareUploadBytes`.

So every image the worker screens from these paths has **H ≤ 8,192**, **W ≤ 8,192** and **P ≤ 33,554,432**. This is the bound P3 uses. Larger objects (12–50 MB) can only come from this message path.

**Outside this bound, pre-existing and not changed by the activation:** an image reaching the worker without the API decoder keeps the worker's pixel-only guard and its existing ≤ 12 MiB source caps. The row-array exposure iMac identified exists there today, with or without 50 MB. The simplest close is a one-line worker guard, `max(width, height) <= 8192` in `media_rendition._open`. That is a runtime change outside this pass, recorded as a separately tracked follow-up.

## Image job: peak inside `_flatten` (lines 117–119), called from `render` line 162

Eight Pillow images are alive at once: the decoded `image` (line 153); `oriented` (`exif_transpose` returns a copy, line 159); `rgba` (`convert` copies even when the mode matches, line 117); the RGB `canvas` (4-byte pixels, line 118); and the 4 bands from `split()`, all allocated before `[-1]` (`Bands.c`), line 119.

| Term | Formula | At P = 33,554,432, H = 8,192 |
| --- | --- | --- |
| Pixel planes: 4 images at 4 B/px + 4 bands at 1 B/px | 20P | 671,088,640 |
| Row-pointer arrays (8 images, 64-bit) | 8 × 8 × H | 524,288 |
| Allocator overhead: Pillow arena blocks of at most 16 MiB, page rounding, line tails | 5% of 20P (actual estimate 1,474,560) | 33,554,432 |
| Input bytes: `data` plus a possible `BytesIO` copy | 2 × 50,000,000 | 100,000,000 |
| **Image job bound** | **21P + 64H + 100,000,000** | **805,167,360 B = 768 MiB** |

The other phases stay below this peak:
- `_encode`'s copy comes after the RGBA copy and the bands are freed (16P).
- Animated frames carry no `oriented` copy (16P per frame, sequential). The API caps each page's height at 8,192 and the frame pixels at P.
- libjpeg's progressive coefficients (at most 6P) are live only while decoding.

## Video job (measured)

- **Submit phase:** real `_fetch_bytes` plus `submit` on loopback ([capacity-aligned.txt](capacity-aligned.txt)). One job measures 239 MiB above the 27 MiB baseline; four aligned jobs measure 207 MiB per job.
- **Probe phase:** about 148 MiB, including ffprobe's measured 100.5 MiB container peak ([ffprobe-peak.txt](ffprobe-peak.txt)).

Budget figure: **240 MiB per video job.**

## Required headroom (C-8.3 P3)

**Required = 1.25 × (V × 240 MiB + I × (21P + 64H + 100,000,000 B))**, above the worker's normal 24-hour peak, which includes its models. Rounded up to 0.1 GiB.

| Video / image slots | API bound (P = 33,554,432, H = 8,192): image job 768 MiB | Optional `RORA_RENDITION_MAX_PIXELS=24000000` (H = 8,192): image job 577 MiB |
| --- | --- | --- |
| 4 / 4 (defaults) | 5039 MiB → **5.0 GiB** | 4083 MiB → **4.0 GiB** |
| 2 / 2 | 2520 MiB → **2.5 GiB** | 2041 MiB → **2.0 GiB** |
| 2 / 1 | 1560 MiB → **1.6 GiB** | 1321 MiB → **1.3 GiB** |
| 1 / 1 | 1260 MiB → **1.3 GiB**, the minimum; stop below this | 1021 MiB → **1.0 GiB** |

The optional cap holds images between 24 MP and 32 MP for review instead of screening them. It saves only about 0.3–1.0 GiB, so it is not required.

These figures supersede the previous 7.6 / 3.8 / 2.2 / 1.9 GiB rows. Those used the worker's 64 MP guard, which is looser than the enforced API bound, and they omitted the row arrays.
