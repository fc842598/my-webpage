/* The backdrop only needs painting on resize. All measurements are CSS pixels. */
export function paintGarden(ctx, w, h, horizon) {
  let seed = 911;
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  const unit = Math.min(h, w * 1.65) / 800;
  const top = horizon;
  const green = ['#d5fa50', '#8fd93b', '#45aa46', '#168456'];
  function gradient(y, size, ...stops) {
    const g = ctx.createLinearGradient(0, y, 0, y + size);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  }
  function ellipse(x, y, rx, ry, color, rot = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  function ball(x, y, r, color, ratio = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r, r * ratio);
    const g = ctx.createRadialGradient(-.38, -.58, .03, -.25, -.34, 1.4);
    color.forEach((s, i) => g.addColorStop(i / (color.length - 1), s));
    ellipse(0, 0, 1, 1, g);
    ctx.restore();
  }
  function flower(x, y, r, pink) {
    ellipse(x + r * .1, y + .44 * r, r, .8 * r, '#436c263d');
    for (let n = 0; n < 5; n++) {
      const a = n * Math.PI * .4;
      ball(x + Math.sin(a) * r * .62, y - Math.cos(a) * r * .54, r * .48,
        pink ? ['#ffe6d3', '#ff9288', '#ec4857'] : ['#ffffff', '#fffef6', '#e1e3dd']);
    }
    ball(x, y, r * .46, ['#fff692', '#ffca14', '#ea7917']);
  }
  function plant(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    for (let i = -2; i <= 2; i++) {
      ctx.save();
      ctx.rotate(i * .59);
      const size = 23 + random() * 18;
      ellipse(0, -size / 2, size * .27, size * .60, gradient(-size, size, '#dbf861', '#74cd36', '#278253'));
      ellipse(-1, -size / 2.8, 1, size * .42, '#eaff954f');
      ctx.restore();
    }
    ctx.restore();
  }
  function tree(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ellipse(4, 1, 21, 4, '#528c4c50');
    ellipse(0, -16, 4, 19, '#9d672e');
    ball(0, -43, 20, random() > .5 ? green : ['#b0ef64', '#5acc57', '#199e69', '#1b7753'], 1.55);
    ellipse(-9, -56, 3.3, 6.5, '#ffffae7d', .48);
    ctx.restore();
  }
  function windmill(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = gradient(-64, 64, '#f0bb79', '#fff7da', '#ffda86');
    ctx.fill(new Path2D('M-26 0L-15 -62H15L26 0Z'));
    ctx.fillStyle = '#a94f28';
    ctx.fill(new Path2D('M-6 0V-12A6 6 0 0 1 6 -12V0'));
    ctx.fillStyle = gradient(-83, 27, '#ffad56', '#fb4b33', '#c53724');
    ctx.fill(new Path2D('M-24 -59Q0 -110 24 -59Q26 -55 19 -55H-19Q-26 -55 -24 -59'));
    ctx.translate(0, -49);
    ctx.rotate(-.56);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#aa5c32';
      ctx.fillRect(-2, -44, 4, 46);
      ctx.fillStyle = '#fffbea';
      ctx.fill(new Path2D('M-4 -12L-9 -48Q-10 -52 -6 -52H6V-12Z'));
      ctx.fillStyle = '#ff6642';
      ctx.fillRect(-9, -47, 15, 5);
      ctx.rotate(Math.PI / 2);
    }
    ball(0, 0, 8, ['#ffdd50', '#e47723', '#8f4223']);
    ctx.restore();
  }

  ctx.fillStyle = gradient(0, top, '#55c9ff', '#81e1ff', '#dcf9ff');
  ctx.fillRect(0, 0, w, h);
  for (const [pos, height, size] of [[.02,.57,1.25],[.29,.66,.62],[.9,.50,1],[.66,.69,.7],[.8,.26,.36],[.16,.21,.5]]) {
    const x = w * pos, y = top * height, s = size * unit;
    const g = gradient(y - 32*s, 48*s, '#fff', '#fff', '#def6ff');
    for (const [dx, dy, r] of [[-45,0,15],[-28,-7,18],[-4,-14,27],[26,-6,19],[44,2,12]]) {
      ellipse(x + dx*s, y + dy*s, r * s*1.32, r*s, g);
    }
    ellipse(x,y + 7*s,57*s,9*s,g);
  }
  for (let row = 0; row < 2; row++) {
    for (let i = -1; i <= 6; i++) {
      const x = (i + row*.5) * w/6, y = top * (1.02 + row * .065);
      const r = (34 + random()*52) * unit;
      ellipse(x, y, .165*w, r, row ? gradient(y-r,r,'#a2eb6d','#45b477') : gradient(y-r,r,'#77e3cb','#49b9bf'));
    }
  }
  ctx.fillStyle = gradient(top - 26*unit, 75*unit, '#d7f456', '#8cd437', '#50a449');
  ctx.fillRect(0,top - 26*unit,w,h);
  const count = Math.ceil(w / (34 * unit));
  for (let i = 0; i < count; i++) {
    const x = (i + random()*.7) / count * w;
    if (Math.abs(x/w - .16) > .08) tree(x, top - (12+random()*15)*unit, unit * (.36+random()*.53));
  }
  windmill(w*.16, top - 6*unit, unit * .93);
  for (let i = 0; i < count * 2; i++) {
    const x = random()*w, y = top + (random()*22-4)*unit;
    ball(x, y, (9 + random()*15)*unit, green, .86);
    if (i%2 === 0) flower(x, y - 10*unit, unit*(3+random()*4), i%4);
  }

  // Wide, rounded maple tabletop with a subtle book-matched grain.
  const curve = (x) => top + (2*x/w - 1)**2 * h * .048;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0,curve(0));
  ctx.quadraticCurveTo(w/2, top - .048*h, w,curve(w));
  ctx.lineTo(w,h);
  ctx.lineTo(0,h);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = gradient(top, h-top, '#ffe29d', '#ffdf9e', '#ffdb95', '#ffc471');
  ctx.fillRect(0,top,w,h);
  const glow = ctx.createRadialGradient(w*.42, h*.49, 0, w*.46,h*.50, Math.max(w,h)*.66);
  glow.addColorStop(0,'#fff9ca84');
  glow.addColorStop(.64,'#fff0ab20');
  glow.addColorStop(1,'#cd702a71');
  ctx.fillStyle = glow;
  ctx.fillRect(0,top,w,h);
  for (let i = 0; i < 6; i++) {
    const y = top + (h-top)*((i+.53)/6)**1.32;
    ctx.fillStyle = '#cd722623';
    ctx.fillRect(0, y, w, unit*2);
    ctx.fillStyle = '#fffadc70';
    ctx.fillRect(0, y+unit*2, w, unit*2);
  }
  for (let i = 0; i < 360; i++) {
    const x = random()*(w + 180*unit) - 180*unit, y = top+random()*(h-top);
    const s = unit*(.6+random()), length = (25+random()*165)*s;
    ellipse(x,y,length, (.25+random()**3*2.4)*s, i%2 ? '#dd76220e' : '#fffcce34', .006 * Math.sin(i));
    if (i%19 === 0) {
      ctx.strokeStyle = '#d8752514';
      ctx.lineWidth = 1.2*unit;
      for (let j = 0; j < 3; j++) {
        ctx.beginPath();
        ctx.ellipse(x,y,s*(9+12*j),s*(2+2*j),0,0,Math.PI*2);
        ctx.stroke();
      }
    }
  }
  ctx.strokeStyle = '#fff4bb';
  ctx.lineWidth = unit * 14;
  ctx.beginPath();
  ctx.moveTo(0,curve(0));
  ctx.quadraticCurveTo(w/2,top-.048*h,w,curve(w));
  ctx.stroke();
  ctx.restore();

  for (const side of [0,1]) {
    for (const [pos, y, scale] of [[.005, .99, 2.3],[.105,1.035,1.8],[.007,.91,1.35],[.005,.295,1],[.05,.265,.57]]) {
      const x = side ? w-pos*w : pos*w;
      const py = y < .5 ? curve(x) + (y-.255)*h : y*h;
      plant(x,py,unit*scale);
      flower(x,py-9*unit*scale,unit*scale*9,side === 1 && y < .98);
    }
  }
}
