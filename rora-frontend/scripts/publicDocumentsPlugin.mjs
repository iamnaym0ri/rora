import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

// #2956 (4 Dec 2026, coordinator option A): the static legal pages are prerendered AS OF 2026-12-01 12:00 UTC.
// From 00:00 UTC on 2 Dec (the bundled upcoming pair's effective date) the readers wait for the server's answer
// (legalSelectionPending, #2700), and a build has no server: the "Loading the version in effect…" frame needs an
// AuthProvider and every website build failed. Pinning the prerender's clock keeps the emitted pages byte-identical to
// the ones live since 1 Dec (phone freeze: no re-record); the app shows the server's pair once it loads. Rendering
// the revision in effect instead (option B) is the owner's follow-up. The pin is loud: one build log line, and the
// build fails (assertPublicDocumentsPinCurrent) as soon as any other revision takes effect after the pin.
export const PUBLIC_DOCUMENTS_AS_OF = '2026-12-01T12:00:00Z';
/** The one effective date the pin was set for: the pair that took effect on 2 Dec 2026 (and its superseded drafts). */
export const PUBLIC_DOCUMENTS_PINNED_FOR = '2026-12-02';
export const PUBLIC_DOCUMENTS_PIN_LOG = 'public documents prerendered as of 2026-12-01 (pinned)';

export function assertPublicDocumentsPinCurrent(catalog) {
  const asOf = PUBLIC_DOCUMENTS_AS_OF.slice(0, 10);
  const later = Object.values(catalog?.documents || {})
    .filter(doc => typeof doc?.effectiveDate === 'string' && doc.effectiveDate > asOf && doc.effectiveDate !== PUBLIC_DOCUMENTS_PINNED_FOR);
  if (later.length) {
    throw new Error(`Public documents are prerendered as of ${asOf} (pinned, #2956), but ${later.map(doc => `${doc.id} takes effect ${doc.effectiveDate}`).join('; ')}: `
      + 'the static legal pages would keep showing an older revision. Re-decide the pin (render the revision in effect) before shipping this catalog.');
  }
}

export const publicDocumentPaths = [
  '/terms', '/privacy', '/contact', '/child-safety', '/delete-account',
  '/community-guidelines', '/legal/history', '/legal/upcoming',
];

export async function publicDocumentRoutes(root) {
  const catalog = JSON.parse(await readFile(new URL('../shared/legal/catalog.json', root), 'utf8'));
  const notices = JSON.parse(await readFile(new URL('src/pages/legal/archive/notices.json', root), 'utf8'));
  const routes = publicDocumentPaths.map(url => ({ url, fileName: `public-legal${url}.html` }));
  for (const doc of Object.values(catalog.documents)) {
    const key = doc.id.split(':').at(-1);
    if (!/^[a-f0-9]{16}$/.test(key)) throw new Error('Invalid public document identifier');
    routes.push({ url: `/legal/history?document=${encodeURIComponent(doc.id)}`, fileName: `public-legal/legal/history/${key}.html` });
    if (Object.values(catalog.upcoming || {}).includes(doc.id)) {
      routes.push({ url: `/legal/upcoming?document=${encodeURIComponent(doc.id)}`, fileName: `public-legal/legal/upcoming/${key}.html` });
    }
  }
  for (const notice of notices) {
    if (!/^[a-z0-9-]+$/.test(notice.id)) throw new Error('Invalid public notice identifier');
    routes.push({ url: `/legal/history?document=${notice.id}`, fileName: `public-legal/legal/history/${notice.id}.html` });
  }
  return routes;
}

export async function renderPublicDocuments(root, template) {
  // This isolated transform server never listens or loads .env files. Only
  // public, build-pinned content is rendered; no AuthProvider or API is run.
  const renderer = await createServer({
    root: fileURLToPath(root), configFile: false, envFile: false,
    plugins: [react()], server: { middlewareMode: true, watch: null, hmr: false },
    appType: 'custom', logLevel: 'error',
  });
  try {
    assertPublicDocumentsPinCurrent(JSON.parse(await readFile(new URL('../shared/legal/catalog.json', root), 'utf8')));
    const { renderPublicDocument } = await renderer.ssrLoadModule('/scripts/publicDocumentsEntry.jsx');
    const results = [];
    if (!template.includes('<div id="root"></div>')) throw new Error('Public document root placeholder missing');
    for (const route of await publicDocumentRoutes(root)) {
      // The pin covers only this synchronous render (#2956); the build's own clock is never changed.
      const realNow = Date.now;
      Date.now = () => Date.parse(PUBLIC_DOCUMENTS_AS_OF);
      let markup;
      try { markup = renderPublicDocument(route.url); } finally { Date.now = realNow; }
      const title = markup.match(/<h1>(.*?)<\/h1>/s)?.[1];
      if (!title || !markup.includes('<section')) throw new Error(`Empty public document: ${route.url}`);
      const html = template.replace('<div id="root"></div>', () => `<div id="root">${markup}</div>`)
        .replace(/<title>.*?<\/title>/s, () => `<title>${title} · Rora</title>`)
        .replace('</head>', '<link rel="stylesheet" href="/public-documents.css"></head>');
      results.push({ ...route, html });
    }
    return results;
  } finally { await renderer.close(); }
}

export function publicDocumentsPlugin() {
  let config;
  return {
    name: 'rora-public-documents', apply: 'build', enforce: 'post',
    configResolved(value) { config = value; },
    async generateBundle(_options, bundle) {
      if (config.mode === 'native-trial' || config.mode === 'legal-preview' || config.build.ssr) return;
      const template = bundle['index.html']?.source;
      if (typeof template !== 'string') throw new Error('Public document build requires index.html');
      const root = pathToFileURL(`${config.root}/`);
      for (const result of await renderPublicDocuments(root, template)) {
        this.emitFile({ type: 'asset', fileName: result.fileName, source: result.html });
      }
      // #2956: said on every website build, so the pin is never forgotten.
      console.log(PUBLIC_DOCUMENTS_PIN_LOG);
    },
  };
}
