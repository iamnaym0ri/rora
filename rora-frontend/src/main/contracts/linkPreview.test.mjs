// Release 2.2.19k (owner, 19 Nov: E2–E5; contract S7): the link-preview render pages. The ready signal waits for every
// picture and the fonts; a refused or missing model draws nothing and says "refused"; the page reads only the public
// preview model; and the route is the website's alone.
// Run: node --test src/main/contracts/linkPreview.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LINK_PREVIEW_SIZES,
  fitStage,
  isLinkPreviewPath,
  packetPreviewMediaItem,
  parseLinkPreviewLocation,
  previewModelPath,
  previewPostMode,
  profilePreviewFields,
  readPreviewModelResponse,
} from "../../linkPreview/linkPreviewModel.js";
import { imageSettled, markPreview, PREVIEW_READY, PREVIEW_REFUSED, settleImages, settlePreview } from "../../linkPreview/linkPreviewReady.js";

// A stand-in <img>: complete or not, and able to load or fail later.
function fakeImage({ complete = false, loading = "auto" } = {}) {
  const listeners = { load: new Set(), error: new Set() };
  return {
    complete, loading,
    addEventListener: (type, fn) => listeners[type].add(fn),
    removeEventListener: (type, fn) => listeners[type].delete(fn),
    finish(type = "load") { this.complete = true; for (const fn of [...listeners[type]]) fn(); },
    listening: () => listeners.load.size + listeners.error.size,
  };
}
const rootWith = (images) => ({ querySelectorAll: (selector) => (selector === "img" ? images : []) });
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test("ready waits for every picture to load or fail, then the fonts, then two frames", async () => {
  const loaded = fakeImage(), broken = fakeImage(), done = fakeImage({ complete: true });
  const steps = [];
  let fontsReady;
  const fonts = { ready: new Promise((resolve) => { fontsReady = resolve; }) };
  const doc = { documentElement: { dataset: {} } };
  const settled = settlePreview({
    root: rootWith([loaded, broken, done]),
    fonts,
    nextFrame: async () => { steps.push("frame"); },
    beforeReady: () => steps.push("fit"),
  }).then(() => markPreview(doc, PREVIEW_READY));
  await tick();
  assert.equal(doc.documentElement.dataset.previewReady, undefined, "not before the pictures");
  loaded.finish("load");
  await tick();
  assert.equal(doc.documentElement.dataset.previewReady, undefined);
  broken.finish("error");
  await tick();
  assert.equal(doc.documentElement.dataset.previewReady, undefined, "not before the fonts");
  fontsReady();
  await settled;
  assert.deepEqual(steps, ["fit", "frame", "frame"]);
  assert.equal(doc.documentElement.dataset.previewReady, "1");
  assert.equal(loaded.listening(), 0, "listeners are removed");
});

test("a lazy picture is asked for at once; pictures added while waiting are waited for too", async () => {
  const first = fakeImage({ loading: "lazy" });
  const later = fakeImage();
  const images = [first];
  const waiting = settleImages(rootWith(images));
  assert.equal(first.loading, "eager");
  images.push(later);
  first.finish();
  await tick();
  let finished = false;
  void waiting.then(() => { finished = true; });
  await tick();
  assert.equal(finished, false, "the later picture is still loading");
  later.finish();
  assert.equal(await waiting, true);
});

test("a page with no pictures, or one already loaded, is ready as soon as the fonts are", async () => {
  assert.equal(await settleImages(rootWith([])), true);
  await imageSettled(fakeImage({ complete: true }));
  await imageSettled(null);
  const doc = { documentElement: { dataset: {} } };
  await settlePreview({ root: rootWith([]), fonts: { ready: Promise.resolve() } });
  markPreview(doc, PREVIEW_READY);
  assert.equal(doc.documentElement.dataset.previewReady, PREVIEW_READY);
  markPreview(doc, PREVIEW_REFUSED);
  assert.equal(doc.documentElement.dataset.previewReady, "refused");
  // Fonts that fail still leave a drawable page.
  await settlePreview({ root: rootWith([]), fonts: { ready: Promise.reject(new Error("font")) } });
});

test("the four render pages, their sizes and the public model they read", () => {
  assert.equal(isLinkPreviewPath("/__preview/post/42"), true);
  assert.equal(isLinkPreviewPath("/main/feed"), false);
  assert.deepEqual(parseLinkPreviewLocation({ pathname: "/__preview/post/42", search: "?v=7&w=1080&h=1080" }),
    { type: "post", id: "42", version: "7", width: 1080, height: 1080 });
  assert.deepEqual(parseLinkPreviewLocation({ pathname: "/__preview/profile/nova.k", search: "?v=a&w=1200&h=628" }),
    { type: "profile", id: "nova.k", version: "a", width: 1200, height: 628 });
  assert.equal(parseLinkPreviewLocation({ pathname: "/__preview/invite/Ab3dE5gH9k", search: "" }).width, 1080, "an unknown size draws the square");
  assert.equal(parseLinkPreviewLocation({ pathname: "/__preview/verse/12", search: "?w=999&h=999" }).height, 1080);
  assert.equal(parseLinkPreviewLocation({ pathname: "/__preview/settings/1", search: "" }), null);
  assert.equal(parseLinkPreviewLocation({ pathname: "/__preview/profile/a%2Fb", search: "" }), null);
  // The phone-width sizes are what the server captures at device-pixel-ratio 3 (laptop note 2).
  assert.deepEqual(LINK_PREVIEW_SIZES.map(({ width, height }) => `${width}x${height}`), ["1080x1080", "1200x628", "360x360", "400x209"]);
  assert.equal(previewModelPath({ type: "post", id: "42", version: "7" }), "/api/share/preview-model/post/42?v=7");
  assert.equal(previewModelPath({ type: "invite", id: "Ab3dE5gH9k", version: "" }), "/api/share/preview-model/invite/Ab3dE5gH9k");
});

test("a refused, missing or malformed model draws nothing", () => {
  assert.deepEqual(readPreviewModelResponse("post", { ok: true, refused: true }), { state: "refused" });
  assert.deepEqual(readPreviewModelResponse("post", null), { state: "refused" });
  assert.deepEqual(readPreviewModelResponse("post", { ok: false }), { state: "refused" });
  assert.deepEqual(readPreviewModelResponse("post", { ok: true, type: "verse", model: { verseId: 1 } }), { state: "refused" });
  assert.deepEqual(readPreviewModelResponse("post", { ok: true, type: "post", model: { nothing: true } }), { state: "refused" });
  assert.deepEqual(readPreviewModelResponse("profile", { ok: true, model: { username: " " } }), { state: "refused" });
  const post = { payload: { text: "hi" } };
  assert.deepEqual(readPreviewModelResponse("post", { ok: true, type: "post", model: post }), { state: "ready", type: "post", model: post });
  assert.equal(readPreviewModelResponse("invite", { ok: true, type: "invite", model: { verseId: 5, name: "Art.my" } }).state, "ready");
});

test("a post's picture fills the frame; a Reader work or a post without one is its Joined-feed card", () => {
  const picture = { payload: { mediaPresentation: { mediaItems: [{ url: "https://m/1.mp4", kind: "video" }, { url: "https://m/2.webp" }] } } };
  assert.deepEqual(packetPreviewMediaItem(picture), { url: "https://m/2.webp" });
  assert.deepEqual(packetPreviewMediaItem({ payload: { media: [{ src: "https://m/3.jpg" }] } }), { src: "https://m/3.jpg" });
  assert.deepEqual(packetPreviewMediaItem({ payload: { media: [{ url: "https://m/4.mp4", poster: "https://m/4.jpg" }] } }), { url: "https://m/4.jpg", kind: "image" });
  assert.equal(packetPreviewMediaItem({ payload: { text: "words only" } }), null);
  assert.equal(previewPostMode(picture), "image");
  assert.equal(previewPostMode(picture, { rendererId: "ReaderWorkCard" }), "card", "a Reader work is its feed card");
  assert.equal(previewPostMode({ payload: { text: "words only" } }), "card");
});

test("a profile's fields, and a card fitted whole into the frame on black", () => {
  assert.deepEqual(profilePreviewFields({ username: "@nova", display_name: "Nova K", profilePicture: "p", bannerUrl: "b" }),
    { username: "nova", displayName: "Nova K", pfp: "p", banner: "b" });
  assert.equal(profilePreviewFields({ username: "solo" }).displayName, "solo");
  const square = fitStage({ frameWidth: 1080, frameHeight: 1080, stageWidth: 838, stageHeight: 540 });
  assert.ok(Math.abs(838 * square.scale - 1080 * 0.92) < 0.001, "fills the width, with a margin");
  assert.ok(Math.abs(square.x - (1080 - 838 * square.scale) / 2) < 0.001);
  const wide = fitStage({ frameWidth: 1200, frameHeight: 628, stageWidth: 838, stageHeight: 540 });
  assert.ok(540 * wide.scale <= 628 && 838 * wide.scale <= 1200, "never cropped");
  assert.deepEqual(fitStage({ frameWidth: 1080, frameHeight: 1080, stageWidth: 0, stageHeight: 0 }), { scale: 1, x: 0, y: 0 });
});

test("the page reads only the public model, draws its root alone, and is not in the phone app", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const page = read("../../linkPreview/LinkPreviewApp.jsx");
  const entry = read("../../main.jsx");
  assert.match(page, /credentials: "omit"/);
  assert.doesNotMatch(page, /axios/, "no session requests from the render page");
  assert.match(page, /id="rora-preview-root"/);
  assert.match(page, /<SharedVerseCard card=\{model\} \/>/, "the share overlay's own Verse widget");
  assert.match(page, /<SharePacketPreview packet=\{model\} \/>/, "the share overlay's own post card (JoinedFeedPost)");
  assert.match(entry, /const LinkPreviewApp = import\.meta\.env\.VITE_MOBILE_BUNDLED !== '1' && window\.location\.pathname\.startsWith\('\/__preview\/'\)/);
  assert.match(entry, /LinkPreviewApp \? <Suspense fallback=\{null\}><LinkPreviewApp \/><\/Suspense>/, "rendered alone, before any provider");
  assert.doesNotMatch(read("../../linkPreview/linkPreview.css"), /logo/i);
});
