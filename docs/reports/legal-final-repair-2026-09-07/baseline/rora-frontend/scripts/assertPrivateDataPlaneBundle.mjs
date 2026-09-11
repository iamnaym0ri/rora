import { readdir, readFile, stat } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";

const root = resolve(process.cwd(), "dist");
const textExtensions = new Set([".css", ".html", ".js", ".json", ".map", ".svg"]);

async function collectTextFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectTextFiles(path));
    else if (entry.isFile() && textExtensions.has(extname(entry.name))) files.push(path);
  }
  return files;
}

try {
  if (!(await stat(root)).isDirectory()) throw new Error("dist is not a directory");
} catch {
  console.error("Private-data-plane bundle assertion failed: dist/ is missing; run the production build first.");
  process.exit(1);
}

const configuredValues = [
  ["configured provider URL", process.env.VITE_SUPABASE_URL],
  ["configured provider public key", process.env.VITE_SUPABASE_ANON_KEY],
].filter(([, value]) => String(value || "").trim().length >= 8);

const forbiddenPatterns = [
  ["managed provider hostname", /[a-z0-9-]+\.supabase\.co/i],
  ["private Storage hostname", /data\.rorasocial\.com/i],
  ["direct Storage object path", /\/storage\/v1\/object\//i],
  ["provider postgres-change client", /postgres_changes/i],
  ["provider socket join marker", /phx_join/i],
  ["provider browser client", /SupabaseClient/i],
  ["provider realtime package", /@supabase\/realtime-js/i],
];

const files = await collectTextFiles(root);
const failures = [];
let bytes = 0;
let gatewayMarkerFound = false;

for (const file of files) {
  const source = await readFile(file, "utf8");
  bytes += Buffer.byteLength(source);
  if (source.includes("/rora/realtime/v1/stream")) gatewayMarkerFound = true;
  // The application gateway route legitimately contains `/realtime/v1`.
  // Mask that exact prefix, then reject any provider-style direct remainder.
  const directRealtimeSurface = source.replaceAll("/rora/realtime/v1", "/rora/__gateway_v1");
  if (/\/realtime\/v1(?:\/|[?"'])/i.test(directRealtimeSurface)) {
    failures.push({ label: "direct provider realtime path", file });
  }
  for (const [label, pattern] of forbiddenPatterns) {
    if (pattern.test(source)) failures.push({ label, file });
  }
  for (const [label, value] of configuredValues) {
    if (source.includes(String(value).trim())) failures.push({ label, file });
  }
}

const realtimeExpected = ["1", "true"].includes(
  String(process.env.VITE_RORA_REALTIME || "").trim().toLowerCase()
);
if (realtimeExpected && !gatewayMarkerFound) {
  failures.push({ label: "Rora gateway stream marker missing from enabled build", file: root });
}

if (failures.length > 0) {
  console.error(`Private-data-plane bundle assertion failed (${failures.length} finding(s)):`);
  for (const finding of failures) {
    console.error(`- ${finding.label}: ${relative(process.cwd(), finding.file)}`);
  }
  process.exit(1);
}

console.log(`Private-data-plane bundle assertion passed: ${files.length} text assets, ${bytes} bytes, 0 forbidden findings.`);
