// The screen and downloaded book share the same card and chapter ornaments.
// Each sheet is laid out in A4 points and rendered individually on the device.
(() => {
  "use strict";
  const W=595,H=842,L=44,R=W-L,width=R-L;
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
      box(0,0,W,6,wine);
      if(page>1){
        text("阅天 AI    /    "+title,L,36,11,wine,240);
        text(names,R,36,11,quiet,230,"right");
        rule(55);
      }
      rule(788);
      text(en?"Zi Wei Dou Shu   /   For reflection":"紫微斗数   ·   传统文化参考",L,809,10,quiet);
      text(num(page)+"   /   "+num(pages.length),R,809,12,wine,100,"right",true,"Georgia");
    }
    function page(draw) {
      const no=pages.length+1;
      pages.push([()=>{ctx.save();base(no);draw();ctx.restore();}]);
    }
    page(()=>{
      const gradient=ctx.createLinearGradient(0,0,W,160);
      gradient.addColorStop(0,"#822b21");gradient.addColorStop(1,"#470d17");
      box(0,0,W,229,gradient);
      if (image) {
        ctx.save();ctx.globalCompositeOperation="lighten";ctx.drawImage(image,W-245,2,223,223);ctx.restore();
      } else drawSeal(ctx,460,114,148,0,"#d6ad6d");
      ctx.strokeStyle="#c5935c";ctx.lineWidth=.6;ctx.strokeRect(12,12,W-24,205);
      text("阅天 AI   /   ZI WEI DOU SHU",L,56,12,"#efd098");
      text(title,L,106,36,"#fff3d7",306,"left",true,serif);
      text(names,L,159,18,"#ffeace",298);
      text(ageGap.text+stage,L,191,12,"#efd098",290);
      text(card.title,L,274,21,wine,width,"left",true,serif);
      text(en?"CONTENTS":"阅 读 目 录",L,324,12,quiet,250,"left",true);
      text(en?"Select a chapter":"点击章节跳转",R,324,10,quiet,210,"right");
      rule(344,gold);
      toc.forEach(({number,label,target},i)=>{
        const y=369+i*44;
        text(number,L+3,y,15,gold,35,"left",true,"Georgia");
        text(label,L+51,y,15,i===toc.length-1?jade:ink,width-108);
        text(num(target),R-3,y,13,quiet,36,"right",false,"Georgia");rule(y+21);
      });
    });
    card.sections.forEach((chapter,i)=>{
      const color=i%2?jade:wine;
      const fill=i%2?"#ebf3ef":"#f8efe4";
      toc.push({number:num(i+1),label:chapter.title,target:pages.length+1});
      font(17,true,serif);
      const lead=chapter.insight ? wrap(ctx,chapter.insight,width-42) : [];
      const start=lead.length ? 209+lead.length*26 : 170;
      let rows,size=15.5,leading;
      const paras=chapter.content.split(/\n+/).map(s=>s.trim()).filter(Boolean);
      for(;size>=13.5;size-=.5){
        font(size);
        rows=paras.flatMap(p=>wrap(ctx,p,width-2).map((value,j)=>({value,gap:j===0?11:0})));
        leading=Math.min(size*1.97,(767-start-11*paras.length)/Math.max(rows.length,1));
        if(leading>=size*1.62||size===13.5)break;
      }
      leading=Math.max(leading,size*1.62);
      // Overlong or English sections flow onto a continuation page, never a clipped canvas.
      let at=0;
      while(at<rows.length){
        const continued=at>0, y0=continued?166:start;
        let y=y0, group=[];
        while(at<rows.length && y+rows[at].gap+leading*.55<774){
          const row=rows[at++];y+=row.gap;group.push({value:row.value,y});y+=leading;
        }
        if (!group.length) throw new Error("Chapter exceeds page height");
        page(()=>{
          text("CHAPTER   "+num(i+1),L,89,11,gold,180,"left",true,"Georgia");
          text(chapter.title+(continued?(en?"  (cont.)":"   ·   续"):""),L,128,26,color,width-95,"left",true,serif);
          drawSeal(ctx,R-29,111,57,i,color);
          if(!continued && lead.length) {
            box(L,163,width,lead.length*26+18,fill);box(L,163,3,lead.length*26+18,color);
            lead.forEach((row,j)=>text(row,L+19,185+j*26,17,color,width-40,"left",true,serif));
          }
          group.forEach(row=>text(row.value,L,row.y,size,ink));
        });
      }
    });
    toc.push({number:"＋",label:en?"Two charts and scores":"两张命盘与四项评分",target:pages.length+1});
    page(()=>{
      text(en?"Chart comparison":"双盘对照",L,96,25,wine,width,"left",true,serif);
      text(ageGap.text,R,98,13,quiet,248,"right");
      const cell=(person,i)=>{
        const x=L+92+212*i;
        text((i?(en?"Her":"女方"):(en?"His":"男方"))+" · "+person.name,x,148,14,i?wine:jade,187,"left",true);
        text(person.datetime,x,171,11,quiet,187);
      };
      box(L,128,width,58,"#f4eadd");text(en?"Palace":"宫位",L+12,157,13,ink);cell(left,0);cell(right,1);
      const chart=p=>p.chart?.palaces||[];
      const label=s=>s?.name?.replace(/宫$/,"");
      const keys=["命","兄弟","夫妻","子女","财帛","疾厄","迁移","仆役","官禄","田宅","福德","父母"];
      keys.forEach((k,i)=>{
        const y=201+i*27;
        text(k+"宫",L+12,y,12,quiet,76);
        [left,right].forEach((person,side)=>{
          const p=chart(person).find(s=>({朋友:"仆役",交友:"仆役",事业:"官禄"}[label(s)]||label(s))===k);
          const stars=p?.majorStars?.map(s=>p.mutagens?.find(m=>m.startsWith(s+"化"))||s).join("、");
          const name=p ? (p.branch||"")+"  "+(stars || (Array.isArray(p.majorStars)?"无主星":"—")) : "—";
          text(name,L+92+212*side,y,12,side?wine:jade,188);
        });
        rule(y+13);
      });
      text(pair.relationDisplayTitle||pair.relationLabel,L,549,17,wine,315,"left",true,serif);
      text(pair.score+(en?" pts":" 分"),R,549,18,wine,125,"right",true);
      pair.dimensions.forEach(([name,score],i)=>{
        const y=587+30*i;
        text(name,L,y,13,ink,110);box(L+116,y-3,334,6,"#eee5db");box(L+116,y-3,334*score/100,6,i%2?jade:wine);
        text(score,R,y,14,ink,36,"right",true);
      });
      rule(706);
      text(en?"Main stars shown by palace. Scores are not probabilities.":"表中列出各宫主星。无主星的宫位仍可能有辅星。",L,730,11,quiet);
      text(en?"The four scores are averaged and rounded.":"总分取四项评分的平均值并四舍五入，不代表感情成功的概率。",L,754,11,quiet);
    });
    toc.forEach((item,i)=>links.push({x:L,y:348+i*44,w:width,h:42,num:item.target}));
    return {pages,links};
  }
  window.YuetianPairBook={emblem,layout};
})();