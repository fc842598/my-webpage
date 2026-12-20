export const mechanisms = [
  {id:'hammer',name:'大锤机关',icon:'🔨',price:20,reach:1.9,duration:540,description:'锤子摆下，敲倒前方的骨牌。'},
  {id:'ball',name:'滚珠机关',icon:'🔴',price:45,reach:3.5,duration:540,description:'小球沿地面滚动，接通较远的路线。'},
  {id:'spring',name:'弹簧飞球',icon:'🌀',price:80,reach:5.5,duration:740,description:'弹射小球飞越更大的空隙。'},
  {id:'seesaw',name:'跷跷板',icon:'⚖️',price:120,reach:6.3,duration:840,description:'踩下木板一端，把小球从另一端弹起。'},
  {id:'car',name:'冲锋小汽车',icon:'🚗',price:180,reach:7.2,duration:920,description:'小汽车沿地面加速，冲到下一块骨牌。'},
  {id:'cannon',name:'玩具球炮',icon:'🟢',price:260,reach:8.4,duration:1000,description:'发射绿色软球，划出高高的弧线。'},
  {id:'boulder',name:'巨型滚石',icon:'⚫',price:380,reach:9.8,duration:1150,description:'大石球滚动，把远处的骨牌撞倒。'},
  {id:'rocket',name:'小火箭',icon:'🚀',price:550,reach:12,duration:1100,description:'小火箭冲过长距离，撞向下一块骨牌。'},
  {id:'rainbow',name:'彩虹光束',icon:'🌈',price:800,reach:16,duration:1050,description:'开彩虹光束，远距离触发下一块骨牌。'},
  {id:'portal',name:'魔法传送门',icon:'✨',price:1200,reach:Infinity,duration:1250,description:'打开传送门，任意距离都能接通！'},
  {id:'blast',name:'爆破骨牌',icon:'💥',price:1350,reach:2.5,duration:280,description:'同时推倒两格内的骨牌。'},
  {id:'magnet',name:'磁铁',icon:'🧲',price:1500,reach:6,duration:680,description:'吸动前方的金属牌。'},
  {id:'lift',name:'升降机',icon:'🛗',price:1700,reach:6,duration:1100,description:'把连锁送往高处。'},
  {id:'drawbridge',name:'活动吊桥',icon:'🌉',price:1900,reach:6,duration:970,description:'踩下开关，放下吊桥。'},
  {id:'key',name:'钥匙',icon:'🔑',price:2100,reach:5,duration:810,description:'解锁闸门，触发另一端。'},
  {id:'delay',name:'延时骨牌',icon:'⏳',price:2400,reach:1,duration:575,description:'创造模式等 2 秒，计时关等四拍。'},
  {id:'train',name:'小火车',icon:'🚂',price:2800,reach:14,duration:1380,description:'沿轨道撞倒远处的牌。'}
];
export const gearInfo = id => mechanisms.find(item=>item.id===id);
const key='domino-playground-player-v1';
function load(){
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    return {
      coins:Number.isSafeInteger(stored?.coins) && stored.coins>=0 ? stored.coins : 0,
      owned:mechanisms.filter(item=>stored?.owned?.includes?.(item.id)).map(item=>item.id)
    };
  } catch { return {coins:0,owned:[]}; }
}
export class Shop {
  constructor(onUse,onTrial) {
    this.items=onTrial?mechanisms:mechanisms.slice(0,10);
    this.data=load();
    this.onUse=onUse;
    this.dialog=document.getElementById('shop');
    this.list=document.getElementById('shopItems');
    this.message=document.getElementById('shopMessage');
    this.buttons=new Map();
    for(const item of this.items) {
      const row=document.createElement('article');
      row.className='shop-item';
      const icon=document.createElement('span');
      icon.className='shop-icon';
      icon.textContent=item.icon;
      icon.setAttribute('aria-hidden','true');
      const description=document.createElement('div');
      const title=document.createElement('h3');
      title.textContent=item.name;
      const detail=document.createElement('p');
      detail.textContent=item.description;
      description.append(title,detail);
      const button=document.createElement('button');
      button.type='button';
      button.addEventListener('click',()=>{
        if(this.owns(item.id)) {
          this.dialog.close();
          this.onUse(item.id);
        } else if(this.data.coins>=item.price) {
          this.data.coins-=item.price;
          this.data.owned.push(item.id);
          const saved=this.update();
          this.message.textContent=item.name+'已解锁！'+(saved?'可反复使用。':'当前浏览器无法保存进度。');
        }
      });
      row.append(icon,description);
      if(onTrial){
        const trial=document.createElement('button');
        trial.textContent='试用';trial.className='trial';
        trial.setAttribute('aria-label','试用'+item.name);
        trial.onclick=()=>{this.dialog.close();onTrial(item.id);};
        row.append(trial);
      }
      row.append(button);
      this.list.append(row);
      this.buttons.set(item.id,button);
    }
    document.getElementById('shopOpen').addEventListener('click',()=>this.open());
    document.getElementById('shopClose').addEventListener('click',()=>this.dialog.close());
    this.render();
  }
  owns(id){return this.data.owned.includes(id);}
  open(){
    if(this.dialog.open) return;
    this.message.textContent='';
    this.list.scrollTop=0;
    this.render();
    this.dialog.showModal();
  }
  render(){
    document.getElementById('coins').textContent=this.data.coins;
    document.getElementById('wallet').setAttribute('aria-label','金币：'+this.data.coins);
    document.getElementById('shopCoins').textContent=this.data.coins;
    document.getElementById('shopProgress').textContent=this.items.filter(t=>this.owns(t.id)).length+'/'+this.items.length+' 已解锁';
    for(const item of this.items){
      const button=this.buttons.get(item.id);
      const owned=this.owns(item.id);
      button.textContent=owned?'去使用':item.price+' 金币';
      button.setAttribute('aria-label',item.name+'，'+button.textContent);
      button.classList.toggle('owned',owned);
      button.disabled=!owned && this.data.coins<item.price;
    }
  }
  update(){
    this.render();
    try {localStorage.setItem(key,JSON.stringify(this.data));return true;}
    catch {return false;}
  }
  reward(count){
    if(count<=0) return;
    this.data.coins=Math.min(Number.MAX_SAFE_INTEGER,this.data.coins+count);
    this.update();
    const wallet=document.getElementById('wallet');
    wallet.classList.remove('earned');
    void wallet.offsetWidth;
    wallet.classList.add('earned');
  }
}
