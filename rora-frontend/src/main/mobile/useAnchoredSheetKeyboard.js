import { useLayoutEffect } from 'react';
import { nativeKeyboardCover, nativeKeyboardReports, onNativeKeyboard } from '../../platform/nativeKeyboard.js';
import { anchorSheetToKeyboard } from './anchoredSheetKeyboard.js';

// One policy for Main and Verse sheets: lift the whole surface, preserving its
// resting height. Only the sheet's own body scrolls to reveal a focused field.
export default function useAnchoredSheetKeyboard(surfaceRef, enabled, host) {
  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    if (!enabled || !surface || !window.matchMedia('(max-width: 599.98px)').matches) return undefined;
    return anchorSheetToKeyboard(surface, {
      nativeCover: () => nativeKeyboardReports() ? nativeKeyboardCover() : 0,
      subscribeNative: onNativeKeyboard,
    });
  }, [surfaceRef, enabled, host]);
}
