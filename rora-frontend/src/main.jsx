import CallProvider from './main/messages/CallProvider.jsx';
import MainDmIsland from './main/messages/notifications/MainDmIsland.jsx';
import IncomingCallIsland from './main/messages/notifications/IncomingCallIsland.jsx';
import VersePostingIsland from './platform/VersePostingIsland.jsx';
import ContentLinkHandoff from './platform/ContentLinkHandoff.jsx';
import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'react-hot-toast';
import {BrowserRouter, Routes, Route, Navigate} from 'react-router';
import './index.css'
import './mobile/mobileExperience.css'
import { installMediaFallback } from './utils/mediaFallback.js';
import { installDisplayScale } from './displayScale/installDisplayScale.js';
import { installTheme } from './theme/installTheme.js';
import App from './App.jsx'
import Protect from './pages/Components/protect.jsx';
import AuthProvider from './Auth.jsx';
import UserModerationProvider from './main/moderation/UserModerationProvider.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import RegisterComplete from './pages/RegisterComplete.jsx';
import TermsOfService from './pages/TermsOfService.jsx';
import PrivacyPolicy from './pages/PrivacyPolicy.jsx';
import Contact from './pages/Contact.jsx';
import DeleteAccount from './pages/DeleteAccount.jsx';
import ChildSafety from './pages/ChildSafety.jsx';
import CommunityGuidelines from './pages/CommunityGuidelines.jsx';
import InfoRouteHost from './pages/legal/InfoRouteHost.jsx';
import TakedownRequest from './pages/TakedownRequest.jsx';
import LegalHistory from './pages/legal/LegalHistory.jsx';
import UpcomingPolicy from './pages/legal/UpcomingPolicy.jsx';
import Appeal from './pages/Appeal.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import Settings from './pages/Settings.jsx';
import VerseSettings from './pages/VerseSettings.jsx';
import VerseNav from './verseNav.jsx';
import SpotifyConnectorCallback from './pages/SpotifyConnectorCallback.jsx';
import InviteAcceptPage from './pages/InviteAcceptPage.jsx';
import ShareLandingPage from './pages/ShareLandingPage.jsx';
import VersePreviewRoute from './pages/VersePreviewRoute.jsx';
import ShowcasePublicPage from './pages/ShowcasePublicPage.jsx';
import ProfileRouteEntry from './pages/ProfileRouteEntry.jsx';
import OwnProfileRedirect from './main/components/OwnProfileRedirect.jsx';
import { MainFeedRoute, MainMessagesRoute, MainOverviewRoute, MainVersesRoute } from './main/MainContent.jsx';
import MainFrontDoor from './main/components/MainFrontDoor.jsx';
import LazyDraftPreviewRoute from './draftPreview/LazyDraftPreviewRoute.jsx';
import NativePlatformBridge from './platform/NativePlatformBridge.jsx';
import AppNoticeHost from './platform/AppNoticeHost.jsx';
import NativeAccountScope from './platform/NativeAccountScope.jsx';
import { isNativeTrial } from './platform/native.js';
import RecoveryStorageGate from './platform/RecoveryStorageGate.jsx';
import AppUpdateGate from './platform/AppUpdateGate.jsx';
import AccountSwitchHost from './platform/AccountSwitchHost.jsx';

const removeMediaFallback = installMediaFallback({ document, backendUrl: import.meta.env.VITE_BACKEND_URL || import.meta.env.VITE_API_BASE_URL });
if (import.meta.hot) import.meta.hot.dispose(removeMediaFallback);

// Adaptive large-display scaling: fit the document root before the first frame
// paints so a 4K/TV viewport never shows the unscaled interface first. Inert
// (scale 1, no overrides) on every viewport up to and including 1920×1080.
const removeDisplayScale = installDisplayScale();
if (import.meta.hot) import.meta.hot.dispose(removeDisplayScale);

// Appearance theme: resolve light/dark from the locally stored choice and write
// it to the document root before the first frame, so a light-theme user never
// sees a dark flash on load. The account's stored choice arrives later with
// /rora/main/settings and takes over from there (see useAppearanceTheme).
const removeTheme = installTheme();
if (import.meta.hot) import.meta.hot.dispose(removeTheme);

if (isNativeTrial() && window.location.pathname === '/') window.history.replaceState(null, '', '/app');

// Release 2.2.19k (E2–E5; contract S7): /__preview/… are the website's link-preview render pages, captured by the server
// for Instagram, X and the rest. They render alone (no providers, gates or chrome) at their own fixed size, so the
// display scale is undone, and they are not in the phone app's bundle (the branch is dead code there).
const LinkPreviewApp = import.meta.env.VITE_MOBILE_BUNDLED !== '1' && window.location.pathname.startsWith('/__preview/')
  ? lazy(() => import('./linkPreview/LinkPreviewApp.jsx'))
  : null;
if (LinkPreviewApp) removeDisplayScale();

createRoot(document.getElementById('root')).render(
  LinkPreviewApp ? <Suspense fallback={null}><LinkPreviewApp /></Suspense>
  : isNativeTrial() && import.meta.env.VITE_MOBILE_CONFIGURED !== '1'
  ? <main style={{ padding: 'max(32px, env(safe-area-inset-top)) 24px', fontFamily: 'system-ui' }}>
      <h1>Rora trial setup required</h1>
      <p>This installation checks packaging only. Rebuild with the approved test environment before signing in.</p>
    </main>
  :
  <StrictMode>
    <AppUpdateGate />
    <RecoveryStorageGate>
    <BrowserRouter>
       <AuthProvider>
          <NativePlatformBridge />
          <ContentLinkHandoff />
          <NativeAccountScope>
          {/* Block/restrict and report mount ABOVE the router: both decisions
              are reachable from Rora Main and from inside a Verse runtime, and
              a modal owned by either would unmount when the other took the
              screen. */}
          <UserModerationProvider>
          <MainDmIsland />
          <VersePostingIsland />
          {/* Toasts are the website's; the app shows the same messages in place
              (AppNoticeHost; owner, 8B). */}
          {/* 2.2.19h review: the website's toasts sit above the Verse overlays (z-index 99999 to 100050), as the app's
              notices do (2147483000), and below the legal gate. */}
          {isNativeTrial() ? <AppNoticeHost /> : <Toaster containerStyle={{ zIndex: 2147483000 }} toastOptions={{ duration: 4000, error: { duration: 5000 } }} />}
          {/* 2.2.19k (J5): account switching runs here, inside the call provider, on every route. */}
          <CallProvider><IncomingCallIsland /><AccountSwitchHost /><InfoRouteHost>
          <Routes>
            <Route path='/' element={<Login />} />
            <Route path='/login' element={<Login />} />
            <Route path='/register' element={<Register />} />
            <Route path='/register/complete' element={<RegisterComplete />} />
            <Route path='/terms' element={<TermsOfService />} />
            <Route path='/privacy' element={<PrivacyPolicy />} />
            <Route path='/contact' element={<Contact />} />
            {/* Both stores require these two to be public and to load without
                an account: Google Play's account-deletion web resource, and
                the child safety standards a Social-category app has to
                publish. Behind auth they would satisfy neither. */}
            <Route path='/delete-account' element={<DeleteAccount />} />
            <Route path='/child-safety' element={<ChildSafety />} />
            <Route path='/takedown-request' element={<TakedownRequest />} />
            <Route path='/community-guidelines' element={<CommunityGuidelines />} />
            <Route path='/legal/history' element={<LegalHistory />} />
            {/* The service-change notice links straight here, so it has to answer
                a cold visit from a signed-out reader — never fall through to the
                protected app. */}
            <Route path='/legal/upcoming' element={<UpcomingPolicy />} />
            <Route path='/appeal' element={<Appeal />} />
            <Route path='/join/:token' element={<InviteAcceptPage />} />
            <Route path='/s/:type/:id/:slug?' element={<ShareLandingPage />} />
            <Route path='/main/:verseName/preview' element={<VersePreviewRoute />} />
            {/* Public Showcase wall. Deliberately outside <Protect>: a public
                gallery must be readable without an account, a membership, or a
                manufactured Verse subaccount. The backend projection is the
                authority and returns public content only. */}
            <Route path='/showcase/:verseSlug' element={<ShowcasePublicPage />} />
            {/* Outreach draft preview (Track A / A2a). Public and signed-out by
                design: a secret token grants a read-only view of ONE draft. */}
            <Route path='/p/:token' element={<LazyDraftPreviewRoute />} />
            <Route path="/profile/:username" element={<ProfileRouteEntry />} />
            {/* Rora's front door. Sign-in, sign-up, OAuth and every "go home"
                land on /app: the Verse Hub for someone whose first-run tour is
                about to open (it starts there), their own profile from then
                on. */}
            <Route path='/app' element={<Protect><MainFrontDoor /></Protect>} />
            <Route path='/forgot-password' element={<ForgotPassword />} />
            <Route path='/settings' element={<Protect><Settings /></Protect>} />
            <Route path='/verse-settings' element={<Protect><VerseSettings /></Protect>} />
            <Route path='/connectors/spotify/callback' element={<Protect><SpotifyConnectorCallback /></Protect>} />
            <Route path="/verse/:verseName/*" element={<Protect><VerseNav /></Protect>} />
            <Route element={<Protect><App /></Protect>}>
              <Route path="/main">
                <Route index element={<Navigate to="/app" replace />} />
                <Route path="feed" element={<MainFeedRoute />} />
              <Route path="messages" element={<MainMessagesRoute />} />
              <Route path="verses" element={<MainVersesRoute />} />
              <Route path="overview" element={<MainOverviewRoute />} />
            </Route>
              <Route path="/profile" element={<OwnProfileRedirect />} />
            </Route>
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
          </InfoRouteHost></CallProvider>
          </UserModerationProvider>
          </NativeAccountScope>
        </AuthProvider>
    </BrowserRouter>
    </RecoveryStorageGate>
  </StrictMode>,
);
