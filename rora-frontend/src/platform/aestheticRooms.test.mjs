// Release 2.2.17, owner item 17: no rooms in the Aesthetic Verse. A stale room route must never count as an open
// detail, or the shell makes its content inert with nothing on top (a frozen screen).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AESTHETIC_ROOMS_ENABLED, isAestheticRoomRoute } from "../verses/aestheticPhone/aestheticRooms.js";

test("rooms are switched off in the Aesthetic Verse", () => {
  assert.equal(AESTHETIC_ROOMS_ENABLED, false);
});

test("a room route never counts as an open detail while rooms are off", () => {
  for (const route of [{ chatMode: "room" }, { activeRoomId: 7 }, { activeRoomKey: "general" }, {}]) {
    assert.equal(isAestheticRoomRoute(route), false, JSON.stringify(route));
  }
});

test("every room entry point and the picker are gated", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const nav = read("../verseNav.jsx");
  assert.equal((nav.match(/isAestheticPhone && !AESTHETIC_ROOMS_ENABLED/g) || []).length, 2, "OPEN_CHAT_ROOM and ENTER_CHAT_ROOM");
  const messages = read("../verses/aestheticPhone/AestheticPhoneMessages.jsx");
  assert.match(messages, /\{AESTHETIC_ROOMS_ENABLED \? \(<div\s+className="av-phone-messages-inbox__segments"/);
  assert.match(messages, /AESTHETIC_ROOMS_ENABLED && selectedSegment === "rooms"/);
  assert.match(messages, /const isRoomDetailOpen = isAestheticRoomRoute\(routeState\)/);
  const shell = read("../verses/aestheticPhone/AestheticPhoneShell.jsx");
  assert.match(shell, /return isAestheticRoomRoute\(\{/);
});
