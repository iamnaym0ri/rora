// Release 2.2.17, owner items 13, 23 and 25: confirmations use the Rora island, not the fixed line.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { islandNotice, newestIslandId } from "./appNoticeRouting.js";

const tap = { path: [{}] };
const header = { header: true };

test("a confirmation goes to the island whether it followed a tap or not (friend request, Settings save)", () => {
  assert.equal(islandNotice({ type: "success" }, tap, "Friend request sent"), true);
  assert.equal(islandNotice({ type: "success" }, header, "Saved"), true);
  assert.equal(islandNotice({ type: "blank" }, header, "Link copied"), true);
});

test("an error after a tap stays in place; an error with no tap goes to the island", () => {
  assert.equal(islandNotice({ type: "error" }, tap, "Couldn't save"), false);
  assert.equal(islandNotice({ type: "error" }, header, "Couldn't load"), true);
});

test("loading, empty and element messages keep their old placement", () => {
  assert.equal(islandNotice({ type: "loading" }, header, "Saving"), false);
  assert.equal(islandNotice({ type: "success" }, header, ""), false);
  assert.equal(islandNotice({ type: "success" }, header, { type: "span" }), false);
  assert.equal(islandNotice({ type: "custom" }, header, "x"), false);
});

test("only the newest visible island item stays", () => {
  const items = [
    { id: "a", createdAt: 1, visible: true },
    { id: "b", createdAt: 3, visible: true },
    { id: "c", createdAt: 5, visible: false },
  ];
  assert.equal(newestIslandId(items), "b");
  assert.equal(newestIslandId([]), null);
});

test("the host renders the island for routed notices and no longer uses the fixed line for them", () => {
  const host = readFileSync(new URL("./AppNoticeHost.jsx", import.meta.url), "utf8");
  assert.match(host, /islandItems\.map\(\(item\) => \(\s*<RoraConfirmation/);
  assert.match(host, /if \(islandItems\.includes\(item\)\) return null;/);
});
