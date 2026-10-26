// Presentation for the isolated CP02 prototype, using the published serializers.
export function reportTargetLabel(summary) {
  if (summary == null) return 'Details couldn’t be loaded';
  if (summary.gone === true) return 'Content is no longer available';
  switch (summary.kind) {
    case 'member': return summary.displayName || 'Member';
    case 'message': return summary.held ? `Message awaiting review${summary.channel ? ` in #${summary.channel}` : ''}`
      : summary.excerpt || `Message${summary.author ? ` by ${summary.author}` : ''}`;
    case 'channel': return summary.name ? `#${summary.name}` : 'Channel';
    case 'verse': return summary.name || 'Verse';
    case 'post': return summary.title || 'Work';
    case 'resource': return summary.title || 'Resource';
    default: return 'Reported content';
  }
}
export const reasonLabels = {
  spam: 'Spam', harassment: 'Harassment', hate: 'Hateful content', sexual_content: 'Sexual content',
  violence: 'Violence', scam: 'Scam', off_topic: 'Off topic', other: 'Other concern',
};
export function memberRoleLabel(member, projection) {
  if (member.custom_role) return projection?.roles?.find(role => role.id === member.custom_role)?.label || 'Role details unavailable';
  return ({ owner: 'Owner', mod: 'Moderator', member: 'Member' })[member.role] || 'Member';
}
export function openReportCount(reports, resolvedId) {
  return reports.filter(report => report.status === 'open' && report.id !== resolvedId).length;
}
