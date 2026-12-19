import { gearInfo } from './shop.js?v=4';

function ellipse(ctx,x,y,rx,ry,color){
  ctx.fillStyle=color;
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  ctx.fill();
}

function ball(ctx,x,y,r,color){
  const g=ctx.createRadialGradient(x-r*.38,y-r*.42,r*.08,x,y,r);
  g.addColorStop(0,'#fff6c4');
  g.addColorStop(.45,color);
  g.addColorStop(1,'#94421f');
  ellipse(ctx,x,y,r,r,g);
}
function spring(ctx,x,y,s){
  ctx.strokeStyle='#5f5fb8';
  ctx.lineWidth=s*.12;
  ctx.lineCap='round';
  ctx.lineJoin='round';
  ctx.beginPath();
  for(let n=0;n<=8;n++){
    ctx.lineTo(x+(n%2?-.36:.36)*s,y-n*s*.09);
  }
  ctx.stroke();
}
function hammer(ctx,x,y,s,angle){
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.fillStyle='#ac6b30';
  ctx.fillRect(-s*.09,-s*.83,s*.18,s*.83);
  ctx.fillStyle='#5b7596';
  ctx.fillRect(-s*.42,-s*.95,s*.84,s*.34);
  ctx.fillStyle='#c5e2ed';
  ctx.fillRect(-s*.42,-s*.95,s*.84,s*.11);
  ctx.restore();
}
function line(ctx,x1,y1,x2,y2,color,width){
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(x1,y1);
  ctx.lineTo(x2,y2);
  ctx.stroke();
}

function polygon(ctx,points,color){
  ctx.fillStyle=color;
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();
  ctx.fill();
}

function seesaw(ctx,x,y,s,tilt){
  polygon(ctx,[[x-s*.25,y],[x+s*.25,y],[x,y-s*.55]],'#bb7542');
  ctx.save();
  ctx.translate(x,y-s*.5);
  ctx.rotate(tilt);
  line(ctx,-s*.95,0,s*.95,0,'#995925',s*.24);
  line(ctx,-s*.91,-s*.07,s*.91,-s*.07,'#f8ca7c',s*.11);
  ctx.restore();
}

function car(ctx,x,y,s,direction=1){
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(direction,1);
  ctx.fillStyle='#ee453d';
  ctx.fillRect(-s*.65,-s*.55,s*1.3,s*.40);
  polygon(ctx,[[-s*.42,-s*.55],[-s*.17,-s*.95],[s*.27,-s*.95],[s*.53,-s*.55]],'#fc7964');
  polygon(ctx,[[-s*.25,-s*.65],[-s*.1,-s*.85],[s*.19,-s*.85],[s*.34,-s*.65]],'#b7f5ff');
  for(const wheel of [-.39,.39]){
    ellipse(ctx,wheel*s,-s*.13,s*.19,s*.19,'#3c344c');
    ellipse(ctx,wheel*s,-s*.13,s*.08,s*.08,'#c6d0df');
  }
  ctx.restore();
}

function cannon(ctx,x,y,s,angle){
  ellipse(ctx,x,y-s*.11,s*.44,s*.18,'#885929');
  ctx.save();
  ctx.translate(x,y-s*.3);
  ctx.rotate(angle);
  line(ctx,0,0,s*.88,0,'#287a67',s*.38);
  line(ctx,s*.12,-s*.09,s*.78,-s*.09,'#70ddad',s*.12);
  ellipse(ctx,s*.9,0,s*.14,s*.23,'#185849');
  ctx.restore();
}

function stone(ctx,x,y,r,rotation){
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(rotation);
  ellipse(ctx,0,0,r,r,'#68768c');
  ellipse(ctx,-r*.25,-r*.26,r*.58,r*.57,'#9caec0');
  for(const [dx,dy,rr] of [[-.48,.15,.20],[.35,-.35,.22],[.30,.51,.17],[-.08,-.4,.12]]){
    ellipse(ctx,dx*r,dy*r,rr*r,rr*r*.64,'#526275');
  }
  ctx.restore();
}

function rocket(ctx,x,y,s,angle,flame=0){
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  polygon(ctx,[[-s*.6,-s*.18],[-s*.78,-s*.48],[-s*.24,-s*.27],[-s*.24,s*.27],[-s*.78,s*.48],[-s*.6,s*.18]],'#f05a43');
  ellipse(ctx,0,0,s*.66,s*.30,'#fff5d8');
  polygon(ctx,[[s*.35,-s*.25],[s*.91,0],[s*.35,s*.25]],'#f05a43');
  ellipse(ctx,s*.16,0,s*.15,s*.15,'#2e9bd5');
  ellipse(ctx,s*.12,-s*.05,s*.05,s*.05,'#ccf6ff');
  if(flame) polygon(ctx,[[-s*.56,-s*.18],[-s*(.95+flame*.52),0],[-s*.56,s*.18]],'#ffb936');
  ctx.restore();
}

const rainbowColors=['#ff5955','#f8a52b','#ffdc42','#63c97b','#45c7e7','#6b79e8','#bb75df'];
function rainbow(ctx,x,y,s){
  ctx.lineWidth=s*.095;
  rainbowColors.forEach((color,i)=>{
    ctx.strokeStyle=color;
    ctx.beginPath();
    ctx.arc(x,y,s*(.64-i*.073),Math.PI,2*Math.PI);
    ctx.stroke();
  });
}
function portal(ctx,x,y,s,phase=0){
  ctx.save();
  ctx.translate(x,y-s*.55);
  ellipse(ctx,0,0,s*.49,s*.62,'#524293');
  ellipse(ctx,0,0,s*.36,s*.50,'#9d88f6');
  ellipse(ctx,0,0,s*.25,s*.36,'#e6d8ff');
  for(let i=0;i<6;i++){
    const a=phase+i*Math.PI/3;
    ellipse(ctx,Math.cos(a)*s*.46,Math.sin(a)*s*.59,s*.075,s*.075,'#ffec9c');
  }
  ctx.restore();
}

function paintMounted(ctx,id,x,y,s){
  switch(id){
    case 'hammer': hammer(ctx,x,y,s,-.62); break;
    case 'ball': ball(ctx,x,y-s*.32,s*.42,'#f64d37'); break;
    case 'spring':
      spring(ctx,x,y,s);
      ball(ctx,x,y-s*.85,s*.29,'#ffd331');
      break;
    case 'seesaw':
      seesaw(ctx,x,y,s,-.22);
      ball(ctx,x+s*.7,y-s*.95,s*.20,'#ff9a36');
      break;
    case 'car': car(ctx,x,y,s); break;
    case 'cannon': cannon(ctx,x,y,s,-.55); break;
    case 'boulder': stone(ctx,x,y-s*.48,s*.48,.2); break;
    case 'rocket': rocket(ctx,x,y-s*.55,s*.75,-.65); break;
    case 'rainbow': rainbow(ctx,x,y,s); break;
    case 'portal': portal(ctx,x,y,s); break;
  }
}

export function mechanismCanReach(track,index,id){
  const a=track.blocks[index], b=track.blocks[index+1];
  return b && Math.hypot(a.x-b.x,a.z-b.z)<=track.size*gearInfo(id).reach;
}
export function paintMechanisms(ctx,track,effect,fallen){
  if(!track.flat) return;
  const size=track.size;
  track.blocks.forEach((block,i)=>{
    const id=block.gear;
    if(!id) return;
    const anchor=track.project(block.x,block.z);
    const x=anchor.x+size*.39, y=anchor.y-size*.09;
    const s=size*.57;
    ctx.save();
    ctx.globalAlpha=i < fallen ? .62 : 1;
    ellipse(ctx,x,y,s*.52,s*.23,'#87522744');
    ellipse(ctx,x,y-2,s*.46,s*.22,'#f5a12a');
    paintMounted(ctx,id,x,y,s);
    ctx.restore();
  });
  if(!effect) return;
  const a=track.blocks[effect.index], b=track.blocks[effect.index+1];
  const u=Math.min(1,effect.time/effect.duration);
  const start=track.project(a.x,a.z);
  const end=b?track.project(b.x,b.z):track.project(a.x+a.dx*size,a.z+a.dz*size);
  const reaches=effect.reaches;
  const t=reaches?u:u*.7*Math.min(1,size*gearInfo(effect.id).reach/Math.max(size,Math.hypot(a.x-(b?.x ?? a.x),a.z-(b?.z ?? a.z))));
  const x=start.x+(end.x-start.x)*t, y=start.y+(end.y-start.y)*t;
  const r=size*.23;
  const heading=Math.atan2(end.y-start.y,end.x-start.x);
  const arc=Math.sin(Math.PI*u)*size;
  switch(effect.id){
    case 'hammer': {
      const angle=Math.atan2(end.x-start.x,start.y-end.y);
      hammer(ctx,start.x,start.y,size*.85+(size*.6)*u,angle-1.4+u*2.3);
      break;
    }
    case 'seesaw':
      seesaw(ctx,start.x,start.y,size*.75,-.65+Math.min(1,u*4)*1.3);
      ellipse(ctx,x,y,r*1.25,r*.38,'#87522755');
      ball(ctx,x,y-r-arc*1.65,r,'#ff9a36');
      break;
    case 'car':
      line(ctx,start.x,start.y,x,y,'#ddad703d',size*.12);
      car(ctx,x,y,size*.72,end.x<start.x?-1:1);
      break;
    case 'cannon':
      cannon(ctx,start.x,start.y,size*.76,heading-.55);
      ellipse(ctx,x,y,r*1.25,r*.38,'#87522755');
      ball(ctx,x,y-r-arc*2.35,r*1.05,'#4cce80');
      break;
    case 'boulder':
      ellipse(ctx,x,y,size*.50,size*.16,'#87522755');
      stone(ctx,x,y-size*.44,size*.44,u*9);
      break;
    case 'rocket':
      for(let i=0;i<5;i++){
        const q=Math.max(0,t-(i+1)*.035);
        ellipse(ctx,start.x+(end.x-start.x)*q,start.y+(end.y-start.y)*q-size*.25-arc*.38,
          size*(.09+i*.024),size*(.09+i*.024),'#fff4c9aa');
      }
      rocket(ctx,x,y-size*.25-arc*.38,size*.62,heading,.5+.4*Math.sin(u*36));
      break;
    case 'rainbow': {
      for(let i=0;i<rainbowColors.length;i++){
        const offset=(i-3)*size*.065;
        line(ctx,start.x,start.y-size*.35+offset,x,y-size*.35+offset,rainbowColors[i],size*.075);
      }
      rainbow(ctx,start.x,start.y,size*.65);
      ellipse(ctx,x,y-size*.35,size*.2,size*.2,'#fff8c6');
      break;
    }
    case 'portal': {
      const phase=u*Math.PI*3;
      portal(ctx,start.x,start.y,size*.95,phase);
      if(u>.25){
        const q=Math.min(1,(u-.25)*3);
        portal(ctx,end.x,end.y,size*(.3+q*.65),-phase);
        if(u>.62){
          const pulse=(u-.62)/.38;
          ellipse(ctx,end.x,end.y-size*.55,size*.4*pulse,size*.4*pulse,'#ffe799cc');
        }
      }
      break;
    }
    default: {
      const jump=effect.id==='spring' ? arc*1.25 : 0;
      ellipse(ctx,x,y,r*1.25,r*.38,'#87522755');
      ball(ctx,x,y-r-jump,r,effect.id==='ball'?'#ff503b':'#ffcb24');
    }
  }
}
