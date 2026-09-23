import { ArrowUpRight } from "lucide-react";
import LegalDocument from "./legal/LegalDocument.jsx";
import InfoLink from "./legal/InfoLink.jsx";

/**
 * The public account-deletion resource.
 *
 * Google Play requires a web link "where users can request app account
 * deletion and associated data deletion", and is specific about what makes one
 * acceptable: it must load without error, put the deletion pathway prominently
 * on the page, name the app or developer as the store listing does, and — the
 * clause this page exists for — give someone a way to request deletion
 * "without sending the user back to the app and requiring them to re-download
 * it to submit their request". Checked against Google's policy on
 * September 23, 2026.
 *
 * ─── WHY THIS PAGE DOES NOT DELETE ANYTHING ────────────────────────────────
 *
 * The obvious reading is "put a delete button on the web". That would mean an
 * unauthenticated endpoint that destroys accounts, and the only thing standing
 * between it and anyone on the internet would be whatever check was bolted on
 * afterwards. Rora already has a deletion flow that reauthenticates properly —
 * a password, or an emailed code for accounts that sign in with a provider and
 * have no password — and Google's policy explicitly accepts "a customer
 * service email or a form they can submit a request through" as the web
 * mechanism.
 *
 * So: signed-in people are pointed at the real in-app flow, and people who
 * cannot sign in get a request route that a human handles with identity checks
 * proportionate to what is being asked. Nobody has to reinstall the app, and
 * no new way to delete a stranger's account was invented to satisfy a form.
 *
 * Everything stated below about timing, scope and what survives deletion is
 * taken from the implementation in `accountDeletionService.js` and the
 * `DELETION_MANIFEST`, not from a policy summary.
 */

const email = 'rora-contact@rorasocial.com';
const requestLink = `mailto:${email}?subject=Account%20deletion%20request`;

const sections = [
  {
    id: "request",
    title: "Request deletion of your Rora account",
    body: <>
      <p>Rora is operated by Joshua Nyamori, known publicly as naym0ri, from Texas, United States. This page explains how to delete a Rora account and the data held with it. You can use it whether or not you still have the app installed.</p>
      <h3>If you can sign in</h3>
      <p>Open <InfoLink to="/settings">Settings</InfoLink> in Rora, on the web or in the app, and choose <strong>Delete account</strong> under “Deactivate or Delete Account”. Rora asks you to confirm it is you: with your password, or, if you sign in with Google, Discord or Apple and never set a password, with a code sent to your email address. This is the fastest route and it starts immediately.</p>
      <h3>If you cannot sign in</h3>
      <p>Email <a className="contact-email" href={requestLink}>{email} <ArrowUpRight size={19} aria-hidden="true" /></a> with the subject <strong>“Account deletion request”</strong>. You do not need the app installed and you will not be asked to reinstall it.</p>
      <p>Tell us the username or the email address on the account, and that you are asking for the account and its data to be deleted. We may need proportionate evidence that the account is yours before acting — deleting an account on an unverified request would be its own harm. Do not send identity documents unless we explain why they are needed and agree a safe way to provide them.</p>
      <p>Joshua personally reads this inbox regularly, without a fixed response timetable. We will confirm when deletion has been started and when it has completed.</p>
    </>,
  },
  {
    id: "what-happens",
    title: "What deletion does, and when",
    body: <>
      <p>Deletion is not a deactivation. When it starts, your content stops being reachable through ordinary Rora access, Verses you still own are closed, your other signed-in sessions are ended, and the devices attached to your account stop receiving notifications.</p>
      <p><strong>There is a 30-day recovery period.</strong> During it you can cancel by opening Rora and choosing <strong>Restore</strong>; signing in on its own does not cancel deletion, and nothing else reverses it. We built the window in deliberately, because an account deleted in a bad hour is not always meant to stay deleted.</p>
      <p>After the 30 days, the account record and the personal data held with it are erased. Erasure is permanent and cannot be undone.</p>
    </>,
  },
  {
    id: "scope",
    title: "What is deleted, and what is not",
    body: <>
      <p><strong>Deleted:</strong> your account record and profile; your posts, comments and messages, including the media attached to them; your reactions, saved items and drafts; your friendships, memberships, invitations and requests; your settings and notification preferences; the registrations that let your phones receive notifications, and the provider tokens held with them.</p>
      <p><strong>Not deleted, and why:</strong></p>
      <ul>
        <li><strong>Reports you made about other people, and moderation records about your account,</strong> are kept with your identity removed. A safety record that disappears when the account that caused it is deleted is a safety record that protects nobody.</li>
        <li><strong>Records we are legally required to keep</strong> are kept for as long as that requirement lasts, and no longer.</li>
        <li><strong>A Verse you transferred to someone else</strong> continues without you. It belongs to its current owner; your personal content inside it still follows your deletion.</li>
        <li><strong>Copies other people already made</strong> — a screenshot, a message they saved, a file they downloaded — are outside anything Rora can reach.</li>
      </ul>
      <p>The <InfoLink to="/privacy">Privacy Policy</InfoLink> sets out the retention rules in full.</p>
    </>,
  },
  {
    id: "other-requests",
    title: "Deleting some data without deleting your account",
    body: <>
      <p>You do not have to delete your whole account to remove things. You can delete individual posts, comments and messages in the app, and change what your profile shows in Settings.</p>
      <p>For anything broader — a copy of your information, a correction, erasure of a particular category, restriction, portability, or an objection to a particular use — email <a href={`mailto:${email}?subject=Privacy%20request`}>{email}</a> with the subject “Privacy request”. <InfoLink to="/contact#privacy-requests">The contact page</InfoLink> explains what to include and what we can and cannot do.</p>
      <p>If you need legal erasure or urgent removal rather than ordinary deletion, say so in your request, so it is assessed separately from the 30-day recovery period.</p>
    </>,
  },
];

export default function DeleteAccount() {
  return <LegalDocument title="Delete your Rora account" sections={sections} />;
}
