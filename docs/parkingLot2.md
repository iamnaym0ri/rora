# Switch to Chromium — Use CDP Device Emulation

## Why Chromium

Chromium fully supports the Chrome DevTools Protocol (CDP).
`Emulation.setDeviceMetricsOverride` via CDP is the programmatic equivalent of
clicking the tablet icon in DevTools Responsive Design Mode — it sets the viewport,
device scale factor, touch, AND makes CSS media queries like `pointer: coarse` and
`(min-height: ...)` fire correctly. This is exactly what the DevTools phone/tablet
button does under the hood.

---

## Setup

```js
const { chromium } = require('playwright');

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext();
const page = await context.newPage();

// matchMedia mock — still needed for React's JS detection
await page.addInitScript({ content: `
  (function() {
    const _orig = window.matchMedia.bind(window);
    window.matchMedia = function(query) {
      if (query.includes('pointer: coarse') || query.includes('hover: none')) {
        return {
          matches: true,
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: () => {},
          removeEventHandler: () => {},
          dispatchEvent: () => false,
        };
      }
      return _orig(query);
    };
  })();
`});
```

---

## How to set viewport per range using CDP

Open a CDP session and call `Emulation.setDeviceMetricsOverride`.
This is what DevTools RDM does internally when you type a width/height.

```js
async function setTabletViewport(page, width, height) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: width,
    height: height,
    deviceScaleFactor: 2,
    mobile: true,
    screenWidth: width,
    screenHeight: height,
    positionX: 0,
    positionY: 0,
    hasTouch: true,
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 5,
  });
  await cdp.detach();
}
```

Call this BEFORE navigating so dimensions are set when the page loads:

```js
await setTabletViewport(page, 820, 1133);
await page.goto('http://localhost:5173/app');
await page.waitForLoadState('networkidle');
```

To switch range during the loop:

```js
await setTabletViewport(page, 820, 834);
await page.reload();
await page.waitForLoadState('networkidle');
```

---

## Confirm it's working — run this after first load

```js
const check = await page.evaluate(() => ({
  orbitSlots:     document.querySelectorAll('.main-orbit-slot').length,
  widgetStack:    !!document.querySelector('.main-overview-tablet-widget-stack'),
  connectorSVG:   !!document.querySelector('.main-orbit-links'),
  hasTabletClass: document.querySelector('.main-overview-section')
                    ?.classList.contains('is-tablet-layout'),
  orbitMinHeight: parseInt(
    window.getComputedStyle(
      document.querySelector('.main-cockpit-orbit') ?? document.body
    ).minHeight
  ),
  viewportW: window.innerWidth,
  viewportH: window.innerHeight,
}));
console.log('Mount check:', check);
```

Expected at R4 (820x1133):
- `orbitSlots`: 5
- `widgetStack`: true
- `hasTabletClass`: true
- `orbitMinHeight`: between 560–680 (confirms R4 height @media block fired)
- `viewportW`: 820, `viewportH`: 1133

If `orbitMinHeight` is the same value at 750px and 1366px, the height @media
queries are not firing — report back before continuing.

Take a screenshot:
```js
await page.screenshot({ path: 'screenshots/chromium_preflight.png', fullPage: false });
```

---

## Range table

| Range | Width | Height |
|-------|-------|--------|
| R1    | 820   | 750    |
| R2    | 820   | 834    |
| R3    | 820   | 1024   |
| R4    | 820   | 1133   |
| R5    | 820   | 1366   |

---

## If this preflight passes

Proceed with the full v3 fix loop using `setTabletViewport()` instead of
`page.setViewportSize()` everywhere. Everything else in the v3 brief stays the same.

## If orbitMinHeight is identical across all ranges

The height @media blocks are not firing. Also run the CSSOM extraction from
v3 brief Step 3 after each navigation, then re-check `orbitMinHeight`.
Report which approach makes it vary correctly per range before starting the loop.