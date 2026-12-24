/* liuyao-3d.js — Real 3D brass bagua shell + ancient coins (Three.js r128) */
(function () {
  'use strict';

  /* ─── env texture for reflections ─── */
  function makeEnvTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.00, '#fff8e8'); g.addColorStop(0.28, '#e8c870');
    g.addColorStop(0.55, '#9a7230'); g.addColorStop(0.82, '#3e2a10'); g.addColorStop(1.00, '#150c04');
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    const hi = x.createRadialGradient(128, 60, 4, 128, 60, 100);
    hi.addColorStop(0, 'rgba(255,255,255,0.88)'); hi.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = hi; x.fillRect(0, 0, 512, 256);
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  /* ─── trigram lines ─── */
  function trigramLines(i) {
    return [[1,1,1],[0,1,1],[1,0,1],[0,0,1],[0,0,0],[1,1,0],[0,1,0],[1,0,0]][i];
  }

  function drawTrigram(ctx, x, y, rot, len, lines, col) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.strokeStyle = col; ctx.lineWidth = len * 0.18; ctx.lineCap = 'round';
    const gap = len * 0.44, half = len * 0.5, br = len * 0.16;
    lines.forEach((solid, i) => {
      const yy = (i - 1) * gap;
      if (solid) { ctx.beginPath(); ctx.moveTo(-half, yy); ctx.lineTo(half, yy); ctx.stroke(); }
      else {
        ctx.beginPath(); ctx.moveTo(-half, yy); ctx.lineTo(-br, yy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(br, yy); ctx.lineTo(half, yy); ctx.stroke();
      }
    });
    ctx.restore();
  }

  function drawYinYang(ctx, cx, cy, r) {
    ctx.save(); ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(28,16,3,0.94)';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#D8B83C';
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI/2, Math.PI/2, false);
    ctx.arc(0, r/2, r/2, Math.PI/2, -Math.PI/2, true);
    ctx.arc(0, -r/2, r/2, Math.PI/2, -Math.PI/2, false);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(28,16,3,0.94)'; ctx.beginPath(); ctx.arc(0, -r/2, r*0.18, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = '#D8B83C'; ctx.beginPath(); ctx.arc(0, r/2, r*0.18, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = 'rgba(30,18,3,0.65)'; ctx.lineWidth = r * 0.13;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI*2); ctx.stroke();
    ctx.restore();
  }

  function drawBagua(ctx, S) {
    const c = S / 2;
    const g = ctx.createRadialGradient(c*0.8, c*0.72, S*0.04, c, c, c);
    g.addColorStop(0.00, '#F4E456'); g.addColorStop(0.22, '#D4A830');
    g.addColorStop(0.58, '#A87C22'); g.addColorStop(0.84, '#7C5A16'); g.addColorStop(1.00, '#4C3808');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c, c, c, 0, Math.PI * 2); ctx.fill();
    const col = 'rgba(42,24,4,0.68)';
    ctx.lineWidth = S * 0.011; ctx.strokeStyle = col;
    // outer rings
    ctx.beginPath(); ctx.arc(c, c, c*0.93, 0, Math.PI*2); ctx.stroke();
    ctx.beginPath(); ctx.arc(c, c, c*0.79, 0, Math.PI*2); ctx.stroke();
    // marginals
    for (let i=0;i<16;i++){ const a=i*Math.PI/8; ctx.beginPath(); ctx.moveTo(c+c*0.79*Math.cos(a),c+c*0.79*Math.sin(a)); ctx.lineTo(c+c*0.93*Math.cos(a),c+c*0.93*Math.sin(a)); ctx.stroke(); }
    ctx.lineWidth = S * 0.014;
    // vertebral hex
    function hex(hx, hy, hr, rot) { ctx.beginPath(); for(let i=0;i<6;i++){const a=rot+i*Math.PI/3; i?ctx.lineTo(hx+hr*Math.cos(a),hy+hr*Math.sin(a)):ctx.moveTo(hx+hr*Math.cos(a),hy+hr*Math.sin(a));} ctx.closePath(); }
    hex(c, c, c*0.30, -Math.PI/2); ctx.stroke();
    // costal lines
    ctx.lineWidth = S*0.010;
    for(let i=0;i<6;i++){ const a=-Math.PI/2+i*Math.PI/3, a2=a+Math.PI/6, ix=c+c*0.30*Math.cos(a),iy=c+c*0.30*Math.sin(a),ox=c+c*0.62*Math.cos(a2),oy=c+c*0.62*Math.sin(a2); ctx.beginPath(); ctx.moveTo(ix,iy); ctx.lineTo(ox,oy); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(c, c, c*0.62, 0, Math.PI*2); ctx.stroke();
    // 8 trigrams
    const tr = c * 0.47;
    for(let i=0;i<8;i++){ const ang=-Math.PI/2+i*Math.PI/4; drawTrigram(ctx, c+tr*Math.cos(ang), c+tr*Math.sin(ang), ang+Math.PI/2, S*0.072, trigramLines(i), col); }
    drawYinYang(ctx, c, c, c*0.155);
    // highlight
    const sh = ctx.createRadialGradient(c*0.76, c*0.64, 4, c*0.76, c*0.64, c*0.52);
    sh.addColorStop(0, 'rgba(255,250,195,0.28)'); sh.addColorStop(1, 'rgba(255,250,195,0)');
    ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(c, c, c, 0, Math.PI*2); ctx.fill();
  }

  function makeShellTextures() {
    const S = 1024;
    const mc = document.createElement('canvas'); mc.width = mc.height = S;
    drawBagua(mc.getContext('2d'), S);
    const map = new THREE.CanvasTexture(mc); map.encoding = THREE.sRGBEncoding; map.anisotropy = 8;
    return { map };
  }

  function makeCoinFaceTex(heads, invalidate) {
    const S = 512, c = S / 2;
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const x = cv.getContext('2d');
    const g = x.createRadialGradient(c*0.78, c*0.72, 6, c, c, c);
    g.addColorStop(0, heads ? '#F2DA5C' : '#D8B850');
    g.addColorStop(0.5, heads ? '#C8A030' : '#A88428');
    g.addColorStop(1, '#6A4E12');
    x.fillStyle = g; x.beginPath(); x.arc(c, c, c*0.985, 0, Math.PI*2); x.fill();
    x.strokeStyle = 'rgba(38,22,3,0.55)';
    x.lineWidth = S*0.028; x.beginPath(); x.arc(c, c, c*0.935, 0, Math.PI*2); x.stroke();
    x.lineWidth = S*0.022; x.beginPath(); x.arc(c, c, c*0.300, 0, Math.PI*2); x.stroke();
    x.fillStyle = 'rgba(10,5,0,0.97)';
    const hs = c * 0.195;
    x.fillRect(c - hs, c - hs, hs*2, hs*2);
    x.fillStyle = 'rgba(36,20,3,0.88)';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = 'rgba(255,240,160,0.55)'; x.shadowBlur = 4; x.shadowOffsetY = -2;
    const rr = c * 0.60;
    x.font = '700 118px "Noto Serif SC", "SimSun", serif';
    if (heads) {
      x.fillText('通', c, c - rr); x.fillText('寶', c, c + rr);
      x.fillText('乾', c - rr, c); x.fillText('隆', c + rr, c);
    } else {
      x.font = '700 72px "Noto Serif SC", "SimSun", serif';
      x.fillText('寳', c - rr * 0.5, c - rr * 0.5);
      x.fillText('泉', c + rr * 0.5, c + rr * 0.5);
    }
    const hi = x.createRadialGradient(c*0.72, c*0.66, 5, c*0.72, c*0.66, c*0.45);
    hi.addColorStop(0, 'rgba(255,248,180,0.22)'); hi.addColorStop(1, 'rgba(255,248,180,0)');
    x.fillStyle = hi; x.beginPath(); x.arc(c, c, c, 0, Math.PI*2); x.fill();
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    // Share the desktop's copper rubbings. Keep the canvas artwork if offline.
    const image = new Image();
    image.onload = () => {
      x.shadowBlur = x.shadowOffsetY = 0;
      x.drawImage(image,62,54,512,512,0,0,S,S);
      t.needsUpdate = true;
      invalidate();
    };
    image.src = '../images/liuyao-coins/qianlong-coin-' + (heads?'front':'back') + '.webp';
    return t;
  }

  /* ─── Shell geometry (dome + collar ring showing opening) ─── */
  function makeShell(env) {
    const R = 3;
    const geo = new THREE.SphereGeometry(R, 120, 72, 0, Math.PI*2, 0, Math.PI*0.52);
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    for (let i=0;i<pos.count;i++){
      const px=pos.getX(i), pz=pos.getZ(i);
      uv.setXY(i, 0.5+px/(2*R), 0.5-pz/(2*R));
    }
    uv.needsUpdate = true;
    geo.scale(1.32, 0.62, 1.06);

    const { map } = makeShellTextures();
    const mat = new THREE.MeshStandardMaterial({
      map, metalness: 0.90, roughness: 0.32,
      envMap: env, envMapIntensity: 1.08,
    });
    const dome = new THREE.Mesh(geo, mat); dome.castShadow = true;

    // Base plate (closes bottom)
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x7A5018, metalness: 0.88, roughness: 0.42, envMap: env, envMapIntensity: 0.6 });
    const base = new THREE.Mesh(new THREE.CircleGeometry(R*0.99, 64), baseMat);
    base.rotation.x = Math.PI/2; base.scale.set(1.32, 1.06, 1); base.position.y = 0.02;

    // Collar ring — the "opening" rim, gold brass
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xE0B828, metalness: 0.96, roughness: 0.22, envMap: env, envMapIntensity: 1.2 });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(R*1.30, 0.20, 20, 100), collarMat);
    collar.rotation.x = Math.PI/2; collar.scale.set(1.32, 1.06, 1); collar.position.y = 0.04;

    // Second inner ring for depth
    const innerRingMat = new THREE.MeshStandardMaterial({ color: 0x6A4010, metalness: 0.85, roughness: 0.45, envMap: env, envMapIntensity: 0.7 });
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(R*1.18, 0.10, 12, 80), innerRingMat);
    innerRing.rotation.x = Math.PI/2; innerRing.scale.set(1.32, 1.06, 1); innerRing.position.y = 0.04;

    const grp = new THREE.Group(); grp.add(dome, base, collar, innerRing);
    return grp;
  }

  /* ─── Coin geometry (real 3D extruded with square hole) ─── */
  function makeCoin(env, faces) {
    const R = 0.72, hs = 0.155, t = 0.12;
    const shape = new THREE.Shape(); shape.absarc(0,0,R,0,Math.PI*2,false);
    const hole = new THREE.Path();
    hole.moveTo(-hs,-hs); hole.lineTo(hs,-hs); hole.lineTo(hs,hs); hole.lineTo(-hs,hs); hole.closePath();
    shape.holes.push(hole);
    const body = new THREE.ExtrudeGeometry(shape, { depth:t, bevelEnabled:true, bevelThickness:0.035, bevelSize:0.045, bevelSegments:4, curveSegments:80 });
    body.center();
    const coinMat = new THREE.MeshStandardMaterial({ color:0x946332, metalness:0.90, roughness:0.38, envMap:env, envMapIntensity:0.95 });
    const bodyMesh = new THREE.Mesh(body, coinMat); bodyMesh.castShadow = true;

    // Face decals
    function makeFace(heads) {
      const fShape = new THREE.Shape(); fShape.absarc(0,0,R*0.99,0,Math.PI*2,false);
      const fHole = new THREE.Path();
      fHole.moveTo(-hs,-hs); fHole.lineTo(hs,-hs); fHole.lineTo(hs,hs); fHole.lineTo(-hs,hs); fHole.closePath();
      fShape.holes.push(fHole);
      const fg = new THREE.ShapeGeometry(fShape, 80);
      // UV: map to [0,1] based on position
      const fpos = fg.attributes.position; const fuv = new Float32Array(fpos.count*2);
      for(let i=0;i<fpos.count;i++){ fuv[i*2]=0.5+fpos.getX(i)/(2*R); fuv[i*2+1]=0.5+fpos.getY(i)/(2*R); }
      fg.setAttribute('uv', new THREE.BufferAttribute(fuv, 2));
      const fm = new THREE.MeshStandardMaterial({ map:faces[+heads], metalness:0.43, roughness:0.57, envMap:env, envMapIntensity:0.32, polygonOffset:true, polygonOffsetFactor:-4, polygonOffsetUnits:-4 });
      return new THREE.Mesh(fg, fm);
    }
    const head = makeFace(true);  head.position.z =  t/2 + 0.04;
    const tail = makeFace(false); tail.rotation.y = Math.PI; tail.position.z = -(t/2+0.04);

    const grp = new THREE.Group(); grp.add(bodyMesh, head, tail);
    return grp;
  }

  // One low, turned wood surface. The contact plane for both the rim and coins is y=0.
  function makeTray(scene) {
    const wood = document.createElement('canvas');
    wood.width=wood.height=768;
    const ctx=wood.getContext('2d');
    const g=ctx.createRadialGradient(328,290,52,384,384,384);
    ['#aa6843','#934e30','#774027','#622e1b','#31130c'].forEach((color,i)=>g.addColorStop(i/4,color));
    ctx.fillStyle=g;ctx.fillRect(0,0,768,768);
    let seed=321;
    const random=()=> (seed=seed*16807%2147483647)/2147483647;
    for(let i=0;i<2100;i++){
      const y=random()*800-16, start=random()*960-350;
      ctx.beginPath();
      for(let x=start;x<start+450;x+=9) ctx.lineTo(x,y+Math.sin(y*.08+x*.018)*3+Math.sin(x*.04+y*.014)+random());
      ctx.strokeStyle=random()<.5?'#2b0c0028':'#ffac7117';
      ctx.lineWidth=.3+random()**4*2;
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(wood);
    texture.encoding=THREE.sRGBEncoding;
    const tray=new THREE.Group();
    tray.position.z=.45;
    const side=new THREE.MeshStandardMaterial({color:0x4b2316,roughness:.52});
    const top=new THREE.MeshStandardMaterial({map:texture,roughness:.86,color:0xb69e91,envMapIntensity:.24});
    const plate=new THREE.Mesh(new THREE.CylinderGeometry(3.35,3.22,.2,96),[side,top,side]);
    plate.position.y=-.102;
    plate.castShadow=plate.receiveShadow=true;
    tray.add(plate);
    const brass=new THREE.MeshStandardMaterial({color:0xcc9054,metalness:.72,roughness:.4});
    for(const [r,t,y] of [[3.29,.064,.012],[3.18,.016,.001],[3.08,.008,0],[3.30,.015,-.098]]){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(r,t,8,96),brass);
      ring.rotation.x=Math.PI/2;
      ring.position.y=y;
      tray.add(ring);
    }
    scene.add(tray);
  }

  /* ─── Scene ─── */
  window.TurtleScene = function (container) {
    const W = container.clientWidth  || 280;
    const H = container.clientHeight || 270;

    const renderer = new THREE.WebGLRenderer({ alpha:true, antialias:true, preserveDrawingBuffer:false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1, 2));
    renderer.setSize(W, H);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = .96;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, W/H, 0.1, 100);
    camera.position.set(0, 6.5, 7.65);
    camera.lookAt(0, 0, 1.05);

    const envTex = makeEnvTexture();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromEquirectangular(envTex);
    const env = target.texture;
    scene.environment = env; envTex.dispose(); pmrem.dispose();

    scene.add(new THREE.AmbientLight(0xfff2e0, 0.5));
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x4a2c10, 0.65));
    const key = new THREE.DirectionalLight(0xfff0d6, 2.0);
    key.position.set(-4, 9, 6); key.castShadow = true;
    key.shadow.mapSize.set(1024,1024); key.shadow.camera.near=1; key.shadow.camera.far=28;
    key.shadow.camera.left=-7; key.shadow.camera.right=7; key.shadow.camera.top=7; key.shadow.camera.bottom=-7;
    key.shadow.bias = -0.0004; scene.add(key);
    const fill = new THREE.DirectionalLight(0xffd9a0, 0.5); fill.position.set(6,3,-2); scene.add(fill);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40,40), new THREE.ShadowMaterial({ opacity:0.28 }));
    ground.position.y = -.21; ground.rotation.x = -Math.PI/2; ground.receiveShadow = true; scene.add(ground);

    makeTray(scene);
    const shell = makeShell(env);
    shell.scale.set(0.5, 0.5, 0.5);
    shell.position.set(0, 0.09, -0.55);
    scene.add(shell);

    // Soft contact darkens directly below the rim and tightens as each coin lands.
    const shade = document.createElement('canvas');
    shade.width=shade.height=128;
    const pen=shade.getContext('2d');
    const falloff=pen.createRadialGradient(64,64,0,64,64,64);
    falloff.addColorStop(0,'#170905');
    falloff.addColorStop(.65,'#170905da');
    falloff.addColorStop(1,'#17090500');
    pen.fillStyle=falloff;
    pen.fillRect(0,0,128,128);
    const shadeMap=new THREE.CanvasTexture(shade);
    function contact(x,z,width,depth){
      const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,depth),
        new THREE.MeshBasicMaterial({map:shadeMap,transparent:true,depthWrite:false}));
      mesh.rotation.x=-Math.PI/2;
      mesh.position.set(x,.003,z);
      scene.add(mesh);
      return mesh;
    }
    const baseShade=contact(0,-.55,6,4.93);
    const spots=Array.from({length:3},()=>contact(0,0,1.48,1.48));
    spots.forEach(spot=>spot.visible=false);

    const faces = [false,true].map(heads => makeCoinFaceTex(heads,invalidate));
    const coins = Array.from({length:3},()=>makeCoin(env,faces));
    coins.forEach(c => { c.visible = false; c.castShadow = true; c.receiveShadow = true; scene.add(c); });

    // Tilt the same shell mesh about its brass rim. The coins leave under the
    // front edge, then roll on their cylindrical edges and settle on one face.
    const clamp=x=>Math.min(1,Math.max(0,x));
    const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
    const still=matchMedia('(prefers-reduced-motion:reduce)');
    const directions=[-1,0,1];
    coins.forEach(c=>c.scale.setScalar(.74));
    const positions=directions.map((d,i)=>({x:d*1.39,z:i===1?2.82:2.26,yaw:d*.3}));
    let frame=0, disposed=false, start=0, result=null, callback=null;
    let tiltX=0,tiltZ=0,impulseTime=0,force=0, sideways=0;
    function poseShell(x,z,lift=0) {
      shell.rotation.set(x,0,z);
      // Support height of the elliptical outer ring including its brass tube.
      baseShade.material.opacity=.74-Math.min(.57,Math.hypot(x,z)*1.5);
      shell.position.y=.09+Math.hypot(2.065*Math.sin(x),2.574*Math.sin(z)*Math.cos(x))+lift;
    }
    function poseCoin(i,tilt,yaw,x,z,lift) {
      const coin=coins[i];
      coin.visible=true;
      coin.rotation.set(tilt,yaw,0,'YXZ');
      const support=.74*(.765*Math.abs(Math.cos(tilt))+.10*Math.abs(Math.sin(tilt)));
      coin.position.set(x,support+lift,z);
      const spot=spots[i];
      spot.visible=true;
      spot.position.set(x,.003,z);
      spot.material.opacity=.8/(1+5*lift+1.8*support);
      spot.scale.setScalar(1+.35*lift);
    }
    function restingFace(i) { return result[i] ? -Math.PI/2 : Math.PI/2; }
    function settle(){
      poseShell(0,0);
      positions.forEach(({x,z,yaw},i)=>poseCoin(i,restingFace(i),yaw,x,z,0));
    }
    function update(t){
      // No idle float. Motion follows a finger or the phone's acceleration.
      if (!callback) {
        const elapsed=(t-impulseTime)/1000;
        const decay=Math.exp(-elapsed*7)*Math.cos(elapsed*13);
        poseShell(tiltX*decay,tiltZ*decay);
        return elapsed < .75 && !!impulseTime;
      }
      const e=(t-start)/1000;
      const shake=Math.sin(Math.PI*clamp(e/.52));
      const pour=smooth((e-.32)/.36)*(1-smooth((e-1.04)/.36));
      poseShell(.12*shake*Math.cos(27*e)-.38*pour+tiltX*Math.exp(-e*12),
        (.15+.045*force)*shake*Math.sin(32*e)+tiltZ*Math.exp(-e*12),.1*pour);
      positions.forEach(({x,z,yaw},i)=>{
        const age=e-.57-[0,.11,.21][i];
        if(age<0) return;
        const u=clamp(age/.51), land=Math.max(0,age-.51);
        const slide=1-(1-clamp(age/.96))**2;
        const final=restingFace(i), sign=i===1?-1:1;
        const arc=4*u*(1-u);
        // Two diminishing rebounds, no reset of height or orientation at impact.
        const bounce=land<.23 ? .14*Math.sin(land/.23*Math.PI) :
          land<.37 ? .036*Math.sin((land-.23)/.14*Math.PI) : 0;
        const rock=.57*Math.cos(land*17)*(1-smooth(land/.55));
        const offset=u<1 ? .57+(1-u)*Math.PI*2 : rock;
        poseCoin(i,final+sign*offset,yaw+sign*3.8*(1-slide),
          x*slide+directions[i]*.44*(1-slide),1.02+(z-1.02)*slide,
          .31*(1-u)+(.42+force*.19)*arc+bounce);
      });
      if(e<1.88) return true;
      const done=callback;
      callback=null;
      settle();
      done();
      return false;
    }
    function draw(t) {
      frame=0;
      if(disposed) return;
      const again=update(t);
      renderer.render(scene,camera);
      if(again) invalidate();
    }
    function invalidate() {
      if (!frame && !disposed) frame=requestAnimationFrame(draw);
    }
    function nudge(angle,power) {
      if(callback||still.matches) return;
      force=clamp(power); sideways=Math.cos(angle)*force;
      tiltZ=-sideways*.16;
      tiltX=Math.sin(angle)*force*.12;
      impulseTime=performance.now();
      invalidate();
    }
    function toss(values,done) {
      if(callback || disposed) return;
      result=values.slice();
      callback=done;
      start=performance.now();
      if(start-impulseTime>700) { sideways=0; force=.35; tiltX=tiltZ=0; }
      impulseTime=0;
      positions.forEach((p,i)=>{
        p.x=directions[i]*1.39+sideways*.09+(Math.random()-.5)*.16;
        p.z=(i===1?2.82:2.26)+(Math.random()-.5)*.13;
        p.yaw=(Math.random()-.5)*1.8;
        spots[i].visible=coins[i].visible=false;
      });
      invalidate();
    }
    function showResult(values) {
      if(disposed) return;
      callback=null;
      result=values.slice();
      tiltX=tiltZ=impulseTime=0;
      settle();
      invalidate();
    }
    function resize(){
      const w=container.clientWidth,h=container.clientHeight;
      if(!w||!h) return;
      renderer.setSize(w,h,false);
      camera.aspect=w/h;
      camera.zoom=Math.min(1.13,camera.aspect*1.04);
      camera.updateProjectionMatrix();
      invalidate();
    }
    const observer = window.ResizeObserver && new ResizeObserver(resize);
    observer?.observe(container);
    window.addEventListener('resize',resize);
    resize();
    function dispose(){
      disposed=true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize',resize);
      scene.traverse(obj=>{
        obj.geometry?.dispose();
        if(obj.material) [obj.material].flat().forEach(mat=>{
          mat.map?.dispose();
          mat.dispose();
        });
      });
      target.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    }
    return {nudge,toss,showResult,dispose};
  };
})();
