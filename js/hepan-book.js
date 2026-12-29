// The screen and downloaded book share the same card and chapter ornaments.
// Each sheet is laid out in portrait points and rendered individually on the device.
(() => {
  "use strict";
  const W=595,H=1130,L=38,R=W-L,width=R-L;
  const ink="#352823", wine="#872f27",jade="#225f58",gold="#ac7434",quiet="#776055",line="#e5d6c3";
  const sans='"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  const serif='"Songti SC","STSong","SimSun",serif';
  const num=n=>String(n).padStart(2,"0");
  const petals=i=>[8,5,6,4,9,7,10,12][i%8];
  function emblem(i) {
    const n=petals(i);
    return '<svg viewBox="-25 -25 50 50" class="hp-emblem" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1">'
      +Array.from({length:n},(_,k)=>'<ellipse cy="-9" rx="6.5" ry="12" transform="rotate('+360*k/n+')"/>').join("")
      +'<circle r="23.5" stroke-width=".55"/><circle r="3" fill="currentColor"/></svg>';
  }
  function drawSeal(ctx,x,y,size,i,color) {
    ctx.save();ctx.translate(x,y);ctx.scale(size/50,size/50);ctx.strokeStyle=color;ctx.lineWidth=.85;
    const n=petals(i);
    for(let k=0;k<n;k++){
      ctx.rotate(Math.PI*2/n);ctx.beginPath();ctx.ellipse(0,-9,6.5,12,0,0,Math.PI*2);ctx.stroke();
    }
    ctx.beginPath();ctx.arc(0,0,23.5,0,Math.PI*2);ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,3,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();ctx.restore();
  }
  function koiImage() {
    return new Promise(resolve=>{
      const image=new Image();
      const timer=setTimeout(()=>resolve(null),3000);
      image.onload=()=>{
        clearTimeout(timer);
        const disk=document.createElement("canvas");
        disk.width=disk.height=560;
        const brush=disk.getContext("2d");
        if (!brush) {resolve(null);return;}
        brush.drawImage(image,0,0,560,560);
        const fade=brush.createRadialGradient(280,280,222,280,280,278);
        fade.addColorStop(0,"#000");fade.addColorStop(1,"transparent");
        brush.globalCompositeOperation="destination-in";brush.fillStyle=fade;
        brush.fillRect(0,0,560,560);resolve(disk);
      };
      image.onerror=()=>{clearTimeout(timer);resolve(null);};
      image.src="../images/wentian-prototype-assets/hepan-koi.webp";
    });
  }
  // Break on measured characters so CJK text, punctuation and long names all fit.
  function wrap(ctx,text,max) {
    const lines=[];
    let current="";
    for(const ch of String(text)) {
      if (ch==="\n") {if (current) lines.push(current);current="";continue;}
      if(current && ctx.measureText(current+ch).width>max) {
        const chars=Array.from(current);
        const move=/^[，。！？、；：）”’》」]/.test(ch)||/[（“‘《「]$/.test(current);
        const carry=move && chars.length>1 ? chars.pop() : "";
        lines.push(chars.join("")); current=carry;
      }
      current+=ch;
    }
    if(current) lines.push(current);
    return lines;
  }
  // Layered ink washes, seeded by chapter so downloads keep the same artwork.
  function landscape(c,i,y,h) {
    c.save();c.translate(0,y);c.scale(1,h/210);
    let seed=771+i*451;
    const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    const color=["#904635","#20635c","#3b5670","#88552a","#633847","#29615d","#725238","#46566b"][i%8];
    const wash=c.createLinearGradient(0,0,0,210);
    wash.addColorStop(0,color+"28");wash.addColorStop(.6,"#ffedcc");wash.addColorStop(1,"#fffdf8");
    c.fillStyle=wash;c.fillRect(0,0,W,210);
    const sun=350+rand()*143;
    c.fillStyle=i%2?"#fffdec":"#d87647";c.beginPath();c.arc(sun,77,35,0,7);c.fill();
    for(let k=0;k<5;k++){
      let drift=0;
      c.beginPath();c.moveTo(0,168);
      const phase=rand()*9;
      for(let x=0;x<=W;x++){
        drift=drift*.95+(rand()-.5)*3;
        const u=x/W;
        const v=94+k*16+Math.sin(phase+u*13)*17+9*Math.sin(u*26+phase)+drift-35*Math.pow(Math.abs(u-.61)*1.6,3);
        c.lineTo(x,Math.min(v,165));
      }
      c.lineTo(W,168);c.closePath();
      const g=c.createLinearGradient(0,62+k*17,0,173);
      g.addColorStop(0,color);g.addColorStop(1,color+"08");c.globalAlpha=.24+k*.15;c.fillStyle=g;c.fill();
    }
    c.fillStyle=color;
    for(let j=0;j<150;j++){
      c.globalAlpha=.15*rand();c.fillRect(rand()*W,167+rand()*35,rand()*47,1);
    }
    c.globalAlpha=.95;c.strokeStyle=color;c.lineWidth=1.6;
    for(let j=0;j<5;j++){
      const x=245+rand()*115,t=29+rand()*52,r=4+rand()*6;
      c.beginPath();c.moveTo(x-r,t-2);c.quadraticCurveTo(x-3,t-3,x,t+3);c.quadraticCurveTo(x+1,t-2,x+r,t-5);c.stroke();
    }
    c.translate(114+rand()*330,181);
    c.beginPath();c.moveTo(-27,-5);c.quadraticCurveTo(0,0,29,-6);c.lineTo(19,1);c.lineTo(-19,1);c.fill();
    c.fillStyle="#b16a38";c.beginPath();c.moveTo(0,-43);c.lineTo(0,-7);c.lineTo(-16,-6);c.quadraticCurveTo(-7,-16,0,-43);c.fill();
    c.restore();
  }
  // A small botanical vignette at the end of each chapter.
  function branch(c,i) {
    c.save();
    c.translate(i%2?W:0,1022);c.scale(i%2?-1:1,1);
    const ink=i%2?"#215953":"#65382d";
    let seed=i+98;
    const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    function twig(x,y,angle,length,level){
      c.save();c.translate(x,y);c.rotate(angle);
      c.strokeStyle=ink;c.lineWidth=level*1.5;c.lineCap="round";
      c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(length*.54,9,length,0);c.stroke();
      if(level>1){
        twig(length,0,rand()*.7-.26,length*.8,level-1);
        twig(length*.64,4,-.65+rand()*.28,length*.65,level-1);
      }else{
        for(let j=0;j<4;j++){
          c.save();c.translate(length*(.35+j*.21),1);c.rotate((j%2?-1:1)*(.25+rand()*.67));
          c.globalAlpha=.45+rand()*.5;
          if(i%2){
            c.fillStyle=ink;c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(21,-9,53,4);c.quadraticCurveTo(24,4,0,0);c.fill();
          }else{
            c.fillStyle=j%2?"#cb5545":"#9a2b27";
            for(let k=0;k<5;k++){c.rotate(Math.PI*.4);c.beginPath();c.ellipse(6,0,6,4,0,0,Math.PI*2);c.fill();}
            c.fillStyle="#ffd68e";c.beginPath();c.arc(0,0,3,0,7);c.fill();
          }
          c.restore();
        }
      }
      c.restore();
    }
    twig(-33,0,-.18,123,3);c.restore();
  }
  async function layout(ctx,pair,card,en) {
    const image=await koiImage();
    const pages=[],links=[],toc=[];
    const {left,right,ageGap}=pair;
    const names=left.name+"  ×  "+right.name;
    const title=en?"Relationship Report":"双人合盘报告";
    const stage=en ? "" : pair.relationshipStage && pair.relationshipStage!=="综合" ? "   ·   "+pair.relationshipStage : "";
    const font=(size,bold=false,face=sans)=>{ctx.font=(bold?"600 ":"")+size+"px "+face;};
    function text(value,x,y,size,color=ink,max=width,align="left",bold=false,face=sans) {
      font(size,bold,face);ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";
      ctx.fillText(String(value||""),x,y,max);
    }
    function box(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
    function rule(y,color=line){box(L,y,width,.8,color);}
    function base(page) {
      box(0,0,W,H,"#fffdf8");
      rule(1060);
      text(names,L,1091,18,quiet,320);
      text((page>2?(en?"Index   ":"目录    "):"")+num(page)+"   /   "+num(pages.length),R,1091,19,wine,172,"right",true,"Georgia");
    }
    function page(draw) {
      const no=pages.length+1;
      pages.push([()=>{ctx.save();base(no);draw();ctx.restore();}]);
    }
    page(()=>{
      const gradient=ctx.createLinearGradient(0,0,W,550);
      gradient.addColorStop(0,"#962f20");gradient.addColorStop(1,"#390d17");
      box(0,0,W,H,gradient);
      ctx.strokeStyle="#c5935c";ctx.lineWidth=1;ctx.strokeRect(20,20,W-40,H-40);
      const center=(v,y,n,c="#fff1cf")=>text(v,W/2,y,n,c,width,"center",true,serif);
      center("阅 天 AI    ·    紫 微 斗 数",102,21,"#efc389");
      if(image){ctx.save();ctx.globalCompositeOperation="lighten";ctx.drawImage(image,65,158,465,465);ctx.restore();}
      else drawSeal(ctx,W/2,390,330,0,"#eba973");
      center(title,700,54);center(names,801,33);
      center(ageGap.text+stage,869,23,"#f2c891");
      box(266,934,63,1,"#e1ae6a");
      center(card.title,995,26);
    });
    page(()=>{
      landscape(ctx,1,0,206);
      text(en?"Contents":"目 录",L,269,43,wine,240,"left",true,serif);
      text(en?"Select a chapter":"点击章节跳转",R,274,20,quiet,230,"right");
      rule(322,gold);
      toc.forEach(({number,label,target},i)=>{
        const y=360+i*78;
        text(number,L,y,23,gold,44,"left",true,"Georgia");
        text(label,L+68,y,27,i===8?jade:ink,width-135);
        text(num(target),R,y,22,quiet,48,"right",false,"Georgia");rule(y+37);
      });
    });
    card.sections.forEach((chapter,i)=>{
      const color=i%2?jade:wine;
      toc.push({number:num(i+1),label:chapter.title,target:pages.length+1});
      font(29,true,serif);
      const insight=chapter.insight||"";
      let lead=wrap(ctx,insight,width-32);
      if(!en && lead.length===2){
        const cuts=Array.from(insight,(_,n)=>n+1).filter(n=>n>=5 && n<=insight.length-5
          && !/^[，。！？、；：）”’》」]/.test(insight.slice(n)) && !/[（“‘《「]$/.test(insight.slice(0,n))
          && [insight.slice(0,n),insight.slice(n)].every(t=>ctx.measureText(t).width<=width-32));
        const cost=n=>Math.abs(n-insight.length/2)-(/[，；、]/.test(insight[n-1])?5:0);
        const n=cuts.sort((a,b)=>cost(a)-cost(b))[0];
        if(n)lead=[insight.slice(0,n),insight.slice(n)];
      }
      const start=285+lead.length*43;
      font(26);
      const rows=chapter.content.split(/\n+/).filter(Boolean).flatMap(p=>wrap(ctx,p.trim(),width).map((value,j)=>({value,gap:j===0?19:0})));
      const height=(a,b)=>rows.slice(a,b).reduce((n,row)=>n+row.gap+45,0);
      let at=0;
      while(at<rows.length){
        const continued=at>0, y0=continued?112:start;
        const space=1046-y0;
        let end=at;
        while(end<rows.length && height(at,end+1)<=space)end++;
        if(end===at)throw new Error("Chapter exceeds page height");
        if(end<rows.length){
          // Balance the last two pages, preferring paragraph boundaries.
          const target=Math.min(space,(height(at,rows.length)+space-934)/2);
          let best=Infinity,endChoice=0;
          for(let b=at+2;b<=end;b++){
            if(rows.length-b<2)continue;
            const penalty=Math.abs(height(at,b)-target)+(rows[b].gap?0:82)
              +(height(b,rows.length)>934 && height(end,rows.length)<=934?1000:0)
              +(rows[b+1]?.gap||rows[b-1].gap?130:0);
            if(penalty<best){best=penalty;endChoice=b;}
          }
          if(endChoice)end=endChoice;
        }
        const group=rows.slice(at,end),bottom=y0+height(at,end);
        at=end;
        page(()=>{
          if(!continued){
            landscape(ctx,i,0,188);
            const veil=ctx.createLinearGradient(0,0,357,0);
            veil.addColorStop(0,"#fffdf8f5");veil.addColorStop(.56,"#fffdf8bd");veil.addColorStop(1,"#fffdf800");
            box(0,0,357,188,veil);
            text("CHAPTER    "+num(i+1),L,44,17,color,190,"left",true,"Georgia");
            text(chapter.title,L,94,37,ink,330,"left",true,serif);
            box(L,224,4,lead.length*43,gold);
            lead.forEach((row,j)=>text(row,L+26,246+j*43,29,color,width-32,"left",true,serif));
          }else{
            text(num(i+1)+"    "+chapter.title,L,56,25,color,width-85,"left",true,serif);
            drawSeal(ctx,R-24,53,46,i,color);rule(96);
          }
          let y=y0;
          for(const row of group){y+=row.gap;text(row.value,L,y+21,26);y+=45;}
          if(bottom<825 && continued)branch(ctx,i);
          else if(bottom<940)drawSeal(ctx,W/2,(bottom+1050)/2,44,i,gold);
        });
      }
    });
      toc.push({number:"＋",label:en?"Two charts and scores":"两张命盘与四项评分",target:pages.length+1});
    page(()=>{
      text(en?"Chart comparison":"双盘对照",L,75,38,wine,280,"left",true,serif);
      text(ageGap.text,R,79,20,quiet,262,"right");
      const cell=(person,i)=>{
        const x=L+100+214*i;
        text((i?(en?"Her":"女方"):(en?"His":"男方"))+" · "+person.name,x,164,23,i?wine:jade,196,"left",true);
        text(person.datetime,x,201,18,quiet,196);
      };
      box(L,126,width,100,"#f4eadd");text(en?"Palace":"宫位",L+10,175,21,ink);cell(left,0);cell(right,1);
      const chart=p=>p.chart?.palaces||[];
      const label=s=>s?.name?.replace(/宫$/,"");
      const keys=["命","兄弟","夫妻","子女","财帛","疾厄","迁移","仆役","官禄","田宅","福德","父母"];
      keys.forEach((k,i)=>{
        const y=260+i*55;
        text(k+"宫",L+10,y,22,quiet,76);
        [left,right].forEach((person,side)=>{
          const p=chart(person).find(s=>({朋友:"仆役",交友:"仆役",事业:"官禄"}[label(s)]||label(s))===k);
          const stars=p?.majorStars?.map(s=>p.mutagens?.find(m=>m.startsWith(s+"化"))||s).join("、");
          const name=p ? (p.branch||"")+"  "+(stars || (Array.isArray(p.majorStars)?"无主星":"—")) : "—";
          text(name,L+100+214*side,y,22,side?wine:jade,188);
        });
        rule(y+27);
      });
      text(en?"Main stars by palace":"表中列出各宫主星，空宫仍可能有辅星。",L,993,21,quiet);
    });
    page(()=>{
      landscape(ctx,7,0,228);
      text(pair.relationDisplayTitle||pair.relationLabel,L,330,37,wine,315,"left",true,serif);
      text(pair.score+(en?" pts":" 分"),R,330,38,wine,156,"right",true);
      pair.dimensions.forEach(([name,score],i)=>{
        const y=450+116*i;
        text(name,L,y,26,ink,width-85);box(L,y+31,width,9,"#eee5db");box(L,y+31,width*score/100,9,i%2?jade:wine);
        text(score,R,y,25,ink,65,"right",true);
      });
      rule(908);
      text(en?"The four scores are averaged and rounded.":"总分取四项评分的平均值并四舍五入。",L,960,20,quiet);
      text(en?"For reflection only.":"分数不代表感情成功的概率，仅供文化参考。",L,998,20,quiet);
    });
    toc.forEach((item,i)=>links.push({from:2,x:L,y:322+i*78,w:width,h:76,num:item.target}));
    links.push({from:1,x:0,y:0,w:W,h:H,num:2});
    for(let from=3;from<=pages.length;from++) links.push({from,x:R-184,y:1060,w:196,h:65,num:2});
    return {pages,links};
  }
  window.YuetianPairBook={emblem,layout};
})();