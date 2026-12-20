import * as T from '../../vendor/three-r180/three.module.min.js';
import { WIDTH,HEIGHT,CELLS,LIMIT,TYPES,THEMES,coords,index,elevation,tilePoses } from './world-model.js?v=3';
import { mechanisms } from './shop.js?v=5';

const colors=[0xf85b55,0xffa43b,0xfadc47,0x62cb73,0x32cbd4,0x54a3ed,0x9271ec,0xf77dae];
const V=(x,y,z)=>new T.Vector3(x,y,z);
const box=new T.BoxGeometry(1,1,1);
const dot=new T.SphereGeometry(.5,8,6);
const disc=new T.CircleGeometry(.5,12);
const ring=new T.TorusGeometry(.38,.085,8,24);
const stem=new T.CylinderGeometry(.5,.5,1,10);
const cone=new T.ConeGeometry(.5,1,7);
const wedge=new T.BufferGeometry();
wedge.setAttribute('position',new T.Float32BufferAttribute([
  -.5,-.5,-.5,.5,-.5,-.5,.5,-.5,.5,-.5,-.5,.5,-.5,.5,-.5,.5,.5,-.5
],3));
wedge.setIndex([0,2,1,0,3,2,0,1,5,0,5,4,0,4,3,1,2,5,4,5,2,4,2,3]);
wedge.computeVertexNormals();
const material=new T.MeshStandardMaterial({roughness:.67,metalness:.02});
const pipMaterial=new T.MeshStandardMaterial({color:0xfff6d7,roughness:.7});
const markerMaterial=new T.MeshStandardMaterial({color:0xffffff,emissive:0x484848,roughness:.6});
const effectMaterial=new T.MeshStandardMaterial({roughness:.49,metalness:.06});
const shadowMaterial=new T.MeshBasicMaterial({color:0x273318,transparent:true,opacity:.16,depthWrite:false});
const tmp=new T.Object3D(),m=new T.Matrix4(),rotation=new T.Quaternion(),pitch=new T.Quaternion();
const local=new T.Vector3(),position=new T.Vector3(),body=new T.Vector3(),scale=new T.Vector3(),axisX=V(1,0,0),axisY=V(0,1,0);
const colorTemp=new T.Color();
function meshBatch(geometry,transforms,mat=material){
  const mesh=new T.InstancedMesh(geometry,mat,transforms.length);
  transforms.forEach((t,i)=>{
    tmp.position.set(t.x,t.y,t.z);
    tmp.rotation.set(t.rx||0,t.ry||0,t.rz||0);
    tmp.scale.set(t.sx??1,t.sy??1,t.sz??1);
    tmp.updateMatrix();
    mesh.setMatrixAt(i,tmp.matrix);
    if(t.color!==undefined)mesh.setColorAt(i,colorTemp.set(t.color));
  });
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  mesh.computeBoundingSphere();
  return mesh;
}
function disposeGroup(group){
  group.traverse(object=>{
    if(object.isInstancedMesh)object.dispose();
    else if(object.isSprite)object.material.dispose();
    else if(object.isMesh){object.geometry.dispose();if(object.material!==material)object.material.dispose();}
  });
  group.clear();
}
function shapeTransform(x,y,z,sx,sy,sz,color,ry=0){
  return {x,y,z,sx,sy,sz,color,ry};
}
function gearCanvas(gear){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.beginPath();ctx.arc(64,64,51,0,Math.PI*2);
  ctx.fillStyle='#fff3be';ctx.fill();
  ctx.strokeStyle='#c47c24';ctx.lineWidth=5;ctx.stroke();
  ctx.font='58px Arial, "Segoe UI Emoji", sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(gear.icon,64,67);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;return texture;
}
// Squared screen distance from a swipe to a projected upright domino.
function swipeDistance(a,b,p){
  const dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
  if(dx){
    const t=(p.x-a.x)/dx,y=a.y+t*dy;
    if(t>=0&&t<=1&&y>=p.top&&y<=p.bottom)return 0;
  }
  const toFace=q=>(q.x-p.x)**2+Math.max(p.top-q.y,0,q.y-p.bottom)**2;
  function toSwipe(y){
    const t=len?Math.max(0,Math.min(1,((p.x-a.x)*dx+(y-a.y)*dy)/len)):0;
    return (p.x-a.x-dx*t)**2+(y-a.y-dy*t)**2;
  }
  return Math.min(toFace(a),toFace(b),toSwipe(p.top),toSwipe(p.bottom));
}
export class WorldScene{
  constructor(container){
    this.container=container;
    this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(1.55,window.devicePixelRatio||1));
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.toneMapping=T.NoToneMapping;
    container.prepend(this.renderer.domElement);
    this.canvas=this.renderer.domElement;
    this.canvas.setAttribute('aria-label','3D多米诺地图');
    this.scene=new T.Scene();
    this.camera=new T.OrthographicCamera(-10,10,10,-10,.1,220);
    this.center=V((WIDTH-1)/2,0,(WIDTH-1)/2);
    this.angle=.63;this.incline=.76;this.zoom=24;this.aspect=1;
    this.scene.add(new T.HemisphereLight(0xf6faff,0x959271,1.55));
    const light=new T.DirectionalLight(0xffeddf,2.10);
    light.position.set(-16,30,8);this.scene.add(light);
    this.terrain=new T.Group();this.decor=new T.Group();this.markers=new T.Group();this.effects=new T.Group();
    this.scene.add(this.decor,this.terrain,this.markers,this.effects);
    this.floor=new T.Mesh(new T.BoxGeometry(WIDTH,.38,WIDTH),new T.MeshStandardMaterial({roughness:.94}));
    this.floor.position.set((WIDTH-1)/2,-.26,(WIDTH-1)/2);this.scene.add(this.floor);
    const base=new T.Mesh(new T.BoxGeometry(WIDTH+.5,1.2,WIDTH+.5),new T.MeshStandardMaterial({color:0xa5794e,roughness:.9}));
    base.position.set((WIDTH-1)/2,-1,(WIDTH-1)/2);this.scene.add(base);
    const lines=[];
    for(let i=0;i<=WIDTH;i++){
      lines.push(i-.5,.011,-.5,i-.5,.011,WIDTH-.5,-.5,.011,i-.5,WIDTH-.5,.011,i-.5);
    }
    const gridGeo=new T.BufferGeometry();
    gridGeo.setAttribute('position',new T.Float32BufferAttribute(lines,3));
    this.grid=new T.LineSegments(gridGeo,new T.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.42}));
    this.scene.add(this.grid);
    this.tiles=new T.InstancedMesh(box,material,LIMIT);
    this.tiles.count=0;this.tiles.frustumCulled=false;this.tiles.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.pips=new T.InstancedMesh(disc,pipMaterial,LIMIT*3);
    this.pips.count=0;this.pips.frustumCulled=false;this.pips.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.shadows=new T.InstancedMesh(disc,shadowMaterial,LIMIT);
    this.shadows.count=0;this.shadows.frustumCulled=false;
    this.scene.add(this.shadows,this.tiles,this.pips);
    this.glow=new T.InstancedMesh(dot,new T.MeshStandardMaterial({color:0xffd643,emissive:0xffb900,emissiveIntensity:1.5,roughness:.5}),LIMIT);
    this.ice=new T.InstancedMesh(box,new T.MeshPhysicalMaterial({color:0xc8f8ff,roughness:.12,metalness:.08,transparent:true,opacity:.72}),LIMIT);
    this.glow.count=this.ice.count=0;
    this.glow.frustumCulled=this.ice.frustumCulled=false;
    this.scene.add(this.glow,this.ice);
    this.gearSprites=new Map();
    this.gearTextures=new Map(mechanisms.map(g=>[g.id,gearCanvas(g)]));
    this.cursor=new T.Mesh(new T.BoxGeometry(.94,.045,.94),new T.MeshBasicMaterial({color:0xffe34c,transparent:true,opacity:.65,depthWrite:false}));
    this.cursor.visible=false;this.scene.add(this.cursor);
    this.focusRing=new T.Mesh(ring,new T.MeshBasicMaterial({color:0xff314d,depthTest:false,transparent:true}));
    this.focusRing.renderOrder=9;this.focusRing.rotation.x=-Math.PI/2;
    this.focusRing.scale.setScalar(1.42);this.focusRing.visible=false;this.scene.add(this.focusRing);
    this.raycaster=new T.Raycaster();
    this.plane=new T.Plane(V(0,1,0),0);
    this.particleBody=new T.InstancedMesh(dot,new T.MeshBasicMaterial(),LIMIT);
    this.particleBody.count=0;this.particleBody.frustumCulled=false;
    this.beams=new T.InstancedMesh(box,new T.MeshBasicMaterial({transparent:true,opacity:.8}),700);
    this.beams.count=0;this.beams.frustumCulled=false;
    this.effectParts=new T.InstancedMesh(box,effectMaterial,1200);
    this.effectWheels=new T.InstancedMesh(stem,effectMaterial,1000);
    this.effectNoses=new T.InstancedMesh(cone,effectMaterial,500);
    this.effectRings=new T.InstancedMesh(ring,new T.MeshBasicMaterial({transparent:true,opacity:.8}),500);
    for(const object of [this.effectParts,this.effectWheels,this.effectNoses,this.effectRings]){
      object.count=0;object.frustumCulled=false;object.instanceMatrix.setUsage(T.DynamicDrawUsage);this.scene.add(object);
    }
    this.scene.add(this.particleBody,this.beams);
    this.resize();
  }
  resize(){
    const w=Math.max(1,this.container.clientWidth),h=Math.max(1,this.container.clientHeight);
    const refit=this.world&&Math.abs(w/h-this.aspect)>.15;
    this.aspect=w/h;this.renderer.setSize(w,h,false);
    if(refit)this.fit();else{this.updateCamera();this.render();}
  }
  updateCamera(){
    const radius=58, horizontal=Math.cos(this.incline)*radius;
    this.camera.position.set(this.center.x+Math.sin(this.angle)*horizontal,Math.sin(this.incline)*radius+this.center.y,this.center.z+Math.cos(this.angle)*horizontal);
    this.camera.lookAt(this.center);
    this.camera.left=-this.zoom*this.aspect*.5;this.camera.right=-this.camera.left;
    this.camera.top=this.zoom*.5;this.camera.bottom=-this.camera.top;
    this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld();
    if(this.pips){
      const close=this.container.clientHeight/this.zoom>14;
      this.pips.visible=close;
      this.shadows.visible=close;
    }
  }
  rotate(delta,tilt=0){
    this.angle+=delta;this.incline=T.MathUtils.clamp(this.incline+tilt,.36,1.39);
    this.updateCamera();this.render();
  }
  pan(dx,dy){
    const unit=this.zoom/Math.max(1,this.container.clientHeight);
    const right=V(Math.cos(this.angle),0,-Math.sin(this.angle));
    const back=V(Math.sin(this.angle),0,Math.cos(this.angle));
    this.center.addScaledVector(right,-dx*unit);
    this.center.addScaledVector(back,-dy*unit/Math.sin(this.incline));
    this.center.x=T.MathUtils.clamp(this.center.x,-8,WIDTH+7);
    this.center.z=T.MathUtils.clamp(this.center.z,-8,WIDTH+7);
    this.updateCamera();this.render();
  }
  zoomBy(factor){
    this.zoom=T.MathUtils.clamp(this.zoom*factor,5,170);
    this.updateCamera();this.render();
  }
  fit(all=false){
    const ids=[...this.world.tiles.keys(),...this.world.land.keys(),...this.world.hints.keys(),...this.world.zones.keys()];
    if(!ids.length||all){this.center.set((WIDTH-1)/2,0,(WIDTH-1)/2);this.zoom=all?Math.min(170,WIDTH*1.45/Math.min(1,this.aspect)):22;}
    else{
      const points=ids.map(coords),xs=points.map(p=>p.x),zs=points.map(p=>p.z);
      const minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);
      this.center.set((minX+maxX)/2,1,(minZ+maxZ)/2);
      const projected=points.map(p=>{
        const dx=p.x-this.center.x,dz=p.z-this.center.z;
        return [dx*Math.cos(this.angle)-dz*Math.sin(this.angle),
          (dx*Math.sin(this.angle)+dz*Math.cos(this.angle))*Math.sin(this.incline)];
      });
      this.zoom=T.MathUtils.clamp(Math.max(10,Math.max(...projected.map(p=>Math.abs(p[0])))*2.58/this.aspect,
        Math.max(...projected.map(p=>Math.abs(p[1])))*2.3+4),8,170);
    }
    this.updateCamera();this.render();
  }
  setTheme(id){
    const theme=THEMES.find(t=>t.id===id)||THEMES[0];
    this.theme=theme;
    this.scene.background=new T.Color(theme.sky);
    this.scene.fog=new T.Fog(theme.sky,63,125);
    this.floor.material.color.set(theme.ground);
    this.grid.material.color.set(theme.grid);
    disposeGroup(this.decor);
    const trunks=[],crowns=[],extras=[];
    for(let i=0;i<44;i++){
      const side=i%4,pos=((i*7.37)%WIDTH);
      const x=side===0?-2.7:side===1?WIDTH+1.7:pos;
      const z=side===2?-2.8:side===3?WIDTH+1.8:pos;
      const s=.8+(i%6)*.17;
      if(id!=='space')extras.push(shapeTransform(x,-.21,z,2.4*s,.56,2.25*s,theme.top));
      if(id==='space'){
        extras.push(shapeTransform(x,2.2+(i%5)*.7,z,.5*s,.5*s,.5*s,i%2?0xfce9a3:theme.accent));
      }else if(id==='volcano'){
        crowns.push(shapeTransform(x,.55*s,z,s*1.8,s*1.55,s*1.7,i%3===0?0xb04d34:0x8d6252,i*.25));
        if(i%4===0)extras.push(shapeTransform(x,1.4*s,z,.4,.33,.4,0xffa827));
      }else if(id==='ocean'){
        trunks.push(shapeTransform(x,.8*s,z,.22,1.8*s,.22,i%2?0xf38a76:0x9a86d8,i));
        crowns.push(shapeTransform(x,1.65*s,z,1.1*s,.8*s,1.1*s,i%2?0xf6a288:0xb29ce0,i*.2));
        if(i%3===0) extras.push(shapeTransform(x+.5,2.5,z-.5,.3,.3,.3,0xc2f6f1));
      }else{
        trunks.push(shapeTransform(x,.6*s,z,.27*s,1.35*s,.27*s,0xa57348));
        crowns.push(shapeTransform(x,1.7*s,z,1.45*s,2.15*s,1.45*s,id==='snow'?0xe2f8ff:i%2?0x439c61:0x66b269,i*.4));
        if(i%3===0)extras.push(shapeTransform(x+.6,.14,z+.6,.42,.35,.42,id==='snow'?0xb6e5ef:0xf6d35e));
      }
    }
    this.decor.add(meshBatch(stem,trunks),meshBatch(cone,crowns),meshBatch(dot,extras));
  }
  idle(time){
    this.drawEffects(null,time);
    this.render();
  }
  screenPoint(id,up=0){
    const {x,z}=this.position(id);
    const p=V(x,elevation(this.world,id)+up,z).project(this.camera);
    return {x:(1+p.x)*this.canvas.clientWidth/2,y:(1-p.y)*this.canvas.clientHeight/2};
  }
  focus(id){
    this.focusRing.visible=Number.isInteger(id)&&id>=0;
    if(this.focusRing.visible){
      const {x,z}=this.position(id);
      const p=this.screenPoint(id);
      if(p.x<16||p.y<55||p.x>this.canvas.clientWidth-16||p.y>this.canvas.clientHeight-50){
        this.center.set(x,elevation(this.world,id),z);this.updateCamera();
      }
      this.focusRing.position.set(x,elevation(this.world,id)+.17,z);
    }
    this.render();
  }
  follow(id,dt){
    const {x,z}=this.position(id),t=1-Math.exp(-Math.min(100,dt)/180);
    this.center.lerp(V(x,elevation(this.world,id)+.7,z),t);
    this.zoom+=(Math.min(this.zoom,10/Math.min(1,this.aspect))-this.zoom)*t;
    this.updateCamera();
  }
  position(id){return this.poses.get(id)??coords(id);}
  rebuild(world){
    this.world=world;
    this.poses=tilePoses(world);
    this.dynamic=[...world.zones.values()].some(kind=>['lava','ice','raft'].includes(kind));
    this.focusRing.visible=false;
    if(this.theme?.id!==world.theme)this.setTheme(world.theme);
    disposeGroup(this.terrain);disposeGroup(this.markers);
    const blocks=[],ramps=[],supports=[],tops=[];
    for(const [id,t] of world.land){
      const {x,z}=this.position(id),h=t.level*.58,ry=-t.dir*Math.PI/4;
      if(t.shape==='bridge'){
        tops.push(shapeTransform(x,h-.12,z,1,.24,1,this.theme.top));
        for(const dx of [-.35,.35])for(const dz of [-.35,.35])supports.push(shapeTransform(x+dx,h/2-.1,z+dz,.14,h-.1,.14,this.theme.slab));
      }else if(t.shape==='ramp'){
        const base=Math.max(0,h-.29);
        if(base)blocks.push(shapeTransform(x,base/2,z,.99,base,.99,this.theme.slab));
        ramps.push(shapeTransform(x,base+.29,z,.99,.58,.99,this.theme.top,ry));
      }else if(t.shape==='stairs'){
        const base=Math.max(0,h-.58*2/3);
        if(base)blocks.push(shapeTransform(x,base/2,z,.99,base,.99,this.theme.slab));
        for(let j=0;j<3;j++){
          const step=(j+1)*.58/3,offset=(1-j)/3;
          tops.push(shapeTransform(x+Math.sin(ry)*offset,base+step/2,z+Math.cos(ry)*offset,.98,step,.329,this.theme.top,ry));
        }
      }else{
        blocks.push(shapeTransform(x,h/2-.025,z,.98,h,.98,this.theme.slab));
        tops.push(shapeTransform(x,h-.06,z,.99,.12,.99,this.theme.top));
      }
    }
    this.terrain.add(meshBatch(box,blocks),meshBatch(wedge,ramps),meshBatch(box,supports),meshBatch(box,tops));
    this.ids=[...world.tiles.keys()];
    this.lastFractions=new Float32Array(this.ids.length).fill(-1);
    this.specialIndexes=new Int32Array(this.ids.length).fill(-1);
    let glowCount=0,iceCount=0;
    this.ids.forEach((id,i)=>{
      const type=world.tiles.get(id).type;
      if(type==='glow')this.specialIndexes[i]=glowCount++;
      if(type==='ice')this.specialIndexes[i]=iceCount++;
    });
    this.glow.count=glowCount;this.ice.count=iceCount;
    this.tiles.count=this.ids.length;this.pips.count=this.ids.length*3;this.shadows.count=this.ids.length;
    const skins={gold:[0xffb022,0xffd260,0xffed99],crystal:[0x56efff,0x87caff,0xe0fdff],space:[0x614ad2,0x9955ed,0x2957b9,0xf267bc]};
    const palette=skins[this.skin]||colors;
    for(let i=0;i<this.ids.length;i++){
      const id=this.ids[i],tile=world.tiles.get(id),p=TYPES.find(t=>t.id===tile.type)||TYPES[0];
      this.tiles.setColorAt(i,colorTemp.set(p.color??palette[tile.color%palette.length]));
      const {x,z}=this.position(id),h=elevation(world,id);
      tmp.position.set(x,h+.025,z+.08);tmp.scale.set(.88,.62,1);tmp.rotation.set(-Math.PI/2,0,0);tmp.updateMatrix();
      this.shadows.setMatrixAt(i,tmp.matrix);
    }
    if(this.tiles.instanceColor)this.tiles.instanceColor.needsUpdate=true;
    this.shadows.instanceMatrix.needsUpdate=true;
    this.buildMarkers();
    this.animate(null,0);
    if(this.tiles.count)this.tiles.computeBoundingSphere();
  }
  buildMarkers(){
    const guide=[],starts=[],goals=[],sites=[],features=[],arrows=[];
    const block=(...args)=>features.push(shapeTransform(...args));
    for(const [id,kind] of this.world.zones){
      const {x,z}=coords(id);
      if(kind==='wall'){
        block(x,.35,z,.98,.85,.98,0x65738a);
        block(x,.84,z,.92,.15,.92,0xa8b4c3);
      }else{
        const colors={river:0x32a9ef,raft:0x32a9ef,ice:0x9debff,rail:0x975739,pit:0x433253,lava:0xe84220,gate:0xd79642};
        block(x,.02,z,1,.075,1,colors[kind]);
        if(kind==='rail')for(const offset of [-.28,.28]){
          const alongX=this.world.zones.get(index(x+1,z))==='rail'||this.world.zones.get(index(x-1,z))==='rail';
          block(x+(alongX?0:offset),.11,z+(alongX?offset:0),alongX?1:.08,.09,alongX ? .08 : 1,0xcbd9db);
        }
        if(kind==='ice'||kind==='river')block(x,.07,z,.61,.025,.10,0xc1f9ff,.25);
      }
    }
    for(const [id,s] of this.world.sites){
      const {x,z}=this.position(id),y=elevation(this.world,id),tile=this.world.tiles.get(id);
      const done=s.kind==='land'?this.world.land.has(id):s.kind==='turn'?false:!!tile.gear;
      sites.push({...shapeTransform(x,y+.12,z,1.18,1.18,1,done?0x42e989:0x248cff),rx:-Math.PI/2});
      if(s.kind==='turn'){
        const a=-tile.dir*Math.PI/4;
        arrows.push({...shapeTransform(x-Math.sin(a)*.44,y+1.72,z-Math.cos(a)*.44,.45,.56,.45,0x1467ff,a),rx:-Math.PI/2});
      }
    }
    for(const id of this.world.hiddenTiles||[]){
      const {x,z}=coords(id);
      sites.push({...shapeTransform(x,elevation(this.world,id)+.1,z,1.22,1.22,1,0xff6b23),rx:-Math.PI/2});
    }
    this.markers.add(meshBatch(ring,sites,markerMaterial),meshBatch(cone,arrows,markerMaterial));
    for(const id of this.world.hints.keys()){
      if(this.world.tiles.has(id))continue;
      const {x,z}=this.position(id);
      guide.push({...shapeTransform(x,elevation(this.world,id)+.085,z,1,1,1,0xffdb67),rx:-Math.PI/2});
    }
    for(const id of this.world.starts){
      const {x,z}=this.position(id);
      starts.push({...shapeTransform(x,elevation(this.world,id)+.1,z,1.18,1.18,1,0x5bee91),rx:-Math.PI/2});
    }
    for(const id of this.world.goals){
      const {x,z}=this.position(id);
      goals.push({...shapeTransform(x,elevation(this.world,id)+.12,z,1.26,1.26,1,0xffd33d),rx:-Math.PI/2});
    }
    this.markers.add(meshBatch(ring,guide,markerMaterial),meshBatch(ring,starts,markerMaterial),meshBatch(ring,goals,markerMaterial));
    for(const id of this.world.goals){
      const {x,z}=this.position(id),y=elevation(this.world,id);
      if(this.world.castles){
        block(x,y+.53,z+1.08,2.2,1.14,.75,0xffd798);
        block(x,y+.4,z+.65,.45,.8,.08,0x926342);
        for(const side of [-1,1]){
          block(x+side,y+.83,z+1,.62,1.7,.85,0xfff2cd);
          block(x+side,y+1.74,z+1,.75,.25,.97,0xe46c53);
        }
      }
      const flag=new T.Group();
      const post=new T.Mesh(new T.CylinderGeometry(.038,.045,1.8,8),material);
      post.position.set(x+.45,y+.9,z-.42);
      const top=new T.Mesh(new T.BoxGeometry(.62,.42,.055),new T.MeshStandardMaterial({color:0xffc627,roughness:.6}));
      top.position.set(x+.76,y+1.49,z-.42);
      flag.add(post,top);this.markers.add(flag);
    }
    this.markers.add(meshBatch(box,features));
    this.gearSprites.clear();
    for(const id of this.ids){
      const tile=this.world.tiles.get(id);
      if(!tile.gear||!this.gearTextures.has(tile.gear))continue;
      const sprite=new T.Sprite(new T.SpriteMaterial({map:this.gearTextures.get(tile.gear),depthTest:true}));
      const {x,z}=this.position(id);
      sprite.position.set(x,elevation(this.world,id)+1.67,z);
      sprite.scale.set(.72,.72,1);
      this.markers.add(sprite);this.gearSprites.set(id,sprite);
    }
  }
  animate(plan,time){
    let updated=false,glowUpdated=false,iceUpdated=false;
    for(let i=0;i<this.ids.length;i++){
      const id=this.ids[i],tile=this.world.tiles.get(id);
      const profile=TYPES.find(t=>t.id===tile.type)||TYPES[0];
      const {x,z}=this.position(id),ground=elevation(this.world,id);
      const zone=this.world.zones.get(id);
      const start=plan?.times.get(id);
      const fraction=start===undefined?0:T.MathUtils.clamp((time-start)/(profile.delay*2.12),0,1);
      const value=Math.fround(fraction);
      if(this.lastFractions[i]===value)continue;
      this.lastFractions[i]=value;updated=true;
      const fall=fraction*fraction*(3-2*fraction)*Math.PI*.48;
      const yaw=this.poses.get(id)?.yaw??(-tile.dir*Math.PI/4);
      rotation.setFromAxisAngle(axisY,yaw);
      pitch.setFromAxisAngle(axisX,-fall);
      rotation.multiply(pitch);
      const slide=zone==='ice' ? .47*fraction : 0;
      const pivotX=x-Math.sin(yaw)*(profile.depth/2+slide),pivotZ=z-Math.cos(yaw)*(profile.depth/2+slide);
      position.set(pivotX,ground+.02,pivotZ);
      local.set(0,profile.height/2,profile.depth/2).applyQuaternion(rotation);
      body.copy(position).add(local);
      scale.set(profile.width,profile.height,profile.depth);
      m.compose(body,rotation,scale);this.tiles.setMatrixAt(i,m);
      const pattern=[[-.18,.7],[.18,.7],[0,.3]];
      for(let j=0;j<3;j++){
        const [px,py]=pattern[j];
        local.set(px*profile.width/.69,py*profile.height,profile.depth+.012).applyQuaternion(rotation).add(position);
        scale.set(profile.width*.17,profile.width*.17,.031);
        m.compose(local,rotation,scale);this.pips.setMatrixAt(i*3+j,m);
      }
      if(tile.type==='glow'){
        local.set(0,profile.height*.83,profile.depth+.045).applyQuaternion(rotation).add(position);
        scale.set(.29,.29,.10);
        m.compose(local,rotation,scale);this.glow.setMatrixAt(this.specialIndexes[i],m);glowUpdated=true;
      }
      if(tile.type==='ice'){
        local.set(0,profile.height*.95,profile.depth/2).applyQuaternion(rotation).add(position);
        scale.set(profile.width*.94,.12,profile.depth*1.06);
        m.compose(local,rotation,scale);this.ice.setMatrixAt(this.specialIndexes[i],m);iceUpdated=true;
      }
      const sprite=this.gearSprites.get(id);
      if(sprite)sprite.material.opacity=fraction>.4?.55:1;
    }
    if(updated){this.tiles.instanceMatrix.needsUpdate=true;this.pips.instanceMatrix.needsUpdate=true;}
    if(glowUpdated)this.glow.instanceMatrix.needsUpdate=true;
    if(iceUpdated)this.ice.instanceMatrix.needsUpdate=true;
    this.drawEffects(plan,time);
    this.render();
  }
  drawEffects(plan,time){
    let count=0,beamCount=0;
    const used=new Map();
    const piece=(mesh,x,y,z,sx,sy,sz,c,yaw=0,rx=0,rz=0)=>{
      const n=used.get(mesh)||0;
      if(n>=mesh.instanceMatrix.count)return;
      tmp.position.set(x,y,z);tmp.rotation.set(rx,yaw,rz);tmp.scale.set(sx,sy,sz);tmp.updateMatrix();
      mesh.setMatrixAt(n,tmp.matrix);mesh.setColorAt(n,colorTemp.set(c));used.set(mesh,n+1);
    };
    const rod=(mesh,from,to,width,c)=>{
      const n=used.get(mesh)||0;
      if(n>=mesh.instanceMatrix.count)return;
      const v=to.clone().sub(from);
      tmp.position.copy(from).add(to).multiplyScalar(.5);
      tmp.quaternion.setFromUnitVectors(axisY,v.clone().normalize());
      tmp.scale.set(width,Math.max(.03,v.length()),width);
      tmp.updateMatrix();mesh.setMatrixAt(n,tmp.matrix);mesh.setColorAt(n,colorTemp.set(c));used.set(mesh,n+1);
    };
    for(const [id,kind] of this.world.zones){
      const {x,z}=coords(id);
      if(kind==='lava'){
        const off=(time/800+x*.19+z*.28)%1;
        piece(this.effectParts,x,.09,z+off-.5,.84,.04,.14,0xffb52c);
      }
      if(kind==='raft'){
        const offset=.45*Math.sin(Math.min(time,plan?.times.get(id)??Infinity)*Math.PI/600);
        piece(this.effectParts,x+offset,.105,z,.92,.14,.91,0xd59048);
      }
      if(kind==='ice')piece(this.effectParts,x,.10,z+(time%620)/900-.32,.7,.02,.075,0xfaffff);
    }
    for(const [id,s] of this.world.sites){
      if(s.kind!=='gear'||s.accept[0]!=='key')continue;
      const {x,z}=coords(s.target),a=coords(id),open=plan?.times.get(id);
      const u=open==null?0:T.MathUtils.clamp((time-open)/650,0,1);
      piece(this.effectParts,(x+a.x)/2,.8+u*2,(z+a.z)/2,x===a.x?1.4:.2,1.65,x===a.x ? .2 : 1.4,0x9b4d28);
    }
    if(plan)for(const link of plan.links){
      if(time<link.start||time>link.start+link.duration||count>=LIMIT)continue;
      const u=(time-link.start)/link.duration, a=coords(link.from),b=coords(link.to);
      const ax=a.x,az=a.z,ay=elevation(this.world,link.from)+.7;
      const bx=b.x,bz=b.z,by=elevation(this.world,link.to)+.7;
      const x=T.MathUtils.lerp(ax,bx,u),z=T.MathUtils.lerp(az,bz,u);
      let height=T.MathUtils.lerp(ay,by,u),r=.35,c=0xffb331;
      const leap=['spring','seesaw','cannon','rocket'].includes(link.gear);
      if(leap)height+=Math.sin(Math.PI*u)*(link.gear==='cannon'?3.2:1.9);
      if(link.gear==='boulder'){r=.57;c=0x778292;}
      if(link.gear==='ball')c=0xff5550;
      if(link.gear==='car')c=0xf95548;
      if(link.gear==='cannon')c=0x68dc98;
      if(link.gear==='rocket')c=0xf6e8db;
      if(link.gear==='hammer'){
        const impact=V(T.MathUtils.lerp(ax,bx,Math.sin(u*Math.PI*.5)),ay+.4+Math.sin(Math.PI*u)*1.1,T.MathUtils.lerp(az,bz,Math.sin(u*Math.PI*.5)));
        rod(this.effectParts,V(ax,ay-.4,az),impact,.16,0xa66a35);
        piece(this.effectParts,impact.x,impact.y,impact.z,.65,.38,.43,0x91a5b9,Math.atan2(bx-ax,bz-az));
        continue;
      }
      const yaw=Math.atan2(bx-ax,bz-az);
      if(link.gear==='blast'||link.gear==='delay'){
        const size=link.gear==='blast'?1+u*5:.9+Math.sin(u*12)*.3;
        piece(this.effectRings,ax,ay,az,size,size,size,link.gear==='blast'?0xff7c18:0xffcc28,0,Math.PI/2);
        continue;
      }
      if(link.gear==='magnet'){
        for(const side of [-1,1]){
          const off=side*.34;
          piece(this.effectParts,ax+Math.cos(yaw)*off,ay+.46,az-Math.sin(yaw)*off,.22,.24,.82,side<0?0xff4040:0x3483ef,yaw);
        }
        for(let j=0;j<6;j++){
          const k=(j/6+1-u)%1;
          piece(this.effectParts,ax+(bx-ax)*k,height,az+(bz-az)*k,.16,.16,.32,j%2?0x338bff:0xf6384b,yaw);
        }
        continue;
      }
      if(link.gear==='lift'){
        const up=Math.min(1,u*1.45),forward=Math.max(0,(u-.69)/.31);
        piece(this.effectParts,ax,ay+(by-ay)*up-.32,az,1.3,.18,1.3,0xffbe23);
        piece(this.effectParts,ax+(bx-ax)*forward,ay+(by-ay)*up,az+(bz-az)*forward,.52,.65,.52,0x267bd0);
        continue;
      }
      if(link.gear==='drawbridge'){
        const u1=Math.min(1,u*1.6)*Math.PI/2;
        const end=V(ax+(bx-ax)*Math.sin(u1),by-.59+Math.hypot(bx-ax,bz-az)*Math.cos(u1),az+(bz-az)*Math.sin(u1));
        for(const dx of [-.33,0,.33]){
          const v=V(dx*Math.cos(yaw),0,-dx*Math.sin(yaw));
          rod(this.effectParts,V(ax,ay-.59,az).add(v),end.clone().add(v),.35,0xb87338);
        }
        if(u<.6)continue;
      }
      if(link.gear==='key'){
        if(!this.world.sites.has(link.from)){
          piece(this.effectParts,(ax+bx)/2,ay+1.75*u,(az+bz)/2,1.4,1.6,.18,0x9b4d28,yaw);
        }
        piece(this.effectRings,x,height,z,.72,.72,.72,0xffc200,yaw);
        piece(this.effectParts,x,height-.39,z,.12,.59,.16,0xffc200,yaw);
        continue;
      }
      if(link.gear==='train'){
        for(const side of [-.29,.29]){
          const v=V(Math.cos(yaw)*side,-.56,-Math.sin(yaw)*side);
          rod(this.effectParts,V(ax,ay,az).add(v),V(bx,by,bz).add(v),.09,0x556578);
        }
        piece(this.effectParts,x,height,z,.75,.62,1.37,0xe74138,yaw);
        piece(this.effectParts,x,height+.44,z,.66,.43,.58,0x1b72ad,yaw);
        piece(this.effectWheels,x+Math.sin(yaw)*.47,height+.42,z+Math.cos(yaw)*.47,.22,.39,.22,0x393842);
      }
      if(link.gear==='seesaw'){
        const tilt=.55-u*1.1;
        piece(this.effectParts,ax,ay-.25,az,.88,.13,.60,0xc28a47,yaw,0,tilt);
        piece(this.effectNoses,ax,ay-.49,az,.42,.48,.42,0xbe7241,yaw);
      }
      if(link.gear==='car'||link.gear==='train'){
        piece(this.effectParts,x,height-.19,z,.56,.34,.96,0xf65349,yaw);
        piece(this.effectParts,x+Math.sin(yaw)*.02,height+.09,z+Math.cos(yaw)*.02,.43,.27,.43,0x9ee4f2,yaw);
        for(const side of [-1,1])for(const end of [-1,1]){
          const ox=Math.cos(yaw)*side*.31+Math.sin(yaw)*end*.31;
          const oz=-Math.sin(yaw)*side*.31+Math.cos(yaw)*end*.31;
          piece(this.effectWheels,x+ox,height-.36,z+oz,.32,.13,.32,0x333746,yaw,0,Math.PI/2);
        }
        continue;
      }
      if(link.gear==='cannon'){
        const end=V(ax+Math.sin(yaw)*.55,ay+.5,az+Math.cos(yaw)*.55);
        rod(this.effectWheels,V(ax,ay-.35,az),end,.37,0x3aa46d);
        piece(this.effectParts,ax,ay-.55,az,.68,.25,.53,0x936438,yaw);
      }
      if(link.gear==='rocket'){
        const forward=V(bx-ax,.7*Math.cos(Math.PI*u),bz-az).normalize();
        const a=V(x,height,z).addScaledVector(forward,-.33),b=V(x,height,z).addScaledVector(forward,.32);
        rod(this.effectWheels,a,b,.34,0xfff3cf);
        const end=b.clone().addScaledVector(forward,.32);
        rod(this.effectNoses,b,end,.34,0xf05e4f);
        const tail=a.clone().addScaledVector(forward,-.27);
        rod(this.effectNoses,tail,a,.30,0xffaf30);
        continue;
      }
      if(link.gear==='portal'||link.gear==='rainbow'){
        const steps=link.gear==='rainbow'?7:2;
        for(let j=0;j<steps&&beamCount<700;j++){
          const end=link.gear==='portal'?V(u<.5?ax:bx,height+.8,u<.5?az:bz):V(x,height+(j-3)*.12,z);
          const begin=link.gear==='portal'?V(end.x,height-.8,end.z):V(ax,ay+(j-3)*.12,az);
          const delta=end.clone().sub(begin);
          tmp.position.copy(begin).add(end).multiplyScalar(.5);
          tmp.quaternion.setFromUnitVectors(axisY,delta.clone().normalize());
          tmp.scale.set(.10,Math.max(.02,delta.length()),.10);
          tmp.updateMatrix();this.beams.setMatrixAt(beamCount,tmp.matrix);
          this.beams.setColorAt(beamCount++,colorTemp.set(link.gear==='portal'?0xc6a0ff:colors[j]));
        }
        if(link.gear==='portal'){
          piece(this.effectRings,ax,ay+.15,az,1.6,1.6,1.6,0xb494ff,yaw);
          if(u>.25)piece(this.effectRings,bx,by+.15,bz,1.6,1.6,1.6,0xe8bbff,yaw);
          continue;
        }
        c=0xffed9e;
      }
      tmp.position.set(x,height,z);tmp.rotation.set(0,0,0);tmp.scale.set(r*2,r*2,r*2);
      tmp.updateMatrix();this.particleBody.setMatrixAt(count,tmp.matrix);
      this.particleBody.setColorAt(count++,colorTemp.set(c));
    }
    for(const mesh of [this.effectParts,this.effectWheels,this.effectNoses,this.effectRings]){
      mesh.count=used.get(mesh)||0;
      if(mesh.count){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
    }
    this.particleBody.count=count;this.beams.count=beamCount;
    if(count){this.particleBody.instanceMatrix.needsUpdate=true;if(this.particleBody.instanceColor)this.particleBody.instanceColor.needsUpdate=true;}
    if(beamCount){this.beams.instanceMatrix.needsUpdate=true;if(this.beams.instanceColor)this.beams.instanceColor.needsUpdate=true;}
  }
  // Freeze targets for one gesture so rebuilding the scene cannot move the brush.
  brushTargets(land=false){
    const rect=this.canvas.getBoundingClientRect(),unit=rect.height/this.zoom;
    const targets=[];
    for(const [id,tile] of land?this.world.land:this.world.tiles){
      const {x,z}=this.position(id),h=elevation(this.world,id);
      const p=V(x,h,z).project(this.camera);
      const bottom=rect.top+(1-p.y)*rect.height/2;
      const height=land?0:TYPES.find(t=>t.id===tile.type).height;
      targets.push({id,x:rect.left+(1+p.x)*rect.width/2,bottom,top:bottom-height*unit*Math.cos(this.incline)});
    }
    const radius=Math.min(19,Math.max(7,unit*(land ? .59 : .49)));
    return (a,b=a)=>{
      const hits=[];
      for(const p of targets){
        if(p.x<Math.min(a.x,b.x)-radius||p.x>Math.max(a.x,b.x)+radius||
           p.bottom<Math.min(a.y,b.y)-radius||p.top>Math.max(a.y,b.y)+radius)continue;
        const distance=swipeDistance(a,b,p);
        if(distance<=radius*radius)hits.push({id:p.id,distance,baseY:p.bottom});
      }
      return hits.sort((u,v)=>u.distance-v.distance);
    };
  }
  pickHint(clientX,clientY,ids=this.world.hints.keys(),empty=true){
    const rect=this.canvas.getBoundingClientRect();
    const tolerance=Math.max(15,Math.min(32,rect.height/this.zoom*.48));
    let selected=-1,nearest=tolerance;
    for(const id of ids){
      if(empty&&this.world.tiles.has(id))continue;
      const {x,z}=this.position(id);
      const point=V(x,elevation(this.world,id)+.085,z).project(this.camera);
      if(point.x<-1||point.x>1||point.y<-1||point.y>1)continue;
      const distance=Math.hypot(clientX-(rect.left+(point.x+1)*rect.width/2),clientY-(rect.top+(1-point.y)*rect.height/2));
      if(distance<nearest){nearest=distance;selected=id;}
    }
    return selected;
  }
  pick(clientX,clientY,preferTile=true){
    const rect=this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new T.Vector2((clientX-rect.left)/rect.width*2-1,1-(clientY-rect.top)/rect.height*2),this.camera);
    if(preferTile&&this.ids.length){
      const hit=this.raycaster.intersectObject(this.tiles,false)[0];
      if(hit&&hit.instanceId!==undefined)return this.ids[hit.instanceId];
    }
    for(let l=HEIGHT;l>=0;l--){
      this.plane.constant=-l*.58;
      const p=this.raycaster.ray.intersectPlane(this.plane,new T.Vector3());
      if(!p)continue;
      const id=index(Math.round(p.x),Math.round(p.z));
      if(id>=0&&Math.round(elevation(this.world,id)/.58)===l)return id;
    }
    return -1;
  }
  point(clientX,clientY){
    const id=this.pick(clientX,clientY);
    if(id<0){this.cursor.visible=false;return;}
    const {x,z}=this.position(id);
    this.cursor.visible=true;this.cursor.position.set(x,elevation(this.world,id)+.04,z);this.render();
  }
  render(){this.renderer.render(this.scene,this.camera);}
}
