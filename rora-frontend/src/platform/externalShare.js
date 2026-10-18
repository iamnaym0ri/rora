import { Capacitor, registerPlugin } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { confirmRora } from './confirmRora.js';
import { isNativeTrial } from './native.js';
import { performExternalShare, SOCIAL_TARGETS } from './sharePolicy.js';

const RoraShare = registerPlugin('RoraShare');
const paint = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
export function externalShare(action, url) {
  const platform = isNativeTrial() ? Capacitor.getPlatform() : 'web';
  const native = {
    copyLink: args => RoraShare.copyLink(args),
    openApp: args => RoraShare.openApp(args),
    share: args => platform === 'android' ? Share.share({ ...args, dialogTitle: 'Share Rora link' }) : RoraShare.share(args),
  };
  const web = {
    copyLink: ({ url: link }) => navigator.clipboard.writeText(link),
    share: ({ url: link }) => navigator.share ? navigator.share({ url: link }) : Promise.reject(new Error('Sharing unavailable')),
    openApp: ({ target, url: link }) => {
      const href = target === 'x' ? `${SOCIAL_TARGETS.x}?text=${encodeURIComponent(link)}` : SOCIAL_TARGETS[target];
      window.open(href, '_blank', 'noopener,noreferrer');
    },
  };
  return performExternalShare(action, url, { platform, native, web, copied: confirmRora, paint });
}
