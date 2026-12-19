export const COUNT = 21;
const halfPi = Math.PI / 2;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// An inclined pinhole camera. Lay out the bend on the table, then space tiles
// by distance in the world so the far end gets smaller with perspective.
export function buildTrack(width, height, top, bottom, route) {
  const span = bottom - top;
  const center = top + span * .76;
  const landscape = width > height * 1.15;
  const sin = .72, cos = Math.sqrt(1 - sin * sin), eye = span * (landscape ? 4.4 : 1.32);
  const project = (x, z, y = 0) => {
    const scale = eye / (eye + z * cos - y * sin);
    return { x: width / 2 + x * scale, y: center - (z * sin + y * cos) * scale };
  };
  const across = Math.min(width, span * 1.54);
  const path = [];
  let length = 0;
  for (let i = 0; i <= 400; i++) {
    const t = i / 400;
    let progress = t * .735 + .125;
    let dx;
    if (route === 0) dx = .253 * Math.sin(2.32 * Math.PI * t - .58);
    if (route === 1) dx = .29 * Math.cos(1.69 * Math.PI * t + .36);
    if (route === 2) dx = .06 * Math.sin(2 * Math.PI * t) - .045;
    if (landscape) {
      // Use the longer axis in landscape so the path fills a phone held sideways.
      const reach = Math.min(width * .65, span * 2.38);
      dx = (t - .5) * reach / across;
      if (route === 0) progress = .48 - .238 * Math.sin((t-.5) * 2.5 * Math.PI);
      if (route === 1) progress = .23 + .47 * Math.sin(t * Math.PI);
      if (route === 2) progress = .21 + .57 * t;
    }
    const offset = center - (bottom - progress * span);
    const scale = 1 - offset * cos / (eye * sin);
    const p = { x: across * dx / scale, z: offset / (sin * scale) };
    if (i) length += distance(path[i-1], p);
    path.push({ ...p, length });
  }
  const pitch = length / (COUNT-1);
  const size = Math.min(pitch * 1.86, span * .202, width * .31);
  const wide = size * .61, thick = size * .208;
  const blocks = [];
  for (let i = 0, j = 1; i < COUNT; i++) {
    const d = pitch * i;
    while (j < path.length-1 && path[j].length < d) j++;
    const a = path[j-1], b = path[j];
    const f = (d - a.length) / (b.length - a.length);
    blocks.push({ x: a.x + f * (b.x-a.x), z: a.z + f * (b.z-a.z) });
  }
  for (let i = 0; i < COUNT; i++) {
    const b = blocks[i], prev = blocks[i-1] || b, next = blocks[i+1] || b;
    const len = distance(next, prev);
    b.dx = (next.x-prev.x) / len;
    b.dz = (next.z-prev.z) / len;
    if (!i && !landscape) {
      b.dx = Math.max(-.47, Math.min(.47, b.dx));
      b.dz = Math.sqrt(1 - b.dx*b.dx);
    }
  }
  for (const b of blocks) {
    // Pivot on the bottom edge nearest the next tile.
    b.x += b.dx * thick / 2;
    b.z += b.dz * thick / 2;
  }
  for (let i = 0; i < COUNT - 1; i++) {
    const b = blocks[i], n = blocks[i+1];
    b.align = b.dx * n.dx + b.dz * n.dz;
    b.gap = (n.x-b.x)*n.dx + (n.z-b.z)*n.dz
      - Math.abs(b.dz*n.dx - b.dx*n.dz) * wide / 2;
  }
  // When the leading tile rotates, each follower rests on the back face
  // of its neighbour. Account for the near corner on the inside of a bend.
  function contact(i, angle) {
    if (i === COUNT-1) return halfPi;
    const b = blocks[i], c = Math.cos(angle), s = Math.sin(angle);
    const ratio = (b.gap*c-thick) / (size*Math.hypot(b.align*c, s));
    const tilt = Math.atan2(s,b.align*c) + Math.asin(Math.max(-1, Math.min(1,ratio)));
    return Math.max(.105, Math.min(halfPi,tilt));
  }
  function falling(progress) {
    const angles = Array(COUNT).fill(0);
    const head = Math.min(Math.floor(progress), COUNT-1);
    const u = Math.min(1, progress-head);
    angles[head] = contact(head, 0) * u * (.54 + u*.46);
    for (let i = head-1; i >= 0; i--) angles[i] = contact(i,angles[i+1]);
    return angles;
  }
  return { project, blocks, size, wide, thick, falling, resting: falling(COUNT) };
}
