// Explicit development-build entry only. Normal web/mobile entries never
// import this file. All failures are in-memory; no request or journal is made.
import { serviceNotices } from '../../src/api/serviceNoticeStore.js';
import { classifyServiceError } from '../../src/api/serviceError.js';
import { captureServiceReturnFocus } from '../../src/platform/serviceNoticeFocus.js';

const path = '/__fixture__/service-notice';
export function recoverFixture() {
  serviceNotices.succeed(serviceNotices.begin({ path }));
}
export function showFixture(kind, { recover = true } = {}) {
  if (recover) recoverFixture();
  const error = kind === 'service' ? { response: { status: 503 } } : { code: 'ECONNABORTED' };
  const details = classifyServiceError(error, { confirmedOffline: kind === 'offline' });
  serviceNotices.fail(serviceNotices.begin({ path, returnFocus: captureServiceReturnFocus() }), details);
}

const panel = document.createElement('aside');
panel.dataset.serviceNoticeFixture = 'MAIN-B5-R4-DEV-ONLY';
panel.setAttribute('aria-label', 'Development notice fixtures');
panel.style.cssText = 'position:fixed;top:100px;left:12px;right:12px;z-index:2147482900;background:#000;color:#fff;border:1px dashed #fff;padding:8px;font:12px sans-serif;display:flex;flex-wrap:wrap;gap:6px';
const label = document.createElement('span');
label.textContent = 'Development notice fixtures (no requests)';
label.style.width = '100%';
panel.append(label);
for (const kind of ['uncertain', 'offline', 'service']) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = `Fixture ${kind}`;
  button.dataset.fixtureKind = kind;
  button.style.cssText = 'min-height:44px;background:#000;color:#fff;border:1px solid #fff;padding:8px';
  button.addEventListener('click', () => showFixture(kind));
  panel.append(button);
}
const hide = document.createElement('button');
hide.type = 'button';
hide.textContent = 'Hide fixtures';
hide.style.cssText = 'min-height:44px;background:#000;color:#fff;border:1px solid #fff;padding:8px';
hide.addEventListener('click', () => { recoverFixture(); panel.remove(); });
panel.append(hide);
document.body.append(panel);
