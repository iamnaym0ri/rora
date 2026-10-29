// External script for the server-rendered share card, compatible with script-src 'self'.
// The server must emit this script from the public web origin instead of inline JS.
(() => {
  try {
    const destination = document.querySelector('meta[property="al:web:url"]')?.content;
    if (!destination) return;
    const target = new URL(destination);
    const origins = new Set([location.origin, 'https://rorasocial.com', 'https://app.rorasocial.com']);
    const sharePath = /^\/s\/(?:(?:post|verse-post|verse)\/[1-9][0-9]{0,18}|profile\/[A-Za-z0-9._~%-]{1,192})(?:\/[^/]+)?\/?$/;
    if (!origins.has(target.origin) || target.username || target.password || target.hash
      || !sharePath.test(target.pathname) || target.searchParams.get('rora_web') !== '1'
      || target.href === location.href) return;
    location.replace(target.href);
  } catch { /* The existing plain link remains usable if metadata is missing or invalid. */ }
})();
