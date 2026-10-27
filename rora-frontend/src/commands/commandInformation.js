import { can, VERSE_CAPABILITY } from './verseAuthority.js';

// About-page wording only. Authority and the shared descriptors stay unchanged.
export function aboutCapabilityLabel(recipeKey, capability, fallback) {
  return recipeKey === 'reader' && capability === VERSE_CAPABILITY.CHAT_WRITE
    ? 'Comment on Reader works'
    : fallback;
}

export function setupSummary(state) {
  const value = state?.setup_summary;
  if (!value || !Array.isArray(value.steps)) return null;
  return ['total', 'done', 'remaining', 'unknown'].every(key => Number.isInteger(value[key]) && value[key] >= 0)
    ? value : null;
}

export function currentMetricRows(telemetry) {
  return (Array.isArray(telemetry?.rows) ? telemetry.rows : []).filter(row => row.bucket?.kind === 'current' && !row.sliced);
}

// Use the declared operation, keeping the panel independent of recipe IDs.
export function quickCreateCommands(commands = []) {
  return commands.filter(row => row.enabled && (row.payload?.action === 'new-work'
    || ['OPEN_CHATROOM_CREATE_SHEET', 'OPEN_CHANNEL_CREATE_SHEET'].includes(row.intent)));
}

export function attentionItems({ telemetry, actor, recipeState, sections = [] }) {
  const rows = currentMetricRows(telemetry);
  const items = [];
  const has = key => sections.some(section => section.key === key && section.status !== 'unavailable');
  const addMetric = (key, capability, section, label, payload = {}) => {
    const value = rows.find(row => row.metricKey === key)?.values?.value;
    if (telemetry?.available !== false && can(actor, capability) && has(section) && value?.state === 'ok'
      && Number.isFinite(value.value) && value.value > 0) items.push({ key, label, count: value.value, payload: { initialSection: section, ...payload } });
  };
  addMetric('moderation.reports.actionable', VERSE_CAPABILITY.MODERATION_REVIEW, 'moderation', 'Reports needing you');
  addMetric('platform.access_requests.pending', VERSE_CAPABILITY.SETTINGS_MANAGE, 'moderation', 'Channel requests waiting', { moderationPage: 'access' });
  const setup = setupSummary(recipeState);
  if (actor?.isCanonicalOwner && setup?.remaining > 0 && has('setup')) items.push({ key: 'setup', label: 'Setup steps left', count: setup.remaining, payload: { initialSection: 'setup' } });
  return items;
}

// O15: one visible destination. Old commands and stored manifests may still
// address analytics; the phone adapter accepts that route without a second page.
export function informationSections(sections, actor, declarations = sections) {
  const output = sections.filter(section => !['analytics', 'insights', 'setup'].includes(section.key));
  if (can(actor, VERSE_CAPABILITY.ANALYTICS_VIEW) && declarations.some(section => ['analytics', 'insights'].includes(section.key) && section.status === 'available')) {
    output.splice(Math.min(1, output.length), 0, { key: 'insights', label: 'Insights', groups: ['stats'], supply: 'embedded', status: 'available' });
  }
  const setup = sections.find(section => section.key === 'setup');
  if (actor?.isCanonicalOwner && setup) output.push(setup);
  if (!output.some(section => section.key === 'about')) output.push({ key: 'about', label: 'About', groups: [], supply: 'embedded', status: 'available' });
  const labels = { overview: 'Overview', logs: 'Activity', diagnostics: 'Health', recipe: 'Content and identity' };
  return output.map(section => labels[section.key] ? { ...section, label: labels[section.key] } : section);
}

export function verseDescription(rawPayload, manifest) {
  const config = rawPayload?.verse?.builder_config || {};
  const features = manifest?.features || [];
  const list = [...(Array.isArray(features) ? features : Object.values(features)),
    ...Object.values(rawPayload?.routes || rawPayload?.verse?.routes || {}).flatMap(route => route?.features || [])];
  const surface = list.find(item => /readerArchive|showcaseWall|channelHub|navbar/i.test(item?.type || item?.feature || item?.key || ''));
  const identity = list.find(item => /verseIdentity/i.test(item?.type || item?.feature || item?.key || ''));
  const isReader = manifest?.recipe?.key === 'reader';
  return [surface?.props?.ui?.subtitle, surface?.ui?.subtitle, surface?.props?.ui?.description, surface?.ui?.description,
    (isReader ? config.reader?.description : null), config.tagline, config.description,
    identity?.props?.ui?.tagline, identity?.ui?.tagline, rawPayload?.verse?.description]
    .find(value => typeof value === 'string' && value.trim())?.trim() || null;
}

export function auditDisplay(entry, members = []) {
  const activity = entry.activity;
  const authored = activity?.kind === 'authored' && activity?.actor?.kind === 'person';
  const member = members.find(row => String(row.user_id ?? row.id) === String(activity?.actor?.userId));
  return { authored, actor: authored ? (member?.display_name || member?.displayName || member?.username || 'A Verse member') : 'Rora',
    action: entry.summary || (authored ? 'Changed this Verse' : 'System event'),
    target: activity?.target?.type ? String(activity.target.type).replaceAll('_', ' ') : 'Verse',
    at: activity?.at || entry.createdAt, technical: activity?.action || entry.actionType };
}
