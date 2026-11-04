import { describe, it, expect, vi } from 'vitest';

vi.mock('../shared/db.js', () => ({ supabase: {} }));
vi.mock('../roraArch/contracts/verseMetadataRegistry.js', () => ({ getVerseMetadata: vi.fn() }));
import { buildMembershipPayload } from '../roraArch/services/verseMembershipPayloadService.js';
import { resolveVerseVisuals } from '../shared/storageUrl.js';

const counters = Object.fromEntries(['members', 'rooms', 'channels', 'posts', 'reports', 'accessRequests'].map(k => [k, new Map()]));
const hero = '/media/public/rora-media/verse/fixture/hero.jpg';
const background = '/media/public/rora-media/verse/fixture/background.jpg';
const gif = '/media/public/rora-media/verse/fixture/search.gif';
function identity(verse = {}, verseMeta = null) {
  return buildMembershipPayload({
    verse: { verse_id: 900, slug: 'fixture', template_key: 'aesthetic_club', recipeKey: 'aesthetic',
      is_predefined: false, status: 'active', builder_config: {}, ...verse },
    membership: { role: 'member', verse_id: 900 }, counters, verseMeta,
  }).identity;
}

describe('W-15: Overview card and panel share GIF / hero / black, never background', () => {
  it.each(['aesthetics', 'tech'])('predefined %s uses its projected configured GIF', slug => {
    const visuals = resolveVerseVisuals({ searchGifPath: `verse/${slug}/search.gif`, cacheBuster: 'fixture-2' });
    expect(visuals.searchGifUrl).toBeTruthy();
    const result = identity({ slug, is_predefined: true }, { visuals, heroImageUrl: hero, heroBackgroundUrl: background });
    expect(result.browseAnimationUrl).toBe(visuals.searchGifUrl);
    expect(result.carouselBackground).toEqual({ kind: 'banner', src: visuals.searchGifUrl });
  });
  it('predefined hero is retained when its GIF is absent', () => {
    expect(identity({ is_predefined: true }, { heroImageUrl: hero, heroBackgroundUrl: background }).carouselBackground)
      .toEqual({ kind: 'hero', src: hero });
  });
  it('instance GIF wins over predefined metadata and hero', () => {
    const result = identity({ is_predefined: true, builder_config: { showcase: { browseAnimationUrl: gif, heroImageUrl: hero } } },
      { visuals: { searchGifUrl: '/stock.gif' } });
    expect(result.carouselBackground).toEqual({ kind: 'banner', src: gif });
  });
  it('self-Verse hero serves both consumers even without a GIF', () => {
    const result = identity({ recipeKey: 'showcase', builder_config: { showcase: { heroImageUrl: hero, backgroundImageUrl: background } } });
    expect(result.browseAnimationUrl).toBeNull();
    expect(result.carouselBackground).toEqual({ kind: 'hero', src: hero });
  });
  it('canonical compiled hero outranks frozen instance configuration', () => {
    const result = identity({ surfaceAuthority: 'canonical', builderSurface: {},
      builder_config: { showcase: { browseAnimationUrl: '/frozen.gif' } }, heroUi: { heroImageUrl: hero } });
    expect(result.carouselBackground).toEqual({ kind: 'hero', src: hero });
  });
  it('self-Verse cannot borrow template art or the full-page background', () => {
    const result = identity({ builder_config: { showcase: { backgroundImageUrl: background } } },
      { visuals: { searchGifUrl: gif }, heroImageUrl: hero, heroBackgroundUrl: background });
    expect(result.browseAnimationUrl).toBeNull();
    expect(result.carouselBackground).toEqual({ kind: 'black', src: null });
  });
  it('predefined background alone still means black', () => {
    expect(identity({ is_predefined: true }, { heroBackgroundUrl: background }).carouselBackground)
      .toEqual({ kind: 'black', src: null });
  });
});
