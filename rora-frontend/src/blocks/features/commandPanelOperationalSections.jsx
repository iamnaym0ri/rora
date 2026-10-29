import { CommandTaskPage, CommandTaskGroup, CommandTaskRow } from "../../commands/pages/CommandTaskPage.jsx";
import { usesObservedSetupCompletion } from "../../commands/providers/recipeProviderRegistry.js";
import { useMemo } from "react";
import { ChevronRight, DoorOpen, Flag, IdCard, KeyRound, PenLine, Settings2 } from "lucide-react";
import { createControlRecovery } from "../../commands/controlRecovery.js";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import { CommandPanelControlSurface } from "./commandPanelControlSurface.jsx";

// Each declared group carries an icon beside its title on the phone, as the
// Overview groups do (owner, 28 Oct). Keys come from the recipe manifest.
function controlIcon(key = "") {
  if (key === "publishing") return PenLine;
  if (key === "access") return KeyRound;
  if (key === "reporting") return Flag;
  if (key === "identity" || key.endsWith("-identity")) return IdCard;
  return Settings2;
}

function CommandButton({ command, onRunCommand }) {
  if (!command) return null;
  return (
    <button
      type="button"
      className={`v-command-panel-control-command${command.enabled ? "" : " is-disabled"}`}
      data-command-id={command.id}
      data-tone={command.danger ? "danger" : undefined}
      data-enabled={command.enabled ? "true" : "false"}
      disabled={!command.enabled}
      title={command.disabledReason || command.description || command.label}
      onClick={() => { void onRunCommand?.(command); }}
    >
      <span>{command.label}</span>
      <small>{command.disabledReason || command.description || "Opens where this lives."}</small>
    </button>
  );
}

/**
 * SHEET ELIMINATION. Renders the controls declared for ONE platform section.
 *
 * Two things changed and both are additive. The section is now a parameter,
 * defaulting to `recipe`, because a control may declare which section it
 * belongs to; and a command that carries a declared surface renders as that
 * surface instead of as a button.
 *
 * The suppression is the part that matters: a commandId with a surface is
 * removed from the button list, so no command both renders a form here and
 * offers a row that hands off somewhere else. A command with no surface is
 * untouched — the same `CommandButton` it has always been.
 */
export function CommandPanelRecipeControlsSection({
  controls = [],
  commands = [],
  onRunCommand = null,
  section = "recipe",
  optionSources = [],
  onSurfaceResult = null,
  onRefresh = null,
  phonePage = false,
  focusCommandId = null,
  focusSubject = null,
  onOpenControl = null,
}) {
  const { verseId, userId, rawPayload, verseRooms } = useVerse();
  const recover = useMemo(() => createControlRecovery(axios, {
    verseId, actorId: userId, ownerId: rawPayload?.verse?.owner_user_id,
  }), [verseId, userId, rawPayload?.verse?.owner_user_id]);
  const commandById = useMemo(
    () => new Map((Array.isArray(commands) ? commands : []).map((command) => [command.id, command])),
    [commands],
  );
  const sectionControls = useMemo(
    () => (Array.isArray(controls) ? controls : []).filter(
      (control) => (control.section || "recipe") === section && control.commandIds?.some(id => commandById.has(id)),
    ),
    [controls, section, commandById],
  );

  if (phonePage) {
    const focused = sectionControls.flatMap(control => control.surfaces || []).find(surface => surface.commandId === focusCommandId);
    const originalCommand = commandById.get(focusCommandId);
    const command = originalCommand && focusSubject ? { ...originalCommand, payload: { ...originalCommand.payload, ...focusSubject } } : originalCommand;
    if (focused && command?.enabled !== false && command) return <CommandTaskPage title={command.label}>
      <CommandPanelControlSurface key={focusCommandId} showHeading={false} surface={focused} command={command} sources={optionSources} onResult={onSurfaceResult} onRefresh={onRefresh} onRecover={recover} />
    </CommandTaskPage>;
    const roomControl = sectionControls.find(control => control.key === 'rooms');
    const rooms = Array.isArray(verseRooms) ? verseRooms : [];
    // An empty "Settings" block under another page's content reads as broken
    // (owner, 27 Oct): with nothing to list, it is not drawn at all.
    const listed = sectionControls.some(control => control.commandIds.some(id => commandById.has(id)
      && (!roomControl || !['owner:edit-room', 'owner:edit-channel'].includes(id))));
    if (!roomControl && !listed) return null;
    // On Content and identity this page is the section itself, titled with the
    // Verse's name; elsewhere it is that section's Settings block.
    const ownSection = section === 'recipe';
    return <CommandTaskPage verseScoped={ownSection} title={ownSection ? 'Content and identity' : roomControl ? 'Rooms and channels' : 'Settings'} data-role={ownSection ? 'command-panel-content-identity' : 'command-panel-section-controls'}>
      {roomControl && <CommandTaskGroup title="Your rooms" icon={DoorOpen}>{rooms.map(room => <section key={room.id}>
        <CommandTaskRow label={room.name} description={room.topic || 'Room settings'}
          disabled={!commandById.get('owner:edit-room')?.enabled}
          onOpen={() => onOpenControl?.('owner:edit-room', { room })} />
        {(room.channels || []).map(channel => <CommandTaskRow key={channel.id} label={`#${channel.name || channel.slug}`} description={channel.topic || 'Channel settings and permissions'}
          disabled={!commandById.get('owner:edit-channel')?.enabled}
          onOpen={() => onOpenControl?.('owner:edit-channel', { channel, channelId: channel.id, chatroomSlug: room.name })} />)}
      </section>)}{!rooms.length && <p>No rooms are available. Create a room to start.</p>}</CommandTaskGroup>}
      {sectionControls.map(control => <CommandTaskGroup key={control.key} title={control.label} icon={controlIcon(control.key)}>
        {control.commandIds.filter(id => commandById.has(id) && (!roomControl || !['owner:edit-room', 'owner:edit-channel'].includes(id))).map(id => {
          const row = commandById.get(id);
          const embedded = control.surfaces?.some(surface => surface.commandId === id);
          return <CommandTaskRow key={id} label={row.label} value={row.currentValue}
            description={row.disabledReason || row.description} disabled={row.enabled === false}
            onOpen={() => embedded ? onOpenControl?.(id) : onRunCommand?.(row)} data-command-id={id} />;
        })}
      </CommandTaskGroup>)}
    </CommandTaskPage>;
  }

  return (
    <div className="v-command-panel-controls" data-role="command-panel-recipe-controls" data-section={section}>
      <div className="v-command-panel-insights-note">
        {phonePage ? 'Manage the content and identity of your Verse.' : "Controls are declared by this Verse's recipe. Content authoring stays in the recipe surface; these rows open or focus it."}
      </div>
      {sectionControls.length === 0 ? (
        <div className="v-command-panel-empty">This kind of Verse doesn’t add any extra controls here.</div>
      ) : sectionControls.map((control) => {
        const surfaceByCommandId = new Map(
          (Array.isArray(control.surfaces) ? control.surfaces : []).map((surface) => [surface.commandId, surface]),
        );
        const buttonIds = control.commandIds.filter((commandId) => commandById.has(commandId) && !surfaceByCommandId.has(commandId));
        return (
          <section key={control.key} className="v-command-panel-control-group" data-control-key={control.key}>
            <div className="v-command-panel-insights-subhead">{control.label}</div>
            {control.commandIds
              .filter((commandId) => commandById.has(commandId) && surfaceByCommandId.has(commandId))
              .map((commandId) => (
                <CommandPanelControlSurface
                  // Keyed on the command, so a parent rerender does not remount
                  // the surface and discard a half-typed form.
                  key={`surface-${commandId}`}
                  surface={surfaceByCommandId.get(commandId)}
                  command={commandById.get(commandId) || null}
                  sources={optionSources}
                  onResult={onSurfaceResult}
                  onRefresh={onRefresh}
                  onRecover={recover}
                />
              ))}
            {buttonIds.length > 0 && (
              <div className="v-command-panel-control-commands">
                {buttonIds.map((commandId) => (
                  <CommandButton
                    key={commandId}
                    command={commandById.get(commandId) || null}
                    onRunCommand={onRunCommand}
                  />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function setupTasks(rawPayload, verseManifest) {
  const runtime = rawPayload?.verse?.firstRunTasks;
  if (Array.isArray(runtime) && runtime.length) return runtime;
  const manifest = verseManifest?.recipe?.firstRunTasks;
  return Array.isArray(manifest) ? manifest : [];
}

function commandForSetupTask(task, commandsByIntent, commandsById) {
  // A DECLARED id beats a matched intent, and this ordering is the fix rather
  // than a preference. `OPEN_COMMAND_PANEL` is carried by eleven rows in a
  // Channel Hub; a Map keyed on intent keeps whichever of them it saw last, so
  // "Add a channel of your own" resolved to whatever row happened to be built
  // after it. A step that names its own row cannot be resolved to a different
  // one. A task compiled before the field existed carries no id and falls
  // through to the intent match exactly as it did before.
  const declared = task?.commandId ? commandsById.get(task.commandId) : null;
  if (task?.commandId) return declared || null;

  const direct = commandsByIntent.get(task?.intent);
  if (direct) return direct;

  // Channel Hub moved invitations into the Members section while historical
  // compiled first-run tasks still carry the legacy sheet intent. Resolve the
  // stable public command id so old and newly compiled Verses use the inline
  // form without rewriting their stored setup task contract.
  if (task?.intent === "OPEN_INVITE_SHEET") {
    return commandsById.get("comms:invite") || null;
  }
  return null;
}

/**
 * Which steps are finished, from BOTH answers the Verse has.
 *
 * `setup_tasks` is a record of clicks. `setup_progress` is the server's reading
 * of what the Verse actually contains — added because a click record alone
 * calls a step undone forever if the owner did the work without using the row
 * that marks it, which is most of the time. Neither is folded into the other:
 * the panel is not allowed to know what a step MEANS, only whether some
 * authority said it was done.
 *
 * The provider policy can make the observed projection authoritative. Other
 * recipes retain their existing union with click records.
 */
function completedTaskKeys(recipeState, serverOnly = false) {
  const keys = new Set();
  for (const row of !serverOnly && Array.isArray(recipeState?.setup_tasks) ? recipeState.setup_tasks : []) {
    const key = row?.task_key || row?.taskKey || row?.key;
    if (key && (row?.completed_at != null || row?.completedAt != null || row?.done === true)) keys.add(key);
  }
  for (const row of Array.isArray(recipeState?.setup_progress) ? recipeState.setup_progress : []) {
    if (row?.key && row?.done === true) keys.add(row.key);
  }
  return keys;
}

function pinLabel(pin) {
  return pin?.label || pin?.title || pin?.content || pin?.message || `Pin ${pin?.id || ""}`.trim();
}

export function CommandPanelSetupSection({
  rawPayload,
  verseManifest,
  recipeState,
  commands = [],
  onRunCommand = null,
}) {
  const tasks = useMemo(() => {
    const progress = new Map((recipeState?.setup_progress || []).map(row => [row.key, row]));
    return setupTasks(rawPayload, verseManifest).map(task => ({ ...task, ...progress.get(task.key) }));
  }, [rawPayload, verseManifest, recipeState?.setup_progress]);
  const done = useMemo(() => completedTaskKeys(recipeState, usesObservedSetupCompletion(verseManifest?.recipe?.key)), [recipeState, verseManifest?.recipe?.key]);
  const commandByIntent = useMemo(
    () => new Map((Array.isArray(commands) ? commands : []).map((command) => [command.intent, command])),
    [commands],
  );
  const commandById = useMemo(
    () => new Map((Array.isArray(commands) ? commands : []).map((command) => [command.id, command])),
    [commands],
  );
  const setupCommands = useMemo(
    () => (Array.isArray(commands) ? commands : []).filter((command) => command.group === "setup"),
    [commands],
  );
  const inviteCommand = useMemo(
    () => (Array.isArray(commands) ? commands : []).find((command) => {
      const text = `${command?.id || ""} ${command?.intent || ""} ${command?.label || ""}`.toLowerCase();
      return text.includes("invite") && command?.enabled;
    }) || null,
    [commands],
  );
  const pins = Array.isArray(recipeState?.pins) ? recipeState.pins : [];

  return (
    <div className="v-command-panel-setup" data-role="command-panel-setup">
      <section className="v-command-panel-control-group">
        <div className="v-command-panel-insights-subhead">Getting set up</div>
        <div className="v-command-panel-insights-note">
          Steps are checked off only after they are completed.
        </div>
        {tasks.length === 0 ? (
          <div className="v-command-panel-empty">No set-up steps for this kind of Verse.</div>
        ) : (
          <ul className="v-command-panel-setup-tasks">
            {tasks.map((task) => {
              const isUnknown = task?.done === null;
              const isDone = !isUnknown && (task?.done === true || done.has(task?.key));
              const taskCommand = commandForSetupTask(task, commandByIntent, commandById);
              return (
                <li key={task.key} data-task-state={isUnknown ? "unknown" : isDone ? "done" : "not_done"}>
                  <span className={`v-command-panel-setup-state is-${isUnknown ? "unknown" : isDone ? "done" : "pending"}`}>
                    {isUnknown ? "Not checked" : isDone ? "Done" : "To do"}
                  </span>
                  <span className="v-command-panel-setup-task-copy">
                    <strong>{task.label || task.title || task.key}</strong>
                    {task.hint && <small>{task.hint}</small>}
                  </span>
                  {/* The step's own destination, and it honours the command's
                      own enabled state. Offering "Open" on a row whose command
                      cannot run (`Pick a channel first`) spends a click to
                      learn something the row already knows — the reason moves
                      into the title so the operator reads it before clicking. */}
                  {!isDone && !isUnknown && taskCommand && (
                    <button
                      type="button"
                      className="v-command-panel-utility"
                      aria-label={`Open ${task.label || task.title || taskCommand.label}`}
                      data-role="command-panel-setup-open"
                      data-command-id={taskCommand.id}
                      disabled={taskCommand.enabled === false}
                      title={taskCommand.disabledReason || taskCommand.description || taskCommand.label}
                      onClick={() => { void onRunCommand?.(taskCommand); }}
                    >
                      <ChevronRight className="v-command-panel-phone-icon" size={18} aria-hidden="true" />
                      <span className="v-command-panel-utility-label">Open</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {setupCommands.map((command) => (
          <CommandButton key={command.id} command={command} onRunCommand={onRunCommand} />
        ))}
      </section>

      <section className="v-command-panel-control-group" data-role="command-panel-setup-pins">
        <div className="v-command-panel-insights-subhead">Pins</div>
        <div className="v-command-panel-insights-note">Where things are pinned in this Verse.</div>
        {pins.length === 0 ? (
          <div className="v-command-panel-empty">Nothing is pinned here yet.</div>
        ) : (
          <ul className="v-command-panel-setup-list">
            {pins.map((pin) => <li key={pin.id || `${pin.channel_id}:${pinLabel(pin)}`}>{pinLabel(pin)}</li>)}
          </ul>
        )}
      </section>

      <section className="v-command-panel-control-group" data-role="command-panel-setup-invites">
        <div className="v-command-panel-insights-subhead">Invites</div>
        {inviteCommand ? (
          <CommandButton command={inviteCommand} onRunCommand={onRunCommand} />
        ) : (
          <div className="v-command-panel-insights-note">
            Invitations cannot be managed here, and the invite list is unavailable.
          </div>
        )}
      </section>
    </div>
  );
}
