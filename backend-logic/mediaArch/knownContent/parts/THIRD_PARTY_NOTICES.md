# Third-party notices: CS-1 scanning (PS-SAFE-API-906)

These libraries run only inside the isolated parts worker (`partsWorker.mjs`). Each one is a permissive licence; none is AGPL or GPL.

| Package | Version | Licence | Use |
|---|---|---|---|
| `@hyzyla/pdfium` | 3.0.0 | MIT (wrapper) | WebAssembly build of Google's PDFium: opens PDFs, walks page, form and annotation objects, renders pages |
| PDFium (bundled in `@hyzyla/pdfium`) | as bundled | BSD-3-Clause (The PDFium Authors), with Apache-2.0 components | the PDF engine itself |
| `music-metadata` | 12.3.2 | MIT | reads embedded pictures from MP3 (ID3 APIC), WAV (`id3 ` chunk) and OGG (METADATA_BLOCK_PICTURE) |
| `strtok3`, `token-types`, `file-type`, `@tokenizer/token`, `@tokenizer/inflate`, `@borewit/text-codec`, `uint8array-extras`, `win-guid`, `content-type`, `media-typer` | as locked | MIT | dependencies of `music-metadata` |
| `ieee754` | 1.2.1 | BSD-3-Clause | dependency of `token-types` |

MP4/MOV and WebM still images are read by Rora's own code (`containerImages.mjs`). So are PDF image streams that no page draws (`pdfImageStreams.mjs`). Both are pure JavaScript.
