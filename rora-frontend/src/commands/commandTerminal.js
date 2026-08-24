// Command Panel V2 — Phase 8. TERMINAL RESOLUTION.
//
// The parser resolves text to a command ROW that already exists for this
// actor, then reads that row's registered handler reference. It never derives,
// concatenates, or otherwise manufactures an intent. This is the same
// allowlist boundary that constrains manifest-provided rows.
//
// Suggestions deliberately receive the panel's final `allCommands` array.
// Role/capability/tier decisions have already happened there, so this module
// filters rows but never grants, hides, or re-enables one independently.

import {
  COMMAND_REASON,
  COMMAND_RESULT_STATE,
  failed,
  unavailable,
} from "./commandResult.js";
import {
  DESTINATION_SHAPE,
  handlerFor,
} from "./commandHandlerRegistry.js";

export const TERMINAL_NAMESPACE = Object.freeze({
  COMMAND: "command",
  MEMBER: "member",
  CHANNEL: "channel",
});

const MEMBER_COMMAND_ID = "members:open-directory";

function clean(value) {
  return String(value || "").trim();
}

function searchable(value) {
  return clean(value).toLowerCase().replace(/\s+/g, " ");
}

function stripSigil(value) {
  return clean(value).replace(/^[/@#]/, "").trim();
}

function commandHaystack(command) {
  return [
    command?.id,
    command?.label,
    command?.description,
    command?.groupLabel,
    command?.group,
    ...(Array.isArray(command?.keywords) ? command.keywords : []),
  ].filter(Boolean).join(" ").toLowerCase();
}

function commandMatches(command, query) {
  const term = searchable(query);
  return !term || commandHaystack(command).includes(term);
}

function exactCommandMatches(commands, query) {
  const term = searchable(query);
  if (!term) return [];
  return commands.filter((command) => [command?.id, command?.label]
    .some((value) => searchable(value) === term));
}

/**
 * Split the input into its namespace and optional sigil argument. A leading
 * sigil selects a namespace. A later `@`/`#` is an argument to a command name.
 */
export function readTerminalQuery(input) {
  const raw = clean(input);
  if (raw.startsWith("@")) {
    return {
      raw,
      namespace: TERMINAL_NAMESPACE.MEMBER,
      commandText: "",
      argument: { namespace: TERMINAL_NAMESPACE.MEMBER, text: stripSigil(raw) },
    };
  }
  if (raw.startsWith("#")) {
    return {
      raw,
      namespace: TERMINAL_NAMESPACE.CHANNEL,
      commandText: "",
      argument: { namespace: TERMINAL_NAMESPACE.CHANNEL, text: stripSigil(raw) },
    };
  }

  const withoutSlash = raw.startsWith("/") ? raw.slice(1).trim() : raw;
  const argumentMatch = withoutSlash.match(/(?:^|\s)([@#])(.+)$/);
  if (!argumentMatch) {
    return {
      raw,
      namespace: TERMINAL_NAMESPACE.COMMAND,
      commandText: withoutSlash,
      argument: null,
    };
  }
  const sigilIndex = argumentMatch.index + (argumentMatch[0].startsWith(" ") ? 1 : 0);
  return {
    raw,
    namespace: TERMINAL_NAMESPACE.COMMAND,
    commandText: withoutSlash.slice(0, sigilIndex).trim(),
    argument: {
      namespace: argumentMatch[1] === "@" ? TERMINAL_NAMESPACE.MEMBER : TERMINAL_NAMESPACE.CHANNEL,
      text: clean(argumentMatch[2]),
    },
  };
}

function channelRows(commands) {
  return (Array.isArray(commands) ? commands : []).filter((command) =>
    String(command?.id || "").startsWith("nav:channel:")
    && command?.payload?.channelId != null);
}

function channelAliases(command) {
  const channel = command?.payload?.channel || {};
  return [channel.name, channel.slug, command?.payload?.channelSlug, command?.label]
    .map(searchable)
    .filter(Boolean);
}

function terminalMember(raw) {
  if (!raw || raw.id == null) return null;
  const name = clean(raw.display_name || raw.displayName || raw.name || raw.username || `User ${raw.id}`);
  const handle = clean(raw.username || raw.handle);
  return {
    id: Number.isFinite(Number(raw.id)) ? Number(raw.id) : String(raw.id),
    name,
    handle,
    role: clean(raw.custom_role || raw.customRole || raw.role || "member"),
    status: clean(raw.status || "active"),
    raw,
  };
}

export function normalizeTerminalMembers(rows) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(rows) ? rows : []) {
    const member = terminalMember(raw);
    if (!member || seen.has(String(member.id))) continue;
    seen.add(String(member.id));
    out.push(member);
  }
  return out;
}

function memberAliases(member) {
  return [member?.handle, member?.name]
    .map(searchable)
    .filter(Boolean);
}

function memberSuggestion(command, member) {
  const alias = member.handle ? `@${member.handle}` : member.name;
  return {
    ...command,
    label: alias,
    description: [member.name, member.role, member.status].filter(Boolean).join(" · "),
    terminalSuggestionKey: `member:${member.id}`,
    terminalCommand: command,
    terminalEntity: { kind: TERMINAL_NAMESPACE.MEMBER, member },
  };
}

function unavailableMemberSuggestion(command) {
  return {
    ...command,
    label: "@members",
    description: command.disabledReason || "Member lookup is unavailable for this actor.",
    terminalSuggestionKey: "member:unavailable",
    terminalCommand: command,
    terminalEntity: { kind: TERMINAL_NAMESPACE.MEMBER, member: null },
  };
}

function memberSuggestions({ commands, members, query }) {
  const command = (Array.isArray(commands) ? commands : [])
    .find((candidate) => candidate?.id === MEMBER_COMMAND_ID) || null;
  if (!command) return [];
  if (command.enabled === false) return [unavailableMemberSuggestion(command)];
  const term = searchable(query);
  return normalizeTerminalMembers(members)
    .filter((member) => !term || memberAliases(member).some((alias) => alias.includes(term)))
    .map((member) => memberSuggestion(command, member));
}

/**
 * Suggestions for the current input. Command suggestions are literally the
 * supplied rows; entity suggestions retain a reference to the row they will
 * execute. No authority decision occurs here.
 */
export function terminalSuggestions({ input, commands, members = [] } = {}) {
  const parsed = readTerminalQuery(input);
  const rows = Array.isArray(commands) ? commands : [];
  if (parsed.namespace === TERMINAL_NAMESPACE.MEMBER) {
    return memberSuggestions({ commands: rows, members, query: parsed.argument?.text });
  }
  if (parsed.namespace === TERMINAL_NAMESPACE.CHANNEL) {
    const term = searchable(parsed.argument?.text);
    return channelRows(rows).filter((command) =>
      !term || channelAliases(command).some((alias) => alias.includes(term)));
  }
  return rows.filter((command) => commandMatches(command, parsed.commandText));
}

/**
 * Return the text represented by a suggestion without executing it.
 *
 * Keeping this beside the parser matters: completion must preserve the same
 * namespace syntax the resolver understands, especially for dynamic channel
 * rows where the visible command label is "Go to channel: #name" but the
 * terminal form is simply "#name".
 */
export function terminalCompletionText({ input, suggestion } = {}) {
  if (!suggestion) return clean(input);
  const parsed = readTerminalQuery(input);

  if (parsed.namespace === TERMINAL_NAMESPACE.MEMBER) {
    const member = suggestion?.terminalEntity?.member;
    const alias = member?.handle || member?.name || stripSigil(suggestion?.label);
    return alias ? `@${alias}` : clean(input);
  }

  if (parsed.namespace === TERMINAL_NAMESPACE.CHANNEL) {
    const channel = suggestion?.payload?.channel || {};
    const alias = clean(channel.slug || channel.name || suggestion?.payload?.channelSlug);
    return alias ? `#${stripSigil(alias)}` : clean(input);
  }

  const label = clean(suggestion?.label || suggestion?.id);
  if (!label) return clean(input);
  const prefix = parsed.raw.startsWith("/") ? "/" : "";
  if (!parsed.argument) return `${prefix}${label}`;
  const sigil = parsed.argument.namespace === TERMINAL_NAMESPACE.MEMBER ? "@" : "#";
  return `${prefix}${label} ${sigil}${parsed.argument.text}`.trim();
}

function refusal(result) {
  return { ok: false, result };
}

function permissionRefusal(command) {
  return refusal(failed(
    COMMAND_REASON.PERMISSION_DENIED,
    command?.disabledReason || `"${command?.label || command?.id || "That command"}" is not available for your access level.`,
  ));
}

function commandResolution(command) {
  if (!command) {
    return refusal(failed(COMMAND_REASON.UNKNOWN_COMMAND, "That command does not exist in this panel."));
  }
  if (command.enabled === false) return permissionRefusal(command);
  const handler = handlerFor(command.intent);
  if (!handler) {
    return refusal(failed(
      COMMAND_REASON.NOT_PANEL_EXECUTABLE,
      `"${command.label || command.id}" is not registered for panel execution. Nothing was changed.`,
    ));
  }
  return { ok: true, command, handler };
}

function matchMembers(members, query) {
  const term = searchable(query);
  if (!term) return { kind: "missing", matches: [] };
  const rows = normalizeTerminalMembers(members);
  const exact = rows.filter((member) => memberAliases(member).includes(term));
  if (exact.length === 1) return { kind: "one", matches: exact };
  if (exact.length > 1) return { kind: "ambiguous", matches: exact };
  const partial = rows.filter((member) => memberAliases(member).some((alias) => alias.includes(term)));
  if (partial.length === 1) return { kind: "one", matches: partial };
  return { kind: partial.length ? "ambiguous" : "none", matches: partial };
}

function resolveMember({ commands, members, query, membersStatus, baseCommand = null }) {
  const base = baseCommand || (Array.isArray(commands) ? commands : [])
    .find((command) => command?.id === MEMBER_COMMAND_ID) || null;
  if (!base) {
    return refusal(unavailable(
      COMMAND_REASON.ARGUMENT_NOT_SUPPORTED,
      "Member lookup is not exposed as a command in this Verse.",
    ));
  }
  if (base.enabled === false) return permissionRefusal(base);
  if (membersStatus === "loading") {
    return refusal(unavailable(
      COMMAND_REASON.DEPENDENCY_DOWN,
      "The member roster is still loading. Try the command again in a moment.",
    ));
  }
  if (membersStatus === "error") {
    return refusal(unavailable(
      COMMAND_REASON.DEPENDENCY_DOWN,
      "The member roster could not be read, so that name could not be resolved.",
    ));
  }
  const match = matchMembers(members, query);
  if (match.kind === "missing") {
    return refusal(failed(
      COMMAND_REASON.ARGUMENT_REQUIRED,
      "Type a member after @, or choose one of the member suggestions.",
    ));
  }
  if (match.kind === "ambiguous") {
    return refusal(failed(
      COMMAND_REASON.ARGUMENT_AMBIGUOUS,
      `${match.matches.length} members match "@${clean(query)}". Keep typing or choose one explicitly.`,
    ));
  }
  if (match.kind === "none") {
    return refusal(unavailable(
      COMMAND_REASON.ARGUMENT_NOT_FOUND,
      `No member matches "@${clean(query)}" in the roster this actor may read.`,
    ));
  }
  const member = match.matches[0];
  return commandResolution({
    ...base,
    payload: {
      ...(base.payload || {}),
      initialMemberId: member.id,
      initialMemberQuery: member.handle || member.name,
    },
  });
}

function matchChannels(commands, query) {
  const term = searchable(query);
  if (!term) return { kind: "missing", matches: [] };
  const rows = channelRows(commands);
  const exact = rows.filter((command) => channelAliases(command).includes(term));
  if (exact.length === 1) return { kind: "one", matches: exact };
  if (exact.length > 1) return { kind: "ambiguous", matches: exact };
  const partial = rows.filter((command) => channelAliases(command).some((alias) => alias.includes(term)));
  if (partial.length === 1) return { kind: "one", matches: partial };
  return { kind: partial.length ? "ambiguous" : "none", matches: partial };
}

function resolveChannel(commands, query) {
  const match = matchChannels(commands, query);
  if (match.kind === "missing") {
    return refusal(failed(
      COMMAND_REASON.ARGUMENT_REQUIRED,
      "Type a channel after #, or choose one of the channel suggestions.",
    ));
  }
  if (match.kind === "ambiguous") {
    return refusal(failed(
      COMMAND_REASON.ARGUMENT_AMBIGUOUS,
      `${match.matches.length} channels match "#${clean(query)}". Keep typing or choose one explicitly.`,
    ));
  }
  if (match.kind === "none") {
    return refusal(unavailable(
      COMMAND_REASON.ARGUMENT_NOT_FOUND,
      `No channel command matches "#${clean(query)}" in the hydrated room state.`,
    ));
  }
  return commandResolution(match.matches[0]);
}

function commandFromSuggestion(suggestion) {
  if (!suggestion) return null;
  const base = suggestion.terminalCommand || suggestion;
  const member = suggestion.terminalEntity?.member;
  if (suggestion.terminalEntity?.kind !== TERMINAL_NAMESPACE.MEMBER || !member) return base;
  return {
    ...base,
    payload: {
      ...(base.payload || {}),
      initialMemberId: member.id,
      initialMemberQuery: member.handle || member.name,
    },
  };
}

/**
 * Resolve input to `{ command, handler }`, where `handler` is the exact object
 * returned by the registry for the selected row's existing intent.
 */
export function resolveTerminalInput({
  input,
  commands,
  members = [],
  membersStatus = "ready",
  selectedSuggestion = null,
} = {}) {
  const rows = Array.isArray(commands) ? commands : [];
  if (selectedSuggestion) return commandResolution(commandFromSuggestion(selectedSuggestion));

  const parsed = readTerminalQuery(input);
  if (parsed.namespace === TERMINAL_NAMESPACE.MEMBER) {
    return resolveMember({ commands: rows, members, query: parsed.argument?.text, membersStatus });
  }
  if (parsed.namespace === TERMINAL_NAMESPACE.CHANNEL) {
    return resolveChannel(rows, parsed.argument?.text);
  }
  if (!parsed.commandText) {
    return refusal(failed(
      COMMAND_REASON.ARGUMENT_REQUIRED,
      "Type a command, @member, or #channel before pressing Enter.",
    ));
  }

  const exact = exactCommandMatches(rows, parsed.commandText);
  const candidates = exact.length ? exact : rows.filter((command) => commandMatches(command, parsed.commandText));
  if (candidates.length === 0) {
    return refusal(failed(
      COMMAND_REASON.UNKNOWN_COMMAND,
      `No command matches "${parsed.commandText}". Nothing was run.`,
    ));
  }
  if (candidates.length > 1) {
    return refusal(failed(
      COMMAND_REASON.AMBIGUOUS_COMMAND,
      `${candidates.length} commands match "${parsed.commandText}". Keep typing or choose one explicitly.`,
    ));
  }

  if (parsed.argument?.namespace === TERMINAL_NAMESPACE.MEMBER) {
    if (!String(candidates[0]?.id || "").startsWith("members:")) {
      return refusal(failed(
        COMMAND_REASON.ARGUMENT_NOT_SUPPORTED,
        `"${candidates[0].label}" does not accept a member argument.`,
      ));
    }
    return resolveMember({
      commands: rows,
      members,
      query: parsed.argument.text,
      membersStatus,
      baseCommand: candidates[0],
    });
  }
  if (parsed.argument?.namespace === TERMINAL_NAMESPACE.CHANNEL) {
    return refusal(failed(
      COMMAND_REASON.ARGUMENT_NOT_SUPPORTED,
      `"${candidates[0].label}" does not accept a channel argument. Use #channel to switch channels.`,
    ));
  }
  return commandResolution(candidates[0]);
}

function fallbackMessage(result, label, handler) {
  switch (result?.state) {
    case COMMAND_RESULT_STATE.COMPLETED:
      return `${label} completed.`;
    case COMMAND_RESULT_STATE.ACCEPTED:
      return handler?.shape === DESTINATION_SHAPE.EMBEDDED
        ? `${label} is ready in this panel.`
        : `${label} was handed off to the surface now in view.`;
    case COMMAND_RESULT_STATE.CANCELLED:
      return `${label} was cancelled. Nothing was changed.`;
    case COMMAND_RESULT_STATE.FAILED:
      return `${label} did not run. Nothing was changed.`;
    case COMMAND_RESULT_STATE.UNAVAILABLE:
      return `${label} is not available here right now.`;
    case COMMAND_RESULT_STATE.PARTIALLY_APPLIED:
      return `${label} was only partly applied.`;
    default:
      return `${label} returned an invalid result.`;
  }
}

/** Ensure the terminal always has complete prose without changing state. */
export function completeTerminalResult(result, { command = null, input = "", handler = null } = {}) {
  const label = clean(command?.label || command?.id || input || "Command");
  return {
    ...result,
    message: clean(result?.message) || fallbackMessage(result, label, handler),
    terminalInput: clean(input),
    terminalLabel: label,
  };
}

/**
 * Failures, cancellation, embedded destinations, and direct destructive/API
 * work remain in the panel. Successful handoffs keep their existing overlay,
 * navigation, focus, or runtime behavior.
 */
export function shouldKeepCommandPanelOpen(result, handler) {
  if (!result?.state) return true;
  if ([
    COMMAND_RESULT_STATE.FAILED,
    COMMAND_RESULT_STATE.UNAVAILABLE,
    COMMAND_RESULT_STATE.PARTIALLY_APPLIED,
    COMMAND_RESULT_STATE.CANCELLED,
  ].includes(result.state)) return true;
  return handler?.shape === DESTINATION_SHAPE.EMBEDDED
    || handler?.shape === DESTINATION_SHAPE.DIRECT_API;
}
