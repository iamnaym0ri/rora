// Read-only source/fixture audit. No network, phone input, build or app navigation.
// Usage: node audit.mjs <repo> <client SHA> <server SHA> <Capacitor node_modules>
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

const [repo, client, server, modules] = process.argv.slice(2);
assert.ok(repo && /^[a-f0-9]{40}$/.test(client) && /^[a-f0-9]{40}$/.test(server) && modules);
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
const source = (ref, path) => git('show', `${ref}:${path}`);
const sha = value => createHash('sha256').update(value).digest('hex');
const dataModule = value => `data:text/javascript;base64,${Buffer.from(value).toString('base64')}`;
const urlSource = source(client, 'rora-frontend/src/platform/urlPolicy.js');
const deliverySource = source(client, 'rora-frontend/src/platform/linkDelivery.js');
const urlModule = dataModule(urlSource);
const { parseInternalDestination } = await import(urlModule);
const { createLinkDeliveryGuard, dispatchProductDestination } = await import(dataModule(
  deliverySource.replace("'./urlPolicy.js'", JSON.stringify(urlModule))));
const aasaSource = source(server, 'rora-frontend/public/.well-known/apple-app-site-association');
const aasa = JSON.parse(aasaSource);
const details = aasa.applinks.details.find(item => item.appIDs.includes('9W8CN9V8NR.com.rorasocial.app'));
assert.ok(details);
const canonical = 'https://rorasocial.com';
const alias = 'https://app.rorasocial.com';
const checks = [];
const findings = [];
function check(name, fn) { fn(); checks.push(name); }
// Deliberately limited local matcher for the exact path/query components used
// here. This does not emulate iOS association caching or prove OS link dispatch.
function associationDecision(value) {
  const url = new URL(value);
  for (const component of details.components) {
    const path = component['/'];
    const matches = path.endsWith('*') ? url.pathname.startsWith(path.slice(0, -1)) : url.pathname === path;
    if (!matches) continue;
    if (component['?'] && !Object.entries(component['?']).every(([key, value]) => url.searchParams.get(key) === value)) continue;
    return component.exclude !== true;
  }
  return false;
}
const paths = ['/s/verse-post/42', '/s/verse-post/9999999999999999999/title', '/s/post/42', '/s/post/42/title', '/s/profile/fixture_user', '/s/profile/42/title'];
for (const host of [canonical, alias]) for (const path of paths) {
  check(`route and AASA ${host}${path}`, () => {
    assert.equal(parseInternalDestination(host + path, canonical, [alias]), path);
    assert.equal(associationDecision(host + path), true);
    assert.equal(associationDecision(host + path + '?rora_web=1'), false);
  });
}
for (const value of ['https://api.rorasocial.com/s/post/42', 'https://evil.test/s/post/42', 'https://rorasocial.com.evil.test/s/post/42', 'https://u:p@rorasocial.com/s/post/42', 'http://rorasocial.com/s/post/42', canonical + '/s/post/42#fragment', canonical + '/s/post/%2F42']) {
  check(`refuse ${value}`, () => assert.equal(parseInternalDestination(value, canonical, [alias]), null));
}
for (const path of paths) {
  for (const firstOrigin of [canonical, alias]) {
    const secondOrigin = firstOrigin === canonical ? alias : canonical;
    check(`duplicate delivery ${firstOrigin}${path}`, () => {
      let time = 0;
      const accept = createLinkDeliveryGuard({ siteOrigin: canonical, linkOrigins: [alias], now: () => time });
      assert.deepEqual(accept(firstOrigin + path), { kind: 'destination', path });
      assert.equal(accept(secondOrigin + path), null);
      time = 3001;
      assert.deepEqual(accept(firstOrigin + path), { kind: 'destination', path });
    });
  }
}
const calls = [];
await dispatchProductDestination('/main/feed?post=42', { siteOrigin: canonical, navigate: value => calls.push(value) });
assert.deepEqual(calls, ['/main/feed']);
findings.push({ id: 'B5-IOS-LINK-02', kind: 'integration trap', input: '/main/feed?post=42', actual: calls[0], required: '/main/feed?post=42', scope: 'Only if the new direct-post router passes its resolved path through dispatchProductDestination/urlPolicy. Existing ShareLandingPage uses navigate directly.' });
assert.equal(parseInternalDestination(canonical + '/s/post/42', alias, [alias]), null);
findings.push({ id: 'B5-IOS-LINK-03', kind: 'development build configuration', actual: 'app host used for both siteOrigin and linkHost refuses canonical host', required: 'VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com; RORA_LINK_HOST=app.rorasocial.com (already correct in ios/rora-build.sh)' });
const bridge = source(client, 'rora-frontend/src/platform/NativePlatformBridge.jsx');
check('LINK-01 remains in published client', () => {
  assert.ok(bridge.includes('if (!stopped) await navigateProduct(delivery.path);'));
  assert.ok(bridge.includes("Sign-in could not finish. Start again from the app."));
});
findings.push({ id: 'B5-IOS-LINK-01', kind: 'source finding', actual: 'ordinary product dispatch has no hold/ready wait and uses sign-in error; pathname-only shownAt and timeout are insufficient for a ready post overlay' });
check('launch snapshot replay guard is per instance', () => {
  const make = () => createLinkDeliveryGuard({ siteOrigin: canonical, linkOrigins: [alias], now: () => 0 });
  assert.ok(make()(canonical + paths[0]));
  assert.ok(make()(canonical + paths[0]));
});
const native = readFileSync(resolve(repo, 'rora-frontend/ios/App/App/SceneDelegate.swift'), 'utf8');
const proxy = readFileSync(resolve(modules, '@capacitor/ios/Capacitor/Capacitor/CAPSceneDelegateProxy.swift'), 'utf8');
const app = readFileSync(resolve(modules, '@capacitor/app/ios/Sources/AppPlugin/AppPlugin.swift'), 'utf8');
const plugin = readFileSync(resolve(modules, '@capacitor/ios/Capacitor/Capacitor/CAPPlugin.m'), 'utf8');
check('native forwards connection options, warm URL contexts and browsing activities', () => {
  for (const value of ['SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)', 'SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)', 'SceneDelegateProxy.shared.scene(scene, continue: userActivity)']) assert.ok(native.includes(value));
});
check('dependency retains cold delivery until first appearance and late JS listener', () => {
  for (const value of ['forName: .capacitorViewDidAppear', 'removeObserver(token)', 'connectionOptions.userActivities', 'NSUserActivityTypeBrowsingWeb', 'ApplicationDelegateProxy.shared.lastURL = url']) assert.ok(proxy.includes(value));
  assert.equal(app.match(/notifyListeners\("appUrlOpen", data: makeUrlOpenObject\(object\), retainUntilConsumed: true\)/g)?.length, 2);
  assert.ok(app.includes('if let lastUrl = ApplicationDelegateProxy.shared.lastURL'));
  assert.ok(plugin.includes('[self sendRetainedArgumentsForEvent:eventName]'));
});
const entitlements = JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', resolve(repo, 'rora-frontend/ios/App/App/App.entitlements')], { encoding: 'utf8' }));
check('two native Associated Domains match server contract', () => {
  assert.deepEqual(entitlements['com.apple.developer.associated-domains'].sort(), ['applinks:app.rorasocial.com', 'applinks:rorasocial.com']);
  const project = readFileSync(resolve(repo, 'rora-frontend/ios/App/App.xcodeproj/project.pbxproj'), 'utf8');
  assert.equal(project.match(/CODE_SIGN_ENTITLEMENTS = App\/App.entitlements;/g)?.length, 2);
});
const helper = readFileSync(resolve(repo, 'rora-frontend/ios/rora-build.sh'), 'utf8');
check('build helper selects canonical plus alias', () => {
  assert.ok(helper.includes('export VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com'));
  assert.ok(helper.includes('export RORA_LINK_HOST=app.rorasocial.com'));
});
const b4 = source('ce477fc694f2805db541b2a8eec67dae869cd584', 'rora-frontend/ios/App/App/SceneDelegate.swift');
const hold = text => text.slice(text.indexOf('    private func holdMainScrollOrigin'), text.indexOf('    // Settings > Accessibility'));
check('B4 outer-scroll hold unchanged', () => assert.equal(hold(native), hold(b4)));
process.stdout.write(JSON.stringify({ auditedAt: new Date().toISOString(), nativeSource: git('rev-parse', 'HEAD').trim(), clientSource: client, serverSource: server, capacitor: JSON.parse(readFileSync(resolve(modules, '@capacitor/ios/package.json'))).version, appPlugin: JSON.parse(readFileSync(resolve(modules, '@capacitor/app/package.json'))).version, checks: checks.length, passed: checks, findings, hashes: { aasa: sha(aasaSource), sceneProxy: sha(proxy), appPlugin: sha(app), native: sha(native), urlPolicy: sha(urlSource), linkDelivery: sha(deliverySource) }, proofLimits: ['Local source and pure JS fixtures only; not iOS Universal Link dispatch or frame evidence.', 'No membership API invoked. No app build, installation, phone input or production change.'] }, null, 2) + '\n');
