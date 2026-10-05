import { DEFAULT_PFP_URL } from '../main/utils/profileDefaults.js';
import { isProfilePictureMedia } from './avatarMedia.js';

// A presentation fallback only. Never retries a raw Storage origin or changes
// media authority. Event capture covers shared desktop and mobile image views.
// A profile picture that fails falls back to the default avatar instead.
export function installMediaFallback({ document, backendUrl, fallbackUrl = '/media-unavailable.svg', avatarFallbackUrl = DEFAULT_PFP_URL }) {
  const allowedOrigins = new Set([document.location.origin]);
  try { allowedOrigins.add(new URL(backendUrl).origin); } catch { /* same-origin app */ }
  const handle = event => {
    const image = event.target;
    if (image?.tagName !== 'IMG') return;
    let url;
    try { url = new URL(image.currentSrc || image.src, document.location.href); } catch { return; }
    if (!allowedOrigins.has(url.origin) || !/^\/media\/(?:v1\/o\/|owned\/)/.test(url.pathname)) return;
    // Removing srcset also prevents the browser choosing the failed source again.
    image.removeAttribute('srcset');
    if (isProfilePictureMedia(url.href, { element: image })) {
      image.src = avatarFallbackUrl;
      return;
    }
    image.src = fallbackUrl;
    if (!image.alt) image.alt = 'Image unavailable';
  };
  document.addEventListener('error', handle, true);
  return () => document.removeEventListener('error', handle, true);
}
