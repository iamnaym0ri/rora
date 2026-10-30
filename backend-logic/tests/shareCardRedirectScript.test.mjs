// PS-SEC-WEB-400 (server half): the share card's redirect is android's external
// script (rora-frontend/public/share-card-redirect.js) from the public web
// origin, never inline JS, and the share HTML carries its own CSP with no
// 'unsafe-inline'. The REAL public entry route over isolated inputs.
import express from 'express';
import request from 'supertest';
import { describe, expect, test, vi } from 'vitest';

vi.mock('../shared/db.js', () => ({ supabase: { from: () => { throw new Error('no db in this test'); }, rpc: async () => ({ data: null, error: null }) } }));
const service = await import('../shareArch/shareService.js');
const meta = await import('../shareArch/shareMetaHtml.js');
const { publicEntryRouter } = await import('../shareArch/shareController.js');
vi.spyOn(service, 'recordShareOpen').mockResolvedValue(undefined);

process.env.FRONTEND_ORIGIN = 'https://rorasocial.com';
const app = express(); app.use('/s', publicEntryRouter);
const DISCORD = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';
const INLINE_SCRIPT = /<script(?![^>]*\bsrc=)[^>]*>/i;

describe('share card redirect without inline script (400)', () => {
  test('every builder emits the external script from the public origin and no inline script', () => {
    const origin = 'https://rorasocial.com';
    const pages = [
      meta.buildShareMetaHtml({ type: 'verse-post', title: 'T', description: 'D', canonicalUrl: `${origin}/s/verse-post/1/t` }, `${origin}/s/verse-post/1/t`, { origin }),
      meta.buildVerseCardHtml({ verse: { name: 'V' }, canonicalUrl: `${origin}/s/verse-post/2/x`, origin }),
      meta.buildGenericShareHtml({ canonicalUrl: `${origin}/s/post/3/x`, origin }),
    ];
    for (const html of pages) {
      expect(html).toContain('<script src="https://rorasocial.com/share-card-redirect.js" defer></script>');
      expect(html).not.toMatch(INLINE_SCRIPT);
      expect(html).not.toContain('location.replace');
      expect(html).toContain('rora_web=1');
    }
  });

  test('the CSP allows scripts only from the public origin (no inline, no eval); an unset or odd origin falls back to self', () => {
    const csp = meta.shareCardCsp('https://rorasocial.com');
    expect(csp).toContain("script-src https://rorasocial.com");
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval/);
    expect(meta.shareCardCsp('')).toContain("script-src 'self'");
    expect(meta.shareCardCsp('javascript:alert(1)')).toContain("script-src 'self'");
  });

  test('the real public entry route sends the card with that CSP header, and an error page too', async () => {
    const spy = vi.spyOn(service, 'resolveShare').mockResolvedValue({ type: 'verse-post', id: 3460, title: 'T', description: 'D',
      canonicalUrl: 'https://rorasocial.com/s/verse-post/3460/t' });
    const ok = await request(app).get('/s/verse-post/3460/t').set('User-Agent', DISCORD);
    expect(ok.status).toBe(200);
    expect(ok.headers['content-security-policy']).toBe(meta.shareCardCsp('https://rorasocial.com'));
    expect(ok.text).not.toMatch(INLINE_SCRIPT);
    spy.mockRejectedValue(new Error('synthetic failure'));
    const failed = await request(app).get('/s/verse-post/3461/t').set('User-Agent', DISCORD);
    expect(failed.headers['content-security-policy']).toBe(meta.shareCardCsp('https://rorasocial.com'));
    spy.mockRestore();
  });
});
