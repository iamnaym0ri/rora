// MAIN-B5 round 2, C5-2.04.1 (iMac finding #402): a shared /s/ link tapped
// inside a chat app's in-app browser must reach a person's path (the app, or
// the website), never the crawler card. Real crawlers keep the preview card.
//
// Evaluates the ACTUAL rora-frontend/vercel.json rewrites in order, with
// Vercel's conditions: every `has` must match, no `missing` may match, the
// first matching rewrite wins. User agents are representative fixtures (the
// iMac's constructed TikTok one included); no network.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { appHandoffUrl, buildGenericShareHtml } from '../shareArch/shareMetaHtml.js';

const config = JSON.parse(readFileSync(new URL('../../rora-frontend/vercel.json', import.meta.url), 'utf8'));

function condition(item, request) {
  // 2.2.19k S7: host conditions (the short hosts); a request without a host is rorasocial.com.
  if (item.type === 'host') return new RegExp(`^(?:${item.value})$`).test(request.host || 'rorasocial.com');
  if (item.type === 'query') {
    const value = request.query[item.key];
    return value !== undefined && (item.value === undefined || new RegExp(`^(?:${item.value})$`).test(value));
  }
  const value = request.headers[item.key.toLowerCase()];
  return value !== undefined && (item.value === undefined || new RegExp(`^(?:${item.value})$`).test(value));
}
// Vercel's path-to-regexp sources as regular expressions: `:name(pattern)`, `:name*`, `:name` and raw groups.
function sourcePattern(source) {
  if (source === '/s/:path*') return /^\/s\/.+/;
  return new RegExp(`^${source.replace(/\/:([A-Za-z]+)\*/g, '/(.*)').replace(/\/:([A-Za-z]+)(?=\()/g, '/').replace(/\/:([A-Za-z]+)/g, '/([^/]+)')}$`);
}
function route(path, ua, query = {}) {
  const request = { query, headers: { 'user-agent': ua } };
  for (const rule of config.rewrites) {
    const source = sourcePattern(rule.source);
    if (!source.test(path)) continue;
    if (!(rule.has || []).every((item) => condition(item, request))) continue;
    if ((rule.missing || []).some((item) => condition(item, request))) continue;
    return rule.destination.startsWith('https://api.rorasocial.com/s/') ? 'card' : rule.destination === '/index.html' ? 'site' : rule.destination;
  }
  return 'static';
}

const PEOPLE = {
  'iPhone TikTok in-app (iMac #402 fixture)': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 TikTok/47.1.0',
  'iPhone TikTok in-app (musical_ly)': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_47.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US BytedanceWebview/d8a21c6',
  'Android TikTok in-app WebView': 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UQ1A.240205.004; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36 trill_340103 BytedanceWebview/d8a21c6 TikTok 34.1.3',
  'iPhone Instagram in-app': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 451.0.0.37.103 (iPhone15,2; iOS 18_0; en_US; en; scale=3.00; 1179x2556)',
  'Android Instagram in-app': 'Mozilla/5.0 (Linux; Android 14; SM-S911B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Instagram 451.0.0.37.103 Android',
  'iPhone Snapchat in-app': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Snapchat/12.80.0.30 (like Safari/8617.1.17.10.10, panda)',
  'iPhone Pinterest in-app': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [Pinterest/iOS]',
  'Android WhatsApp in-app': 'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 WhatsApp/2.24.1',
  'iPhone Facebook in-app': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/450.0.0.38.108;FBBV/1;FBDV/iPhone15,2;FBMD/iPhone;FBSN/iOS;FBSV/17.0]',
  'iPhone X in-app': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/10.50',
  'iPhone Safari': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  'Android Chrome': 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'Desktop Chrome': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};
const CRAWLERS = {
  Discord: 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
  'X / Twitter': 'Twitterbot/1.0',
  Facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'iMessage previews': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0',
  Slack: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  Telegram: 'TelegramBot (like TwitterBot)',
  WhatsApp: 'WhatsApp/2.23.20.0 A',
  Snapchat: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0 Safari/537.36 Snap URL Preview Service; bot; snapchat; https://developers.snap.com/robots',
  Pinterest: 'Pinterest/0.2 (+https://www.pinterest.com/bot.html)',
  Pinterestbot: 'Mozilla/5.0 (compatible; Pinterestbot/1.0; +https://www.pinterest.com/bot.html)',
  'Google desktop': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'Google smartphone': 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  LinkedIn: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
  Bluesky: 'Mozilla/5.0 (compatible; Bluesky Cardyb/1.1; +mailto:support@bsky.app)',
  Mastodon: 'http.rb/5.1.1 (Mastodon/4.2.0; +https://mastodon.social/) Bot',
  ByteDance: 'Mozilla/5.0 (Linux; Android 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36 (compatible; Bytespider; spider-feedback@bytedance.com)',
  Reddit: 'Mozilla/5.0 (compatible; redditbot/1.0; +http://www.reddit.com/feedback)',
  Tumblr: 'Tumblr/14.0.835.186',
};

describe('C5-2.04.1 /s/ links: people get the site (then the app), crawlers get the card', () => {
  test.each(Object.entries(PEOPLE))('%s is a person', (_name, ua) => {
    for (const path of ['/s/post/123', '/s/verse-post/3452/slug', '/s/profile/fixture_owner', '/s/verse/303']) {
      expect(route(path, ua)).toBe('site');
    }
  });
  test.each(Object.entries(CRAWLERS))('%s gets the preview card', (_name, ua) => {
    expect(route('/s/post/123', ua)).toBe('card');
    expect(route('/s/profile/fixture_owner', ua)).toBe('card');
  });
  test('the web copy (rora_web=1) is never proxied, for crawlers or people; other paths never get a card', () => {
    for (const ua of [...Object.values(CRAWLERS), ...Object.values(PEOPLE)]) {
      expect(route('/s/post/123', ua, { rora_web: '1' })).toBe('site');
      expect(route('/main/feed', ua)).toBe('site');
    }
    expect(route('/.well-known/assetlinks.json', CRAWLERS.Discord)).toBe('static');
  });
  test('automatic deploys stay off', () => {
    expect(config.git).toEqual({ deploymentEnabled: false });
  });
});

describe('C5-2.04.1 the bounded content handoff (separate from the OAuth return)', () => {
  test.each([
    ['https://rorasocial.com/s/post/123', 'roratrial://link/s/post/123'],
    ['https://app.rorasocial.com/s/verse-post/3452/my-slug', 'roratrial://link/s/verse-post/3452'],
    ['https://rorasocial.com/s/verse/303', 'roratrial://link/s/verse/303'],
    ['https://rorasocial.com/s/profile/fixture_owner', 'roratrial://link/s/profile/fixture_owner'],
    ['https://rorasocial.com/s/profile/R%C3%B6ra', 'roratrial://link/s/profile/R%C3%B6ra'],
    ['https://rorasocial.com/s/post/123?rora_web=1#x', 'roratrial://link/s/post/123'],
  ])('%s → %s', (url, handoff) => expect(appHandoffUrl(url)).toBe(handoff));

  test.each([
    'https://evil.example/s/post/1', 'http://rorasocial.com/s/post/1', 'https://rorasocial.com:8443/s/post/1',
    'https://user@rorasocial.com/s/post/1', 'https://rorasocial.com/s/board/1', 'https://rorasocial.com/s/post/0',
    'https://rorasocial.com/s/post/12a', 'https://rorasocial.com/s/profile/a/b/c', 'https://rorasocial.com/main/feed',
    'roratrial://oauth/return', 'javascript:alert(1)', '',
  ])('refuses %s', (url) => expect(appHandoffUrl(url)).toBeNull());

  test('the card page offers the handoff above the web link and keeps the web redirect', () => {
    const html = buildGenericShareHtml({ canonicalUrl: 'https://rorasocial.com/s/post/123', origin: 'https://rorasocial.com' });
    expect(html).toContain('<a href="roratrial://link/s/post/123">Open in the Rora app</a>');
    expect(html).toContain('https://rorasocial.com/s/post/123?rora_web=1');
    const body = html.slice(html.indexOf('<body>'));
    expect(body.indexOf('roratrial://link')).toBeLessThan(body.indexOf('rora_web=1'));
    expect(buildGenericShareHtml({ canonicalUrl: 'https://rorasocial.com/s/board/1' })).not.toContain('roratrial://');
  });
});
