import { createElement } from 'react';
import toast from 'react-hot-toast';
import { nativeSessionBoundary } from './sessionBoundary.js';
import RoraConfirmation from './RoraConfirmation.jsx';
import { ERROR_TOAST_MS } from './ErrorToast.jsx';

export const RORA_CONFIRMATION = 'rora-confirmation';
// 2.2.19n (owner, 17 Nov: errors are Rora toasts that close after 5 seconds): the error pill lasted 4 s. A
// confirmation is not an error and keeps its 2.4 s.
export const CONFIRMATION_MS = 2400;
nativeSessionBoundary.onReset(() => toast.dismiss(RORA_CONFIRMATION));

// One notice at a time across callers. Call only after the action is confirmed.
export function confirmRora(message, { error = false, celebrate = false } = {}) {
  return toast.custom(item => createElement(RoraConfirmation, { item, message, error, celebrate, animationKey: item.createdAt }), {
    id: RORA_CONFIRMATION, className: RORA_CONFIRMATION, duration: error ? ERROR_TOAST_MS : CONFIRMATION_MS, removeDelay: 220,
  });
}

export const failRora = message => confirmRora(message, { error: true });
