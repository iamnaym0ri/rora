// Read-only state after the restart: journal rows (sanitized), the server's view of our last messages in DM 2.
const api = 'https://api.rorasocial.com';
const rows = (JSON.parse(localStorage.getItem('rora.recovery.v1') || 'null')?.rows || []);
const t = await fetch(`${api}/rora/main/messages/threads/2`, {credentials: 'include', cache: 'no-store'}).then(r => r.json()).catch(() => null);
const list = t?.messages || t?.payload?.messages || [];
const own = list.filter(m => String(m?.senderId) === '28').slice(-4).map(m => ({id: m.id, admission: m?._moderation?.admission?.state ?? null, viewerVisibility: m?._moderation?.viewerVisibility ?? null, visibleAt: m?.visibleAt ?? null, createdAt: m?.createdAt ?? null, media: Array.isArray(m?.attachments) ? m.attachments.map(a => a?.type) : []}));
return {at: new Date().toISOString(), path: location.pathname, pageStartedMsAgo: Math.round(performance.now()),
  journal: rows.filter(r => r.type !== 'draft').map(r => ({key: r.key.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, m => m.slice(0, 8) + '…'), type: r.type, state: r.value?.state ?? null, attempts: r.value?.attempts ?? null, files: (r.value?.snapshot?.files || []).length})),
  drafts: rows.filter(r => r.type === 'draft').map(r => ({key: r.key, textChars: String(r.value?.text || '').length})),
  serverOwnLast: own, count300: list.filter(m => m.id === 300).length};
