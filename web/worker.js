// AIを別スレッドで動かすので、画面が固まらない
importScripts('ai.js?v=53');
const PIECES='IJLOSTZ';
const LEVEL={25:[1,4,0.25],50:[2,6,0.08],75:[6,8,0],100:[6,18,0]};
const ready=fetch('ai.wasm?v=53').then(r=>r.arrayBuffer()).then(b=>WebAssembly.instantiate(b)).then(r=>r.instance.exports);
let PAT=[]; // 対戦から見つけた地形
function setIO(io,d,depth,width){
 const id=p=>p?PIECES.indexOf(p):-1;
 io.fill(0);io.set(d.rows);io[98]=d.style||0;
 const pat=(d.patterns||PAT).slice(0,48);io[99]=pat.length;pat.forEach((k,i)=>io[100+i]=k);io[24]=id(d.cur);io[25]=id(d.hold);io[26]=Math.min(5,d.next.length);d.next.slice(0,5).forEach((p,i)=>io[27+i]=id(p));
 io.set([d.b2b?1:0,d.ren,depth,width,d.ctx.push,d.ctx.wait?1:0,d.ctx.ren=='fire'?2:d.ctx.ren?1:0],32);
 d.weights.forEach((w,i)=>io[i<10?39+i:i<13?51+i:i<24?135+i:136+i]=Math.round(w*1000));
 io[84]=d.ctx.kill?1:0;io[85]=d.b2bn||0;io[83]=d.garbage||0;
 io[60]=[...(d.bag||'')].reduce((m,p)=>m|1<<PIECES.indexOf(p),0)}
// 1手打つ(学習と測定用)。置けなければfalse
function step(wasm,p,depth,width){
 const cur=p.q[p.i++],io=new Int32Array(wasm.memory.buffer,wasm.io_ptr(),192);
 setIO(io,{rows:p.b,cur,hold:p.hold,next:p.q.slice(p.i,p.i+depth-1),b2b:p.b2b,ren:p.ren,weights:p.w,ctx:{push:0}},depth,width);wasm.search();
 if(!io[50]){ // Rustが手を返さないときは、置ける一番低い場所に置いて続ける
  const low=m=>Math.max(...m.cells.map(c=>c[1])),m=places(p.b,cur,true).filter(m=>m.cells.some(c=>c[1]>=4)).sort((a,b)=>low(b)-low(a))[0];
  if(!m)return false;p.miss=(p.miss||0)+1;io[50]=1;io[51]=0;io[52]=0;m.cells.forEach(([x,y],k)=>{io[53+k*2]=x;io[54+k*2]=y})}
 if(io[51]){if(!p.hold)p.i++;p.hold=cur}
 let n,a;const before=p.b,cs=[0,1,2,3].map(k=>[io[53+k*2],io[54+k*2]]),ts=!!io[52];[p.b,n]=aLock(p.b,[0,1,2,3].map(k=>[io[53+k*2],io[54+k*2]]));[a,p.b2b,p.ren]=attack(n,!!io[52],p.b2b,p.ren,p.b);
 p.x=Math.min(...[0,1,2,3].map(k=>io[53+k*2]));p.won=donationStep(p,before,cs,p.b,n,ts);p.atk+=a;p.lines=(p.lines||0)+n;p.n++;p.out=n?0:-1;p.send=a;return true}
const newPlayer=(w,q)=>({w,q,b:Array(24).fill(0),hold:null,i:0,b2b:false,ren:-1,atk:0,n:0,pend:0});
// 対戦形式の学習。大きな火力につながった地形も持ち帰る
function playVs(wasm,w,opp,q){
 const ps=[newPlayer(w,q),newPlayer(opp,q)],hist=[],atks=[],found={};
 const end=win=>({score:(win>0?40:win<0?-40:0)+ps[0].atk-ps[1].atk*0.5,win:win||Math.sign(ps[0].atk-ps[1].atk),found});
 for(let t=0;t<125;t++)for(let k=0;k<2;k++){const p=ps[k],o=ps[1-k];
  if(k==0){hist.push(p.b.slice());if(hist.length>4)hist.shift()}
  if(!step(wasm,p,2,4))return end(k?1:-1);
  if(p.won)for(const key of p.won)found[key]=Math.max(found[key]||0,60); /* 成功したドネイトは高く評価 */
  if(k==0){atks.push(p.send);if(atks.length>4)atks.shift()}
  if(false){const q=patternScore(atks,hist[0],p.b);for(let x=Math.max(0,p.x-1);x<=Math.min(6,p.x);x++){const key=patternKey(hist[0],x);if(key)found[key]=Math.max(found[key]||0,q)}}
  const cut=Math.min(p.send,p.pend);p.pend-=cut;o.pend+=p.send-cut;
  if(p.out&&p.pend){const g=1023^(1<<(Math.random()*10|0)),m=Math.min(p.pend,8);p.b=p.b.slice(m).concat(Array(m).fill(g));p.pend-=m}}
 return end(0)}
const hints={};
function fromIO(io,d){ // Rustの答えを、操作手順つきの手にする
 if(!io[50])return null;
 const hold=!!io[51],cells=[0,1,2,3].map(k=>[io[53+k*2],io[54+k*2]]);
 const m=places(d.rows,hold?(d.hold||d.next[0]):d.cur,true).find(m=>sig(m.cells)==sig(cells));
 return m?{cells,hold,tspin:!!io[52],key:m.key,prev:m.prev}:null}
function rustPC(wasm,d){const io=new Int32Array(wasm.memory.buffer,wasm.io_ptr(),192);
 setIO(io,{...d,ctx:{push:0},weights:[]},1,1);wasm.pc();return fromIO(io,d)}
// 相手が2手以内に送れそうな火力
function oppAttack(o){let best=0;
 for(const p of [o.cur,o.hold||o.next[0]]){if(!p)continue;for(const m of places(o.rows,p,true)){
  const [nb,n]=aLock(o.rows,m.cells),[a,bb,rn]=attack(n,m.tspin,o.b2b,o.ren,nb);let v=a;
  for(const m2 of places(nb,o.next[p==o.cur?0:1]||o.cur,false)){const [b2,n2]=aLock(nb,m2.cells);v=Math.max(v,a+attack(n2,false,bb,rn,b2)[0])}
  best=Math.max(best,v)}}
 return best}
const plans={}; // 前の手で読んだ続き
const states={};
// かんたん評価は、ここで完結する (Rustを使わない)
function runSimple(d,lv){
 const st=states[d.who]=states[d.who]||{};let m=null,name=null,mode='atk';
 // 開幕TD: 2ライン以上のT-Spinが撃てるなら、お邪魔が来ていても撃つ
 if(d.td&&d.early&&[d.cur,d.hold||d.next[0]].includes('T')){const t=places(d.rows,'T',true).find(v=>v.tspin&&aLock(d.rows,v.cells)[1]>=2);
  if(t){m={cells:t.cells,hold:d.cur!='T',tspin:true};return postMessage({id:d.id,mode,note:'開幕TDを発火します',mv:withPath(d.rows,d,m)})}}
 if(d.opening){const r=pcSolve(d.rows,d.cur,d.hold,d.next,true,d.bag,1);if(r){m=r;name='pc';mode='pc'}}
 if(!m&&d.book&&d.book!='none'){const r=book(d.rows,d.cur,d.hold,d.next,d.book,false,true);if(r){m=r;name=r.name}}
 if(!m){const c=decide(d,st);mode=c.mode;
  if(c.move){m=c.move;name='pc'}
  else{m=simpleThink(d.rows,d.cur,d.hold,d.next,d.b2b,d.ren,{mode:c.mode,fire:c.fire,garbage:d.garbage,pats:new Set(d.patterns||[])},d.next.length>5?(lv>=100?9:7):(lv>=100?6:5),d.next.length>5?16:(lv>=100?24:18),c.w,st.plan);st.plan=m&&m.plan}}
 postMessage({id:d.id,name,mode,mv:m&&withPath(d.rows,d,m)})}
onmessage=async e=>{
 try{
  if(e.data.type=='sga'){const v=e.data.g,r=soloGame(v,e.data.seed,90);postMessage({id:e.data.id,score:r.dead?-100+r.alive*20:r.apm+donateTest(v)*8,apm:r.apm});return}
  if(e.data.simple&&!e.data.type&&+e.data.level>=75&&!(e.data.ctx&&e.data.ctx.ren))return runSimple(e.data,+e.data.level);
  if(e.data.patterns)PAT=e.data.patterns;
  if(e.data.type=='solo'){const w=await ready,p=newPlayer(e.data.weights,e.data.q);let alive=true;
   while(alive&&p.n<125)alive=step(w,p,2,4);
   postMessage({id:e.data.id,score:p.atk*0.6-(alive?0:40),win:0,found:{}});return}
  if(e.data.type=='train'){const w=await ready;postMessage({id:e.data.id,...playVs(w,e.data.weights,e.data.opp,e.data.q)});return}
  if(e.data.type=='bench'){const w=await ready,p=newPlayer(e.data.weights,e.data.q);let alive=true;
   while(e.data.simple&&alive&&p.n<300){const cur=p.q[p.i++],m=simpleThink(p.b,cur,p.hold,p.q.slice(p.i,p.i+5),p.b2b,p.ren,null,5,8);
    if(!m){alive=false;break}if(m.hold){if(!p.hold)p.i++;p.hold=cur}let n,a;[p.b,n]=aLock(p.b,m.cells);[a,p.b2b,p.ren]=attack(n,m.tspin,p.b2b,p.ren,p.b);p.atk+=a;p.lines=(p.lines||0)+n;p.n++;if(p.n%5==0)postMessage({progress:p.n})}
   while(!e.data.simple&&alive&&p.n<300){alive=step(w,p,4,8);if(p.n%5==0)postMessage({progress:p.n});if(alive&&p.n%14==0){const g=1023^(1<<(p.n/14%10));p.b=p.b.slice(2).concat([g,g])}}
   postMessage({id:e.data.id,atk:p.atk,n:p.n,lines:p.lines||0,miss:p.miss||0});return}
  const d=e.data,wasm=await ready,lv=+d.level;
  let [depth,width,miss]=LEVEL[lv];
  if(Math.random()<miss&&!d.ctx.ren){depth=1;width=1}
  if(d.ctx.ren=='fire'){depth=6;width=Math.max(width,8)*3} // 連鎖中は広く読んで途切れさせない
  // お邪魔が多いときは、読む幅を倍にして掘り方を探す
  if(lv>=75&&d.garbage>=2)width*=2;
  let mv=null,name=null,note='';
  const height=r=>{const y=r.findIndex(v=>v);return y<0?0:24-y};
  if(lv>=75&&d.opp&&!d.simple){ // 相手を読む
   const inc=oppAttack(d.opp),me=height(d.rows);
   if(rustPC(wasm,d.opp)){d.ctx.push=8;d.ctx.wait=false;note='相手のパフェを邪魔します'}
   else if(me+d.pending+inc>=17){d.ctx.wait=false;d.ctx.push=4;note='危険なので相殺します'}
   else if((d.pending>0||inc>=4)&&me+d.pending+inc<=15){d.ctx.wait=true;d.ctx.push=0;note='相殺を外すために積んでいます'}
  }
  // 1) DPCの形 → 2) パフェ → 3) テンプレ
  // 開幕TD: 撃つまではテンプレを固定する (お邪魔待ちやパフェ探索より先)
  if(!mv&&d.td&&d.early&&!d.cleared){mv=book(d.rows,d.cur,d.hold,d.next,d.book,false,true);if(mv)name=mv.name}
  // 開幕TD: 2ライン以上のT-Spinが撃てるなら、必ず撃つ
  if(!mv&&!d.ctx.ren&&!d.opening&&(d.td&&d.early||lv>=75&&(!d.ctx.wait||d.shapes&&d.shapes.length&&d.pending==0))&&(d.cur=='T'||(d.hold||d.next[0])=='T')){
   const t=places(d.rows,'T',true).filter(m=>m.tspin).map(m=>({m,n:aLock(d.rows,m.cells)[1]})).filter(v=>v.n>=2).sort((a,b)=>b.n-a.n)[0];
   if(t){mv={cells:t.m.cells,hold:d.cur!='T',tspin:true,key:t.m.key,prev:t.m.prev};note=d.td&&d.early?'開幕TDを発火します':'T-Spinを発火します'}}
  // 開幕TDは組むのを優先し、あと4ミノ以内で確実に取れる簡単なパフェだけ調べる
  const after=d.td&&d.early&&d.cleared;
  const easy=d.burst||d.style==3||!d.td||after||d.rows.reduce((n,r)=>{while(r){r&=r-1;n++}return n},0)>=24;
  const empty=!d.rows.some(r=>r);
  if(!mv&&d.dpcMode){mv=book(d.rows,d.cur,d.hold,d.next,'dpc');if(mv)name=mv.name} // 8段パフェ後はDPC
  if(!mv&&easy&&!d.ctx.ren&&!(d.dpcMode&&empty)&&(d.style==3||d.td||d.opening||lv>=75&&!d.ctx.wait)){const r=pcSolve(d.rows,d.cur,d.hold,d.next,d.opening||after||d.style==3||d.burst,d.bag,d.style==3?(empty?1:3):d.burst&&!d.opening&&!after?6:after?(d.pending?5:3):1);
   if(r){const m=places(d.rows,r.hold?(d.hold||d.next[0]):d.cur,true).find(m=>sig(m.cells)==sig(r.cells));
    if(m){mv={cells:r.cells,hold:r.hold,tspin:false,key:m.key,prev:m.prev};name='pc'}}}
  if(!mv&&!d.dpcMode&&lv>=50&&!d.ctx.ren&&(!d.ctx.wait||d.pending==0)){mv=book(d.rows,d.cur,d.hold,d.next,d.book);if(mv)name=mv.name}
  // 相手が高い、または穴が多くて掘りにくいときは一気に撃つ
  if(lv>=75&&d.opp){let above=0,bad=0;for(const r of d.opp.rows){let v=above&~r&1023;while(v){v&=v-1;bad++}above|=r}
   if(height(d.opp.rows)>=12||bad>=4){d.ctx.wait=false;d.ctx.push=8;d.ctx.kill=true;note='相手が苦しいので一気に撃ちます'}}
  // 自分で描いたテンプレ (お邪魔が来ていないときに組む)
  if(!mv&&lv>=50&&!d.ctx.ren&&!d.pending&&d.shapes&&d.shapes.length){mv=shapeBuild(d.rows,d.cur,d.hold,d.next,d.shapes);if(mv)name='mine'}
  d.ctx.room=d.pending==0&&height(d.rows)<=14&&(!d.opp||d.simple||oppAttack(d.opp)<4);
  if(!mv){
   const io=new Int32Array(wasm.memory.buffer,wasm.io_ptr(),192);
   setIO(io,lv>=75?d:{...d,bag:''},depth,width);
   const h=hints[d.who];io[72]=h?1:0;if(h)h.forEach((v,i)=>io[64+i]=v);
   io[82]=d.ctx.room?1:0;
   io[83]=d.garbage||0;
   wasm.search();
   hints[d.who]=io[50]&&io[81]?[...io.slice(73,81)]:null;
   if(io[50]){
    const hold=!!io[51],cells=[0,1,2,3].map(k=>[io[53+k*2],io[54+k*2]]);
    const piece=hold?(d.hold||d.next[0]):d.cur,same=places(d.rows,piece,true).filter(m=>sig(m.cells)==sig(cells));
    const m=same.find(m=>m.tspin==!!io[52])||same[0]; // 回し入れが必要な手は、回転で終わる手順を選ぶ
    if(m)mv={cells,hold,tspin:!!io[52],key:m.key,prev:m.prev};
   }
  }
  // 良い手がなくても、置ける場所が残っていれば続ける
  if(!mv){const low=m=>Math.max(...m.cells.map(c=>c[1]));const m=places(d.rows,d.cur,true).sort((a,b)=>low(b)-low(a))[0];
   if(m)mv={cells:m.cells,hold:false,tspin:m.tspin,key:m.key,prev:m.prev}}
  let path=[];
  if(mv)for(let k=mv.key;mv.prev.has(k);k=mv.prev.get(k)[0])path.unshift(mv.prev.get(k)[1]);
  postMessage({id:d.id,name,note,mv:mv&&{cells:mv.cells,hold:mv.hold,spin:!!mv.tspin&&aLock(d.rows,mv.cells)[1]>0,path}});
 }catch(err){postMessage({id:e.data.id,error:String(err)})}
};
