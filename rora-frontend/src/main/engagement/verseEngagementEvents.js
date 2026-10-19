export const openVerseEngagement = (verseId, mode = 'comments') => {
  if (/^[1-9]\d*$/.test(String(verseId))) window.dispatchEvent(new CustomEvent('rora:verse-engagement', { detail: { verseId: String(verseId), mode } }));
};
