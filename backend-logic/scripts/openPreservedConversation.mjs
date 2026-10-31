// CS-3 (PS-SAFE-API-908): the owner's direct session only. Opens a preserved conversation's export for the
// CyberTipline report: the input is the JSON array of rows export_child_safety_conversation_v1 returned (root, a
// live privileged session, a purpose; the database logs the access); the output file holds the ids, times and
// text. It needs the backend's protected-data keys in its environment (the conversation codec). It prints counts
// only, never text, and writes nothing else.
//   node scripts/openPreservedConversation.mjs <export.json> <output.json>
import fs from "node:fs";
import { openPreservedConversation } from "../moderationArch/childSafety/preservedConversationText.js";

const [input, output] = process.argv.slice(2);
if (!input || !output || input === output) {
  process.stderr.write("usage: node scripts/openPreservedConversation.mjs <export.json> <output.json>\n");
  process.exit(2);
}
const opened = openPreservedConversation(JSON.parse(fs.readFileSync(input, "utf8")));
fs.writeFileSync(output, JSON.stringify(opened, null, 2) + "\n", { mode: 0o600, flag: "wx" });
const sealed = opened.messages.filter((m) => m.textSource === "sealed").length;
process.stdout.write(`opened ${opened.messages.length} messages (${sealed} from sealed copies) into ${output}\n`);
