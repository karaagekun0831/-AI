// AIを別スレッドで動かすので、画面が固まらない
importScripts('ai.js');
const PIECES='IJLOSTZ';
const LEVEL={25:[1,4,0.25],50:[2,6,0.08],75:[3,9,0],100:[5,14,0]};
const ready=fetch('ai.wasm').then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b)).then(r=>r.instance.exports);
onmessage=async e=>{
 try{
  const d=e.data,wasm=await ready,lv=+d.level;
  let [depth,width,miss]=LEVEL[lv];
  if(Math.random()<miss){depth=1;width=1}
  let mv=null,name=null;
  if(lv>=75){mv=pcFind(d.rows,d.cur,d.hold,d.next);if(mv)name='pc'}
  if(!mv&&d.opening){mv=pcOpen(d.rows,d.cur,d.hold,d.next);if(mv)name='pc'}
  if(!mv&&lv>=50&&!d.ctx.ren){mv=book(d.rows,d.cur,d.hold,d.next,d.book);if(mv)name=mv.name}
  if(!mv){
   const io=new Int32Array(wasm.memory.buffer,wasm.io_ptr(),64),id=p=>p?PIECES.indexOf(p):-1;
   io.set(d.rows);io[24]=id(d.cur);io[25]=id(d.hold);io[26]=d.next.length;d.next.forEach((p,i)=>io[27+i]=id(p));
   io.set([d.b2b?1:0,d.ren,depth,width,d.ctx.push,d.ctx.wait?1:0,d.ctx.ren=='fire'?2:d.ctx.ren?1:0],32);
   d.weights.forEach((w,i)=>io[39+i]=Math.round(w*1000));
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
