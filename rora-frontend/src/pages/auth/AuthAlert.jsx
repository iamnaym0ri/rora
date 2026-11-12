import { X } from "lucide-react";

/**
 * Release 2.2.16 (owner brief 4): a sign-in or sign-up banner (an oauthErrorCopy outcome or a form error) with a close
 * control, in Rora's style for dismissable notices: the lucide X the inbox's dismiss and the Settings sheets' close
 * use, on a quiet round button. Dismissing hides the banner; the page also removes the `?error=` that raised it
 * (authErrorQuery.js, withoutErrorQuery), so a reload does not bring it back. Without `onDismiss` it renders exactly as before.
 */
export default function AuthAlert({ as: Tag = "div", variant = "is-error", role, onDismiss, children }) {
  return (
    <Tag className={`auth-entry-alert ${variant}${onDismiss ? " is-dismissible" : ""}`} role={role}>
      {children}
      {onDismiss ? (
        <button type="button" className="auth-entry-alert-dismiss" aria-label="Dismiss" title="Dismiss" onClick={onDismiss}>
          <X size={14} aria-hidden="true" />
        </button>
      ) : null}
    </Tag>
  );
}
