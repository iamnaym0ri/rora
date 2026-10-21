import { useEffect, useLayoutEffect } from 'react';
import { Capacitor, SystemBars } from '@capacitor/core';

// The existing bridge owns system-bar appearance; this does not change insets
// or keyboard handling. Limit the first slice to Android until iOS is reviewed.
export default function useVerseSystemBars(ref, enabled, palette) {
  const active = enabled && Capacitor.getPlatform() === 'android';
  useLayoutEffect(() => {
    if (!active || !ref.current) return;
    const rgb = getComputedStyle(ref.current).backgroundColor.match(/[\d.]+/g)?.map(Number);
    if (!rgb || rgb.length < 3) return;
    const luminance = rgb.slice(0, 3).map(value => {
      const channel = value / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    }).reduce((total, value, index) => total + value * [0.2126, 0.7152, 0.0722][index], 0);
    // Choose the higher-contrast black/white icon set against this Verse's
    // actual projected canvas, including legacy/unbound appearances.
    void SystemBars.setStyle({ style: luminance > 0.179 ? 'LIGHT' : 'DARK' }).catch(() => {});
  }, [active, palette, ref]);
  useEffect(() => {
    if (!active) return undefined;
    // Return Main and all other routes to their existing native policy.
    return () => { void SystemBars.setStyle({ style: 'DEFAULT' }).catch(() => {}); };
  }, [active]);
}
