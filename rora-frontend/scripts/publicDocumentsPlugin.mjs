import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

// #2962 (owner, 4 Dec 2026, option B): the static legal pages render the pair in effect at build time
// (publicDocumentsEntry.jsx, legalPairInEffect), replacing the #2956 build-date pin. Nothing in them comes from the
// clock beyond that day boundary: the app frame (with its "© <year>" line and its "Loading the version in effect…"
// state) is never prerendered, and the build fails if it ever is.
export const PUBLIC_DOCUMENTS_FORBIDDEN = [/©/, /Loading the version in effect/, /class="info-page/];

export function publicDocumentsLogLine(pair) {
  return `public documents prerendered with the pair in effect: ${pair.current.terms}, ${pair.current.privacy}`
    + (pair.switched ? ` (in effect since ${pair.effectiveDate})` : '');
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
    const { renderPublicDocument, settlePublicDocumentsSelection } = await renderer.ssrLoadModule('/scripts/publicDocumentsEntry.jsx');
    const pair = await settlePublicDocumentsSelection();
    const results = [];
    if (!template.includes('<div id="root"></div>')) throw new Error('Public document root placeholder missing');
    for (const route of await publicDocumentRoutes(root)) {
      const markup = renderPublicDocument(route.url);
      const title = markup.match(/<h1>(.*?)<\/h1>/s)?.[1];
      if (!title || !markup.includes('<section')) throw new Error(`Empty public document: ${route.url}`);
      const forbidden = PUBLIC_DOCUMENTS_FORBIDDEN.find(pattern => pattern.test(markup));
      if (forbidden) throw new Error(`Public document ${route.url} rendered the app frame (${forbidden}): its bytes would follow the clock`);
      const html = template.replace('<div id="root"></div>', () => `<div id="root">${markup}</div>`)
        .replace(/<title>.*?<\/title>/s, () => `<title>${title} · Rora</title>`)
        .replace('</head>', '<link rel="stylesheet" href="/public-documents.css"></head>');
      results.push({ ...route, html });
    }
    results.pair = pair;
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
      const results = await renderPublicDocuments(root, template);
      for (const result of results) {
        this.emitFile({ type: 'asset', fileName: result.fileName, source: result.html });
      }
      // #2962: said on every website build, so which revision the static pages carry is never a guess.
      console.log(publicDocumentsLogLine(results.pair));
    },
  };
}
