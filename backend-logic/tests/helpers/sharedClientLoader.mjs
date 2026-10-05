// Module hooks for sharedClient.mjs (registered with node:module `register`).
//
// The shared client's plain modules are written for Vite: they read
// `import.meta.env` and import the app's configured axios from `../../axios.jsx`.
// Under these hooks, a module copied into a `rora-shared-client-*` directory and
// imported with `?device=<name>`:
//   - gets its own instance per device (the query is carried to every relative
//     import inside the copy), so two simulated phones never share a stream;
//   - reads `import.meta.env` from that device's environment object;
//   - imports that device's axios instance instead of `axios.jsx`.
// Nothing else in the source changes.

const MARK = "/rora-shared-client-";

export async function resolve(specifier, context, nextResolve) {
  const parent = context.parentURL || "";
  if (!parent.includes(MARK)) return nextResolve(specifier, context);
  const device = new URL(parent).searchParams.get("device") || "";
  if (/(^|\/)axios\.jsx$/.test(specifier)) {
    return { url: `rora-client-axios:${encodeURIComponent(device)}`, shortCircuit: true };
  }
  const resolved = await nextResolve(specifier, context);
  if (device && resolved.url.startsWith("file:") && resolved.url.includes(MARK)) {
    const url = new URL(resolved.url);
    url.search = `?device=${encodeURIComponent(device)}`;
    return { ...resolved, url: url.href, shortCircuit: true };
  }
  return resolved;
}

export async function load(url, context, nextLoad) {
  if (url.startsWith("rora-client-axios:")) {
    const device = decodeURIComponent(url.slice("rora-client-axios:".length));
    return { format: "module", shortCircuit: true, source: `export default globalThis.__roraSharedClient.axios(${JSON.stringify(device)});` };
  }
  if (url.startsWith("file:") && url.includes(MARK)) {
    const device = new URL(url).searchParams.get("device") || "";
    const loaded = await nextLoad(url, { ...context, format: "module" });
    const source = String(loaded.source).replaceAll("import.meta.env", `globalThis.__roraSharedClient.env(${JSON.stringify(device)})`);
    return { format: "module", shortCircuit: true, source };
  }
  return nextLoad(url, context);
}
