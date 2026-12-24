// Desktop casting surface. World coordinates are right, towards the viewer, up.
// Only the renderer knows the pose. The page supplies every coin face.
(() => {
  'use strict';
  const scene = document.querySelector('.ly-scene');
  if (!scene || !matchMedia('(min-width:901px)').matches || !CSS.supports('selector(:has(*))')) return;
  const { PI, sin, cos, hypot, abs, max, min } = Math;
  const tau = 2 * PI, slope = .65, vertical = Math.sqrt(1 - slope ** 2);
  const width = 880, height = 580, radius = 75, half = 5;
  const still = matchMedia('(prefers-reduced-motion:reduce)');

  function layer(name, resolution) {
    const canvas = document.createElement('canvas');
    canvas.width = resolution * width;
    canvas.height = resolution * height;
    canvas.className = name;
    canvas.setAttribute('aria-hidden', 'true');
    const c = canvas.getContext('2d');
    if (c) {
      c.scale(resolution, resolution);
      c.translate(width / 2, 279);
    }
    return c;
  }

  const wood = layer('ly-tray', 2), metal = layer('ly-metal', 1.5);
  if (!wood || !metal) return;
  const disc = (c, r, color) => {
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.fillStyle = color;
    c.fill();
  };

  function gradient(g, stops) {
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
    return g;
  }

  function lathe(c) {
    // Build the stationary tray once. Grain stays in the plane of the wood.
    const brass = gradient(c.createLinearGradient(-375, -95, 356, 140),
      ['#6f431f','#f3c675','#8f552a','#fff0b4','#c0833e','#623410','#ffdc8a','#85522b']);
    const walnut = gradient(c.createLinearGradient(-370, 0, 370, 0),
      ['#24120c','#6d3421','#361709','#532518','#2d0f08','#170a06']);
    c.save();
    c.scale(1, slope);
    c.save();
    c.translate(0, 51);
    c.scale(1.11, 1.08);
    disc(c, 394, gradient(c.createRadialGradient(0,0,260,0,0,394),['#000e','#0009','#0000']));
    c.restore();
    for (const [offset, r, color] of [[45,360,'#130a06'],[39,367,brass],[36,371,'#170d09'],
      [31,375,walnut],[20,376,brass],[18,376,walnut],[10,377,'#1c0b07'],[8,379,brass],
      [4,381,walnut],[0,380,'#3c1b0f'],[-3,378,brass],[-4,375,walnut]]) {
      c.save();
      c.translate(0, offset);
      disc(c,r,color);
      c.restore();
    }
    function band(r, thickness, color) {
      c.beginPath();
      c.arc(0,0,r,0,tau);
      c.strokeStyle = color;
      c.lineWidth = thickness;
      c.stroke();
    }
    band(370, 5, '#160b07');
    band(367, 1.5, brass);
    disc(c,364,gradient(c.createRadialGradient(-90,-80,0,0,0,365),
      ['#885339','#713c22','#532719','#422015','#29100a']));
    c.save();
    c.clip();
    let seed = 307;
    const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    c.rotate(-.17);
    for (let k = 0; k < 2650; k++) {
      const y = 780 * rand() - 390, x = 950 * rand() - 620, end = x + 40 + rand() * 530;
      c.beginPath();
      for (let u = x; u <= end; u += 9) {
        const knot = 1 + 4 * Math.exp(-(((u - 110) / 76) ** 2 + ((y + 70) / 100) ** 2));
        c.lineTo(u,y + sin(.025*y + .019*u)*knot*3 + sin(.11*y - .012*u)*2 + rand()*.8);
      }
      c.strokeStyle = rand() > .45 ? '#13040432' : '#ffae681c';
      c.lineWidth = .23 + rand() ** 3 * 2.4;
      c.stroke();
    }
    c.restore();
    disc(c,364,gradient(c.createRadialGradient(-46,-60,168,0,0,364),
      ['#1b0c0300','#210a0314','#13050388','#130609dc']));
    band(362, 2, '#ffc8828a');
    band(351, 1, '#e3bc7466');
    band(287, 2, brass);
    band(282, 1, '#e9c88691');
    band(260, 1, '#ffcf9266');
    for (let i = 0; i < 144; i++) {
      c.save();
      c.rotate(i * tau / 144);
      c.fillStyle = i%6 ? '#e9bd7b85' : '#ffe4a6';
      c.fillRect(-.8,-281,1.6,i%6 ? 6 : 13);
      c.restore();
    }
    // Early-heaven arrangement. Read each trigram from the inner edge out.
    [7,3,5,1,0,4,2,6].forEach((bits,i) => {
      c.save();
      c.rotate(-i * tau / 8);
      for (let j = 0; j < 3; j++) {
        const y = -308 - j * 13;
        const solid = bits & (1 << j);
        c.fillStyle = '#130902';
        c.fillRect(-34,y+1,68,8);
        c.fillStyle = gradient(c.createLinearGradient(0,y,0,y+7),['#fff0ba','#e6b06b','#956038']);
        c.fillRect(-34,y,solid ? 68 : 28,7);
        if (!solid) c.fillRect(6,y,28,7);
      }
      c.rotate(PI / 8);
      c.fillStyle = brass;
      c.fillRect(-.6,-350,1.2,62);
      c.translate(0,-319);
      c.rotate(PI / 4);
      c.fillRect(-5,-5,10,10);
      c.restore();
    });
    c.restore();
  }

  function face(side) {
    const img = new Image();
    img.onload = () => {
      const t = document.createElement('canvas');
      t.height = t.width = 448;
      const ctx = t.getContext('2d');
      ctx.filter = 'brightness(1.24) contrast(1.08)';
      ctx.drawImage(img,62,54,512,512,0,0,448,448);
      textures[side] = t;
      draw();
    };
    img.src = '../images/liuyao-coins/qianlong-coin-' + (side === 3 ? 'front' : 'back') + '.webp';
  }

  // Rotate two in-plane unit vectors and the normal, then project them into
  // screen space. The signed projected area selects the visible side.
  function project(p) {
    const a = cos(p.axis), b = sin(p.axis), s = sin(p.flip), f = cos(p.flip);
    const u = cos(p.spin), v = sin(p.spin);
    const bx = -b*f, by = slope*a*f - vertical*s;
    const nx = b*s, ny = -slope*a*s - vertical*f;
    const area = slope*f - vertical*a*s;
    const side = area >= 0 ? 1 : -1;
    const support = radius * abs(s) + half * abs(f);
    const h = max(support, p.lift + half);
    return {...p, h, y:p.z*slope-h*vertical, nx:nx*side, ny:ny*side,
      area:abs(area), front:side === 1, xx:a*u+bx*v, xy:b*slope*u+by*v,
      yx:(bx*u-a*v)*side, yy:(by*u-b*slope*v)*side};
  }

  function shadow(c, p) {
    const d = p.h - half;
    c.save();
    c.translate(p.x+5+d*.23,p.z*slope+4+d*.15);
    c.scale(1+d*.001,slope);
    const r = radius + 18 + d*.26;
    const g = c.createRadialGradient(0,0,max(1, radius-16-d*.36),0,0,r);
    g.addColorStop(0, '#0d0503ee');
    g.addColorStop(.46,'#08010296');
    g.addColorStop(1,'#10030100');
    c.globalAlpha = 1/(1+d*.009);
    disc(c,r,g);
    c.restore();
  }

  function coin(c,p) {
    c.save();
    c.translate(p.x,p.y);
    const rim = gradient(c.createLinearGradient(-radius,-6,radius,10),
      ['#402010','#b98746','#f5ce89','#925d2b','#4e2913','#b97e3f','#44220b']);
    // Stacked cross sections form the cylindrical edge, including at grazing angles.
    for (let d = -half; d <= half; d++) {
      c.save();
      c.translate(d*p.nx,d*p.ny);
      c.transform(p.xx,p.xy,p.yx,p.yy,0,0);
      c.beginPath();
      c.arc(0,0,radius-1,0,tau);
      c.rect(-17,-17,34,34);
      c.fillStyle = d === -half ? '#371a0e' : rim;
      c.fill('evenodd');
      c.restore();
    }
    c.translate(half*p.nx,half*p.ny);
    c.transform(p.xx,p.xy,p.yx,p.yy,0,0);
    const texture = textures[p.front ? 3 : 2];
    if (texture) c.drawImage(texture,-radius,-radius,2*radius,2*radius);
    else {
      c.fillStyle = '#ffe9ac';
      c.font = 'bold 24px serif';
      c.textAlign = 'center';
      c.fillText(p.front ? '正' : '反',0,-30);
    }
    c.beginPath();
    c.arc(0,0,radius-1,0,tau);
    c.rect(-17,-17,34,34);
    const sheen = gradient(c.createLinearGradient(-57,-66,62,57),['#fff3bd55','#ffe29e08','#4b1a0733']);
    c.fillStyle = sheen;
    c.fill('evenodd');
    c.fillStyle = 'rgba(255,240,175,' + .68*max(0,1-abs(p.area-.87)*10) + ')';
    c.fill('evenodd');
    c.strokeStyle = '#ffe5ae85';
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
  }

  const textures = {};
  let omitted = [], ready = false, flight = null, pull = null;
  const homes = [[-134,-41,-.33],[6,112,.19],[130,-67,.48]];
  const atRest = (values) => homes.map(([x,z,spin],i) => ({
    x,z,axis:0,spin,flip:values[i] === 3 ? 0 : PI,lift:0,
  }));
  let rest = atRest([3,2,3]), poses = rest;
  const mix = (a,b,t) => a + (b-a)*t;
  const arc = t => 4*t*(1-t);
  const lifted = (p, drag) => ({...p, lift:(drag?.pull || 0)*.51, x:p.x+(drag?.lateral || 0)*.36});

  function draw(t = 0) {
    if (!ready) return;
    metal.clearRect(-width/2,-279,width,height);
    if (t > 0 && t < .86) {
      // Light picks up the engraved rim as the three faces turn.
      metal.save();
      metal.scale(1,slope);
      metal.globalAlpha = sin(PI*t/.86)**2;
      metal.rotate(4.8*t-3.7);
      const shine = gradient(metal.createLinearGradient(0,-170,0,170),
        ['#efb95700','#ffbe4977','#fff2be','#ffbe4977','#efb95700']);
      metal.strokeStyle = shine;
      metal.shadowColor = '#ffc353';
      metal.shadowBlur = 10;
      for (const r of [287,367]) {
        metal.beginPath();
        metal.arc(0,0,r,-.64,.64);
        metal.lineWidth = r === 287 ? 2.6 : 2;
        metal.stroke();
      }
      metal.restore();
    }
    const disks = poses.filter((_,i)=>!omitted[i]).map(project).sort((a,b)=>a.z-b.z);
    for (const p of disks) {
      if (p.impact > 0 && p.impact < 1) {
        // A short reflection on the wood at the first impact, below the shadow.
        metal.save();
        metal.translate(p.x, p.z*slope);
        metal.scale(1,slope);
        const r = radius*(1.03 + .56*p.impact);
        metal.globalAlpha = (1-p.impact)**2;
        disc(metal,r+20,gradient(metal.createRadialGradient(0,0,r-42,0,0,r+20),
          ['#ef9c3000','#ffad474f','#fff1ad00']));
        metal.restore();
      }
      shadow(metal,p);
    }
    disks.forEach(p => coin(metal,p));
  }

  function launch(animation) {
    flight = animation.motions.map((motion,i) => {
      const [x,z] = homes[i], start = lifted(rest[i],pull);
      const sign = Math.sign(motion.spinX);
      const end = { x:x+motion.finalTilt*1.9, z:z+motion.travelX*.25+motion.finalTilt*1.4,
        spin:motion.finalTilt*.07, flip:motion.coin === 3 ? 0 : PI, axis:0, lift:0 };
      const axis = [-.41,.26,.51][i] + motion.finalTilt*.024;
      const localAngle = p => p.spin - axis*cos(p.flip);
      const turns = sign * (2 + Math.floor(animation.power/70) + (i%2));
      return {start,end,axis,from:localAngle(start),to:localAngle(end)+tau*sign,
        flip:end.flip+turns*tau, sway:motion.sway, lift:min((i === 1 ? 188 : 161) - start.lift*.55,motion.lift+26),
        bounce:motion.bounce*.46, delay:[.025,.067,0][i], sign};
    });
  }

  function animate(t) {
    if (!flight || still.matches) return;
    poses = flight.map(({start,end,axis,from,to,flip,lift,bounce,sway,delay,sign},i) => {
      const u = min(1,max(0,(t-delay)/([.92,.91,.88][i])));
      if (u >= 1) return end;
      const air = min(1,u/.59), land = (u-.59)/.41;
      const slide = 1-(1-u)**2;
      // Free fall, then two shorter rebounds. The lower rim cannot cross the tray.
      const rock = land < 0 ? 0 : .36*sign*Math.cos(land*PI*5)*(1-land)**2;
      const rebound = land < .52 ? bounce*arc(land/.52) : land < .81 ? bounce*.2*arc((land-.52)/.29) : 0;
      return {
        x:mix(start.x,end.x,slide)+sway*.54*arc(air), z:mix(start.z,end.z,slide)-(i === 1 ? 21 : 0)*arc(air),
        impact:land*2.4,
        lift:land < 0 ? lift*arc(air)+start.lift*(1-air) : rebound,
        axis, flip:land < 0 ? mix(start.flip,flip+.36*sign,air) : flip+rock,
        spin:mix(from,to,slide),
      };
    });
    draw(t);
  }

  function render(values,animation,drag) {
    if (!ready) {
      lathe(wood);
      scene.prepend(wood.canvas,metal.canvas);
      scene.classList.add('ly-physical');
      ready = true;
      face(3);
      face(2);
    }
    omitted = values.map(v=>!v);
    if (animation) {
      if (!flight) launch(animation);
      return;
    }
    if (flight) rest = flight.map(f => f.end);
    flight = null;
    if (values.some((v,i) => (v===3) !== (rest[i].flip===0))) rest = atRest(values);
    pull = drag;
    poses = drag ? rest.map(p => lifted(p,drag)) : rest;
    draw();
  }

  // Render the current reading locally. Export never asks for another cast or review.
  function savePicture({question, lines, cards, moving, progress}) {
    const canvas = document.createElement('canvas');
    canvas.width = 1920;
    canvas.height = 1080;
    const c = canvas.getContext('2d');
    const gold = '#f8d99c', ivory = '#fff5db', muted = '#b4c8e0', red = '#ffa27c';
    function label(text, x, y, size, color, align = 'left', font = '"Microsoft YaHei",sans-serif') {
      c.font = size + 'px ' + font;
      c.fillStyle = color;
      c.textAlign = align;
      c.fillText(text, x, y);
    }
    function paragraph(text,x,y,w,size,leading) {
      c.font = size + 'px "Microsoft YaHei",sans-serif';
      for (const row of text.split('\n')) {
        let line = '';
        for (const ch of row) {
          if (c.measureText(line + ch).width > w && line) {
            label(line,x,y,size,ivory);
            y += leading;
            line = '';
          }
          line += ch;
        }
        label(line,x,y,size,ivory);
        y += leading;
      }
    }
    function panel(x,y,w,h) {
      c.beginPath();
      if (c.roundRect) c.roundRect(x,y,w,h,26);
      else c.rect(x,y,w,h);
      c.fillStyle = gradient(c.createLinearGradient(x,y,x+w,y+h),['#182f4ef5','#051327f5']);
      c.fill();
      c.strokeStyle = '#e1bd7c77';
      c.lineWidth = 1.6;
      c.stroke();
    }

    c.fillStyle = '#071529';
    c.fillRect(0,0,1920,1080);
    const sky = document.querySelector('.ly-sky');
    if (sky) c.drawImage(sky,0,0,1920,1080);
    c.fillStyle = '#030d1d55';
    c.fillRect(0,0,1920,1080);
    label('阅天  ·  六爻占卜',96,96,46,gold,'left','KaiTi,serif');
    label(cards ? moving : '起卦进度   ' + progress + ' / 6',1824,92,28,gold,'right');
    c.fillStyle = '#efd79466';
    c.fillRect(96,122,1728,1);
    label('所问之事',96,184,24,gold);
    paragraph(question,248,184,1560,question.length>34 ? 26 : 36,38);
    if (cards) {
      cards.forEach(({title,meta,original,art},i)=>{
        const x = 96 + i*880;
        panel(x,304,848,460);
        label(i ? '变卦' : '本卦',x+40,365,25,gold);
        label(title,x+40,453,62,ivory,'left','KaiTi,serif');
        label(meta,x+40,508,24,muted);
        lines.forEach((line,j)=>{
          const broken = i && line.moving ? line.changedBroken : line.broken;
          const y = 478-j*21;
          c.fillStyle = line.moving ? red : gold;
          c.fillRect(x+392,y,broken ? 46 : 108,11);
          if (broken) c.fillRect(x+454,y,46,11);
        });
        if (art?.naturalWidth) {
          const ratio = min(265/art.naturalWidth,182/art.naturalHeight);
          const w = ratio*art.naturalWidth, h = ratio*art.naturalHeight;
          c.drawImage(art,x+680-w/2,427-h/2,w,h);
        }
        c.fillStyle = '#a6bdd241';
        c.fillRect(x+40,544,768,1);
        paragraph(original.text,x+40,596,768,25,37);
        label(original.source,x+38,732,20,muted);
      });
    } else {
      label('六爻起卦',135,524,80,ivory,'left','KaiTi,serif');
      label('从初爻到上爻，由下向上成卦',140,603,26,muted);
      for (const ctx of [wood,metal]) c.drawImage(ctx.canvas,780,233,916,604);
    }
    for (let i = 0; i < 6; i++) {
      const x = 240 + i*288, line = lines[i];
      if (i) {
        c.fillStyle = '#dce8fc44';
        c.fillRect(x-144,847,1,88);
      }
      label(line.label + (line.name ? '   ' + line.value + line.name + line.mark : ''),x,874,28,line.moving ? red : gold,'center');
      label(line.faces || '待定',x,924,24,muted,'center');
    }
    c.fillStyle = '#efd79455';
    c.fillRect(96,975,1728,1);
    label('www.yuetianai.com',96,1031,22,muted);
    label('传统文化内容，仅供参考',1824,1031,21,muted,'right');
    canvas.toBlob(blob=>{
      if (!blob) {
        window.alert('未能生成图片，请重试。');
        return;
      }
      const link = document.createElement('a');
      link.download = '阅天六爻-' + (cards ? cards[0].title : '起卦台') + '.png';
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    },'image/png');
  }

  window.liuyaoTable = { render, animate, savePicture, reset() {
    rest = atRest([3,2,3]);
    flight = pull = null;
  } };
})();
