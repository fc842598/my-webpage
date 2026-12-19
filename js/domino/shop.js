export const mechanisms = [
  {id:'hammer',name:'大锤机关',icon:'🔨',price:20,reach:1.9,description:'锤子摆下，敲倒前方的骨牌。'},
  {id:'ball',name:'滚珠机关',icon:'🔴',price:45,reach:3.5,description:'小球沿地面滚动，接通较远的路线。'},
  {id:'spring',name:'弹簧飞球',icon:'🌀',price:80,reach:5.5,description:'弹射小球飞越更大的空隙。'}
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
  constructor(onUse) {
    this.data=load();
    this.onUse=onUse;
    this.dialog=document.getElementById('shop');
    this.list=document.getElementById('shopItems');
    this.message=document.getElementById('shopMessage');
    this.buttons=new Map();
    for(const item of mechanisms) {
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
      row.append(icon,description,button);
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
    this.render();
    this.dialog.showModal();
  }
  render(){
    document.getElementById('coins').textContent=this.data.coins;
    document.getElementById('wallet').setAttribute('aria-label','金币：'+this.data.coins);
    document.getElementById('shopCoins').textContent=this.data.coins;
    for(const item of mechanisms){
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
