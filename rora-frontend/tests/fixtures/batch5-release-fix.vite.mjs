import fixture from './batch5-post-chrome.vite.mjs';
export default env => ({ ...fixture(env), define: { ...fixture(env).define,
  'import.meta.env.VITE_MOBILE_BUNDLED': JSON.stringify('1'),
} });
