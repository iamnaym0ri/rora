// Separate serve-only fixture config: native dependencies are mocked at the
// seam for the actual age adapter and hook. Never imported by product builds.
import base from '../../vite.config.js';
export default env => {
  if (env.command !== 'serve') throw Error('Age fixture is serve-only');
  const config = base(env);
  const stubs = {
    native: 'export const isNativeTrial=()=>window.fixtureNativeAge===true;',
    app: `export const App={addListener:async(name,fn)=>{if(name!=='appStateChange')throw Error('unexpected event');window.fixtureForeground=fn;window.fixtureListeners++;return {remove:async()=>{window.fixtureListeners--;if(window.fixtureForeground===fn)window.fixtureForeground=null;}};}};`,
    core: `export const Capacitor={getPlatform:()=> 'android',isPluginAvailable:()=>true};export const registerPlugin=()=>({read:async()=>{window.fixtureNativeReads++;return {signal:window.fixtureSignal};}});`,
  };
  return { ...config, plugins: [{ name: 'isolated-age-native-fixture', enforce: 'pre',
    resolveId(source, importer = '') {
      const path = importer.replaceAll('\\', '/');
      const hook = path.endsWith('/platform/useStoreAgeSignalSync.js');
      const adapter = path.endsWith('/platform/storeAgeSignals.js');
      const name = (hook || adapter) && source === './native.js' ? 'native'
        : hook && source === '@capacitor/app' ? 'app' : adapter && source === '@capacitor/core' ? 'core' : null;
      return name ? `\0age-fixture:${name}` : null;
    },
    load(id) { return id.startsWith('\0age-fixture:') ? stubs[id.split(':')[1]] : null; },
  }, ...config.plugins], server: { ...config.server, host: '127.0.0.1', port: 4227, strictPort: true, proxy: {} } };
};
