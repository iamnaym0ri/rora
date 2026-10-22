// Read-only geometry shared by the isolated browser sweep and A16 evidence.
export function commandContainment(root) {
  const selectors = 'h1,h2,h3,h4,button,input,textarea,select,label,[class*="-headline"],[class*="-subhead"],[class*="-title"],[class*="-card"],[class*="-group"],[class*="-surface"],[class*="-row"],.v-command-panel-control-commands,.v-command-panel-section-actions,.v-command-panel-insights-state > strong,.rd-cmsg';
  const rows = [];
  const failures = [];
  const px = value => parseFloat(value) || 0;
  for (const element of root.querySelectorAll(selectors)) {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    if (!rect.width || !rect.height || style.visibility === 'hidden' || style.position === 'absolute' || style.position === 'fixed') continue;
    const parent = element.parentElement;
    const box = parent.getBoundingClientRect();
    const parentStyle = getComputedStyle(parent);
    const left = box.left + px(parentStyle.borderLeftWidth) + px(parentStyle.paddingLeft);
    const right = box.right - px(parentStyle.borderRightWidth) - px(parentStyle.paddingRight);
    const row = { tag: element.tagName, class: element.className, text: (element.getAttribute('aria-label') || element.textContent || '').trim().slice(0, 90), left: rect.left, right: rect.right, allowedLeft: left, allowedRight: right, parent: parent.className, font: style.fontFamily, size: style.fontSize };
    rows.push(row);
    if (rect.left < left - 1 || rect.right > right + 1) failures.push({ ...row, kind: 'box' });
    // A control can fit an already-overflowing label. Check the full inset
    // chain too, so a wide ancestor cannot make that control a false pass.
    for (let ancestor = parent.parentElement; ancestor && root.contains(ancestor); ancestor = ancestor.parentElement) {
      const bounds = ancestor.getBoundingClientRect();
      const css = getComputedStyle(ancestor);
      const aLeft = bounds.left + px(css.borderLeftWidth) + px(css.paddingLeft);
      const aRight = bounds.right - px(css.borderRightWidth) - px(css.paddingRight);
      if (rect.left < aLeft - 1 || rect.right > aRight + 1) { failures.push({ ...row, kind: 'ancestor-inset', ancestor: ancestor.className, ancestorLeft: aLeft, ancestorRight: aRight }); break; }
    }
    // Headings can paint outside their box even when their grid item fits.
    if (element.matches('h1,h2,h3,h4,[class*="-headline"],[class*="-subhead"],[class*="-title"]')) {
      const range = document.createRange();
      range.selectNodeContents(element);
      for (const line of range.getClientRects()) {
        if (line.left < rect.left - 1 || line.right > rect.right + 1) failures.push({ ...row, kind: 'heading-text', textLeft: line.left, textRight: line.right });
      }
    }
  }
  // Canvas resolves CSS Color 4 (including color-mix's color(srgb ...)) to
  // byte channels; treating its 0..1 channels as 0..255 gives false failures.
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const rgb = value => { context.clearRect(0, 0, 1, 1); context.fillStyle = value; context.fillRect(0, 0, 1, 1); const c = [...context.getImageData(0, 0, 1, 1).data]; return [c[0], c[1], c[2], c[3] / 255]; };
  const luminance = color => color.slice(0, 3).map(c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }).reduce((sum, c, i) => sum + c * [.2126, .7152, .0722][i], 0);
  const resourceContrast = [...root.querySelectorAll('.v-command-panel-resource-row-main > strong, .v-command-panel-resource-row-main > span, .v-command-panel-resource-tags > span, .v-command-panel-resource-type-icon')].map(element => {
    let background = [255, 255, 255];
    const chain = [];
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) chain.unshift(ancestor);
    for (const ancestor of chain) {
      const color = rgb(getComputedStyle(ancestor).backgroundColor);
      const alpha = color[3] ?? 1;
      background = background.map((c, i) => c * (1 - alpha) + color[i] * alpha);
    }
    const foreground = rgb(getComputedStyle(element).color);
    const composite = foreground.slice(0, 3).map((c, i) => c * foreground[3] + background[i] * (1 - foreground[3]));
    const a = luminance(composite), b = luminance(background);
    return { text: element.textContent, foreground, background, contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
  });
  return { rows, failures, resourceContrast, outer: window.scrollX, scale: document.documentElement.dataset.roraTextScale || '1' };
}
