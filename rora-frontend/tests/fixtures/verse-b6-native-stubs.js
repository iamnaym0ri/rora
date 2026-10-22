// Native notification state is outside this fixture. Do not read, clear or
// rebind the real installation while synthetic users exercise the web runtime.
export const RoraDevice = new Proxy({}, { get: () => async () => ({ notifications: 0, status: 'none', enabled: false }) });
export const PushNotifications = { addListener: async () => ({ remove() {} }), checkPermissions: async () => ({ receive: 'denied' }), removeAllListeners: async () => {} };
