// Shared, deterministic motion for both native WebViews. CSS pixels / seconds.
export function wellLayout(count, width, height) {
  const n = Math.max(1, count);
  const edge = Math.max(48, Math.min(width - 32, height - 32));
  const diameter = Math.min(120, edge / (1 + 1 / Math.sin(Math.PI / Math.max(2, n))));
  const radius = n === 1 ? 0 : diameter / (2 * Math.sin(Math.PI / n));
  return Array.from({ length: count }, (_, i) => {
    const angle = n === 2 ? Math.PI * i : -Math.PI / 2 + Math.PI / n + 2 * Math.PI * i / n;
    return { x: width / 2 + radius * Math.cos(angle), y: height / 2 + radius * Math.sin(angle), diameter };
  });
}

export function cornerTarget(x, y, width, height, diameter) {
  const inset = diameter / 2 + 20;
  return { x: x < width / 2 ? inset : width - inset, y: y < height / 2 ? inset : height - inset };
}

export function settleSlots(bodies, slots) {
  const choices = bodies.flatMap((body, i) => slots.map((slot, j) => ({ i, j, distance: Math.hypot(body.x - slot.x, body.y - slot.y) })));
  choices.sort((a, b) => a.distance - b.distance);
  const assigned = new Set(), result = [];
  for (const { i, j } of choices) if (!result[i] && !assigned.has(j)) { result[i] = slots[j]; assigned.add(j); }
  return result;
}

export function springStep(bodies, targets, elapsed, { reduced = false, dragged = null, collide = true } = {}) {
  const dt = Math.min(1 / 30, Math.max(0, elapsed));
  const next = bodies.map((b, i) => {
    const target = targets[i];
    if (i === dragged) return { ...b, vx: 0, vy: 0 };
    if (reduced) return { ...target, vx: 0, vy: 0 };
    const vx = (b.vx || 0) + ((target.x - b.x) * 130 - (b.vx || 0) * 19) * dt;
    const vy = (b.vy || 0) + ((target.y - b.y) * 130 - (b.vy || 0) * 19) * dt;
    return { ...target, x: b.x + vx * dt, y: b.y + vy * dt, vx, vy };
  });
  if (collide && !reduced) for (let i = 0; i < next.length; i++) for (let j = i + 1; j < next.length; j++) {
    const a = next[i], b = next[j];
    const dx = b.x - a.x, dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    const overlap = (a.diameter + b.diameter) / 2 - distance;
    if (overlap <= 0) continue;
    const tx = targets[j].x - targets[i].x, ty = targets[j].y - targets[i].y;
    const separation = Math.hypot(tx, ty) || 1;
    const nx = distance > .01 ? dx / distance : tx / separation, ny = distance > .01 ? dy / distance : ty / separation;
    const shareA = i === dragged ? 0 : j === dragged ? 1 : .5;
    const shareB = j === dragged ? 0 : i === dragged ? 1 : .5;
    a.x -= nx * overlap * shareA; a.y -= ny * overlap * shareA;
    b.x += nx * overlap * shareB; b.y += ny * overlap * shareB;
    const impact = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (impact > 0) {
      a.vx -= impact * nx * shareA; a.vy -= impact * ny * shareA;
      b.vx += impact * nx * shareB; b.vy += impact * ny * shareB;
    }
  }
  return next;
}

export function callView(participants, { voice = false, split = false, promoted = null } = {}) {
  const cameras = participants.filter(p => p.camOn);
  if (voice || !cameras.length && !promoted) return { mode: 'voice', cameras };
  if (participants.length > 2 && cameras.length > 1 && !promoted) return { mode: 'grid', cameras };
  if (split && cameras.length === 2 && participants.length === 2) return { mode: 'split', cameras };
  return { mode: 'background', cameras, background: participants.find(p => p.sid === promoted) || cameras[0] || participants[0] };
}
