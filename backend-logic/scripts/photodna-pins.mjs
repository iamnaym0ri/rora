#!/usr/bin/env node
// Round 2.2.6 S-02 owner tool: print the PHOTODNA_RUNTIME_PINS line for the files in a folder.
//
//   node backend-logic/scripts/photodna-pins.mjs <folder>
//
// The owner runs this LOCALLY on the folder holding the files they upload to the private bucket
// `photodna-runtime` (their hasher.mjs, the SDK's WebAssembly files and selfcheck.jpg). It reads only the regular
// files directly in that folder, hashes each with SHA-256 and prints one line, `PHOTODNA_RUNTIME_PINS=name=sha256,...`,
// sorted by name, which the owner sets as the Railway variable. It uploads nothing, sends nothing anywhere and
// prints no file contents. Agents never run it on the SDK files (licence).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const REQUIRED = ["hasher.mjs", "selfcheck.jpg"];
const dir = process.argv[2];
if (!dir) { process.stderr.write("usage: node photodna-pins.mjs <folder>\n"); process.exit(2); }
const names = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name).sort();
const unusable = names.filter((n) => !NAME.test(n) || n.includes(".."));
if (unusable.length) { process.stderr.write(`rename these files (letters, digits, . _ - only): ${unusable.join(", ")}\n`); process.exit(1); }
const missing = REQUIRED.filter((n) => !names.includes(n));
if (missing.length) { process.stderr.write(`missing required files: ${missing.join(", ")}\n`); process.exit(1); }
const pins = names.map((n) => `${n}=${crypto.createHash("sha256").update(fs.readFileSync(path.join(dir, n))).digest("hex")}`);
process.stdout.write(`PHOTODNA_RUNTIME_PINS=${pins.join(",")}\n`);
