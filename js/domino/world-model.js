import { mechanisms, gearInfo } from './shop.js?v=5';

export const WIDTH=48;
export const LIMIT=2000;
export const HEIGHT=10;
export const CELLS=WIDTH*WIDTH;
export const DIRS=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
export const TYPES=[
  {id:'normal',name:'普通',height:1.38,width:.69,depth:.23,delay:115,color:null},
  {id:'mini',name:'迷你',height:1.05,width:.49,depth:.16,delay:83,color:0xffbb3e},
  {id:'giant',name:'巨型',height:2.0,width:.91,depth:.30,delay:163,color:0xf2803d},
  {id:'ice',name:'冰块',height:1.38,width:.69,depth:.23,delay:76,color:0x5adffa},
  {id:'glow',name:'发光',height:1.38,width:.69,depth:.23,delay:93,color:0xfbd85a},
  {id:'split',name:'分叉',height:1.48,width:.82,depth:.25,delay:120,color:0xb376f1},
  {id:'metal',name:'金属',height:1.38,width:.72,depth:.24,delay:115,color:0x849bbc}
];
export const THEMES=[
  {id:'garden',name:'森林草地',sky:0x9cddf9,ground:0x83be69,grid:0xb7da88,slab:0x946244,top:0xa9db7e,accent:0x2a8c55},
  {id:'ocean',name:'海底世界',sky:0x5dcad9,ground:0x72d2cf,grid:0xb1eeee,slab:0x4c9ba8,top:0x86e6d5,accent:0xe57c7a},
  {id:'space',name:'星际太空',sky:0x222b57,ground:0x575d83,grid:0x737ca1,slab:0x343a66,top:0x969bc7,accent:0xb3a8ff},
  {id:'snow',name:'冰雪王国',sky:0xbce6fb,ground:0xccedf5,grid:0xeefbff,slab:0x7ab9d5,top:0xe5fbff,accent:0x4aa9d5},
  {id:'volcano',name:'火山岛',sky:0xf0b68e,ground:0xaa715c,grid:0xc98c66,slab:0x77514b,top:0xe3a069,accent:0xf85536}
];
export const index=(x,z)=>x>=0&&x<WIDTH&&z>=0&&z<WIDTH ? z*WIDTH+x : -1;
export const coords=id=>({x:id%WIDTH,z:Math.floor(id/WIDTH)});
export function direction(a,b) {
  const from=coords(a),to=coords(b);
  return (Math.round(Math.atan2(to.x-from.x,from.z-to.z)/(Math.PI/4))+8)%8;
}
export function elevation(world,id){
  const t=world.land.get(id);
  return t ? t.level*.58 : 0;
}
export function blank(name='我的多米诺世界'){
  return {name,theme:'garden',tiles:new Map(),land:new Map(),starts:[],goals:[],fixed:new Set(),hints:new Map(),zones:new Map(),sites:new Map()};
}
export function addPath(world,points,type='normal',color=0){
  const ids=points.map(([x,z])=>index(x,z)).filter(id=>id>=0);
  ids.forEach((id,i)=>{
    const next=ids[i+1],previous=ids[i-1];
    world.tiles.set(id,{dir:next!==undefined?direction(id,next):previous!==undefined?direction(previous,id):0,type,color:(color+i)%8,gear:null});
  });
  return ids;
}
export function lineCells(from,to){
  let {x,z}=coords(from);
  const end=coords(to), dx=Math.abs(end.x-x),dz=Math.abs(end.z-z);
  const sx=x<end.x?1:-1,sz=z<end.z?1:-1;
  let e=dx-dz;
  const result=[];
  while(true){
    result.push(index(x,z));
    if(x===end.x&&z===end.z) break;
    const twice=2*e;
    if(twice>-dz){e-=dz;x+=sx;}
    if(twice<dx){e+=dx;z+=sz;}
  }
  return result;
}
export function forwardCell(id,tile){
  const {x,z}=coords(id),[dx,dz]=DIRS[tile.dir];
  return index(x+dx,z+dz);
}

// Ease the corners of hand-drawn paths without changing the saved route.
export function tilePoses(world){
  if(world.bends)return world.bends;
  const poses=new Map(),incoming=new Map();
  for(const [id,t] of world.tiles){
    if(t.gear||t.type==='split')continue;
    const next=forwardCell(id,t);
    if(world.tiles.has(next))incoming.set(next,incoming.has(next)?null:id);
  }
  for(const [id,prev] of incoming){
    const tile=world.tiles.get(id);
    if(prev==null||tile.gear||tile.type==='split'||world.land.has(id))continue;
    const next=forwardCell(id,tile);
    if(!world.tiles.has(next)||prev===next)continue;
    const a=coords(prev),b=coords(id),c=coords(next);
    const dx=a.x+c.x-2*b.x,dz=a.z+c.z-2*b.z;
    if(!(dx||dz)||Math.abs(dx)>1||Math.abs(dz)>1)continue;
    poses.set(id,{x:b.x+dx*.24,z:b.z+dz*.24,yaw:Math.atan2(a.x-c.x,a.z-c.z)});
  }
  return poses;
}
function horizontal(x1,x2,z){
  return Array.from({length:Math.abs(x2-x1)+1},(_,i)=>[x1+Math.sign(x2-x1)*i,z]);
}
function vertical(x,z1,z2){
  return Array.from({length:Math.abs(z2-z1)+1},(_,i)=>[x,z1+Math.sign(z2-z1)*i]);
}
function join(...parts){
  return parts.flatMap((part,i)=>i?part.slice(1):part);
}
export function starterWorld(){
  const w=blank('彩虹山谷');
  const main=addPath(w,join(horizontal(9,18,24),vertical(18,24,20),horizontal(18,25,20),vertical(25,20,15),horizontal(25,17,15),vertical(17,15,10)));
  const branchPoint=index(18,20);
  w.tiles.get(branchPoint).type='split';
  w.tiles.get(branchPoint).dir=0;
  const left=addPath(w,join(horizontal(17,11,20),vertical(11,20,14),horizontal(11,7,14)),'glow',3);
  for(const [id,t] of w.tiles){
    const {x,z}=coords(id);
    if(x>=22&&z<=20){w.land.set(id,{level:x===22?1:x===23?2:3,shape:x===22||x===23?'ramp':'block',dir:t.dir});}
    if(z<15&&x===17){w.land.set(id,{level:z===14?1:2,shape:z===14?'stairs':'bridge',dir:0});}
  }
  // Put platforms beneath the elevated turns as well.
  for(let z=15;z<=20;z++) for(let x=24;x<=26;x++) w.land.set(index(x,z),{level:3,shape:'block',dir:0});
  // Ease the transition from the raised loop back down.
  for(let x=20;x<=23;x++)w.land.set(index(x,15),{level:x-20,shape:'ramp',dir:6});
  w.land.delete(index(20,15));
  w.starts=[main[0]];
  w.goals=[main.at(-1),left.at(-1)];
  return w;
}
export function templateWorld(kind){
  const names={wave:'彩虹波浪',spiral:'旋转螺旋',big:'千牌大阵',mega:'两千牌大阵'};
  const w=blank(names[kind]||'彩虹波浪');
  const points=[];
  if(kind==='spiral'){
    let left=10,right=24,top=10,bottom=24;
    while(left<=right&&top<=bottom){
      for(let x=left;x<=right;x++)points.push([x,top]);
      top++;
      for(let z=top;z<=bottom;z++)points.push([right,z]);
      right--;
      if(top<=bottom){for(let x=right;x>=left;x--)points.push([x,bottom]);bottom--;}
      if(left<=right){for(let z=bottom;z>=top;z--)points.push([left,z]);left++;}
    }
  }else{
    const mega=kind==='mega',big=kind==='big'||mega,left=big?1:7,right=mega?46:big?34:28,start=mega?1:big?3:10,rows=mega?44:big?30:8,spacing=big?1:2;
    for(let row=0;row<rows;row++){
      const z=start+row*spacing,x0=row%2?right:left,x1=row%2?left:right;
      if(row&&spacing>1)points.push([x0,z-1]);
      points.push(...horizontal(x0,x1,z));
    }
  }
  const ids=addPath(w,points.slice(0,kind==='big'?1000:LIMIT));
  w.starts=[ids[0]];w.goals=[ids.at(-1)];
  return w;
}
function randomSeed(seed){
  let n=seed>>>0;
  return ()=>{n=(1664525*n+1013904223)>>>0;return n/4294967296;};
}
export function curvedWorld(number){
  const level=Math.max(1,Math.min(100,Math.floor(number)));
  const w=blank('第 '+level+' 关');
  w.theme=THEMES[Math.floor((level-1)/20)].id;
  const rnd=randomSeed(level*907+19);
  const rows=Math.min(7,2+Math.floor((level-1)/16));
  const width=Math.min(17,7+Math.floor((level-1)/8));
  const x0=Math.floor((WIDTH-width)/2),z0=Math.floor((WIDTH-1-(rows-1)*4)/2);
  const mirror=level%2===0, rotation=Math.floor((level-1)/5)%4;
  function transform(x,z){
    if(mirror)x=WIDTH-1-x;
    for(let i=0;i<rotation;i++)[x,z]=[WIDTH-1-z,x];
    return {x,z};
  }
  const points=[];
  w.bends=new Map();
  for(let row=0;row<rows;row++){
    const z=z0+row*4,sign=row%2?-1:1;
    const start=row%2?x0+width-1:x0,end=row%2?x0:x0+width-1;
    const cx=end-2*sign;
    for(const [x] of horizontal(row?start+3*sign:start,row===rows-1?end:cx,z)){
      const p=transform(x,z);
      points.push([p.x,p.z]);
    }
    if(row===rows-1)break;
    // Six equal chords around a radius-two semicircle. Keep integer cell IDs
    // for editing and use the real centre and tangent even while a tile is missing.
    for(let step=1;step<=6;step++){
      const a=step*Math.PI/6;
      const p=transform(cx+sign*2*Math.sin(a),z+2-2*Math.cos(a));
      const x=Math.round(p.x),y=Math.round(p.z);
      points.push([x,y]);
      const ahead=transform(cx+sign*(2*Math.sin(a)+Math.cos(a)),z+2-2*Math.cos(a)+Math.sin(a));
      w.bends.set(index(x,y),{...p,yaw:Math.atan2(p.x-ahead.x,p.z-ahead.z)});
    }
  }
  const ids=addPath(w,points);
  w.starts=[ids[0]];
  w.goals=[ids.at(-1)];
  const count=Math.min(Math.floor(ids.length/3),2+Math.floor((level-1)/5));
  const options=ids.map((id,i)=>i).filter(i=>i>0&&i<ids.length-1);
  const chosen=[];
  while(chosen.length<count&&options.length){
    const at=Math.floor(rnd()*options.length), i=options.splice(at,1)[0];
    if(chosen.every(n=>Math.abs(n-i)>1)||options.length<count-chosen.length)chosen.push(i);
  }
  if(level>=21){
    ids.forEach((id,i)=>{
      const span=4+Math.floor(level/20);
      const phase=i%(span*2);
      const height=Math.min(3,phase,span*2-phase);
      if(height)w.land.set(id,{level:height,shape:phase===1||phase===span*2-1?'ramp':i%5===0?'bridge':'block',dir:w.tiles.get(id).dir});
    });
  }
  for(const i of chosen){
    const id=ids[i];
    w.hints.set(id,{...w.tiles.get(id)});
    w.tiles.delete(id);
  }
  w.fixed=new Set(w.tiles.keys());
  w.budget=chosen.length;
  return w;
}
export function raceWorld(){
  const w=blank('彩虹竞速场');
  const red=addPath(w,join(horizontal(7,24,12),vertical(24,12,15),horizontal(24,28,15)),'normal',0);
  const blue=addPath(w,join(horizontal(7,20,22),vertical(20,22,27),horizontal(20,11,27),
    vertical(11,27,30),horizontal(11,28,30)),'normal',4);
  for(const id of red)w.tiles.get(id).color=0;
  for(const id of blue)w.tiles.get(id).color=5;
  for(const i of [5,11,16]){
    const id=red[i];
    w.hints.set(id,{...w.tiles.get(id)});
    w.tiles.delete(id);
  }
  w.starts=[red[0],blue[0]];w.goals=[red.at(-1),blue.at(-1)];
  w.fixed=new Set([...blue,red[0],red.at(-1)]);
  w.budget=40;
  w.raceLeft=new Set(red);
  return w;
}
export function blocked(world,id){
  return ['wall','lava','river'].includes(world.zones.get(id))&&!world.land.has(id);
}
function tileNeighbors(world,id,tile){
  const site=world.sites.get(id);
  if(site?.kind==='land'&&world.land.get(id)?.shape!==site.shape)return [];
  if(site?.kind==='gear'&&!site.accept.includes(tile.gear))return [];
  if(site?.kind==='turn'&&tile.dir!==site.dir)return [];
  const {x,z}=coords(id),[dx,dz]=DIRS[tile.dir];
  const height=elevation(world,id);
  const profile=TYPES.find(t=>t.id===tile.type)||TYPES[0];
  const candidates=[];
  for(let dir=0;dir<8;dir++){
    const [sx,sz]=DIRS[dir],next=index(x+sx,z+sz),target=world.tiles.get(next);
    if(!target||blocked(world,next))continue;
    const delta=(dir-tile.dir+8)%8;
    const angle=Math.min(delta,8-delta);
    const up=elevation(world,next)-height;
    const ramp=world.land.get(id)?.shape==='ramp'||world.land.get(next)?.shape==='ramp';
    if(up>(profile.id==='giant'?1.2:ramp?1.17:.65)||up<-1.28)continue;
    if(profile.id==='split'||angle<=1){
      const delay=world.zones.get(id)==='ice'?65:profile.delay;
      candidates.push({id:next,angle,delay:delay+Math.abs(up)*30});
    }
  }
  if(tile.gear){
    const gear=gearInfo(tile.gear);
    if(gear){
      if(tile.gear==='delay'){
        candidates.sort((a,b)=>a.angle-b.angle);
        return candidates.slice(0,1).map(t=>({...t,delay:t.delay+(world.sync?460:2000),gear:tile.gear}));
      }
      const reachable=[];
      for(const [next] of world.tiles){
        if(next===id||blocked(world,next))continue;
        if(site?.target!=null&&site.target!==next)continue;
        if(tile.gear==='magnet'&&world.tiles.get(next).type!=='metal')continue;
        if(tile.gear==='lift'&&elevation(world,next)<=height)continue;
        const target=coords(next),sx=target.x-x,sz=target.z-z;
        const distance=Math.hypot(sx,sz,elevation(world,next)-height);
        if(distance>gear.reach*(tile.gear==='blast'?1:1.38))continue;
        const dot=(sx*dx+sz*dz)/(Math.hypot(sx,sz)*Math.hypot(dx,dz));
        if(dot<.25&&!['portal','blast'].includes(tile.gear))continue;
        reachable.push({id:next,distance,dot,delay:gear.duration,gear:tile.gear});
      }
      // Prefer the closest aligned destination, even if another tile is nearer to the side.
      reachable.sort((a,b)=>(a.dot>=.8?0:1)-(b.dot>=.8?0:1)||a.distance-b.distance||b.dot-a.dot);
      if(tile.gear==='blast')return reachable;
      if(reachable.length)return reachable.slice(0,tile.type==='split'?3:1);
      if(site?.kind==='gear'||['magnet','lift'].includes(tile.gear))return [];
    }
  }
  candidates.sort((a,b)=>a.angle-b.angle);
  return candidates.slice(0,profile.id==='split'?8:profile.id==='giant'?2:1);
}
export function plan(world,starts){
  const times=new Map(),links=[],queue=[];
  for(const id of starts)if(world.tiles.has(id)){times.set(id,0);queue.push({id,time:0});}
  while(queue.length){
    queue.sort((a,b)=>b.time-a.time);
    const event=queue.pop();
    if(times.get(event.id)!==event.time)continue;
    for(const next of tileNeighbors(world,event.id,world.tiles.get(event.id))){
      let time=event.time+next.delay;
      // Moving rafts dock every 1.2 seconds. A waiting tile fires at docking.
      if(world.zones.get(next.id)==='raft')time=Math.ceil(time/1200)*1200;
      if((times.get(next.id)??Infinity)<=time)continue;
      times.set(next.id,time);
      queue.push({id:next.id,time});
      if(next.gear) links.push({from:event.id,to:next.id,start:event.time,duration:time-event.time,gear:next.gear});
    }
  }
  const ordered=[...times].sort((a,b)=>a[1]-b[1]);
  return {times,ordered,links:links.filter(link=>times.get(link.to)===link.start+link.duration),duration:(ordered.at(-1)?.[1]??0)+480};
}
export function pack(world){
  return {v:2,name:world.name,theme:world.theme,
    tiles:[...world.tiles].map(([id,t])=>[id,t.dir,TYPES.findIndex(x=>x.id===t.type),t.color,mechanisms.findIndex(x=>x.id===t.gear)]),
    land:[...world.land].map(([id,t])=>[id,t.level,['block','ramp','stairs','bridge'].indexOf(t.shape),t.dir]),
    starts:world.starts,goals:world.goals};
}
const validId=n=>Number.isInteger(n)&&n>=0&&n<CELLS;
export function unpack(data){
  if(![1,2].includes(data?.v)||!Array.isArray(data.tiles)||!Array.isArray(data.land))throw Error('地图格式不正确');
  const convert=id=>data.v===1?(Number.isInteger(id)&&id>=0&&id<1296?index(id%36+6,Math.floor(id/36)+6):-1):id;
  const w=blank(typeof data.name==='string'?data.name.slice(0,40):'分享地图');
  if(THEMES.some(t=>t.id===data.theme))w.theme=data.theme;
  for(const item of data.tiles.slice(0,LIMIT)){
    if(!Array.isArray(item))continue;
    const [raw,dir,type,color,gear]=item,id=convert(raw);
    if(!validId(id)||!Number.isInteger(dir)||dir<0||dir>7)continue;
    w.tiles.set(id,{dir,type:TYPES[type]?.id||'normal',color:Number.isInteger(color)?Math.max(0,Math.min(7,color)):0,gear:mechanisms[gear]?.id||null});
  }
  for(const item of data.land.slice(0,CELLS)){
    if(!Array.isArray(item))continue;
    const [raw,l,s,d]=item,id=convert(raw);
    if(validId(id)&&Number.isInteger(l)&&l>0&&l<=HEIGHT)w.land.set(id,{level:l,shape:['block','ramp','stairs','bridge'][s]||'block',dir:Number.isInteger(d)?d&7:0});
  }
  w.starts=(Array.isArray(data.starts)?data.starts:[]).map(convert).filter(i=>w.tiles.has(i)).slice(0,8);
  w.goals=(Array.isArray(data.goals)?data.goals:[]).map(convert).filter(validId).slice(0,12);
  return w;
}
function bytesToUrl(bytes){
  let str='';
  for(let i=0;i<bytes.length;i++)str+=String.fromCharCode(bytes[i]);
  return btoa(str).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
function urlToBytes(str){
  return Uint8Array.from(atob(str.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
}
export async function shareCode(world){
  const bytes=new TextEncoder().encode(JSON.stringify(pack(world)));
  if(typeof CompressionStream!=='undefined'){
    const zip=new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
    return 'g'+bytesToUrl(new Uint8Array(await new Response(zip).arrayBuffer()));
  }
  return 'j'+bytesToUrl(bytes);
}
export async function readShare(code){
  if(code.length>100000)throw Error('分享链接太长');
  let bytes=urlToBytes(code.slice(1));
  if(code[0]==='g'){
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const reader=stream.getReader();
    const chunks=[];let length=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      length+=value.length;
      if(length>200000){await reader.cancel();throw Error('地图太大');}
      chunks.push(value);
    }
    bytes=new Uint8Array(length);
    let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  }else if(code[0]!=='j')throw Error('分享链接无效');
  return unpack(JSON.parse(new TextDecoder().decode(bytes)));
}
