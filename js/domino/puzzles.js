import {blank,index,coords,addPath,curvedWorld,plan,lineCells,direction,blocked} from './world-model.js?v=3';
import {gearInfo} from './shop.js?v=5';

export const chapters=['新手乐园','隐形缺口','方向大师','高山峡谷','机关工厂','多路分叉','精打细算','危险迷宫','精准时刻','超级大师'];
export const gifts=['hammer','blast','magnet','lift','drawbridge','key','delay','train','rainbow','portal'];
export const terrainNames={stairs:'楼梯',bridge:'桥梁',ramp:'斜坡'};
const normal=(dir=2,color=1)=>({type:'normal',dir,color,gear:null});
const row=(x,z,n,dx=1,dz=0)=>Array.from({length:n},(_,i)=>[x+i*dx,z+i*dz]);
const at=([x,z])=>index(x,z);
const arc=n=>Math.floor((n-1)/10);
function setup(w,task){
  Object.assign(w,{task,answers:new Map(),kit:{},tools:['tile'],par:0,extra:0});
  return w;
}
function hide(w,id,visible=false){
  const t=w.tiles.get(id);
  if(!t)return;
  w.answers.set(id,{...t});
  if(visible)w.hints.set(id,t);
  w.tiles.delete(id);
  w.par++;
}
function seal(w){
  w.fixed=new Set(w.tiles.keys());
  w.budget=w.par+w.extra;
  return w;
}
function pad(w,id,kind,props={}){
  w.sites.set(id,{kind,...props});
}
function socket(w,id,gear,target){
  pad(w,id,'gear',{accept:[gear],target});
  w.kit[gear]=(w.kit[gear]||0)+1;
}
function turns(n,k,i){
  const w=setup(curvedWorld(n),['点金圈补齐','找到缺口，补齐路线','点蓝圈转向，让箭头顺着路线'][k]);
  for(const [id,t] of w.hints){
    if(k===2){
      w.tiles.set(id,{...t,dir:(t.dir+2+((i+id)%5))%8});
      pad(w,id,'turn',{dir:t.dir});
      w.bends.delete(id);
    }else{w.answers.set(id,t);w.par++;}
  }
  if(k)w.hints.clear();
  if(k===1)w.extra=2;
  return w;
}
function highlands(i){
  const w=setup(blank(),'选地形，修好蓝圈下的路');
  w.tools=['land'];
  const path=[...row(14,20,7+i%4),...row(20+i%4,21,4,0,1),...row(19+i%4,24,6+i%3,-1)];
  const ids=addPath(w,path);
  w.starts=[ids[0]];w.goals=[ids.at(-1)];
  const gates=new Map([[2+i%2,'stairs'],[5+i%3,'bridge']]);
  if(i>1)gates.set(9+i%3,'ramp');
  if(i>=5)gates.set(13+i%3,i%2?'bridge':'stairs');
  let level=0;
  ids.forEach((id,j)=>{
    const shape=gates.get(j);
    if(shape){
      if(shape!=='bridge')level++;
      pad(w,id,'land',{shape,level});
      if(shape==='bridge')w.zones.set(id,'river');
    }else if(level)w.land.set(id,{level,shape:'block',dir:w.tiles.get(id).dir});
  });
  return w;
}
const gearSet=['blast','magnet','lift','drawbridge','key','train','spring','ball','rocket','cannon'];
function factory(i,trial=null){
  const w=setup(blank(),'给蓝圈装机关，跨过断路');
  w.tools=['gear'];
  const list=trial?[trial]:[gearSet[i],...(i>=3?[gearSet[(i+4)%10]]:[]),...(i>=7?[gearSet[(i+7)%10]]:[])];
  let x=8,z=22,h=0;
  const start=index(x,z);
  addPath(w,row(x,z,3));x+=2;
  for(const [j,gear] of list.entries()){
    const id=index(x,z),dx=j%2?0:1,dz=j%2?-1:0;
    const span=({blast:2,hammer:2,ball:4,delay:1,train:9,rocket:10,magnet:5,lift:3,drawbridge:5,key:3})[gear]||6;
    w.tiles.get(id).dir=dx?2:0;
    for(let step=1;step<span;step++){
      const p=index(x+step*dx,z+step*dz);
      w.zones.set(p,gear==='train'?'rail':gear==='key'?'gate':gear==='drawbridge'?'river':gear==='lift'?'wall':gear==='rocket'?'lava':'pit');
    }
    x+=span*dx;z+=span*dz;
    if(gear==='lift')h+=4;
    const section=addPath(w,row(x,z,4,dx,dz),'normal',j+3);
    if(h)for(const p of section)w.land.set(p,{level:h,shape:'block',dir:2});
    if(gear==='magnet')w.tiles.get(section[0]).type='metal';
    if(trial)w.tiles.get(id).gear=gear;
    else socket(w,id,gear,section[0]);
    x+=dx*3;z+=dz*3;
  }
  w.starts=[start];w.goals=[index(x,z)];
  if(!trial){
    for(const id of ['hammer','spring','magnet'])if(!w.kit[id]){w.kit[id]=1;break;}
  }else w.name=gearInfo(trial).name;
  return w;
}
export const trialWorld=id=>factory(0,id);
function fork(i,kind){
  const clock=kind==='sync',master=kind==='master',engine=kind==='engineer';
  const w=setup(blank(),clock?'给短路加延时，两旗同时亮':engine?'用有限材料，点亮三座城堡':master?'修桥、装机关，点亮全部旗帜':'放分叉牌，点亮每面旗');
  const x=22,z=23,fork=index(x,z);
  const stem=addPath(w,row(x-6,z,7));
  w.starts=[stem[0]];
  const armLength=clock?5+i%4:engine?10:6+i%4;
  const arms=[[0,-1],[0,1]];
  if(engine||master||(!clock&&i>=4))arms.push([1,0]);
  const short=i%2, beats=i>=5?2:1;
  for(const [j,[dx,dz]] of arms.entries()){
    const len=armLength+(clock&&j!==short?beats*4:0)+(master?(j+i)%3:0);
    const route=addPath(w,row(x+dx,z+dz,len,dx,dz),'normal',j*2+2);
    w.goals.push(route.at(-1));
    if(clock){
      for(let q=0;q<beats;q++)pad(w,route[1+2*q],'clock');
      if(i>=3)hide(w,route[len-2]);
    }else if(engine||master){
      const gear=engine?['spring','spring','train'][j]:['magnet','lift','key','drawbridge','train','blast','spring'][(i+j)%7];
      const span=gear==='blast'?2:gear==='train'?len-3:3+(i+j)%2;
      const source=route[1],target=route[1+span];
      for(let q=2;q<=span;q++){
        w.tiles.delete(route[q]);w.zones.set(route[q],gear==='train'?'rail':gear==='key'?'gate':gear==='lift'?'wall':'river');
      }
      if(gear==='magnet')w.tiles.get(target).type='metal';
      if(gear==='lift')for(const id of route.slice(1+span))w.land.set(id,{level:4,shape:'block',dir:2});
      socket(w,source,gear,target);
      if(engine||i>=3)hide(w,route[0]);
      if((engine&&j!==2)||(!engine&&i>=6))hide(w,route.at(-2));
      if(master&&i>=5)w.zones.set(index(x+dx*3+dz,z+dz*3+dx),'lava');
    }else{
      hide(w,route[1+(i+j)%(len-2)]);
      if(i>5)hide(w,route[len-2]);
    }
  }
  if(clock){
    w.tiles.get(fork).type='split';w.sync=95;
    w.kit.delay=beats;w.shortArm=short;w.tools=i>=3?['gear','tile']:['gear'];
  }else{
    w.tiles.get(fork).type='split';hide(w,fork);
    w.splits=engine?2:1;
    if(master||engine){
      w.tools=['tile','gear','land'];
      const id=stem[2];w.zones.set(id,'river');
      pad(w,id,'land',{shape:'bridge',level:1});
      if(master&&i>=4){
        pad(w,stem[4],'turn',{dir:2});w.tiles.get(stem[4]).dir=6;
      }
    }
    if(engine){
      hide(w,stem[3]);hide(w,stem[4]);
      for(const dz of [-1,1]){
        for(let q=6;q<=8;q++)hide(w,index(x,z+dz*q));
        for(let q=3;q<=4;q++)for(let dx=-3;dx<=3;dx++)w.zones.set(index(x+dx,z+dz*q),'river');
      }
      for(let q=-2;q<=2;q++)w.zones.set(index(x-4,z+q),'river');
      w.name='超级工程师';w.castles=true;w.normalLimit=30;w.extra=32-w.par;
      for(const [ix,iz] of [[18,19],[26,17],[26,29],[16,28]]){
        for(let q=-1;q<=1;q++)w.land.set(index(ix+q,iz),{shape:'block',level:q?2:4,dir:2});
      }
    }
  }
  return w;
}
function maze(i,hazards){
  const w=setup(blank(),hazards?'绕开熔岩和石墙，连到黄旗':'自己画路线，尽量少用牌');
  const x=13,z=20,span=9+i;
  const start=addPath(w,row(x-2,z,3));
  const end=addPath(w,row(x+span,z,3));
  w.starts=[start[0]];w.goals=[end.at(-1)];
  const way=[[x,z]],sign=i%2?1:-1;
  if(hazards){
    const count=2+Math.floor(i/4);
    for(let j=0;j<count;j++){
      const px=x+Math.round(span*(j+1)/(count+1)),offset=sign*(j%2?-1:1)*(2+i%2);
      for(let dz=-4;dz<=4;dz++)if(dz!==offset)w.zones.set(index(px,z+dz),j%2?'wall':'lava');
      way.push([px,z+offset]);
      if(j===0)w.zones.set(index(px,z+offset),'ice');
      if(j===1)w.zones.set(index(px,z+offset),'raft');
    }
  }else{
    const mx=x+Math.floor(span/2);
    const d=1+Math.floor(i/3);
    for(let dz=1-d;dz<d;dz++)w.zones.set(index(mx,z+dz),'wall');
    way.push([mx,z+sign*d]);
  }
  way.push([x+span,z]);
  const path=[];
  for(let j=1;j<way.length;j++){
    const a=way[j-1],b=way[j];
    const dx=b[0]-a[0],dz=b[1]-a[1];
    const p=[a[0]+1,a[1]+Math.sign(dz)],q=[b[0]-1,b[1]-Math.sign(dz)];
    path.push(at(a),...lineCells(at(p),at(q)));
  }
  path.push(at(way.at(-1)));
  const unique=[...new Set(path)];
  for(let j=1;j<unique.length-1;j++)w.answers.set(unique[j],normal(direction(unique[j],unique[j+1]),j%8));
  w.par=w.answers.size;w.extra=3-Math.floor(i/4);
  return w;
}
export function challengeWorld(n){
  const k=arc(n),i=(n-1)%10;
  const w=k<3?turns(n,k,i):k===3?highlands(i):k===4?factory(i):k===5?fork(i,'branch'):k<8?maze(i,k===7):fork(i,k===8?'sync':'master');
  w.name='第 '+n+' 关';w.chapter=k;w.theme=['garden','ocean','space','snow','volcano'][k%5];
  return seal(w);
}
export function engineerWorld(){return seal(fork(1,'engineer'));}
export function familyWorld(source,ids){
  const w=setup({...source,tiles:new Map(source.tiles),land:new Map(source.land),sites:new Map(),hints:new Map()},'找出被藏起来的牌');
  w.name='亲子挑战';
  for(const id of ids)if(!w.starts.includes(id)&&!w.goals.includes(id))hide(w,id);
  return seal(w);
}

export function stock(w,gear){
  let left=w.kit[gear]||0;
  for(const [id] of w.sites)if(w.tiles.get(id)?.gear===gear)left--;
  return left;
}
export function used(w,type){
  let count=0;
  for(const [id,t] of w.tiles)if(!w.fixed.has(id)&&(!type||t.type===type))count++;
  return count;
}
export function puzzleEdit(w,id,tool,choice,single,previous=-1){
  if(id<0)return false;
  const tile=w.tiles.get(id),site=w.sites.get(id);
  if(site&&single&&site.kind==='turn'&&tool==='tile'){
    tile.dir=(tile.dir+1)%8;return true;
  }
  if(tool==='erase'){
    if(site?.kind==='land')return w.land.delete(id);
    if(tile?.gear&&['gear','clock'].includes(site?.kind)){tile.gear=null;return true;}
    return !w.fixed.has(id)&&w.tiles.delete(id);
  }
  if(tool==='land'&&site?.kind==='land'){
    w.land.set(id,{level:site.level,shape:choice,dir:tile.dir});return true;
  }
  if(tool==='gear'&&single&&['gear','clock'].includes(site?.kind)){
    if(tile.gear===choice){tile.gear=null;return true;}
    if(stock(w,choice)<=0)return false;
    tile.gear=choice;return true;
  }
  if(tool!=='tile'||w.fixed.has(id)||blocked(w,id)||['pit','rail','gate'].includes(w.zones.get(id)))return false;
  if(!tile&&used(w)>=w.budget)return false;
  if(tile&&!single)return false;
  const answer=w.answers.get(id);
  const free=w.chapter===6||w.chapter===7;
  if(!free&&!answer&&w.chapter!==1&&!w.castles)return false;
  if(!free&&answer){
    const type=w.splits?choice:answer.type;
    if(type==='split'&&tile?.type!=='split'&&used(w,'split')>=w.splits)return false;
    if(type==='normal'&&w.normalLimit&&used(w,'normal')>=w.normalLimit)return false;
    w.tiles.set(id,{...answer,type});
  }else{
    if(w.castles&&choice==='split'&&used(w,'split')>=w.splits&&tile?.type!=='split')return false;
    if(w.castles&&choice==='normal'&&used(w,'normal')>=w.normalLimit&&tile?.type!=='normal')return false;
    const prior=w.tiles.get(previous);
    if(prior&&!w.fixed.has(previous))prior.dir=direction(previous,id);
    const dir=tile?(tile.dir+1)%8:previous>=0?direction(previous,id):direction(id,w.goals[0]);
    w.tiles.set(id,{...normal(dir,w.tiles.size%8),type:w.castles?choice:'normal'});
  }
  return true;
}
export function evaluate(w,p){
  const times=w.goals.map(id=>p.times.get(id)??Infinity);
  let problem=null;
  for(const [id,s] of w.sites){
    const t=w.tiles.get(id);
    if(s.kind==='gear'&&!s.accept.includes(t.gear))problem={id,text:'这里需要'+gearInfo(s.accept[0]).name};
    if(s.kind==='land'&&w.land.get(id)?.shape!==s.shape)problem={id,text:'这里需要'+terrainNames[s.shape]};
    if(s.kind==='turn'&&s.dir!==t.dir)problem={id,text:'蓝圈里的方向还没对准'};
    if(problem)break;
  }
  const spread=Math.max(...times)-Math.min(...times);
  if(!problem&&w.sync&&Number.isFinite(spread)&&spread>w.sync)problem={id:w.goals[times.indexOf(Math.min(...times))],text:'这一路快了 '+(spread/1000).toFixed(2)+' 秒，加延时牌'};
  const win=!!times.length&&times.every(Number.isFinite)&&!problem;
  if(!win&&!problem){
    for(const [id,t] of w.answers||[]){
      const tile=w.tiles.get(id);
      if(!tile||t.type==='split'&&tile.type!=='split'){
        problem={id,text:t.type==='split'?'在这里放分叉牌':'检查这里有没有接上'};break;
      }
    }
    if(!problem)problem={id:p.ordered.at(-1)?.[0],text:'从最后倒下的牌检查方向和距离'};
  }
  if(!win&&w.chapter>=6&&w.chapter<=7){
    const end=p.ordered.at(-1)?.[0];
    if(end!=null)problem={id:end,text:'在红圈处接着摆，点自己的牌能转向'};
  }
  const efficient=used(w)<=w.par&&p.times.size===w.tiles.size;
  return {win,problem,stars:win?1+Number(efficient)+Number(!w.helped&&!w.failed):0};
}
export function hint(w){
  const p=plan(w,w.starts);
  const {problem}=evaluate(w,p);
  if(problem&&(w.chapter===6||w.chapter===7)){
    const next=[...w.answers.keys()].find(id=>!w.tiles.has(id));
    if(next!=null)return {id:next,text:'可以试着经过这里'};
  }
  if(!problem)return {text:'已接通，推一下吧'};
  const site=w.sites.get(problem.id);
  if(site?.kind==='turn')return {...problem,text:'再点 '+((site.dir-w.tiles.get(problem.id).dir+8)%8)+' 次'};
  return problem;
}
