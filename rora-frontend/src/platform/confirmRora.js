import { createElement } from 'react';
import toast from 'react-hot-toast';
import { nativeSessionBoundary } from './sessionBoundary.js';
import RoraConfirmation from './RoraConfirmation.jsx';

export const RORA_CONFIRMATION = 'rora-confirmation';
nativeSessionBoundary.onReset(() => toast.dismiss(RORA_CONFIRMATION));

// One notice at a time across callers. Call only after the action is confirmed.
export function confirmRora(message) {
  return toast.custom(item => createElement(RoraConfirmation, { item, message }), {
    id: RORA_CONFIRMATION, className: RORA_CONFIRMATION, duration: 2400, removeDelay: 220,
  });
}
