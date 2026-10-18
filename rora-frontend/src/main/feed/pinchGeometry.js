export function pinchFrame(first, second) {
  return { x: (first.clientX + second.clientX) / 2, y: (first.clientY + second.clientY) / 2,
    distance: Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY) };
}

export function pinchTransform(start, current, rect) {
  const scale = Math.max(1, Math.min(5, current.distance / Math.max(1, start.distance)));
  // Preserve the content point under the initial midpoint, then follow both
  // fingers' new midpoint. Scaling never anchors to the page's top-left.
  return { scale, x: current.x - rect.left - (start.x - rect.left) * scale,
    y: current.y - rect.top - (start.y - rect.top) * scale };
}
