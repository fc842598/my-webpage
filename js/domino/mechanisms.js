import { gearInfo } from './shop.js?v=3';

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
    if(id==='hammer') hammer(ctx,x,y,s,-.62);
    if(id==='ball') ball(ctx,x,y-s*.32,s*.42,'#f64d37');
    if(id==='spring') {
      spring(ctx,x,y,s);
      ball(ctx,x,y-s*.85,s*.29,'#ffd331');
    }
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
  if(effect.id==='hammer') {
    const angle=Math.atan2(end.x-start.x,start.y-end.y);
    hammer(ctx,start.x,start.y,size*.85+(size*.6)*u,angle-1.4+u*2.3);
  } else {
    const jump=effect.id==='spring' ? Math.sin(Math.PI*u)*size*1.25 : 0;
    ellipse(ctx,x,y,r*1.25,r*.38,'#87522755');
    ball(ctx,x,y-r-jump,r,effect.id==='ball'?'#ff503b':'#ffcb24');
  }
}
