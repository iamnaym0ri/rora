/**
 * Bot / Crawler Detection — User-Agent sniffing for OG unfurl serving.
 *
 * Used by the public share entry route to decide whether to serve
 * crawler-friendly HTML with Open Graph metadata, or to bounce a real
 * human visitor to the SPA frontend.
 *
 * Intentionally pragmatic: covers the unfurlers Rora actually cares about
 * (Discord, X, Reddit, Slack, Telegram, Facebook, LinkedIn, WhatsApp,
 * Pinterest, generic OG fetchers) plus search crawlers. Avoids fingerprinting.
 */

const BOT_UA_FRAGMENTS = [
  // Social / chat unfurlers
  "discordbot",
  "twitterbot",
  "redditbot",
  "slackbot",
  "linkedinbot",
  "facebookexternalhit",
  "facebookcatalog",
  // MAIN-B5 C5-9.15: iMessage and Instagram fetch as Facebot; TikTok,
  // Mastodon and Bluesky preview links with their own fetchers.
  "facebot",
  "bytespider",
  "tiktok",
  "mastodon",
  "cardyb",
  "telegrambot",
  "whatsapp",
  "skypeuripreview",
  "pinterest",
  "tumblr",
  "vkshare",
  "snapchat",
  "iframely",
  "embedly",

  // Generic preview fetchers / OG fetchers
  "opengraph",
  "metainspector",
  "preview",
  "unfurl",

  // Search engine crawlers
  "googlebot",
  "bingbot",
  "duckduckbot",
  "yandexbot",
  "baiduspider",
  "applebot",
  "ahrefsbot",
  "semrushbot",

  // Generic bot / spider tokens
  "bot/",
  "spider",
  "crawler",
];

/**
 * Returns true if the user-agent string looks like a bot/crawler/unfurler.
 * Defaults to false (treat as human) when UA is missing — humans typically
 * always send a UA, while strict bots that omit it are rare and harmless to
 * treat as humans (they will just get the redirect).
 */
export function isBotUserAgent(userAgent) {
  const ua = String(userAgent || "").toLowerCase().trim();
  if (!ua) return false;
  for (const fragment of BOT_UA_FRAGMENTS) {
    if (ua.includes(fragment)) return true;
  }
  return false;
}
