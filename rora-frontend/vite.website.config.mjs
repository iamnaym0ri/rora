import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import releaseConfig from './vite.config.js';
import { websiteCryptoPlugin } from './scripts/dev/websiteCrypto.mjs';

const LOCAL_SESSION_COOKIES = /^(?:XSRF-TOKEN|csrf_token|connect\.sid)=/;

export function developmentCookies(cookies, request, httpCookieHosts) {
  if (!Array.isArray(cookies) || request.socket?.encrypted || !request.headers?.host) return cookies;
  let hostname;
  try {
    hostname = new URL(`http://${request.headers.host}`).hostname;
  } catch {
    return cookies;
  }
  if (!httpCookieHosts.has(hostname)) return cookies;

  // Only the explicitly configured HTTP development host gets local cookie
  // attributes. Values, HttpOnly and expiry survive; upstream HTTPS and CSRF
  // validation are unchanged. All other cookies/hosts keep their attributes.
  return cookies.map(cookie => {
    if (!LOCAL_SESSION_COOKIES.test(cookie)) return cookie;
    return cookie.split(';')
      .filter(attribute => attribute.trim().toLowerCase() !== 'secure')
      .map(attribute => /^samesite\s*=\s*none$/i.test(attribute.trim()) ? ' SameSite=Lax' : attribute)
      .join(';');
  });
}

// Website development only. Production and native builds continue to load the
// released vite.config.js, including its source-integrity and document checks.
export default defineConfig(context => {
  const config = releaseConfig(context);
  const env = loadEnv(context.mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_');
  const target = context.command === 'serve' ? env.VITE_DEV_BACKEND_URL?.trim() : '';
  if (!target) return config;
  const httpCookieHosts = new Set(
    (env.VITE_DEV_HTTP_COOKIE_HOSTS || '').split(',').map(host => host.trim().toLowerCase()).filter(Boolean),
  );

  return {
    ...config,
    plugins: [...(config.plugins || []), websiteCryptoPlugin()],
    define: {
      ...config.define,
      'import.meta.env.VITE_BACKEND_URL': 'window.location.origin',
      'import.meta.env.VITE_API_BASE_URL': 'window.location.origin',
    },
    server: {
      ...config.server,
      proxy: Object.fromEntries(
        ['/rora/', '/verses/', '/api/', '/uploads/', '/media/'].map(prefix => [prefix, {
          target,
          changeOrigin: true,
          secure: true,
          cookieDomainRewrite: '',
          configure(proxy) {
            proxy.on('proxyRes', (response, request) => {
              const cookies = response.headers['set-cookie'];
              if (cookies) response.headers['set-cookie'] = developmentCookies(cookies, request, httpCookieHosts);
            });
          },
        }]),
      ),
    },
  };
});
