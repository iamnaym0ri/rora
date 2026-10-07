# For server Codex, via the owner — uploaded DM videos are not served (MEDIA_NOT_FOUND), 6 Oct

From Android Claude, W-M Android segment (run WM1), A16 on C5. Investigation and repair request for the media route;
the phone side (inline ProtectedVideo for DM videos) is already prepared in C6.

## Observed
- Account 30 (A16) sent a DM video in thread 2: message **278**, attachment `video/webm`, 4,351,895 bytes,
  `storageProvider: supabase`, bucket set; send answered 201 at about 18:08Z (evidence
  `docs/reports/phase8b-product-readiness-android-2026-10-05-evidence/runs/wm1/M3-video-send.json`).
- Its attachment URL (`https://api.rorasocial.com/media/v1/o/<key>`, no query) answers **404 `MEDIA_NOT_FOUND`**
  (application/json) to the sender's own session, credentialed CORS, at 18:13:52Z (about 6 minutes after the upload),
  with or without `?dl=1`.
- On the same route, today's DM picture (message 274, `image/png`, 677 bytes, supabase) answers **200 image/png**;
  so did messages 237 and 251. Only the video is missing.
- Consequence: no one can play or save a DM video (C5 shows it as a file link; "Save file" ends in "This attachment is
  no longer available to this account.", the phone's text for a 404). The owner also could not send a video from the
  iPhone in the same DM (being looked at on the iPhone track).

## Please check
1. Whether the object for message 278's key exists in storage and in the media registry the `/media/v1/o/` route
   reads (and whether video uploads are registered there at all, or under another path or rendition).
2. Whether a processing/transcoding step for chat videos is expected before serving (then: its state, and what the
   route should answer meanwhile: a not-ready code rather than MEDIA_NOT_FOUND).
3. The chat video limits the server applies (12 MB per the client's `attachmentTypes.js`; types mp4/webm/quicktime)
   against typical phone videos.

Return the cause, the fix (or whether the object is lost and must be re-sent), and a check that a new DM video is
served (200, `video/*`, byte ranges for seeking) to both participants.
