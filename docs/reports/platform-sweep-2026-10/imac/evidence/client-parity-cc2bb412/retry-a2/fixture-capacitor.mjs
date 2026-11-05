// Test boundary only: cannot reach WKWebView's inherited native handlers.
export const Capacitor={isNativePlatform:()=>false,getPlatform:()=> 'web',isPluginAvailable:()=>false,convertFileSrc:v=>v};
export class CapacitorException extends Error {}
export class WebPlugin {addListener(){return Promise.resolve({remove:async()=>{}})}}
export const registerPlugin=name=>new Proxy({}, {get:(_,method)=>async()=>{(window.__PS_NATIVE_CALLS__ ||= []).push({name,method});if(method==='addListener')return{remove:async()=>{}};throw Error('Native plugin blocked in isolated fixture')}});
export const SystemBars=registerPlugin('SystemBars');
export function buildRequestInit(){throw Error('Native network blocked in isolated fixture')}
window.__PS_NATIVE_MOCK__=true;
