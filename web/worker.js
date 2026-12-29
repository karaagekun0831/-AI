// AIを別スレッドで動かすので、画面が固まらない
importScripts('ai.js');
const PIECES='IJLOSTZ';
const LEVEL={25:[1,4,0.25],50:[2,6,0.08],75:[6,8,0],100:[6,18,0]};
const ready=fetch('ai.wasm').then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b)).then(r=>r.instance.exports);
function setIO(io,d,depth,width){
 const id=p=>p?PIECES.indexOf(p):-1;
 io.fill(0);io.set(d.rows);io[24]=id(d.cur);io[25]=id(d.hold);io[26]=d.next.length;d.next.forEach((p,i)=>io[27+i]=id(p));
 io.set([d.b2b?1:0,d.ren,depth,width,d.ctx.push,d.ctx.wait?1:0,d.ctx.ren=='fire'?2:d.ctx.ren?1:0],32);
 d.weights.forEach((w,i)=>io[i<10?39+i:51+i]=Math.round(w*1000));
 io[60]=[...(d.bag||'')].reduce((m,p)=>m|1<<PIECES.indexOf(p),0)}
// 1手打つ(学習と測定用)。置けなければfalse
function step(wasm,p,depth,width){
 const cur=p.q[p.i++],io=new Int32Array(wasm.memory.buffer,wasm.io_ptr(),64);
 setIO(io,{rows:p.b,cur,hold:p.hold,next:p.q.slice(p.i,p.i+depth-1),b2b:p.b2b,ren:p.ren,weights:p.w,ctx:{push:0}},depth,width);wasm.search();
 if(!io[50])return false;
 if(io[51]){if(!p.hold)p.i++;p.hold=cur}
 let n,a;[p.b,n]=aLock(p.b,[0,1,2,3].map(k=>[io[53+k*2],io[54+k*2]]));[a,p.b2b,p.ren]=attack(n,!!io[52],p.b2b,p.ren,p.b);
 p.atk+=a;p.n++;p.out=n?0:-1;p.send=a;return true}
const newPlayer=(w,q)=>({w,q,b:Array(24).fill(0),hold:null,i:0,b2b:false,ren:-1,atk:0,n:0,pend:0});
// 対戦形式の学習: お邪魔を送り合い、勝ちと火力で点数をつける
function playVs(wasm,w,opp,q){
 const ps=[newPlayer(w,q),newPlayer(opp,q)];
 for(let t=0;t<120;t++)for(let k=0;k<2;k++){const p=ps[k],o=ps[1-k];
  if(!step(wasm,p,2,4))return (k?40:-40)+ps[0].atk-ps[1].atk*0.5;
  const cut=Math.min(p.send,p.pend);p.pend-=cut;o.pend+=p.send-cut;
  if(p.out&&p.pend){const g=1023^(1<<(Math.random()*10|0)),m=Math.min(p.pend,8);p.b=p.b.slice(m).concat(Array(m).fill(g));p.pend-=m}}
 return ps[0].atk-ps[1].atk*0.5}
onmessage=async e=>{
 try{
  if(e.data.type=='train'){const w=await ready;postMessage({id:e.data.id,score:playVs(w,e.data.weights,e.data.opp,e.data.q)});return}
  if(e.data.type=='bench'){const w=await ready,p=newPlayer(e.data.weights,e.data.q);let alive=true;
   while(alive&&p.n<200){alive=step(w,p,6,18);if(alive&&p.n%14==0){const g=1023^(1<<(p.n/14%10));p.b=p.b.slice(2).concat([g,g])}}
   postMessage({id:e.data.id,atk:p.atk,n:p.n});return}
  const d=e.data,wasm=await ready,lv=+d.level;
  let [depth,width,miss]=LEVEL[lv];
  if(Math.random()<miss){depth=1;width=1}
  let mv=null,name=null;
  if(lv>=75){mv=pcFind(d.rows,d.cur,d.hold,d.next);if(mv)name='pc'}
  if(!mv&&d.opening){mv=pcOpen(d.rows,d.cur,d.hold,d.next);if(mv)name='pc'}
  if(!mv&&lv>=50&&!d.ctx.ren){mv=book(d.rows,d.cur,d.hold,d.next,d.book);if(mv)name=mv.name}
  if(!mv){
   const io=new Int32Array(wasm.memory.buffer,wasm.io_ptr(),64);
   setIO(io,lv>=75?d:{...d,bag:''},depth,width);
   wasm.search();
   if(io[50]){
    const hold=!!io[51],cells=[0,1,2,3].map(k=>[io[53+k*2],io[54+k*2]]);
    const piece=hold?(d.hold||d.next[0]):d.cur,m=places(d.rows,piece,true).find(m=>sig(m.cells)==sig(cells));
    if(m)mv={cells,hold,tspin:!!io[52],key:m.key,prev:m.prev};
   }
  }
  // 良い手がなくても、置ける場所が残っていれば続ける
  if(!mv){const low=m=>Math.max(...m.cells.map(c=>c[1]));const m=places(d.rows,d.cur,true).sort((a,b)=>low(b)-low(a))[0];
   if(m)mv={cells:m.cells,hold:false,tspin:m.tspin,key:m.key,prev:m.prev}}
  let path=[];
  if(mv)for(let k=mv.key;mv.prev.has(k);k=mv.prev.get(k)[0])path.unshift(mv.prev.get(k)[1]);
  postMessage({id:d.id,name,mv:mv&&{cells:mv.cells,hold:mv.hold,path}});
 }catch(err){postMessage({id:e.data.id,error:String(err)})}
};
