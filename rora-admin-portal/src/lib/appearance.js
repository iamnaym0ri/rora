function readDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Unable to read image."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Unable to load image."));
    image.src = src;
  });
}

export async function imageFileToSquareDataUrl(file, { size = 512, quality = 0.82 } = {}) {
  const dataUrl = await readDataUrl(file);
  const image = await loadImage(dataUrl);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const shortestEdge = Math.min(image.width, image.height);
  const sourceX = Math.max(0, (image.width - shortestEdge) / 2);
  const sourceY = Math.max(0, (image.height - shortestEdge) / 2);

  canvas.width = size;
  canvas.height = size;

  context.clearRect(0, 0, size, size);
  context.drawImage(image, sourceX, sourceY, shortestEdge, shortestEdge, 0, 0, size, size);

  return canvas.toDataURL("image/jpeg", quality);
}

export function getPortalPfpKey(accountId) {
  return `portal_pfp_${accountId}`;
}

export function getPortalBackgroundKey(accountId) {
  return `portal_bg_${accountId}`;
}

export function getPortalBackgroundOpacityKey(accountId) {
  return `portal_bg_opacity_${accountId}`;
}

export function readPortalAppearance(accountId) {
  if (!accountId || typeof window === "undefined") {
    return {
      profilePhoto: "",
      backgroundImage: "",
      backgroundOpacity: 0.85,
    };
  }

  const rawOpacity = window.localStorage.getItem(getPortalBackgroundOpacityKey(accountId));
  const parsedOpacity = Number(rawOpacity);

  return {
    profilePhoto: window.localStorage.getItem(getPortalPfpKey(accountId)) || "",
    backgroundImage: window.localStorage.getItem(getPortalBackgroundKey(accountId)) || "",
    backgroundOpacity:
      Number.isFinite(parsedOpacity) && parsedOpacity >= 0.75 && parsedOpacity <= 0.95
        ? parsedOpacity
        : 0.85,
  };
}

export function writePortalAppearance(accountId, updates = {}) {
  if (!accountId || typeof window === "undefined") return;

  if ("profilePhoto" in updates) {
    const value = String(updates.profilePhoto || "");
    if (value) {
      window.localStorage.setItem(getPortalPfpKey(accountId), value);
    } else {
      window.localStorage.removeItem(getPortalPfpKey(accountId));
    }
  }

  if ("backgroundImage" in updates) {
    const value = String(updates.backgroundImage || "");
    if (value) {
      window.localStorage.setItem(getPortalBackgroundKey(accountId), value);
    } else {
      window.localStorage.removeItem(getPortalBackgroundKey(accountId));
    }
  }

  if ("backgroundOpacity" in updates) {
    window.localStorage.setItem(getPortalBackgroundOpacityKey(accountId), String(updates.backgroundOpacity));
  }
}

export function clearPortalAppearance(accountId) {
  if (!accountId || typeof window === "undefined") return;
  window.localStorage.removeItem(getPortalPfpKey(accountId));
  window.localStorage.removeItem(getPortalBackgroundKey(accountId));
  window.localStorage.removeItem(getPortalBackgroundOpacityKey(accountId));
}

