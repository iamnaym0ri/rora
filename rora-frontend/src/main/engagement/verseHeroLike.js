// Release 2.2.19 (owner item 13): the Verse preview's hero takes the card's double tap (VerseCardTapArea): it only
// ever likes, never unlikes, and the heart in the hero's stats pops. There is no single tap here: Enter and the stats
// keep their own taps. Until the Verse's counts are in, or where it cannot be liked, the hero ignores taps.
export function verseHeroLikeTap(verseId, model, fail) {
  return {
    enabled: Boolean(verseId && model?.item?.viewer?.canLike),
    maxDelay: 240,
    onDoubleTap: () => { void Promise.resolve(model.like({ want: true })).catch(error => fail?.(error?.message)); },
  };
}
