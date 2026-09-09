// Ownership corroboration, never an audience decision. These exact paths are
// produced by the authenticated server upload handlers; a current authored row
// must independently corroborate the same owner. Unknown imports stay private.
export function corroborateHistoricalOwner(object, personas = new Map()) {
  if (object.bucket !== 'rora-media') return null;
  const key = object.objectKey;
  // The legacy importer encoded the SOURCE ROW ID, not the account ID.
  // Bind it back to that exact still-present authored row.
  const legacy = /^legacy\/(users|shell\/posts|verse\/posts|verse_sub_accounts)\/(\d+)\//.exec(key);
  if (legacy) {
    const domain = legacy[1] === 'users' ? 'profile' : legacy[1] === 'verse_sub_accounts' ? 'persona' : 'post';
    const owners = [...new Set(object.sources.filter(s => s.domain === domain && s.id === legacy[2] && s.owner).map(s => String(s.owner)))];
    return owners.length === 1 ? owners[0] : null;
  }
  if (/^verse\/[^/]+\/dm\//.test(key)) {
    const owners = [...new Set(object.sources.filter(s => s.domain === 'verse_dm' && s.durableUpload === true && s.owner).map(s => String(s.owner)))];
    return owners.length === 1 ? owners[0] : null;
  }
  let owner = /^users\/(\d+)\/(?:pfp|banner|background)\//.exec(key)?.[1]
    || /^shell\/posts\/(\d+)\//.exec(key)?.[1]
    || /^verse\/[^/]+\/(?:posts|boards)\/(\d+)\//.exec(key)?.[1]
    || /^main\/messages\/[^/]+\/(\d+)\//.exec(key)?.[1];
  if (!owner) {
    const persona = /^verse\/[^/]+\/profile\/(\d+)\/(?:pfp|banner)\//.exec(key)?.[1];
    if (persona) owner = personas.get(persona);
  }
  if (!owner || !object.sources.some(s => String(s.owner) === String(owner) && ['post','profile','persona','main_message','board'].includes(s.domain))) return null;
  return String(owner);
}
