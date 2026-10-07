import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { shareContentSchema } from "../roraArch/schemas/shareContentSchema.js";
import { mainMessageForwardSchema } from "../roraArch/schemas/mainMessageMutationSchema.js";

const content = { contentId: 9, contentType: "post" };
assert.equal(shareContentSchema.safeParse({ ...content, friendId: 2 }).success, true);
assert.equal(shareContentSchema.safeParse({ ...content, threadId: 12 }).success, true);
assert.equal(shareContentSchema.safeParse(content).success, false);
assert.equal(shareContentSchema.safeParse({ ...content, friendId: 2, threadId: 12 }).success, false);

const forward = { sourceThreadId: 1, messageId: 8 };
assert.equal(mainMessageForwardSchema.safeParse({ ...forward, targetUserId: 2 }).success, true);
assert.equal(mainMessageForwardSchema.safeParse({ ...forward, targetThreadId: 3 }).success, true);
assert.equal(mainMessageForwardSchema.safeParse(forward).success, false);
assert.equal(mainMessageForwardSchema.safeParse({ ...forward, targetUserId: 2, targetThreadId: 3 }).success, false);

const [service, feed, model, controller] = await Promise.all([
  readFile(new URL("../roraArch/services/messagingService.js", import.meta.url), "utf8"),
  readFile(new URL("../roraArch/services/feedInteractionService.js", import.meta.url), "utf8"),
  readFile(new URL("../roraArch/models/messagingModel.js", import.meta.url), "utf8"),
  readFile(new URL("../roraArch/mainController.js", import.meta.url), "utf8"),
]);

assert.match(controller, /messages\/forward/);
assert.match(service, /findMessageForParticipant/);
assert.match(service, /forwardedFrom/);
// Media safety M04.6: a forward re-stages each attachment as a new admitted object.
assert.match(service, /restageForwardAttachment/);
assert.match(service, /validateFriendDestinations/);
assert.match(service, /at least two friends/);
assert.match(service, /participantProfiles/);
assert.match(feed, /getThreadForUser\(userId, numericThreadId/);
assert.match(feed, /projectJoinedVerseRecipeContent/);
assert.match(feed, /navTarget: canonicalNavTarget \|\| navTarget \|\| null/);
assert.match(feed, /messageSignalModel[\s\S]*signalUnread/);
assert.match(model, /do not leave an inaccessible orphan/i);

console.log("messageInternalSharing.contract: 19/19 passed");
