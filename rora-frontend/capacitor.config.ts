import type { CapacitorConfig } from '@capacitor/cli';

// Development identity only. Owner approval/association setup precedes device proof.
const config: CapacitorConfig = {
  appId: 'com.rorasocial.trial',
  appName: 'Rora Trial',
  webDir: 'dist-mobile',
  server: { hostname: 'localhost', androidScheme: 'https', iosScheme: 'capacitor', cleartext: false },
  android: { allowMixedContent: false },
  ios: { contentInset: 'never' },
  plugins: {
    // One WebView cookie/HTTP/SSE/media strategy under test; no JS cookie export
    // or partial native fetch patch masquerading as a unified authenticated transport.
    CapacitorCookies: { enabled: false },
    CapacitorHttp: { enabled: false },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'banner', 'list'] },
  },
};
export default config;
