export const openVerseEngagement = (verseId, mode = 'comments', verse = null) => {
  if (/^[1-9]\d*$/.test(String(verseId))) window.dispatchEvent(new CustomEvent('rora:verse-engagement', { detail: { verseId: String(verseId), mode, verse } }));
};
