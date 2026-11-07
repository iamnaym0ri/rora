#!/usr/bin/env node

// Phase 4A-R4B §16E — source/bundle isolation for the mounted composer.
// Proves the reliable-send entrypoint enters the production bundle through ONE
// Switchboard branch, the composer components hold no transport/storage/UUID/
// persistence authority, the controller-owned identity stays in the controller,
// deterministic fixtures/harness never reach the production dist, the legacy
// sender remains reachable, and R5/R7 surfaces remain inactive.

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const frontend = path.resolve(here, "../../../../../../..");
const read = (rel) => fs.readFileSync(path.join(frontend, rel), "utf8");
const CH = "src/blocks/features/channel-hub";

const composerFrame = read(`${CH}/switchboard/SwitchboardComposerFrame.jsx`);
const messageList = read(`${CH}/switchboard/SwitchboardMessageList.jsx`);
const stage = read(`${CH}/switchboard/SwitchboardStage.jsx`);
const session = read(`${CH}/runtime/send/composerSession.js`);
const hook = read(`${CH}/runtime/send/useReliableComposer.js`);
const adapter = read(`${CH}/runtime/send/composerPresentationAdapter.js`);
const accessController = read(`${CH}/runtime/send/attachmentAccessController.js`);
const runtime = read(`${CH}/runtime/SwitchboardRuntime.jsx`);
const legacyChat = read("src/blocks/features/chatBlock.jsx");

const composerComponents = [composerFrame, messageList, stage].join("\n");
const r4bModules = [session, hook, adapter, accessController].join("\n");

const distAssets = path.join(frontend, "dist/assets");
const bundle = fs.existsSync(distAssets)
  ? fs.readdirSync(distAssets).filter((n) => n.endsWith(".js")).map((n) => fs.readFileSync(path.join(distAssets, n), "utf8")).join("\n")
  : "";

let passed = 0;
const failures = [];
function check(condition, message) {
  if (condition) passed += 1; else failures.push(message);
}

// 1 — composer components carry no transport/storage/identity authority
check(!composerComponents.includes("axios") && !composerComponents.includes("supabase") && !composerComponents.includes("createClient"), "composer components make no direct Axios/Supabase/storage call");
check(!composerComponents.includes("randomUUID") && !composerComponents.includes("crypto."), "composer components generate no action identity");
check(!composerComponents.includes("localStorage") && !composerComponents.includes("sessionStorage"), "composer components persist nothing");
check(!composerComponents.includes("useReducer"), "composer components add no second reducer/state machine");
check(!composerComponents.includes("/verses/chat/send"), "composer components never call the legacy uploader/sender");

// 2 — R4B binding modules persist nothing and generate no identity
check(!r4bModules.includes("localStorage") && !r4bModules.includes("sessionStorage"), "R4B session/hook/adapter/access modules persist nothing");
check(!session.includes("randomUUID") && !hook.includes("randomUUID") && !adapter.includes("randomUUID"), "R4B binding modules never generate an action UUID (controller owns identity)");

// 3 — files remain deliberate-open; inline images consume the authorized
// capability into a revocable local blob URL. No signed URL enters state.
check(
  messageList.includes("onLoadAttachmentPreview")
    && messageList.includes("preview.objectUrl")
    && messageList.includes('typeof onOpenAttachment === "function"')
    && messageList.includes("onOpenAttachment(messageId, attachment.attachmentId)"),
  "files use deliberate Open while image attachments render from authorized local previews",
);
check(
  accessController.includes("loadImageBlob(capability?.url")
    && accessController.includes("createObjectUrl(blob)")
    && !/state\.set\([^)]*capability[^)]*\.url/.test(accessController)
    && !/previews\.set\([^)]*capability[^)]*\.url/.test(accessController),
  "signed attachment capability is consumed immediately; observable preview state stores only a local blob URL",
);

// 4 — reliable entrypoint enters the bundle through ONE Switchboard branch
check((runtime.match(/useReliableComposer\(/g) || []).length === 1, "exactly one reliable composer mount in the runtime");
check(bundle.length === 0 || bundle.includes("channel-hub/messages/send"), "reliable-send transport is present in the production bundle");
check(bundle.length === 0 || bundle.includes("channel-hub/attachments/stage"), "attachment staging transport is present in the production bundle");

// 5 — deterministic fixtures / harness never reach the production dist
for (const marker of [
  "composerScenes", "__harness__", "harnessScenes", "field-notes.pdf", "99999999-9999", "SwitchboardHarnessApp",
  // R5B context fixtures/harness must also stay out of production.
  "contextScenes", "CHANNEL_HUB_CONTEXT_SCENES", "ContextHarnessApp", "FIXTURE_ONLY",
]) {
  check(bundle.length === 0 || !bundle.includes(marker), `production bundle excludes fixture/harness marker "${marker}"`);
}

// 6 — legacy sender remains reachable and unchanged in shape
check(legacyChat.includes('roomFailure.send(') && read("src/platform/roomOperations.js").includes("http.post('/verses/chat/send'"), "legacy Channel Hub sender remains reachable");

// 7 — R5B mounts exactly ONE context controller at the sanctioned owner; the
// R5/R7 dormancy for the dock stays truthful. (The R3B `people={null}` dormancy
// is intentionally ended here — R5B is the sanctioned mount.)
check((runtime.match(/useChannelHubContextSystems\(/g) || []).length === 1, "exactly one Context Systems controller mount in the runtime");
check(!runtime.includes("people={null}") && !runtime.includes("material={null}") && !runtime.includes("reference={null}"), "R5B replaces the R3B People/Material/Reference dormancy with the live context object");
check(bundle.length === 0 || bundle.includes("channel-hub/context/"), "the context endpoint edge is present in the production bundle (R5B mount)");
check(!runtime.toLowerCase().includes("secondarydock") && !composerComponents.toLowerCase().includes("secondarydock"), "no R7 secondary dock is mounted");

process.stdout.write(`${passed} passed, ${failures.length} failed\n`);
if (failures.length) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}
