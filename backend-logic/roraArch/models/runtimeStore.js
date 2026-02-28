import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_DIR = path.resolve(__dirname, "../../.runtime");

async function ensureDir() {
  await fs.mkdir(STORE_DIR, { recursive: true });
}

function storePath(name) {
  return path.join(STORE_DIR, `${name}.json`);
}

export async function readStore(name, fallbackValue) {
  await ensureDir();
  const file = storePath(name);
  try {
    const raw = await fs.readFile(file, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error?.code === "ENOENT") return fallbackValue;
    throw error;
  }
}

export async function writeStore(name, value) {
  await ensureDir();
  const file = storePath(name);
  await fs.writeFile(file, JSON.stringify(value, null, 2), "utf8");
  return value;
}
