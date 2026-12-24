// Canvas units are relative to the 1,000-unit brass dial. Engraving is drawn
// once per resize. Orbiting lights pass in front of and behind the dial.
(() => {
  const stage = document.querySelector('.instrument');
  const disc = stage.querySelector('.disc');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const [sky, dial, heart, near] = ['sky','dial','heart','near'].map(id => document.getElementById(id).getContext('2d'));
  if (!sky || !dial || !heart || !near) return;
  const pi = Math.PI, tau = pi*2, sin = Math.sin, cos = Math.cos;
  const gold = '#ffda8d', pale = '#fff4c9';
  let size, width, height, active, raf, previous = 0, time = 0;
  let pointerX = 0, pointerY = 0, yaw = 0, pitch = 0, hover = 0;
  let seed = 187;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function circle(c,x,y,r,color,weight=0) {
    c.beginPath(); c.arc(x,y,r,0,tau);
    if (weight) { c.lineWidth=weight; c.strokeStyle=color; c.stroke() }
    else { c.fillStyle=color; c.fill() }
  }
  function line(c,x,y,u,v,color,weight=1) {
    c.beginPath(); c.moveTo(x,y); c.lineTo(u,v);
    c.strokeStyle=color; c.lineWidth=weight; c.stroke();
  }
  function shades(gradient,colors) {
    colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color));
    return gradient;
  }
  function light(c,x,y,r,a=1,blue=false) {
    c.save(); c.translate(x,y); c.globalAlpha=a; c.globalCompositeOperation='lighter';
    const g=c.createRadialGradient(0,0,0,0,0,r*8);
    g.addColorStop(0,'#fff7d5');
    g.addColorStop(.13,blue?'#75ddffbd':'#ffb742cc');
    g.addColorStop(.42,blue?'#1c95fa45':'#fa770a45');
    g.addColorStop(1,'#00000000');
    circle(c,0,0,r*8,g);
    circle(c,0,0,r*.87,pale);
    if (r>3) {
      c.fillStyle=blue?'#95d7ffb3':'#ffe2a4ba';
      c.beginPath();c.moveTo(-11*r,0);c.lineTo(-r*.55,-r*.6);c.lineTo(0,-7*r);
      c.lineTo(r*.55,-r*.6);c.lineTo(r*11,0);c.lineTo(r*.55,r*.6);
      c.lineTo(0,7*r);c.lineTo(-r*.55,r*.6);c.fill();
    }
    c.restore();
  }
  function alloy(c,r) {
    return shades(c.createLinearGradient(-r,-r*.5,r,r*.6),['#985a23','#ffd780','#fff9d3','#c68836','#f7d984','#835026','#ffdc92','#fff5c2','#a86425']);
  }
  function rim(c,r,w) {
    circle(c,0,0,r,'#241606',w+4);
    circle(c,0,0,r,alloy(c,r),w);
    circle(c,0,0,r-w*.35,'#ffe7a675',1);
    circle(c,0,0,r+w*.33,'#664319b0',1);
  }
  function around(c,count,offset,draw) {
    for(let i=0;i<count;i++) {
      const angle=offset+i*tau/count;
      c.save(); c.rotate(angle); draw(i,angle); c.restore();
    }
  }
  function engrave() {
    const c=dial;
    seed=187;
    for(let j=12;j>=0;j--) circle(c,0,j,466,j%4===0?'#bf7a2d':'#39230b');
    circle(c,0,0,465,shades(c.createRadialGradient(0,0,0,0,0,465),
      ['#051222','#154057','#061a32','#183d54','#081220','#15354b','#071221']));
    const brass=alloy(c,480);
    for (let i=0;i<3200;i++) {
      const a=rand()*tau,r=Math.sqrt(rand())*452;
      circle(c,r*cos(a),r*sin(a),rand()*1.45,rand()>.6?'#ffa94f55':'#c5e9ff42');
    }
    rim(c,463,10); rim(c,444,3); rim(c,406,6); rim(c,398,2);
    around(c,240,0,i=>{
      const long=i%10===0;
      line(c,0,-441,0,long?-413:i%2?-433:-427,long ? pale : gold,long ? 3 : 1.3);
    });
    around(c,60,pi/60,()=>circle(c,0,-417,1.8,gold));
    around(c,12,0,(i,a)=>{
      c.save(); c.rotate(pi/12);
      line(c,0,-397,0,-305,'#c99349',2);
      line(c,0,-305,0,-273,'#c9934999',1);
      c.translate(0,-393); c.rotate(pi/4); c.fillStyle=gold;c.fillRect(-5,-5,10,10);
      c.restore();
      c.translate(0,-352);
      c.rotate(-a);
      c.font='bold 37px "STSong","Songti SC","SimSun",serif';
      c.textBaseline='middle';c.textAlign='center';
      c.fillStyle=pale;c.shadowColor='#ffbf5280';c.shadowBlur=7;
      c.fillText(['命宫','父母','福德','田宅','官禄','交友','迁移','疾厄','财帛','子女','夫妻','兄弟'][i],0,1);
    });
    rim(c,307,5); rim(c,278,3);
    around(c,144,0,i=>line(c,0,-301,0,i%6?-293:-282,brass,i%6?1.4:3));
    around(c,8,0,(i)=>{
      const bits=[5,0,6,7,2,1,4,3][i];
      for(let k=0;k<3;k++){
        const y=-257+k*16;
        if (bits & (4>>k)) line(c,-35,y,35,y,gold,9);
        else {line(c,-35,y,-5,y,gold,9);line(c,5,y,35,y,gold,9)}
      }
      c.rotate(pi/8);
      line(c,0,-274,0,-208,'#bb8745',1.5);
      circle(c,0,-240,8,gold,1.6);circle(c,0,-240,4,pale);
    });
    rim(c,204,5); rim(c,190,2);
    around(c,72,0,i=>circle(c,0,-179,i%9?2:4,gold));
    [0,pi/2,pi,pi*1.5].forEach(a=>{
      c.save(); c.rotate(a); c.translate(0,-463); c.rotate(pi/4);
      c.fillStyle='#62411e';c.fillRect(-14,-14,28,28);c.strokeStyle=pale;c.lineWidth=3;c.strokeRect(-14,-14,28,28);
      c.fillStyle='#fff0b9';c.fillRect(-7,-7,14,14);c.restore();
    });
    const h=heart;
    h.shadowBlur=26; h.shadowColor='#ffb52b99';
    rim(h,158,8);
    h.shadowBlur=0;
    circle(h,0,0,153,shades(h.createRadialGradient(35,-88,8,0,0,160),['#48647b','#17314c','#050c1b','#03070c','#102334']));
    const metal=shades(h.createLinearGradient(-95,-135,66,128),['#fffbe4','#fed67e','#d18e36','#fee6a9','#a2601f','#f7ba50']);
    h.beginPath();h.arc(0,0,152,pi/2,pi*1.5);h.arc(0,-76,76,-pi/2,pi/2);h.arc(0,76,76,-pi/2,pi/2,true);
    h.fillStyle=metal;h.fill();h.strokeStyle=pale;h.lineWidth=2;h.stroke();
    h.save(); h.clip();
    for(let i=0;i<2200;i++)circle(h,rand()*304-152,rand()*304-152,rand()*1.4,'#fff5cd83');
    h.restore();
    const gem=shades(h.createRadialGradient(-7,-85,0,0,-76,24),['#7a9daf','#0c2030','#010610']);
    circle(h,0,-76,22,gem);circle(h,0,-76,23,pale,1.6);
    circle(h,0,76,22,alloy(h,38));circle(h,0,76,22,pale,1.5);
    const shine=h.createRadialGradient(-36,-78,6,0,-40,148);
    shine.addColorStop(0,'#ffffff4a');shine.addColorStop(.7,'#ffffff00');shine.addColorStop(1,'#00000000');
    circle(h,0,0,150,shine);
  }
  const dust=Array.from({length:460},()=>[rand()*tau,rand()*110-55,rand()*1.9+.5,rand()]);
  function orbit(t,r,tilt,roll,phase,layer) {
    // Project a tilted circular orbit and split its illuminated arc at the equator.
    const ax=cos(roll),ay=sin(roll), k=cos(tilt);
    function project(a,radius) {
      const z=sin(a)*radius*sin(tilt);
      const s=2700/(2700-z);
      const x=cos(a)*radius*s, y=sin(a)*radius*k*s;
      return [x*ax-y*ay,x*ay+y*ax];
    }
    for(let side=0;side<2;side++) {
      const c=side===0?near:sky;
      c.save(); c.globalCompositeOperation='lighter';
      for(let j=0;j<2;j++){
        c.beginPath();
        for(let i=0;i<=110;i++){
          const a=pi*(i/110+side);
          const [x,y]=project(a,r+j*13);
          c.lineTo(x,y);
        }
        c.strokeStyle=j?'#f1b34850':layer?'#ffd69696':'#fdb348ca';
        c.lineWidth=j ? .9 : 1.55;c.stroke();
      }
      for(const [a,d,w,b] of dust){
        const angle=(a+t*.068+layer*3)%tau;
        if ((angle>=pi)!==Boolean(side)) continue;
        const [x,y]=project(angle,r+d*(.25+b*b));
        c.globalAlpha=.2+.7*b;c.fillStyle=layer?'#acdfff':'#ffcb75';c.fillRect(x,y,w,w);
      }
      c.restore();
    }
    for (let j=0;j<3;j++){
      const a=phase+t*.29+j*tau/3;
      const [x,y]=project(a,r);
      light(sin(a)>0?near:sky,x,y,j?4:7,.95,layer && j!==1);
    }
  }
  function render() {
    const t=time;
    [near,sky].forEach(c=>c.clearRect(-width/2,-height/2,width,height));
    disc.style.transform='rotateX('+(13+pitch*9+sin(t*.28)*2)+'deg) rotateY('+(-13+yaw*10)+'deg) rotateZ(-5deg)';
    heart.canvas.style.transform='translateZ(12px) rotate('+(t*5+22)+'deg)';
    const glow=sky.createRadialGradient(0,0,330,0,0,640);
    glow.addColorStop(0,'#db983355');glow.addColorStop(.45,'#efa33938');glow.addColorStop(1,'#d5891000');
    circle(sky,0,0,640,glow);
    sky.save();sky.rotate(t*.032);
    circle(sky,0,0,513,'#ffc56a88',1.4);
    circle(sky,0,0,535,'#ffe29940',1);
    sky.setLineDash([2,9]);circle(sky,0,0,548,'#ffcb7e98',2);
    sky.setLineDash([]);
    around(sky,24,0,i=>{
      if (i%3===0) light(sky,0,-514,5,.85);
      else circle(sky,0,-513,3.5,gold);
    });
    sky.restore();
    orbit(t,720,1.085+pitch*.12,-.36+yaw*.1,2.5,0);
    orbit(t,612,.8+pitch*.08,.86+yaw*.12,4.7,1);
    for (const [x,y,r] of [[-325,-316,6],[374,238,7],[35,-438,4],[-159,415,4]]) {
      light(near,x+yaw*21,y+pitch*20,r,.72+.22*sin(t*1.7+x));
    }
    for(let i=0;i<90;i++){
      const [a,d,w,b]=dust[i];
      const r=530+b*245;
      const x=cos(a)*r,y=sin(a)*r*.85-30*sin(t*.29+d);
      light(sky,x,y,w,.52+.43*sin(t+d),i%3===0);
    }
  }
  function frame(now) {
    if(!active) return;
    raf=requestAnimationFrame(frame);
    if(now-previous<30) return;
    time+=Math.min((now-previous)/1000,.05)*(1+hover*.65);
    previous=now;
    yaw+=(pointerX-yaw)*.1;pitch+=(pointerY-pitch)*.1;
    render();
  }
  function playback() {
    cancelAnimationFrame(raf);
    active=!document.hidden && !motion.matches && !document.querySelector('dialog').open;
    if(active) raf=requestAnimationFrame(frame);
    else if(motion.matches){ yaw=0;pitch=0;time=0;render() }
  }
  function resize() {
    size=Math.min(stage.clientHeight*.85,stage.clientWidth*.65,805);
    disc.style.setProperty('--diameter',size+'px');
    width=stage.clientWidth*1000/size;
    height=stage.clientHeight*1000/size;
    const density=Math.min(devicePixelRatio,1.75);
    for(const c of [dial,heart,sky,near]){
      const face=c===dial||c===heart;
      const scale=face?Math.max(1,size*density/1000):size*density/1000;
      c.canvas.width=Math.round((face?1000:width)*scale);
      c.canvas.height=Math.round((face?1000:height)*scale);
      c.setTransform(scale,0,0,scale,c.canvas.width/2,c.canvas.height/2);
    }
    engrave();render();
  }
  stage.addEventListener('pointermove',e=>{
    const rect=stage.getBoundingClientRect();
    hover=1; pointerX=2*(e.clientX-rect.left)/rect.width-1; pointerY=1-2*(e.clientY-rect.top)/rect.height;
  });
  stage.addEventListener('pointerleave',()=>{ pointerX=0;pointerY=0;hover=0 });
  document.addEventListener('visibilitychange',playback);
  motion.addEventListener('change',playback);
  new MutationObserver(playback).observe(document.querySelector('dialog'),{attributes:true,attributeFilter:['open']});
  new ResizeObserver(resize).observe(stage);
  resize();playback();
})();
