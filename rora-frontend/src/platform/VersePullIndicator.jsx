import ErrorToast from './ErrorToast.jsx';

// Release 2.2.19k (owner, H1): a Verse's pull to refresh shows Main's own spinner, the 40px glass disc
// (main.css .main-profile-pull-indicator), driven by useProfilePullRefresh's `--profile-pull` on the pull root. It sits
// in a zero-height anchor at the top of the Verse's content, so nothing moves at rest. A refresh that fails keeps what
// is on screen and says so in a 5-second Rora toast.
export default function VersePullIndicator({ state, label = 'Refreshing' }) {
  const refreshing = state === 'refreshing';
  return <div className="verse-pull-anchor">
    <div className={`main-profile-pull-indicator${refreshing ? ' is-refreshing' : ''}`} role="status" aria-label={refreshing ? label : undefined}><span /></div>
    <ErrorToast message={state === 'failed' ? 'Could not refresh this Verse. Pull down to try again.' : ''} id="verse-refresh-error" />
  </div>;
}
