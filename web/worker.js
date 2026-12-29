// AIを別スレッドで動かすので、画面が固まらない
importScripts('ai.js');
const PIECES='IJLOSTZ';
const LEVEL={25:[1,4,0.25],50:[2,6,0.08],75:[6,8,0],100:[6,18,0]};
const ready=fetch('ai.wasm').then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b)).then(r=>r.instance.exports);
function setIO(io,d,depth,width){
 const id=p=>p?PIECES.indexOf(p):-1;
 io.fill(0);io.set(d.rows);io[24]=id(d.cur);io[25]=id(d.hold);io[26]=d.next.length;d.next.forEach((p,i)=>io[27+i]=id(p));
 io.set([d.b2b?1:0,d.ren,depth,width,d.ctx.push,d.ctx.wait?1:0,d.ctx.ren=='fire'?2:d.ctx.ren?1:0],32);
 d.weights.forEach((w,i)=>io[39+i]=Math.round(w*1000));
 io[60]=[...(d.bag||'')].reduce((m,p)=>m|1<<PIECES.indexOf(p),0)}
// 学習: Rustの探索で1ゲーム遊んで点数を返す
function playSolo(wasm,weights,q){
 let b=Array(24).fill(0),hold=null,i=0,b2b=false,ren=-1,total=0;
 for(let t=0;t<150;t++){
  const cur=q[i++],io=new Int32Array(wasm.memory.buffer,wasm.io_ptr(),64);
  setIO(io,{rows:b,cur,hold,next:q.slice(i,i+2),b2b,ren,weights,ctx:{push:0}},2,4);wasm.search();
  if(!io[50])return total+t*0.1;
  if(io[51]){if(!hold)i++;hold=cur}
  let n,a;[b,n]=aLock(b,[0,1,2,3].map(k=>[io[53+k*2],io[54+k*2]]));[a,b2b,ren]=attack(n,!!io[52],b2b,ren,b);total+=a;
  if(t%15==14){const g=1023^(1<<(Math.random()*10|0));b=b.slice(2).concat([g,g])}
 }
 return total+15}
onmessage=async e=>{
 try{
  if(e.data.type=='train'){const w=await ready;postMessage({id:e.data.id,score:playSolo(w,e.data.weights,e.data.q)});return}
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
  let path=[];
  if(mv)for(let k=mv.key;mv.prev.has(k);k=mv.prev.get(k)[0])path.unshift(mv.prev.get(k)[1]);
  postMessage({id:d.id,name,mv:mv&&{cells:mv.cells,hold:mv.hold,path}});
 }catch(err){postMessage({id:e.data.id,error:String(err)})}
};
