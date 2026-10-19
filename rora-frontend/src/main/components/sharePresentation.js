export function profileShareBackdrop(banner, avatar) {
  const image = String(banner || avatar || '').trim();
  return image ? { backgroundImage: `linear-gradient(180deg, rgba(0,0,0,0.68), rgba(0,0,0,0.9)), url(${JSON.stringify(image)})` } : undefined;
}

export function postAudienceLabel(audience) {
  if (audience === "public") return "all profile viewers";
  if (audience === "friends") return "Rora friends only";
  return "Only me";
}
