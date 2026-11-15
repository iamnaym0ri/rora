// Release 2.2.19e: Create Verse drafts live on this device only, in IndexedDB, one record per draft and each record
// tagged with the account that made it. Nothing here is sent to Rora: a draft is the person's unfinished form, and
// it reaches the server only when they press Assemble, exactly as before.
//
// Images are kept as bytes (ArrayBuffer) with their name, type and position rather than as Blob or File objects:
// bytes clone into IndexedDB on every WebView Rora ships in, where stored Blobs have a history of failing.
// Another account signed in on the same device never sees these rows (every read filters by account), and when Rora
// learns the signed-in account no longer exists, that account's drafts are removed (the onReset observer below).
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";
import { DRAFT_IMAGE_SLOTS } from "./verseDraftLogic.js";

const DB_NAME = "rora.verse-drafts.v1";
const STORE = "drafts";

const unavailable = () => new Error("Drafts are not available on this device right now.");

export function createVerseDraftStore({ indexedDB = globalThis.indexedDB, timeoutMs = 8000 } = {}) {
  let opening = null;

  function open() {
    if (!indexedDB) return Promise.reject(unavailable());
    opening ??= new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => { settled = true; reject(unavailable()); }, timeoutMs);
      let request;
      try { request = indexedDB.open(DB_NAME, 1); } catch { clearTimeout(timer); reject(unavailable()); return; }
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("account", "account", { unique: false });
      };
      request.onerror = request.onblocked = () => { clearTimeout(timer); settled = true; reject(unavailable()); };
      request.onsuccess = () => {
        clearTimeout(timer);
        const database = request.result;
        if (settled) { database.close(); return; }
        database.onversionchange = () => { database.close(); opening = null; };
        resolve(database);
      };
    }).catch((error) => { opening = null; throw error; });
    return opening;
  }

  async function run(mode, work) {
    const database = await open();
    return new Promise((resolve, reject) => {
      let value;
      let tx;
      try { tx = database.transaction(STORE, mode); } catch { reject(unavailable()); return; }
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(tx.error || unavailable());
      try { work(tx.objectStore(STORE), (next) => { value = next; }); } catch (error) {
        try { tx.abort(); } catch { /* already finished */ }
        reject(error);
      }
    });
  }

  const owned = (row, account) => Boolean(row && account && row.account === String(account));

  return {
    available: () => Boolean(indexedDB),
    async list(account) {
      if (!account) return [];
      const rows = await run("readonly", (store, set) => {
        const request = store.index("account").getAll(String(account));
        request.onsuccess = () => set(request.result || []);
      });
      return (rows || []).filter((row) => owned(row, account))
        .sort((left, right) => Number(right.updatedAt || 0) - Number(left.updatedAt || 0));
    },
    async get(account, id) {
      if (!account || !id) return null;
      const row = await run("readonly", (store, set) => {
        const request = store.get(String(id));
        request.onsuccess = () => set(request.result || null);
      });
      return owned(row, account) ? row : null;
    },
    async put(account, record) {
      if (!account || !record?.id) throw unavailable();
      await run("readwrite", (store) => { store.put({ ...record, account: String(account) }); });
    },
    /** Removes the given drafts of this account; ids that belong to another account are left alone. */
    async remove(account, ids) {
      const wanted = new Set([].concat(ids || []).map(String));
      if (!account || !wanted.size) return;
      await run("readwrite", (store) => {
        const request = store.index("account").openCursor(String(account));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          if (wanted.has(String(cursor.value?.id))) cursor.delete();
          cursor.continue();
        };
      });
    },
    async removeAll(account) {
      if (!account) return;
      await run("readwrite", (store) => {
        const request = store.index("account").openCursor(String(account));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          cursor.delete();
          cursor.continue();
        };
      });
    },
  };
}

export const verseDraftStore = createVerseDraftStore();

nativeSessionBoundary.onReset(({ previousAccount, reason }) => {
  if (reason === "account_missing" && previousAccount) verseDraftStore.removeAll(previousAccount).catch(() => {});
});

// ---------------------------------------------------------------------------------------------- form <-> record ---

const bytesCache = new WeakMap();
function fileBytes(file) {
  if (!bytesCache.has(file)) bytesCache.set(file, file.arrayBuffer());
  return bytesCache.get(file);
}

/** The form's image slot ({ file, url, position }) as a stored image, or null. */
async function storedImage(visual) {
  const file = visual?.file;
  if (!file || typeof file.arrayBuffer !== "function") return null;
  return {
    data: await fileBytes(file),
    name: String(file.name || ""),
    type: String(file.type || ""),
    lastModified: Number(file.lastModified) || Date.now(),
    position: visual.position ? { x: Number(visual.position.x) || 0, y: Number(visual.position.y) || 0 } : null,
  };
}

/** A stored image back as a File the form (and Assemble's upload) can use. */
export function restoredFile(image) {
  if (!image?.data) return null;
  try {
    return new File([image.data], image.name || "image", { type: image.type || "", lastModified: image.lastModified });
  } catch {
    const blob = new Blob([image.data], { type: image.type || "" });
    Object.defineProperty(blob, "name", { value: image.name || "image" });
    return blob;
  }
}

/** The record for the current form. `visuals` is { hero, background, search } in the form's own shape. */
export async function draftRecord({ id, createdAt, fields, visuals, now = Date.now() }) {
  const images = {};
  for (const slot of DRAFT_IMAGE_SLOTS) images[slot] = await storedImage(visuals?.[slot]);
  return {
    id,
    v: 1,
    createdAt: createdAt || now,
    updatedAt: now,
    name: String(fields?.name || ""),
    slug: String(fields?.slug || ""),
    slugManual: Boolean(fields?.slugManual),
    privacy: String(fields?.privacy || "invite_only"),
    description: String(fields?.description || ""),
    images,
  };
}
