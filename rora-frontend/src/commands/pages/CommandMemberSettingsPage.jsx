import { Flag, KeyRound, LogOut, Pin } from 'lucide-react';
import { useVerse } from '../../verseContext.js';
import { useVerseLeave } from '../../blocks/features/commandPanelAudienceSections.jsx';
import { CommandTaskPage, CommandTaskGroup, CommandTaskRow } from './CommandTaskPage.jsx';

const named = (...values) => values.find(value => typeof value === 'string' && value.trim())?.trim() || 'This Verse';

// The member's Settings page on the phone (owner, 28 Oct): what used to be
// spread over Overview, People and Report, in one place. Channel access and
// pinned rules where the recipe has them, every report the recipe declares,
// and leaving the Verse last. It runs the same commands the panel always ran;
// a sheet they open returns here when it closes.
export default function CommandMemberSettingsPage({ commands = [], onRunCommand, actor, recipeKey, onSurfaceResult, onExitVerse }) {
  const { verseId, verseName, rawPayload, userSubAccount, emitIntent } = useVerse();
  const name = named(rawPayload?.verse?.name, rawPayload?.name, verseName);
  const access = commands.find(command => command?.id === 'comms:request-access');
  const pinned = commands.find(command => command?.id === 'nav:open-rules');
  const reports = commands.filter(command => command?.intent === 'OPEN_REPORT_TARGET_SHEET' && command.enabled !== false);
  const verseReport = reports.find(command => command.payload?.target_type === 'verse');
  const channelReport = reports.find(command => command.payload?.target_type === 'channel');
  const otherReports = reports.filter(command => command !== verseReport && command !== channelReport);
  const { leave, leaving, leaveReceipt, leaveUncertain, pending } = useVerseLeave({ verseId, name, actor, userSubAccount, recipeKey, onSurfaceResult });
  const canLeave = actor?.hasStanding && !actor?.isCanonicalOwner;
  const run = command => () => { void onRunCommand?.(command, { terminalInput: command.label }); };
  return <CommandTaskPage verseScoped title="Settings" data-role="command-panel-member-settings">
    {access && <CommandTaskGroup title="Channel access" icon={KeyRound}>
      <CommandTaskRow label="Request access to a channel" description={access.disabledReason || 'Choose a channel and ask the owner for access.'}
        // The request sheet lets the member choose the channel (owner, 28 Oct).
        disabled={access.enabled === false} data-command-id={access.id}
        onOpen={() => { void emitIntent?.({ type: 'REQUEST_CHANNEL_ACCESS', from: 'CommandMemberSettingsPage', payload: access.payload || {} }); }} />
    </CommandTaskGroup>}
    {pinned && <CommandTaskGroup title="Pinned" icon={Pin}>
      <CommandTaskRow label="Rules and pinned messages" description={pinned.disabledReason || 'Read the rules and what is pinned in this channel.'}
        // Its sheet, not the Overview section the command is filed under.
        disabled={pinned.enabled === false} data-command-id={pinned.id}
        onOpen={() => { void emitIntent?.({ type: pinned.intent || 'OPEN_PINNED_PANEL', from: 'CommandMemberSettingsPage', payload: pinned.payload || {} }); }} />
    </CommandTaskGroup>}
    {(verseReport || channelReport || otherReports.length > 0) && <CommandTaskGroup title="Report" icon={Flag}>
      {verseReport && <CommandTaskRow label="Report this Verse" description="Flag this shared space for review." onOpen={run(verseReport)} data-command-id={verseReport.id} />}
      {channelReport && <CommandTaskRow label="Report a channel" description="Choose a channel and tell a moderator what is wrong." onOpen={run(channelReport)} data-command-id={channelReport.id} />}
      {otherReports.map(command => <CommandTaskRow key={command.id} label={command.label} description={command.description} onOpen={run(command)} data-command-id={command.id} />)}
    </CommandTaskGroup>}
    {canLeave && <CommandTaskGroup title="Membership" icon={LogOut}>
      <CommandTaskRow label={leaving ? 'Leaving…' : 'Leave this Verse'} data-tone="danger"
        description="Deactivate your membership. Rejoin within 30 days to restore your Verse persona."
        disabled={leaving || leaveUncertain || !!leaveReceipt || !!pending} onOpen={() => { void leave(); }} />
    </CommandTaskGroup>}
    {leaveReceipt && <div role="status"><p>{leaveReceipt}</p><button type="button" onClick={onExitVerse}>Return to your Verses</button></div>}
    {(leaveUncertain || pending) && <div role="status"><p>Leaving could not be confirmed. You can retry the same request. If you already left, it will confirm that result.</p>
      <button type="button" disabled={leaving} onClick={() => { void leave(true); }}>Retry leaving</button></div>}
  </CommandTaskPage>;
}
