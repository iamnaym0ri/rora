// Release 2.2.19k (owner, 19 Nov: E2–E5; contract S7 "Render-page contract"): what a link-preview render page reads.
// Pure, so node --test runs it. The page itself is LinkPreviewApp.jsx, on the website only.
//
//   /__preview/post/<postId> · /__preview/verse/<verseId> · /__preview/profile/<username> · /__preview/invite/<token>
//   ?v=<version>&w=<px>&h=<px>, w×h one of LINK_PREVIEW_SIZES (phone width at ratio 3, or 1080×1080 / 1200×628)
//   Data: GET <api>/api/share/preview-model/<type>/<id>?v=<version>, public, no cookies:
//         { ok: true, type, model } or { ok: true, refused: true }

export const LINK_PREVIEW_PREFIX = "/__preview/";
export const LINK_PREVIEW_TYPES = Object.freeze(["post", "verse", "profile", "invite"]);
// The server captures at phone width with device-pixel-ratio 3 (laptop note 2: the cards' phone form is what the
// owner wants in the preview), so a 360 x 360 page becomes the 1080 x 1080 square and 400 x 209 becomes X's card.
// The 1080/1200 sizes stay valid for a capture at ratio 1.
export const LINK_PREVIEW_SIZES = Object.freeze([
  Object.freeze({ width: 1080, height: 1080 }),
  Object.freeze({ width: 1200, height: 628 }),
  Object.freeze({ width: 360, height: 360 }),
  Object.freeze({ width: 400, height: 209 }),
]);

export function isLinkPreviewPath(pathname) {
  return String(pathname || "").startsWith(LINK_PREVIEW_PREFIX);
}

const ID_PATTERNS = {
  post: /^[A-Za-z0-9-]{1,64}$/,
  verse: /^[A-Za-z0-9-]{1,64}$/,
  profile: /^[A-Za-z0-9._]{1,30}$/,
  invite: /^[A-Za-z0-9_-]{1,128}$/,
};

/** The page's type, id, version and frame size, or null when the address is not a render page. */
export function parseLinkPreviewLocation({ pathname = "", search = "" } = {}) {
  const match = /^\/__preview\/([a-z]+)\/([^/?#]+)\/?$/.exec(String(pathname));
  if (!match) return null;
  const type = match[1];
  let id = "";
  try { id = decodeURIComponent(match[2]); } catch { return null; }
  if (!LINK_PREVIEW_TYPES.includes(type) || !ID_PATTERNS[type].test(id)) return null;
  const params = new URLSearchParams(search);
  const width = Number(params.get("w"));
  const height = Number(params.get("h"));
  // Only the two sizes the crawlers use; anything else renders the square.
  const size = LINK_PREVIEW_SIZES.find((entry) => entry.width === width && entry.height === height) || LINK_PREVIEW_SIZES[0];
  return { type, id, version: String(params.get("v") || "").slice(0, 128), width: size.width, height: size.height };
}

export function previewModelPath({ type, id, version }) {
  const query = version ? `?v=${encodeURIComponent(version)}` : "";
  return `/api/share/preview-model/${type}/${encodeURIComponent(id)}${query}`;
}

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** The server's answer as the page draws it: `{ state: "ready", type, model }`, or `{ state: "refused" }`. */
export function readPreviewModelResponse(type, body) {
  if (!isObject(body) || body.ok !== true || body.refused === true) return { state: "refused" };
  if (body.type != null && body.type !== type) return { state: "refused" };
  const model = body.model;
  if (!isObject(model)) return { state: "refused" };
  if (type === "post" && !isObject(model.payload) && !isObject(model.content)) return { state: "refused" };
  if ((type === "verse" || type === "invite") && model.verseId == null && !model.name) return { state: "refused" };
  if (type === "profile" && !String(model.username || "").trim()) return { state: "refused" };
  return { state: "ready", type, model };
}

const VIDEO_URL = /\.(?:mp4|webm|ogg|mov|m4v)(?:[?#]|$)/i;

function isVideoItem(item) {
  return String(item?.kind || item?.type || "").toLowerCase() === "video" || VIDEO_URL.test(String(item?.url || item?.src || ""));
}

/**
 * The media item a post's preview fills its frame with: the first picture, else a video's poster, read where the
 * Joined feed reads them (payload.mediaPresentation.mediaItems, else payload.media). Null for a post with neither.
 * The raw item is returned; the page resolves its URL as the feed does (packetMedia.normalizeMediaItem).
 */
export function packetPreviewMediaItem(packet) {
  const presented = packet?.payload?.mediaPresentation?.mediaItems;
  const rows = Array.isArray(presented) && presented.length ? presented : packet?.payload?.media;
  const items = (Array.isArray(rows) ? rows : []).filter((item) => isObject(item) && String(item.url || item.src || "").trim());
  const picture = items.find((item) => !isVideoItem(item));
  if (picture) return picture;
  const poster = items.map((item) => String(item.poster || item.posterUrl || item.thumbnailUrl || "").trim()).find(Boolean);
  return poster ? { url: poster, kind: "image" } : null;
}

/**
 * How a post is drawn. A Reader work is its Joined-feed card (owner: "how it appears in the joined verse feed"); any
 * other post with a picture fills the frame with it; a post without one is its Joined-feed card too.
 */
export function previewPostMode(packet, { rendererId = "" } = {}) {
  if (rendererId === "ReaderWorkCard") return "card";
  return packetPreviewMediaItem(packet) ? "image" : "card";
}

/** A profile's preview fields, whatever the model calls them. */
export function profilePreviewFields(model = {}) {
  const username = String(model.username || "").replace(/^@/, "").trim();
  return {
    username,
    displayName: String(model.displayName || model.display_name || model.name || username).trim(),
    pfp: String(model.pfp || model.profilePicture || model.avatar || "").trim(),
    banner: String(model.banner || model.bannerUrl || model.bannerImage || "").trim(),
  };
}

/**
 * Where a card drawn at its own size sits in the frame: scaled to fit whole (never cropped), centred, with a margin
 * of black around it. `margin` is the share of the frame the card may fill.
 */
export function fitStage({ frameWidth, frameHeight, stageWidth, stageHeight, margin = 0.92 }) {
  if (!(stageWidth > 0) || !(stageHeight > 0)) return { scale: 1, x: 0, y: 0 };
  const scale = Math.min((frameWidth * margin) / stageWidth, (frameHeight * margin) / stageHeight);
  return {
    scale,
    x: (frameWidth - stageWidth * scale) / 2,
    y: (frameHeight - stageHeight * scale) / 2,
  };
}
