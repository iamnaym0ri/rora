import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Unread fixture is serve-only');
  const config = base(env);
  return { ...config, plugins: [...config.plugins, {
    name: 'unread-local-signals', enforce: 'pre',
    transform(code, id) {
      if (id.replaceAll('\\', '/').endsWith('/src/main/lib/roraRealtimeAdapter.js')) return code.replace(
        'return bridge(roraTopics.messagesUnread(), { onEvent: onSignal, onResync: onSignal, onStatus });',
        'window.unreadFixture.subscriptions++; window.unreadFixture.signal = onSignal; return { unsubscribe() { window.unreadFixture.subscriptions--; } };');
    },
  }], server: { ...config.server, host: '127.0.0.1', port: 5218, strictPort: true, proxy: {} } };
};
