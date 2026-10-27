// Isolated proof entry; never imported by the product entry.
import '../../src/mobile/mobileExperience.css';
const launcherStyle = document.createElement('style');
launcherStyle.textContent = '.cp-review-controls{position:fixed!important;top:120px;right:0;width:44px;z-index:2147483000;max-height:55vh;overflow:auto;padding:0!important;background:#fff;color:#111}.cp-review-controls:has(details[open]){top:90px;left:0;right:0;width:auto}.cp-review-controls summary{min-height:44px;padding:12px;font-size:0}.cp-review-controls summary:after{content:"…";font-size:20px}.cp-review-controls:has(details[open]) summary{font-size:14px}.cp-review-controls a{color:#134e8a}.cp-prototype{height:calc(var(--mobile-visible-height,100dvh) - 140px)!important;margin-top:40px!important}';
document.head.appendChild(launcherStyle);
if (new URLSearchParams(location.search).get('family') === 'cp05') void import('./verse-cp05-family.jsx');
else void import('./verse-cp0607-family.jsx');
