import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import axios from 'axios';
import catalog from '../../shared/legal/catalog.json';
import { legalSelectionPending, loadLegalSelection } from '../src/pages/legal/currentLegal.js';
import TermsOfService from '../src/pages/TermsOfService.jsx';
import PrivacyPolicy from '../src/pages/PrivacyPolicy.jsx';
import Contact from '../src/pages/Contact.jsx';
import ChildSafety from '../src/pages/ChildSafety.jsx';
import DeleteAccount from '../src/pages/DeleteAccount.jsx';
import CommunityGuidelines from '../src/pages/CommunityGuidelines.jsx';
import LegalHistory from '../src/pages/legal/LegalHistory.jsx';
import UpcomingPolicy from '../src/pages/legal/UpcomingPolicy.jsx';

const pages = {
  '/terms': TermsOfService, '/privacy': PrivacyPolicy, '/contact': Contact,
  '/child-safety': ChildSafety, '/delete-account': DeleteAccount,
  '/community-guidelines': CommunityGuidelines,
  '/legal/history': LegalHistory, '/legal/upcoming': UpcomingPolicy,
};

const KINDS = ['terms', 'privacy'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

// #2962 (owner, 4 Dec 2026, option B): the static pages show the pair in effect when the site is built. The server
// moves its selection at 00:00 UTC on the upcoming pair's effective date (legal_current_documents, #2700); a build has
// no server, so this is that answer, worked out from the bundled catalog alone: before the date the bundled current
// pair with the bundled upcoming one, from the date the upcoming pair with nothing upcoming (the server's own answer
// since 2 Dec). It depends on the catalog and the day only, never on the clock's year: the same catalog prerenders
// the same bytes on any later day.
export function legalPairInEffect(now, source = catalog) {
  const upcoming = source.upcoming;
  const date = upcoming && KINDS.map(kind => source.documents[upcoming[kind]]?.effectiveDate).find(value => DAY.test(value || ''));
  const switched = Boolean(date) && now >= Date.parse(`${date}T00:00:00Z`);
  return switched
    ? { switched, effectiveDate: date, current: { terms: upcoming.terms, privacy: upcoming.privacy }, upcoming: null }
    : { switched, effectiveDate: null, current: { terms: source.current.terms, privacy: source.current.privacy }, upcoming };
}

// Settles the readers' selection (currentLegal.js) on that answer once, before any page renders, so no reader waits
// for a server ("Loading the version in effect…" is an app frame that needs an AuthProvider). Only after the switch
// is there anything to settle: before it, the bundled pair is the one in effect and the readers never wait. The reader
// asks through axios; for this one read the answer comes from here, so the prerender still makes no network request.
export async function settlePublicDocumentsSelection(now = Date.now()) {
  const pair = legalPairInEffect(now);
  if (!pair.switched) return pair;
  const original = axios.defaults.adapter;
  axios.defaults.adapter = async config => ({ data: { current: pair.current, upcoming: null, documents: {} },
    status: 200, statusText: 'OK', headers: {}, config, request: null });
  let selection;
  try { selection = await loadLegalSelection({ refresh: true }); } finally { axios.defaults.adapter = original; }
  if (!selection?.served || legalSelectionPending(selection, now)
    || KINDS.some(kind => selection.current[kind].id !== pair.current[kind])) {
    throw new Error(`Public documents: the pair in effect (${KINDS.map(kind => pair.current[kind]).join(', ')}) could not be selected`);
  }
  return pair;
}

export function renderPublicDocument(url) {
  const Page = pages[new URL(url, 'https://rorasocial.com').pathname];
  if (!Page) throw new Error('Unknown public document route');
  return renderToStaticMarkup(<StaticRouter location={url}><Page /></StaticRouter>);
}
