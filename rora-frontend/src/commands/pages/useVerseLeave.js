import { useState } from 'react';
import axios from '../../axios.jsx';
import useCommandOperation from './useCommandOperation.js';
import { commandOutcome } from '../commandOutcome.js';
import { COMMAND_REASON, cancelled, failed } from '../commandResult.js';
import { VERSE_LIFECYCLE_ACTION, confirmDestructive } from '../commandConfirmation.js';

function firstText(...values) {
  return values.find((value) => typeof value === 'string' && value.trim())?.trim() || null;
}

function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

// Leaving a Verse, shared by Overview (desktop) and the phone Settings page
// (owner, 28 Oct): one confirmation, one durable operation, the same receipt
// and the same retry of the same request when the outcome is uncertain.
export default function useVerseLeave({ verseId, name, actor, userSubAccount, recipeKey, onSurfaceResult }) {
  const [leaving, setLeaving] = useState(false);
  const [leaveReceipt, setLeaveReceipt] = useState(null);
  const [leaveUncertain, setLeaveUncertain] = useState(false);
  const leaveOperation = useCommandOperation(`verse:${verseId}:leave`);
  const leave = async (retry = false) => {
    const pending = leaveOperation.current();
    if (leaving || (pending && retry !== true) || leaveReceipt || !actor?.hasStanding || actor?.isCanonicalOwner) return;
    if (retry === true && !pending) return;
    const proceed = retry === true || await confirmDestructive(VERSE_LIFECYCLE_ACTION.VERSE_LEAVE, { name, confirmLabel: `Leave ${name || 'this Verse'}` });
    if (!proceed) {
      onSurfaceResult?.(cancelled({ message: 'No change made.' }));
      return;
    }
    setLeaving(true);
    try {
      const body = pending?.body || {
        verseKey: firstText(userSubAccount?.versetype, recipeKey, 'self_verse'),
        verseId: Number(verseId),
        reason: 'left_from_command_panel',
      };
      if (!pending && !await leaveOperation.begin({ body })) throw new Error('unconfirmed');
      if (!leaveOperation.live()) return;
      const response = await axios.post('/rora/main/verses/leave', body);
      if (!leaveOperation.live()) return;
      const until = formatDate(response.data?.canRejoinBefore);
      if (!until) throw new Error('unconfirmed');
      await leaveOperation.settle(); setLeaveUncertain(false);
      setLeaveReceipt(`You left ${name}. Rejoin before ${until} to restore your Verse persona.`);
      setLeaving(false);
    } catch (error) {
      if (!leaveOperation.live()) return;
      if (error.response?.data?.code === 'VERSE_ALREADY_LEFT') { await leaveOperation.settle(); setLeaveUncertain(false); setLeaveReceipt('You have already left this Verse.'); setLeaving(false); return; }
      const uncertain = commandOutcome({ error }).outcomeState === 'uncertain';
      if (!uncertain) await leaveOperation.settle();
      setLeaveUncertain(uncertain);
      onSurfaceResult?.(failed(
        COMMAND_REASON.BACKEND_REJECTED,
        error?.response?.data?.message || error?.response?.data?.error || 'The membership could not be ended right now.',
      ));
      setLeaving(false);
    }
  };
  return { leave, leaving, leaveReceipt, leaveUncertain, pending: leaveOperation.pending };
}
