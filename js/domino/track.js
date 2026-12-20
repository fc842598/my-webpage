export const routes = ['彩虹弯道','大回弯','小直道','爱心','蜗牛卷','小圆环','蝴蝶结','长波浪','小拱桥','五角星'];

function shape(route,t) {
  const a = t * Math.PI * 2;
  switch (route) {
    case 3: return [Math.sin(a)**3, (.9 + 13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/16];
    case 4: return [(1-.79*t)*Math.sin(2*a), -(1-.79*t)*Math.cos(2*a)];
    case 5: return [Math.sin(a),-Math.cos(a)];
    case 6: return [Math.sin(2*a),Math.sin(a)];
    case 7: return [.9*Math.sin(2*a),2*t-1-.07*Math.sin(4*a)];
    case 8: return [-Math.cos(a/2),1.8*Math.sin(a/2)-.9];
    case 9: {
      const r=.8+.2*Math.cos(5*a);
      return [r*Math.sin(a),r*Math.cos(a)];
    }
  }
}
const halfPi = Math.PI / 2;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// An inclined pinhole camera. Lay out the bend on the table, then space tiles
// by distance in the world so the far end gets smaller with perspective.
export function buildTrack(width, height, top, bottom, route, custom = null) {
  if (custom || route>=3) {
    const area = drawingArea(width,top,bottom);
    const {left,y,w,h,size} = area;
    const project = (x,z,height=0) => ({x,y:-z*.88-height*.475});
    const world = ([u,v,gear]) => ({x:left+u*w,z:-(y+v*h)/.88,gear});
    if (custom) return assemble(custom.map(world),size,project,false,true);
    const points=[];
    let length=0;
    for (let j=0;j<=500;j++) {
      const [a,b]=shape(route,j/500);
      const extent=Math.min(w,h);
      const p=route===7 || route===8 ?
        world(w>h ? [.5+b*.43,.5-a*.45] : [.5+a*.45,.5-b*.43]) :
        world([.5+a*.46*extent/w,.5-b*.46*extent/h]);
      if(j) length+=distance(p,points[j-1]);
      points.push({...p,length});
    }
    const closed=[3,5,6,9].includes(route);
    const count=Math.min(90,Math.max(20,Math.round(length/(size*.72))));
    const pitch=length/(closed ? count : count-1);
    const blocks=[];
    for(let i=0,j=1;i<count;i++){
      while(j<500 && points[j].length<i*pitch) j++;
      const a=points[j-1],b=points[j],u=(i*pitch-a.length)/(b.length-a.length);
      blocks.push({x:a.x+u*(b.x-a.x),z:a.z+u*(b.z-a.z)});
    }
    if(route===5||route===8)return assemble(blocks,pitch*1.42,project,false,true);
    const rounded=roundTurns(blocks,closed);
    return assemble(rounded.blocks,rounded.pitch*1.42,project,false,true);
  }
  const COUNT = 21;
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

  const blocks = [];
  for (let i = 0, j = 1; i < COUNT; i++) {
    const d = pitch * i;
    while (j < path.length-1 && path[j].length < d) j++;
    const a = path[j-1], b = path[j];
    const f = (d - a.length) / (b.length - a.length);
    blocks.push({ x: a.x + f * (b.x-a.x), z: a.z + f * (b.z-a.z) });
  }
  return assemble(blocks,size,project,!landscape,false);
}

// Cut sharp preset corners twice, then distribute tiles by arc length again.
// Custom layouts keep their exact positions, gaps and mechanisms.
function roundTurns(blocks,closed){
  const count=blocks.length;
  let path=blocks.map((b,i)=>{
    if(!closed&&(i===0||i===count-1))return b;
    const a=blocks[(i+count-1)%count],c=blocks[(i+1)%count];
    return {x:.25*(a.x+2*b.x+c.x),z:.25*(a.z+2*b.z+c.z)};
  });
  for(let pass=0;pass<2;pass++){
    const smooth=closed?[]:[path[0]];
    for(let i=0;i<path.length-(closed?0:1);i++){
      const a=path[i],b=path[(i+1)%path.length];
      for(const u of [.25,.75])smooth.push({x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u});
    }
    if(!closed)smooth.push(path.at(-1));
    path=smooth;
  }
  if(closed)path.push(path[0]);
  const lengths=[0];
  for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+distance(path[i-1],path[i]));
  const n=Math.min(90,Math.ceil(count*1.35));
  const pitch=lengths.at(-1)/(closed?n:n-1);
  const result=[];
  for(let i=0,j=1;i<n;i++){
    while(j<path.length-1&&lengths[j]<i*pitch)j++;
    const a=path[j-1],b=path[j];
    const u=(i*pitch-lengths[j-1])/(lengths[j]-lengths[j-1]||1);
    result.push({x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u});
  }
  return {blocks:result,pitch};
}

export function drawingArea(width,top,bottom) {
  const size=Math.min(width,bottom-top)*.143;
  return {left:size*.64,y:top+size*.91,w:width-size*1.28,h:bottom-top-size*1.75,size};
}

function assemble(blocks,size,project,faceFirst,flat) {
  const COUNT=blocks.length;
  const wide=size*.61, thick=size*.208;
  for (let i = 0; i < COUNT; i++) {
    const b = blocks[i], prev = blocks[i-1] || b, next = blocks[i+1] || b;
    const len = distance(next, prev);
    b.dx = (next.x-prev.x) / len;
    b.dz = (next.z-prev.z) / len;
    if (len<.001 || (i<COUNT-1 && distance(next,b) > size)) {
      const target = distance(next,b)>.001 ? next : b;
      const delta = distance(target,b);
      b.dx = delta ? (target.x-b.x)/delta : 0;
      b.dz = delta ? (target.z-b.z)/delta : 1;
    }
    if (!i && faceFirst) {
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
    b.breakAfter = flat && distance(b,n)>size*1.12;
    b.align = b.dx * n.dx + b.dz * n.dz;
    b.gap = (n.x-b.x)*n.dx + (n.z-b.z)*n.dz
      - Math.abs(b.dz*n.dx - b.dx*n.dz) * wide / 2;
  }
  // When the leading tile rotates, each follower rests on the back face
  // of its neighbour. Account for the near corner on the inside of a bend.
  function contact(i, angle) {
    if (i === COUNT-1) return halfPi;
    const b = blocks[i], c = Math.cos(angle), s = Math.sin(angle);
    if (b.breakAfter) return halfPi;
    if (b.align < .4) return .48+angle*.5;
    const ratio = (b.gap*c-thick) / (size*Math.hypot(b.align*c, s));
    const tilt = Math.atan2(s,b.align*c) + Math.asin(Math.max(-1, Math.min(1,ratio)));
    return Math.max(.105, Math.min(halfPi,tilt));
  }
  function falling(progress) {
    const angles = Array(COUNT).fill(0);
    if (!COUNT) return angles;
    const head = Math.min(Math.floor(progress), COUNT-1);
    const u = Math.min(1, progress-head);
    angles[head] = contact(head, 0) * u * (.54 + u*.46);
    for (let i = head-1; i >= 0; i--) angles[i] = contact(i,angles[i+1]);
    return angles;
  }
  return { flat, project, blocks, size, wide, thick, falling, resting: falling(COUNT) };
}
