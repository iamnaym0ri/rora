import { renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router';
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

export function renderPublicDocument(url) {
  const Page = pages[new URL(url, 'https://rorasocial.com').pathname];
  if (!Page) throw new Error('Unknown public document route');
  return renderToStaticMarkup(<StaticRouter location={url}><Page /></StaticRouter>);
}
