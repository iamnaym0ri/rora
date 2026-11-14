// Release 2.2.19 iMac fixture data, shared by the fixture page and the specs that answer its requests.
const stripes = (a, b, w = 800, h = 1000) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${a}"/>${Array.from({ length: 20 }, (_, i) => `<rect x="${i * 40}" width="20" height="${h}" fill="${b}"/>`).join('')}</svg>`)}`;
export const pictures = [stripes('#3a2a4a', '#c8a06a'), stripes('#20343a', '#9ad0c8')];
export const packet = {
  packetId: 'p-4870', verse: { verseKey: 'aesthetics', verseName: 'Aesthetic Verse', slug: 'aesthetics', recipeKey: 'aesthetic' },
  content: { contentId: '4870', contentType: 'verse_post', authorUsername: 'member', createdAt: '2026-11-13T19:27:00.000Z' },
  packetType: 'post', renderVariant: 'media',
  payload: { text: 'A warm room with plants and sunlight, saved for later.', stats: { likeCount: 2, commentCount: 0, shareCount: 1 },
    media: pictures.map(url => ({ url, type: 'image' })), mediaPresentation: { contentKind: 'image', mediaItems: pictures.map(url => ({ url, type: 'image' })) },
    actions: [{ key: 'like', endpoint: '/rora/main/x/like' }, { key: 'comment' }, { key: 'share' }, { key: 'enter_verse', endpoint: '/verse/aesthetics/feed/item?postId=4870' }] },
  enterVerseUrl: '/verse/aesthetics/feed/item?postId=4870', nav: { verseKey: 'aesthetics' }, meta: { isSaved: true },
};
