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
    const vx = (b.vx || 0) + ((target.x - b.x) * 62 - (b.vx || 0) * 14) * dt;
    const vy = (b.vy || 0) + ((target.y - b.y) * 62 - (b.vy || 0) * 14) * dt;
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


// Equal-mass disks in a shared gravity well. No participant owns a target slot.
// The held disk is kinematic; every free disk keeps moving toward the centre.
// Substeps prevent tunnelling, contact impulses transfer momentum, and damping
// lets the cluster settle without fixing its rotation or participant order.
export function gravityStep(bodies, width, height, elapsed, { dragged = null, reduced = false } = {}) {
  const next = bodies.map(body => ({ ...body }));
  const cx = width / 2, cy = height / 2;
  if (reduced) {
    const free = next.filter((_, i) => i !== dragged);
    const d = free[0]?.diameter || 0;
    const radius = free.length < 2 ? 0 : d / (2 * Math.sin(Math.PI / free.length));
    free.forEach((body, i) => { const angle = -Math.PI / 2 + 2 * Math.PI * i / free.length;
      body.x = cx + radius * Math.cos(angle); body.y = cy + radius * Math.sin(angle); body.vx = 0; body.vy = 0;
    });
    return next;
  }
  const duration = Math.min(.05, Math.max(0, elapsed));
  const steps = Math.max(1, Math.ceil(duration * 120)), dt = duration / steps;
  for (let step = 0; step < steps; step++) {
    for (let i = 0; i < next.length; i++) {
      if (i === dragged) continue;
      const body = next[i];
      body.vx = ((body.vx || 0) + (cx - body.x) * 12 * dt) * Math.exp(-4.2 * dt);
      body.vy = ((body.vy || 0) + (cy - body.y) * 12 * dt) * Math.exp(-4.2 * dt);
      body.x += body.vx * dt; body.y += body.vy * dt;
    }
    for (let pass = 0; pass < 6; pass++) {
      for (let i = 0; i < next.length; i++) for (let j = i + 1; j < next.length; j++) {
        const a = next[i], b = next[j];
        const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy);
        const overlap = (a.diameter + b.diameter) / 2 - distance;
        if (overlap <= 0) continue;
        const nx = distance > .001 ? dx / distance : Math.cos(i + j), ny = distance > .001 ? dy / distance : Math.sin(i + j);
        const inverseA = i === dragged ? 0 : 1, inverseB = j === dragged ? 0 : 1, total = inverseA + inverseB;
        if (!total) continue;
        // Small contact slop and gradual correction avoid hard positional jolts.
        const correction = Math.max(0, overlap - .06) * .72;
        a.x -= nx * correction * inverseA / total; a.y -= ny * correction * inverseA / total;
        b.x += nx * correction * inverseB / total; b.y += ny * correction * inverseB / total;
        const closing = ((b.vx || 0) - (a.vx || 0)) * nx + ((b.vy || 0) - (a.vy || 0)) * ny;
        if (closing < 0) {
          const bounce = .48 * Math.min(1, Math.max(0, (-closing - 22) / 150));
          const impulse = -(1 + bounce) * closing / total;
          a.vx -= impulse * nx * inverseA; a.vy -= impulse * ny * inverseA;
          b.vx += impulse * nx * inverseB; b.vy += impulse * ny * inverseB;
        }
      }
      for (let i = 0; i < next.length; i++) {
        if (i === dragged) continue;
        const b = next[i], r = b.diameter / 2;
        if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx) * .5; }
        if (b.x > width - r) { b.x = width - r; b.vx = -Math.abs(b.vx) * .5; }
        if (b.y < r) { b.y = r; b.vy = Math.abs(b.vy) * .5; }
        if (b.y > height - r) { b.y = height - r; b.vy = -Math.abs(b.vy) * .5; }
      }
    }
  }
  return next;
}
