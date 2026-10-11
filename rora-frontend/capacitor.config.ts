import type { CapacitorConfig } from '@capacitor/cli';

// The provisional trial identity remains the default, and the release channel
// supplies the approved one. `scripts/mobile/releaseProfile.mjs` validates
// these before a release build; here they are only read, so `cap sync` writes
// the same identity Gradle and Xcode compile against instead of a second one
// that happens to match today.
//
// Note what this does NOT move: the Android `namespace` and the committed Java
// package are still `com.rorasocial.trial`, because renaming a package is a
// separate change with no user-visible effect. Android allows an applicationId
// that differs from its namespace; `res/values/strings.xml` keeps
// `package_name` and `custom_url_scheme` on the old value for the same reason.
const config: CapacitorConfig = {
  appId: process.env.RORA_APP_ID?.trim() || 'com.rorasocial.trial',
  appName: process.env.RORA_APP_NAME?.trim() || 'Rora Trial',
  webDir: 'dist-mobile',
  // Keep the bundled app at its layout scale on both native platforms.
  zoomEnabled: false,
  server: { hostname: 'localhost', androidScheme: 'https', iosScheme: 'capacitor', cleartext: false },
  android: { allowMixedContent: false },
  ios: { contentInset: 'never' },
  plugins: {
    // One WebView cookie/HTTP/SSE/media strategy under test; no JS cookie export
    // or partial native fetch patch masquerading as a unified authenticated transport.
    CapacitorCookies: { enabled: false },
    CapacitorHttp: { enabled: false },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'banner', 'list'] },
    // Android: MainActivity handles the window's insets so the keyboard never
    // resizes the app (keepKeyboardOverTheApp); SystemBars keeps its bar styles.
    SystemBars: { insetsHandling: 'disable' },
  },
};
export default config;
