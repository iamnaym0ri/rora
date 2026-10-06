import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildDeepLinkOrigin, deepLinkDestinationState, deepLinkRestoreState, resolveDeepLinkOrigin } from "../utils/deepLinkReturn.js";
import { resolveVersePreviewReturn } from "../utils/versePreviewRoute.js";

/**
 * Shared content opened from a DM comes back to the conversation (8B W-A step 7: a shared Verse link opened from a
 * DM came back without the conversation or its place). Messages writes its snapshot (messageThreadReturn: the thread,
 * the open phone view, the message being read) into its own history entry before every exit, and hands it to the
 * destination's return path: a Verse's Main deep-link origin, the Verse preview's origin, a profile's returnTo.
 *
 * Run: node --test src/main/contracts/sharedContentReturn.test.mjs
 */

const section = readFileSync(new URL("../messages/MessagesSection.jsx", import.meta.url), "utf8");
const snapshot = { messageThreadReturn: { token: "t1", mode: "main", threadId: "2", phoneThreadOpen: true, scrollFromBottom: 1800, scrollAnchor: { messageId: "161", offset: -15 } } };

test("one snapshot step, shared by every way out of a conversation", () => {
  assert.match(section, /const rememberConversationReturn = useCallback\(\(\) => \{[\s\S]*?messageThreadReturn: \{[\s\S]*?scrollAnchor: readReadingAnchor\(chatBodyRef\.current\),[\s\S]*?navigate\(path, \{ replace: true, state \}\);\s*return \{ path, state \};/);
  assert.match(section, /const openProfileFromConversation = useCallback\(\(userId, username = ""\) => \{\s*const \{ path, state \} = rememberConversationReturn\(\);/);
});

test("a shared Verse post: the Verse's Main deep-link origin carries the conversation's snapshot", () => {
  const fn = section.slice(section.indexOf("const deepLinkToVersePost"), section.indexOf("const joinVerseForSharedPost"));
  assert.match(fn, /const conversation = rememberConversationReturn\(\);/);
  assert.match(fn, /rememberDeepLinkOrigin\(buildDeepLinkOrigin\(\{[\s\S]*?state: conversation\.state,[\s\S]*?\}\)\)/);
  assert.match(fn, /state: deepLinkDestinationState\(origin,/);
  // What the Verse does on Back (verseNav returnToDeepLinkOrigin): navigate to the origin with deepLinkRestoreState.
  const origin = buildDeepLinkOrigin({ pathname: "/main/messages", search: "", hash: "", state: snapshot });
  const destination = deepLinkDestinationState(origin, { verseId: 7 });
  const resolved = resolveDeepLinkOrigin(destination);
  assert.equal(resolved.path, "/main/messages");
  assert.deepEqual(deepLinkRestoreState(resolved).messageThreadReturn, snapshot.messageThreadReturn);
});

test("a shared Verse: the preview returns to this conversation with its snapshot", () => {
  assert.match(section, /navigate\(buildVersePreviewPath\(slug\), \{\s*state: \{ versePreviewOrigin: \{ kind: "messages", path: conversation\.path, state: conversation\.state \} \},/);
  const back = resolveVersePreviewReturn({ versePreviewOrigin: { kind: "messages", path: "/main/messages", state: snapshot } });
  assert.deepEqual([back.to, back.replace], ["/main/messages", true]);
  assert.deepEqual(back.state.messageThreadReturn, snapshot.messageThreadReturn);
});

test("a shared Main post: the owner's profile returns to this conversation", () => {
  assert.match(section, /const \{ path, state \} = rememberConversationReturn\(\);\s*await openProfileForUser\(ownerUserId, \{ \.\.\.\(search \? \{ search \} : \{\}\), returnTo: \{ section: "messages", path, state \} \}\);/);
});
