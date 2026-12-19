const colors = [
  ['#ff5146','#ff8a24','#ffc424','#96dc36','#25c980','#14caca','#2b9dfd','#6966ed','#b76aee','#fa659d'],
  ['#edae61','#f2be79','#e19a4c','#f4c481','#edb567','#e7a355','#f7c379'],
  ['#14bfca','#67dfe2','#50b6fc','#9178f3','#ff86b1','#ffb56a']
];
export const themes = ['彩虹','原木','糖果'];

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const rgb = [n>>16,(n>>8)&255,n&255].map(c =>
    Math.round(amount > 0 ? c + (255-c)*amount : c*(1+amount)));
  return 'rgb(' + rgb.join(',') + ')';
}

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);
  ctx.fill();
}

function star(ctx,x,y,size) {
  ctx.save();
  ctx.translate(x,y);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i%2 ? size*.54 : size, a = i*Math.PI/5;
    ctx.lineTo(r*Math.sin(a), -r*Math.cos(a));
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = size*.18;
  ctx.strokeStyle = '#fff7c1';
  ctx.stroke();
  ctx.fillStyle = '#ffda31';
  ctx.fill();
  ctx.restore();
}

function smile(ctx) {
  for (const x of [44,100]) {
    ellipse(ctx,x,61,10,14,'#54201a');
    ellipse(ctx,x-2,55,4,4,'#fff');
    ellipse(ctx, x === 44 ? 28 : 116,81,12,7,'#ffac92');
  }
  ctx.fillStyle = '#652620';
  ctx.beginPath();
  ctx.moveTo(57,77);
  ctx.bezierCurveTo(57,101,87,101,87,77);
  ctx.quadraticCurveTo(72,81,57,77);
  ctx.fill();
  ellipse(ctx,72,91,8,3.5,'#ff8c75');
}

// Cache the grain, inset pips and face decoration once per colour change.
export function skins(theme,COUNT,previous=[]) {
  const palette = colors[theme];
  return Array.from({length:COUNT}, (_,i) => {
    const c = palette[Math.floor(i*palette.length/COUNT)];
    if(previous[i]?.c===c && i<previous.length-1 && i<COUNT-1) return previous[i];
    const face = document.createElement('canvas');
    face.width = 144;
    face.height = 236;
    const ctx = face.getContext('2d');
    const ink = theme === 1 ? '#914c22' : '#fffdee';
    for (let k = 0; k < 48; k++) {
      const x = k * 3, d = Math.sin(i*11+k/5)*5;
      ctx.strokeStyle = k%2 ? '#ffefd7' : '#692300';
      ctx.globalAlpha = (theme === 1 ? .11 : .04)*(.65+Math.cos(k)*.35);
      ctx.lineWidth = 1+k%3;
      ctx.beginPath();
      ctx.moveTo(x,0);
      ctx.bezierCurveTo(x+d*3,94,x-d,151,x+d*2,236);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'round';
    for (const y of [121,117]) {
      ctx.strokeStyle = y===121 ? '#fffddd69' : '#5a220555';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(16,y);
      ctx.lineTo(128,y);
      ctx.stroke();
    }
    function pip(x,y,r) {
      ellipse(ctx,x,y-2,r+1,r+1,'#651b1266');
      ellipse(ctx,x,y+1,r,r,ink);
      ellipse(ctx,x,y-3,r*.65,r*.56,theme===1?'#713a1f':'#fff');
    }
    for (const half of [0,1]) {
      const y = half ? 174 : 62;
      const count = ((i*3 + Math.floor(i/3) + half*2)%6) + 1;
      if (i===0 && !half) smile(ctx);
      else if (i===0 || i===COUNT-1) star(ctx,72,y,35);
      else {
        if (count%2) pip(72,y,count===1?17:11);
        if (count>1) { pip(40,y-26,12); pip(104,y+26,12); }
        if (count>3) { pip(40,y+26,12); pip(104,y-26,12); }
        if (count===6) { pip(40,y,10); pip(104,y,10); }
      }
    }
    return {c,face};
  });
}

function path(ctx, points) {
  ctx.beginPath();
  for (const p of points) ctx.lineTo(p.x,p.y);
  ctx.closePath();
}

function panel(ctx, quad, color, kind, edge, texture) {
  const [a,b,c,d] = quad;
  const area = (b.x-a.x)*(d.y-a.y) - (b.y-a.y)*(d.x-a.x);
  if (area <= .01) return;
  const isTop = kind === 'top';
  const isFace = kind === 'face';
  const light = isTop ? .61 : isFace ? .22 : kind === 'left' ? .1 : -.15;
  const dark = isTop ? .2 : isFace ? -.09 : kind === 'left' ? -.19 : -.42;
  const g = ctx.createLinearGradient(a.x,a.y,c.x,c.y);
  g.addColorStop(0,shade(color,light));
  g.addColorStop(.45,shade(color,(light+dark)*.46));
  g.addColorStop(1,shade(color,dark));
  ctx.lineJoin = 'round';
  path(ctx,quad);
  ctx.strokeStyle = shade(color,dark-.09);
  ctx.lineWidth = edge * 2;
  ctx.stroke();
  ctx.strokeStyle = g;
  ctx.lineWidth = edge * 1.65;
  ctx.stroke();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = isFace || isTop ? '#ffffff77' : '#ffffff40';
  ctx.lineWidth = edge*.87;
  ctx.beginPath();
  ctx.moveTo(d.x,d.y);
  ctx.lineTo(a.x,a.y);
  ctx.lineTo(b.x,b.y);
  ctx.stroke();
  if (texture && area > 18) {
    // Local tangent plane at the centre of the projected face.
    const xx = (b.x-a.x+c.x-d.x)/2, xy = (b.y-a.y+c.y-d.y)/2;
    const yx = (d.x-a.x+c.x-b.x)/2, yy = (d.y-a.y+c.y-b.y)/2;
    ctx.transform(xx,xy,yx,yy,(a.x+b.x+c.x+d.x)/4,(a.y+b.y+c.y+d.y)/4);
    ctx.drawImage(texture,-.5,-.5,1,1);
  }
  ctx.restore();
}

function geometry(track,b,tilt) {
  const {wide,thick,size,project} = track;
  const sin = Math.sin(tilt), cos = Math.cos(tilt);
  const points = [], shadow = [];
  // Four corners on the decorated back, then four on the leading face.
  for (let j = 0; j < 8; j++) {
    const row = (j & 2) ? 0 : size;
    const depth = j<4 ? thick : 0;
    const side = j%4===1 || j%4===2 ? wide/2 : -wide/2;
    const along = row*sin - depth*cos;
    const y = row*cos + depth*sin;
    const x = b.x + b.dx*along + b.dz*side;
    const z = b.z + b.dz*along - b.dx*side;
    points.push(project(x,z,y));
    shadow.push(project(x+y*.37,z-y*.29));
  }
  return {points,shadow};
}

function cast(ctx,shadow,edge) {
  // Project a convex shadow onto the tabletop, including the tile's foot.
  shadow.sort((p,q)=>p.x-q.x || p.y-q.y);
  const hull = [];
  for (let k = 0; k < 2; k++) {
    const n = hull.length;
    for (const p of shadow) {
      while (hull.length >= n+2) {
        const b = hull[hull.length-1], a = hull[hull.length-2];
        if ((b.x-a.x)*(p.y-a.y) > (p.x-a.x)*(b.y-a.y)) break;
        hull.pop();
      }
      hull.push(p);
    }
    hull.pop();
    shadow.reverse();
  }
  path(ctx,hull);
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#93401425';
  ctx.fill();
  for (const stroke of [3.2,2.5,1.8,1.1,.4]) {
    ctx.lineWidth = edge*stroke;
    ctx.strokeStyle = '#8e3e1309';
    ctx.stroke();
  }
}

function finish(ctx,track,won) {
  const {blocks,size,project} = track;
  const b = blocks[blocks.length-1];
  const x = b.x + (b.dx*.5 + Math.sign(b.dx)*.95) * size;
  const z = b.z + b.dz * size * .87;
  const base = project(x,z);
  const flag = project(x,z,size*1.06);
  const u = (base.y-flag.y)/52;
  ctx.save();
  ctx.translate(base.x,base.y);
  ctx.scale(u,u);
  ellipse(ctx,3,1,14,4,'#974f2844');
  ellipse(ctx,0,0,9,4,'#b65a25');
  ellipse(ctx,0,-2,9,4,'#ffb539');
  ctx.fillStyle = '#9e4c1d';
  ctx.fillRect(-2,-52,4,50);
  ctx.fillStyle = '#ffbf51';
  ctx.fillRect(-1.6,-52,1.6,50);
  if (base.x > ctx.canvas.width / ctx.getTransform().a - 38*u || b.dx<0) ctx.scale(-1,1);
  if (won) star(ctx,14,-41,15);
  else {
    for (let row=0; row<4; row++) {
      for (let col=0; col<6; col++) {
        ctx.fillStyle = (row+col)%2 ? '#fffef4' : '#4a3840';
        const x = col*5+2, y = -52+row*5;
        const a = Math.sin(col)*2.6, b = Math.sin(col+1)*2.6;
        ctx.beginPath();
        ctx.moveTo(x,y+a);
        ctx.lineTo(x+5.5,y+b);
        ctx.lineTo(x+5.5,y+b+5.6);
        ctx.lineTo(x,y+a+5.6);
        ctx.fill();
      }
    }
  }
  ellipse(ctx,0,-54,3.8,3.8,'#ef7529');
  ellipse(ctx,-1,-55,2,2,'#ffde72');
  ctx.restore();
}

export function paintTiles(ctx,track,faces,angles,won,missing) {
  const COUNT=track.blocks.length;
  const models = track.blocks.map((b,i) => geometry(track,b,angles[i]));
  const edge = track.size * .041;
  if (!track.flat) finish(ctx,track,won);
  models.forEach(({shadow},i)=>{ if(!missing?.has(i)) cast(ctx,shadow,edge); });
  for (let i = COUNT-1; i >= 0; i--) {
    if(missing?.has(i)) continue;
    const p = models[i].points, skin = faces[i];
    const bevel = edge * (1 - .4 * i / Math.max(1,COUNT-1));
    const draw = (indices,kind,texture) =>
      panel(ctx,indices.map(j => p[j]),skin.c,kind,bevel,texture);
    draw([5,4,7,6],'face',skin.face);
    draw([4,0,3,7],'left');
    draw([1,5,6,2],'right');
    draw([3,2,6,7],'bottom');
    draw([4,5,1,0],'top');
    draw([0,1,2,3],'face',skin.face);
  }
  return models[0]?.points;
}
