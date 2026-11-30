import IMAGE_SIZES from "./imageSizes.json";

// Every asset URL is built from the deploy base (`/landing/` on rorasocial.com), never from the site root:
// on rorasocial.com a root path like /images/x.webp answers with the web app's HTML, not the image.
export const asset = (path) => `${import.meta.env.BASE_URL}${path}`;

export const imageUrl = (name) => asset(`images/${name}.webp`);

// Intrinsic [width, height] of every image in public/images, written by scripts/make-landing-images.mjs, so each
// <img> reserves its box before it loads.
export const imageSize = (name) => IMAGE_SIZES[name] || null;
