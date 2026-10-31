import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Verse hold fixture is serve-only');
  const config = base(env);
  return { ...config, plugins: [...config.plugins, {
    name: 'local-chatblock-realtime',
    resolveId(source, importer) {
      if (source.endsWith('/roraRealtimeAdapter.js') && importer?.replaceAll('\\', '/').endsWith('/chatBlock.jsx')) return '\0fixture-chat-realtime';
    },
    load(id) { if (id === '\0fixture-chat-realtime') return 'export const subscribeToVerseChat = () => ({ unsubscribe() {} });'; },
  }], server: { ...config.server, host: '127.0.0.1', port: 4233, strictPort: true, proxy: {} } };
};
