export async function loadAvatarCatalog() {
  const res = await fetch("/avatars/catalog.json");
  if (!res.ok) throw new Error(`Failed to load avatar catalog: ${res.status}`);
  return res.json();
}
