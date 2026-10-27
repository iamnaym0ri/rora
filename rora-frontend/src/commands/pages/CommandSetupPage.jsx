import { RotateCcw } from 'lucide-react';
import { useVerse } from '../../verseContext.js';
import { setupSummary } from '../commandInformation.js';
import { CommandTaskPage, CommandTaskGroup, CommandTaskRow, CommandTaskState } from './CommandTaskPage.jsx';

export default function CommandSetupPage({ commands = [], onRunCommand }) {
  const { verseActor, recipeState, refreshRecipeState } = useVerse();
  if (!verseActor?.isCanonicalOwner) return <CommandTaskState state="denied" title="Only the owner sets up this Verse." />;
  const summary = setupSummary(recipeState);
  // A missing additive contract on the old API is not a finished checklist.
  const steps = summary?.steps || (Array.isArray(recipeState?.setup_progress) ? recipeState.setup_progress : []);
  return <CommandTaskPage title="Setup" description={summary
    ? `${summary.done} of ${summary.total} complete · ${summary.remaining} remaining${summary.unknown ? ` · ${summary.unknown} not checked` : ''}`
    : 'The setup total is not available yet.'}
    actions={<button type="button" className="cp-task-icon" aria-label="Refresh setup" onClick={() => refreshRecipeState?.({ quiet: true })}><RotateCcw size={20} aria-hidden="true" /></button>}>
    {!steps.length && <CommandTaskState state="unavailable" title="Setup could not be checked" onRetry={() => refreshRecipeState?.({ quiet: true })}>Try again after the Verse has refreshed.</CommandTaskState>}
    <CommandTaskGroup>{steps.map(step => {
      const command = commands.find(row => row.id === step.commandId);
      const state = step.done === true ? 'Complete' : step.done === false ? 'To do' : 'Not checked';
      return <CommandTaskRow key={step.key} label={step.label} value={state}
        description={command?.disabledReason || (!step.commandId ? 'Do this in the Verse.' : !command ? 'This step has no available action for your access.' : command.description)}
        disabled={command?.enabled === false} onOpen={command ? () => onRunCommand?.(command) : undefined}
        data-setup-key={step.key} data-task-state={step.done === true ? 'done' : step.done === false ? 'not_done' : 'unknown'} />;
    })}</CommandTaskGroup>
  </CommandTaskPage>;
}
