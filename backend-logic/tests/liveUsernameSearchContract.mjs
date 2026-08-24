import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  escapeUsernameSearchPattern,
  normalizeUsernameSearchLimit,
  normalizeUsernameSearchQuery,
  rankUsernameMatches,
} from "../roraArch/contracts/userSearchContract.js";

assert.equal(normalizeUsernameSearchQuery("  @Manga_Orbit  "), "manga_orbit");
assert.equal(normalizeUsernameSearchQuery("bad search"), "");
assert.equal(normalizeUsernameSearchLimit(200), 20);
assert.equal(escapeUsernameSearchPattern("manga_orbit%"), "manga\\_orbit\\%");

const ranked = rankUsernameMatches([
  { id: 1, username: "my_manga" },
  { id: 2, username: "mangaorbit" },
  { id: 3, username: "MANGA" },
  { id: 4, username: "reader" },
], "manga", 3);
assert.deepEqual(ranked.map((row) => row.id), [3, 2, 1]);

const controllerPath = fileURLToPath(new URL("../roraArch/mainController.js", import.meta.url));
const modelPath = fileURLToPath(new URL("../roraArch/models/identityModel.js", import.meta.url));
const servicePath = fileURLToPath(new URL("../roraArch/services/identityService.js", import.meta.url));
const [controllerSource, modelSource, serviceSource] = await Promise.all([
  readFile(controllerPath, "utf8"),
  readFile(modelPath, "utf8"),
  readFile(servicePath, "utf8"),
]);

assert.ok(controllerSource.includes('router.get("/users/search", requireAuth'));
assert.ok(modelSource.includes('.ilike("username", pattern)'));
assert.ok(modelSource.includes('.select("id, username, name")'));
assert.ok(serviceSource.includes("getBidirectionalBlockedIds"));
assert.ok(serviceSource.includes("getRelationshipRows"));

console.log("live username search contract: ok");
