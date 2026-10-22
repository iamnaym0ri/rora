// Device controls keep their existing body portal and focus ownership. Only
// phone Verse callers supply colours; Main and desktop keep their current UI.
export function verseDeviceAppearance(input, readStyle = getComputedStyle) {
  const runtime = input?.closest('.rora-verse-runtime[data-verse-phone=true]');
  if (!runtime) return undefined;
  for (let node = input.parentElement; node; node = node.parentElement) {
    const style = readStyle(node);
    const background = style.backgroundColor;
    if (background && background !== 'transparent' && !/rgba\([^)]*,\s*0\s*\)$/.test(background)) {
      return { '--vd-bg': background, '--vd-fg': style.color, '--vd-font': style.fontFamily };
    }
    if (node === runtime) break;
  }
  return undefined;
}
