// A presentation fallback only. Never retries a raw Storage origin or changes
// media authority. Event capture covers shared desktop and mobile image views.
export function installMediaFallback({ document, backendUrl, fallbackUrl = '/media-unavailable.svg' }) {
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
    image.src = fallbackUrl;
    if (!image.alt) image.alt = 'Image unavailable';
  };
  document.addEventListener('error', handle, true);
  return () => document.removeEventListener('error', handle, true);
}
