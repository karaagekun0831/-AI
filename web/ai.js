const BASE={I:'01 11 21 31',J:'00 01 11 21',L:'20 01 11 21',O:'10 20 11 21',S:'10 20 01 11',T:'10 01 11 21',Z:'00 10 11 21'};
const COLOR={I:'#3dd6e8',J:'#4d6bff',L:'#ff9b33',O:'#ffd93d',S:'#55d66b',T:'#b65cff',Z:'#ff5468',G:'#8a8fa8'};
const SHAPES={};
for(const p in BASE){let s=BASE[p].split(' ').map(a=>[+a[0],+a[1]]);SHAPES[p]=[s];const n=p=='I'?4:3;
 for(let i=0;i<3;i++){if(p!='O')s=s.map(([x,y])=>[n-1-y,x]);SHAPES[p].push(s)}}
const K=s=>s.split(' ').map(a=>a.split(',').map(Number));
const KICK=['0,0 -1,0 -1,1 0,-2 -1,-2','0,0 1,0 1,-1 0,2 1,2','0,0 1,0 1,1 0,-2 1,-2','0,0 -1,0 -1,-1 0,2 -1,2'].map(K);
const IKICK=['0,0 -2,0 1,0 -2,-1 1,2','0,0 -1,0 2,0 -1,2 2,-1','0,0 2,0 -1,0 2,1 -1,-2','0,0 1,0 -2,0 1,-2 -2,1'].map(K);
const DEFAULT=[-0.5,-4,-0.6,-0.4,-0.3,-0.3,3,-0.8,1.5,-2,0.3,-2,-0.25,1,1,1,1,1,1,1,1,1,1,1,1,0.5,0.1,-0.1,-0.1,0.2,-0.5,-0.5,0.5,-0.5,20,-0.3,-2,0.5,0.3,-2,0.15,4,3,8,3,0.8,15,10];
function aHit(b,p,r,x,y){for(const [cx,cy] of SHAPES[p][r]){const X=x+cx,Y=y+cy;if(X<0||X>9||Y<0||Y>23||b[Y]>>X&1)return true}return false}
function places(b,p,full){const out=new Map();if(aHit(b,p,0,3,2))return [];
 const filled=(x,y)=>x<0||x>9||y>23||(b[y]>>x&1);
 const prev=new Map();const add=(r,x,y,spun,key)=>{const cells=SHAPES[p][r].map(([i,j])=>[x+i,y+j]);
  const tspin=p=='T'&&spun&&[[0,0],[2,0],[0,2],[2,2]].filter(([i,j])=>filled(x+i,y+j)).length>=3;
  out.set(cells.map(c=>c[1]*10+c[0]).sort((a,b)=>a-b)+':'+tspin,{cells,tspin,key,prev})};
 if(!full){for(let r=0;r<(p=='O'?1:4);r++)for(let x=-2;x<10;x++){let y=2;if(aHit(b,p,r,x,y))continue;while(!aHit(b,p,r,x,y+1))y++;add(r,x,y,false)}return [...out.values()]}
 const seen=new Set(),stack=[];
 const id=(r,x,y,s)=>((((y*16+x+3)*4)+r)*2)+(s?1:0);let from=null,head=0;
 const push=(r,x,y,s,act)=>{const k=id(r,x,y,s);if(!seen.has(k)){seen.add(k);stack.push([r,x,y,s]);if(from!==null)prev.set(k,[from,act])}};
 push(0,3,2,false);
 while(head<stack.length){const [r,x,y,s]=stack[head++];from=id(r,x,y,s);
  for(const d of [-1,1])if(!aHit(b,p,r,x+d,y))push(r,x+d,y,false,d<0?'l':'r');
  if(!aHit(b,p,r,x,y+1))push(r,x,y+1,false,'d');else add(r,x,y,s,from);
  if(p!='O')for(const d of [1,-1]){const nr=(r+d+4)%4,t=p=='I'?IKICK:KICK;
   for(let [kx,ky] of t[d==1?r:nr]){if(d<0){kx=-kx;ky=-ky}if(!aHit(b,p,nr,x+kx,y-ky)){push(nr,x+kx,y-ky,true,d);break}}}}
 return [...out.values()]}
function aLock(b,cells){b=b.slice();for(const [x,y] of cells)b[y]|=1<<x;const rest=b.filter(r=>r!=1023),n=24-rest.length;return [Array(n).fill(0).concat(rest),n]}
function attack(n,ts,b2b,ren,b){if(!n)return [0,b2b,-1];ren++;const hard=ts||n==4;
 let a=(ts?n*2:[0,0,1,2,4][n])+(hard&&b2b?1:0)+[0,0,1,1,2,2,3,3,4,4,4,5][Math.min(ren,11)];
 if(b.every(r=>!r))a=10;return [a,hard,ren]}
function tslot(b){let best={v:0,b};const bits=v=>{let c=0;while(v){v&=v-1;c++}return c};
 for(let y=1;y<22;y++)for(let x=0;x<8;x++){const s=7<<x,c=2<<x,a=b[y+1],d=b[y+2];
  if(a&s||d&c||!(d>>x&1)||!(d>>(x+2)&1)||b[y]&c)continue;const L=b[y]>>x&1,R=b[y]>>(x+2)&1;
  if(L&&R)continue;if((L||R)&&b[y-1]>>(L?x+2:x)&1)continue;
  const fill=(bits(a)+bits(d))/16;let v,nb=b;
  if(L||R){const [f,n]=aLock(b,[[x,y+1],[x+1,y+1],[x+2,y+1],[x+1,y+2]]);v=n==2?11:fill*fill*7;nb=f}else v=fill*fill*3;
  if(v>best.v)best={v,b:nb}}
 return best}
function tst(b){ // 3段そろいかけのときだけ、実際にTが回し入れできるか調べる
 if(b.filter(r=>{let c=0;while(r){r&=r-1;c++}return c>=8}).length<3)return 0;
 return places(b,'T',true).some(m=>m.tspin&&aLock(b,m.cells)[1]==3)?14:0}
function renScore(b,l,rn,mode){return mode=='fire'?(rn+1)*30+fireEval(b):renEval(b)-(l?25:0)}
function well(b){ // テトリス用にそろった段を高く評価する
 let col=0,n=0;for(let y=23;y>=0&&n<4;y--){const e=1023^b[y];if(!e||e&(e-1))break;if(col&&e!=col)break;col=e;n++}return n*2}
function threat(o){const b=o.b.map(r=>r.reduce((v,c,x)=>c?v|1<<x:v,0));return Math.max(well(b)/2,tslot(b).v>=11?4:0,o.ren>=1?4:0)}
const holesIn=b=>{let n=0,above=0;for(const r of b){let v=above&~r&903;while(v){v&=v-1;n++}above|=r}return n};
function pcOpen(b,cur,held,next){ // 最初は4段以内に穴なく積み、残りはパフェ探索にまかせる
 const score=b=>{let sc=0;const seen=new Set();for(let y=0;y<24;y++)for(let x=0;x<10;x++){const f=b[y]>>x&1;if(f){if(y<20)return -1e9;sc+=10-x}
   else if(y>=20&&!seen.has(y*10+x)){let n=0;const st=[[x,y]];seen.add(y*10+x);while(st.length){const [i,j]=st.pop();n++;for(const [p,q] of [[i+1,j],[i-1,j],[i,j+1],[i,j-1]])if(p>=0&&p<10&&q>=20&&q<24&&!(b[q]>>p&1)&&!seen.has(q*10+p)){seen.add(q*10+p);st.push([p,q])}}if(n%4)sc-=200}}
  return sc};
 let beam=[{b,c:cur,h:held,i:0,first:null,s:0}],best=null;
 for(let d=0;d<4;d++){const out=[];for(const n of beam){if(!n.c)continue;const ch=[[n.c,n.h,n.i,false]];
   if(n.h)ch.push([n.h,n.c,n.i,true]);else if(n.i<next.length)ch.push([next[n.i],n.c,n.i+1,true]);
   for(const [p,nh,ni,used] of ch)for(const m of places(n.b,p,true)){if(m.cells.some(c=>c[1]<20))continue;const [nb,l]=aLock(n.b,m.cells);if(l)continue;
    const s=score(nb);if(s>-100)out.push({b:nb,c:next[ni],h:nh,i:ni+1,s,first:n.first||{cells:m.cells,hold:used,tspin:false,key:m.key,prev:m.prev}})}}
  if(!out.length)break;out.sort((a,b)=>b.s-a.s);beam=out.slice(0,12);best=beam[0].first}
 return best}
function shape(b,w){const h=[];let holes=0,cov=0;
 for(let x=0;x<10;x++){h[x]=0;let d=0;for(let y=0;y<24;y++){if(b[y]>>x&1){if(!h[x])h[x]=24-y;d++}else if(h[x]){holes++;cov+=d}}}
 const well=h.indexOf(Math.min(...h)),hs=h.filter((v,x)=>x!=well),mx=Math.max(...h);
 let bump=0;for(let i=1;i<hs.length;i++)bump+=Math.abs(hs[i]-hs[i-1]);
 let trans=0;for(let y=24-mx;y<24;y++){const v=(b[y]<<1)|1|2048;let t=(v^(v>>1))&2047;while(t){t&=t-1;trans++}}
 return w[0]*h.reduce((a,c)=>a+c,0)+w[1]*holes+w[2]*cov+w[3]*bump+w[4]*Math.max(0,mx-10)**2+w[5]*trans}
function think(board,cur,held,next,b2b,ren,w,depth,width,full,ctx){
 let beam=[{rew:0,b:board,c:cur,h:held,i:0,bb:b2b,rn:ren,first:null}],best=null;
 for(let d=0;d<depth;d++){const out=[];
  for(const n of beam){if(!n.c)continue;const ch=[[n.c,n.h,n.i,false]];
   if(n.h)ch.push([n.h,n.c,n.i,true]);else if(n.i<next.length)ch.push([next[n.i],n.c,n.i+1,true]);
   for(const [p,nh,ni,used] of ch)for(const m of places(n.b,p,full)){
    if(m.cells.every(c=>c[1]<4))continue;
    const [nb,l]=aLock(n.b,m.cells),[a,bb,rn]=attack(l,m.tspin,n.bb,n.rn,nb);
    let rew=n.rew+(ctx&&ctx.ren?0:w[6]*a*0.8+(l==4?4:0)-(l&&l<4&&!m.tspin&&nb.filter(r=>r).length<13?5:0))+w[6]*a+(l&&!a?w[7]:0);if(p=='T'&&!(ctx&&ctx.ren)){if(m.tspin&&l)rew+=5*l;else rew+=w[9]-4}
    const slot=tslot(nb),second=slot.v>=11?tslot(slot.b).v*0.5:0;
    if(!n.first&&ctx){if(ctx.wait&&l&&!m.tspin)rew-=6;rew+=a*ctx.push}
    out.push({score:rew+(ctx&&ctx.ren?renScore(nb,l,rn,ctx.ren):shape(slot.b,w)+slot.v+second+(!n.first&&!l?tst(nb):0)+(slot.v>=11?tst(slot.b)*0.6:0)+well(nb))+(bb?w[8]:0)+(nh=='T'&&!(ctx&&ctx.ren)?3:0),rew,b:nb,c:next[ni],h:nh,i:ni+1,bb,rn,first:n.first||{cells:m.cells,hold:used,tspin:m.tspin,key:m.key,prev:m.prev,n:l}})}}
  if(!out.length)break;out.sort((x,y)=>y.score-x.score);beam=out.slice(0,width);best=beam[0].first}
 return best}
const HONEY1='-ss-------/ssl----t--/lll-zzttoo/iiii-zztoo';
const MEI1=['i---------/ils-t--j--/ilsstt-joo/illst-jjoo','i------zz-/ils-t--jzz/ilsstt-joo/illst-jjoo'];
const BOOKS={honey:[HONEY1,
 'iiii------/JJss--jj--/Jss---jlll/Jcc-zzjloo/ccc--zzcoo/ccc-cccccc/cccc-ccccc',
 'iiii------/JJss--lj--/Jss---ljjj/Jcc-zzlloo/ccc--zzcoo/ccc-cccccc/cccc-ccccc',
 'iiii------/jjss--oo--/jss---oolJ/jcc-zzlllJ/ccc--zzcJJ/ccc-cccccc/cccc-ccccc',
 'illl------/ilss--jj--/iss---jooJ/icc-zzjooJ/ccc--zzcJJ/ccc-cccccc/cccc-ccccc',
 'ijjj------/iooj--ls--/ioo---lssJ/icc-zzllsJ/ccc--zzcJJ/ccc-cccccc/cccc-ccccc',
 '--------oo/i-------oo/i-ss--l-jj/iss---l-jJ/icc-zzlljJ/ccc--zzcJJ/ccc-cccccc/cccc-ccccc'],
 meisou:[...MEI1,
 '------ooji/s--z--ooji/sszz---jji/cszlllUcci/ccclcUUccc/ccccccUccc/ccccc-cccc',
 '-jj-------/-js------i/-jss--zz-i/-oos---zzi/coolllUcci/ccclcUUccc/ccccccUccc/ccccc-cccc',
 '-joo-----i/-joo--zz-i/jjss---zzi/csslllUZZi/ccclcUUcZZ/ccccccUccc/ccccc-cccc',
 '--------jj/--s-----ji/--ss--zzji/-oos---zzi/coolllUcci/ccclcUUccc/ccccccUccc/ccccc-cccc']};
function parse(d,mirror){const base=[],empty=[],at={},rows=d.split('/');
 rows.forEach((row,i)=>{const y=24-rows.length+i,cs=[...row];if(mirror)cs.reverse();
  cs.forEach((c,x)=>{if(c=='-'||c=='U'){if(c=='-')empty.push([x,y]);return}if(c=='c'){base.push([x,y]);return}
   if(mirror)c=c.replace(/[jlszJLSZ]/,m=>({j:'l',l:'j',s:'z',z:'s',J:'L',L:'J',S:'Z',Z:'S'})[m]);at[x+','+y]=c})});
 const pieces=[];
 for(const k in at){const c=at[k];if(!c)continue;const comp=[],st=[k];at[k]=null;
  while(st.length){const [x,y]=st.pop().split(',').map(Number);comp.push([x,y]);
   for(const n of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]].map(String))if(at[n]==c){at[n]=null;st.push(n)}}
  if(comp.length!=4)return null;pieces.push({p:c.toUpperCase(),cells:comp})}
 return {base,empty,pieces}}
BOOKS.dpc=['-------s--/-------ssi/SlljjUUUsi/SSljzzUooi/-Slj-zzooi', '-------j--/-------jjj/SiiiiUUUss/SSoozzUssl/-Soo-zzlll', '-----s----/-----ss--i/SllUUUsooi/SSljUzzooi/-Sljjjzz-i', '------z---/-----zz--i/oojjjzUUUi/oossjSSUli/-ss-SSllli', '------z---/-----zz--j/SlloozUUUj/SSloossUjj/-Sl-ssiiii', '-------s--/-------ssi/SllzzUUUsi/SSljzzUooi/-Sljjj-ooi', '---oo-----/i--oo-----/iUUUsszzll/ijUssSSzzl/ijjjSS---l', '-----l----/---lll----/sUUUzjiiii/ssUzzjjjoo/-s-zIIIIoo', '-----oo--i/-----oo--i/szzUUUjjji/sszzUlllji/-s---lIIII', '--ssz---oo/-sszz--joo/lllzUUUjjj/lIIIIUiiii', '--lll---oo/-zlss--joo/zzssUUUjjj/zIIIIUiiii', '--jjj---ss/-zooj--ssl/zzooUUUlll/zIIIIUiiii', '------z---/j----zz--i/jjjsszUUUi/oossTTTUli/oo---Tllli', '----z-----/i--zz-----/ioozUUUjjj/ioossUlOOj/i-sslllOO-', '--z-------/izz-------/izUUUoolll/iooUjoolss/ioo-jjjss-', '-z--------/zz-------i/zUUUllooji/OOUsslooji/OOss-l-jji', '----------/---------i/j------lli/jjjssUUUli/oosszzUJli/oo---zzJJJ'];
BOOKS.dpc.push('-----l----/---lll----/sUUUzjiiii/ssUzzjjjoo/-s-zIIIIoo','----------/--ssz---oo/-sszz--joo/lllzUUUjjj/lIIIIUiiii','----------/--lll---oo/-zlss--joo/zzssUUUjjj/zIIIIUiiii','----------/--jjj---ss/-zooj--ssl/zzooUUUlll/zIIIIUiiii','----------/--ssz--jj-/-sszz--joo/lllzUUUjoo/lIIIIUiiii','-------s--/-------ssI/jiiiiUUUsI/jjjlzzUooI/-lll-zzooI','--z-------/izz-------/izUUUoolll/iooUjoolss/ioo-jjjss-','-z--------/zz-------i/zUUUllooji/OOUsslooji/OOss-l-jji','---jjj--oo/l--zzjs-oo/lUUUzzssOO/llUiiiisOO','---szz--oo/l--sszz-oo/lUUUsjjjOO/llUiiiijOO','-----s----/l----ss---/lzzUUUsjjj/llzzUooOOj/iiii-ooOO-','------z---/-----zz--i/oojjjzUUUi/oossjSSUli/-ss-SSllli','---oo-----/i--oo-----/iUUUsszzll/ijUssSSzzl/ijjjSS---l');
BOOKS.mid=['------s---/cc----ssoo/ccjj---soo/ccjzz-cccc/ccj-zzcccc'];
BOOKS.td=[HONEY1,...MEI1];
// 地形の一部(横4列×上から4段)を番号にする。屋根のある形だけを覚える
function patternKey(b,x){let top=0;while(top<24&&!(b[top]>>x&15))top++;if(top>=24)return 0;let bits=0,roof=false,prev=0;
 for(let r=0;r<4;r++){const row=top+r<24?b[top+r]>>x&15:15;if(r&&(prev&~row))roof=true;prev=row;bits|=row<<(4*r)}
 return roof?x*65536+bits:0}
BOOKS.dpc.push('--Z-------/IZZ-------/IZ---LLJJZ/IOO-SSLJZZ/IOOSS-LJZ-','----Z-----/I--ZZ-----/IOOZ---JJJ/IOOSS-LOOJ/I-SSLLLOO-','-----OO---/-----OO--I/JJSSZZUUUI/JSSZZZZULI/J---ZZLLLI','---S------/I--SS-----/IUUUSLLLOO/IJUZZLZZOO/IJJJZZ-ZZ-','-------S--/-------SSI/SLLJJ---SI/SSLJZZ-OOI/-SLJ-ZZOOI','-----S----/-----SS--I/SLL---SOOI/SSLJ-ZZOOI/-SLJJJZZ-I','---OO-----/I--OO-----/IUUUSSZZLL/IJUSSSSZZL/IJJJSS---L','------Z---/-----ZZ--I/OOJJJZUUUI/OOSSJSSULI/-SS-SSLLLI','--Z-------/IZZ-------/IZ---LLJJJ/IOO-SSLOOJ/IOOSS-LOO-','-------S--/-------SSI/LLLJJ---SI/LOOJZZ-OOI/-OOJ-ZZOOI','----Z-----/I--ZZ-----/IOOZ---JJJ/IOOSS-LOOJ/I-SSLLLOO-','-----S----/-----SS--I/LLL---SOOI/LOOJ-ZZOOI/-OOJJJZZ-I');
const holeCount=b=>{let above=0,n=0;for(const r of b){let v=above&~r&1023;while(v){v&=v-1;n++}above|=r}return n};
function patternScore(atks,before,after){
 const atk=atks.reduce((s,a)=>s+a,0),bad=Math.max(0,holeCount(after)-holeCount(before));
 return Math.max(1,Math.round((atk*10-bad*15)/atks.length))}
// ドネイトの自己学習: 縦穴を塞いだ手から数手以内にT-Spinが撃てて、縦穴が戻ったら「成功」
function wellTop(b){let col=0,n=0;for(const r of b){const e=1023&~r,ready=e&&!(e&(e-1));if(!n){if(ready){col=e;n=1}}else if(ready&&e==col)n++;else break}return [col,n]}
function donationStep(st,before,cells,after,lines,tspin){
 if(st.don&&--st.don.ttl<0)st.don=null;
 const [col,n]=wellTop(before);
 if(!lines&&n>=2&&cells.some(([x])=>col>>x&1))st.don={b:after.slice(),x:Math.min(...cells.map(c=>c[0])),ttl:6};
 else if(st.don&&tspin&&lines>=2&&wellTop(after)[1]>=2){const d=st.don,keys=[];st.don=null;
  for(let x=Math.max(0,d.x-3);x<=Math.min(6,d.x);x++){const k=patternKey(d.b,x);if(k)keys.push(k)}return keys}
 return null}
const DT_SHAPE={name:'DT砲',min:12,rows:['..##......','...#######','##.#######','#..#######','##.#######','#.########'].map(s=>[...s].reduce((v,c,x)=>c=='#'?v|1<<x:v,0))};
const VARIANTS=[];
for(const name in BOOKS)for(const d of BOOKS[name])for(const m of [false,true]){const v=parse(d,m);if(v)VARIANTS.push({name,...v})}
const full=(b,[x,y])=>b[y]>>x&1;
const sig=cells=>cells.map(c=>c[1]*10+c[0]).sort((a,b)=>a-b).join();
function midFit(b,v){
 const td=v.name=='td',cnt=r=>{let c=0;while(r){r&=r-1;c++}return c};
 for(let dy=td?1:0;dy<=(td?9:12);dy++){if(td&&cnt(b[24-dy])<9)continue;const up=c=>[c[0],c[1]-dy],base=v.base.map(up),empty=v.empty.map(up);
  if(!base.every(c=>full(b,c))||empty.some(c=>full(b,c)))continue;
  const pieces=v.pieces.map(t=>({p:t.p,cells:t.cells.map(up)}));
  if(pieces.every(t=>t.cells.every(c=>full(b,c))||t.cells.every(c=>!full(b,c))))return {name:v.name,base,pieces}}
 return null}
function book(b,cur,held,next,which,room,stick){ // stick: 1ミノでも置けるなら続ける
 if(which=='none')return null;
 const count=b.reduce((n,r)=>{while(r){r&=r-1;n++}return n},0);
 const cache=new Map();
 let best=null;
 for(let v of VARIANTS){
  if(v.name=='td'&&!room)continue;
  if(v.name=='mid'||v.name=='td'){const m=midFit(b,v);if(!m)continue;v=m}
  if(v.name!='mid'&&v.name!='td'&&(which=='dpc'?v.name!='dpc':v.name=='dpc'||(which!='auto'&&v.name!=which)))continue;
  if(!v.base.every(c=>full(b,c)))continue;
  const rem=v.pieces.filter(t=>!t.cells.every(c=>full(b,c)));
  if(!rem.length||v.name!='mid'&&v.name!='td'&&count!=v.base.length+4*(v.pieces.length-rem.length))continue;
  const memo=new Map();
  const dfs=(b,c,h,i,rem)=>{
   const key=b.join()+c+h+i;if(memo.has(key))return memo.get(key);
   let res={n:0,move:null};
   const ch=c?[[c,h,i,false]]:[];
   if(c&&h)ch.push([h,c,i,true]);else if(c&&i<next.length)ch.push([next[i],c,i+1,true]);
   for(const [p,nh,ni,used] of ch){let list=null;
    for(const t of rem){if(t.p!=p)continue;if(!list){const k=b.join()+p;list=cache.get(k);if(!list){list=places(b,p,true);cache.set(k,list)}}
     const m=list.find(m=>sig(m.cells)==sig(t.cells));if(!m)continue;
     const sub=dfs(aLock(b,m.cells)[0],next[ni],nh,ni+1,rem.filter(x=>x!=t));
     if(sub.n+1>res.n)res={n:sub.n+1,move:{cells:m.cells,hold:used,tspin:false,key:m.key,prev:m.prev}}}}
   memo.set(key,res);return res};
  const r=dfs(b,cur,held,0,rem),need=stick&&v.name!='mid'?1:Math.min(rem.length,v.name=='dpc'?3:4);
  if(r.n>=need){const score=r.n*10-rem.length;if(!best||score>best.score)best={score,move:{...r.move,name:v.name}}}}
 return best&&best.move}
// パフェ探索: 見えているミノだけで4段以内のパフェを探す
function pcFind(b,cur,held,next){
 const cnt=r=>{let c=0;while(r){r&=r-1;c++}return c};
 const top=24-b.findIndex(r=>r);if(top>4||top<1||top>24)return null;
 const filled=b.reduce((n,r)=>n+cnt(r),0);
 for(let H=top;H<=4;H++){const need=(H*10-filled)/4;if(!Number.isInteger(need)||need<1||need>Math.min(7,next.length+1+(held?1:0)))continue;
  let nodes=0;const failed=new Set();
  const ok=(b,h)=>{const seen=new Set();for(let y=24-h;y<24;y++)for(let x=0;x<10;x++){if(b[y]>>x&1||seen.has(y*10+x))continue;let n=0;const st=[[x,y]];seen.add(y*10+x);
    while(st.length){const [i,j]=st.pop();n++;for(const [p,q] of [[i+1,j],[i-1,j],[i,j+1],[i,j-1]])if(p>=0&&p<10&&q>=24-h&&q<24&&!(b[q]>>p&1)&&!seen.has(q*10+p)){seen.add(q*10+p);st.push([p,q])}}if(n%4)return false}return true};
  const dfs=(b,c,h,i,H)=>{if(++nodes>6000||!c)return null;
   const key=b.join()+c+h+i;if(failed.has(key))return null;
   const ch=[[c,h,i,false]];if(h&&h!=c)ch.push([h,c,i,true]);else if(!h&&i<next.length)ch.push([next[i],c,i+1,true]);
   for(const [p,nh,ni,used] of ch)for(const m of places(b,p,true)){
    if(m.cells.some(c=>c[1]<24-H))continue;const [nb,n]=aLock(b,m.cells);
    const move={cells:m.cells,hold:used,tspin:m.tspin,key:m.key,prev:m.prev};
    if(H==n)return move;if(!ok(nb,H-n))continue;
    if(dfs(nb,next[ni],nh,ni+1,H-n))return move}
   failed.add(key);return null};
  const r=dfs(b,cur,held,0,H);if(r)return r}
 return null}
// REN(連鎖)用: 右4列を空け、左6列を高く積んでから一気に消す
const renSum=n=>[0,0,1,1,2,2,3,3,4,4,4,5].slice(0,n).reduce((a,c)=>a+c,0);
const readyRows=b=>b.filter(r=>(r&903)==903).length;
function fireEval(b){let res=0;for(const r of b){let v=r>>6;while(v){v&=v-1;res++}}return readyRows(b)*4-Math.abs(res-3)*3}
function renEval(b){let holes=0,left=0,res=0;
 for(let x=0;x<10;x++){let seen=false;for(let y=0;y<24;y++){const f=b[y]>>x&1;if(f){seen=true;if(x<6)left++;else res++}else if(seen&&x<6)holes++}}
 const hs=[0,1,2,3,4,5].map(x=>{const y=b.findIndex(r=>r>>x&1);return y<0?0:24-y});let bump=0;for(let i=1;i<6;i++)bump+=Math.abs(hs[i]-hs[i-1]);
 return readyRows(b)*5+left*1.5-holes*14-bump*1.5-Math.abs(res-3)*6}
// 4段パフェ探索。見えないミノは7種1巡の残りから何通りも想定し、成功しやすい手を選ぶ
// 回転入れ(SRS)まで調べる高速版。下の段がy=0の4段だけを扱う
const PCM={};
function pcShapes(p){if(PCM[p])return PCM[p];
 return PCM[p]=SHAPES[p].map(s=>{const at=[];for(let x=-3;x<10;x++){if(s.some(([cx])=>x+cx<0||x+cx>9)){at[x+3]=null;continue}
   const m={};for(const [cx,cy] of s)m[-cy]=(m[-cy]||0)|1<<(x+cx);at[x+3]=Object.entries(m).map(([dy,bits])=>[+dy,bits])}return {s,at}})}
const PCSEEN=new Int32Array(4*13*12),PCQ=new Int16Array(4*13*12);let PCSTAMP=0;
function pcReach(f,H,p){const sh=pcShapes(p),out=[],found=new Set(),kicks=p=='I'?IKICK:KICK;
 const free=(r,x,y)=>{if(x<-3||x>9)return false;const rows=sh[r].at[x+3];if(!rows)return false;
  for(let k=0;k<rows.length;k++){const yy=y+rows[k][0];if(yy<0||yy<4&&f[yy]&rows[k][1])return false}return true};
 let head=0,tail=0;PCSTAMP++;
 const push=(r,x,y)=>{if(y<0||y>11)return;const id=(r*13+x+3)*12+y;if(PCSEEN[id]!=PCSTAMP){PCSEEN[id]=PCSTAMP;PCQ[tail++]=id}};
 if(free(0,3,H+3))push(0,3,H+3);
 while(head<tail){const id=PCQ[head++],y=id%12,t=id/12|0,x=t%13-3,r=t/13|0;
  if(free(r,x-1,y))push(r,x-1,y);if(free(r,x+1,y))push(r,x+1,y);
  if(free(r,x,y-1))push(r,x,y-1);
  else{let fit=true,a=0,b=0,c=0,d=0,low=9;const rows=sh[r].at[x+3];
   for(const [dy,bits] of rows){const yy=y+dy;if(yy>=H){fit=false;break}if(yy<low)low=yy;if(yy==0)a=bits;else if(yy==1)b=bits;else if(yy==2)c=bits;else d=bits}
   if(fit){const key=(a+b*1024)+(c+d*1024)*1048576;if(!found.has(key)){found.add(key);out.push({mv:{key,low,ex:x,x:0,m:{rows:[a,b,c,d].slice(0,H)},y:0,cells:sh[r].s.map(([cx,cy])=>[x+cx,23-(y-cy)])}})}}}
  if(p!='O')for(const dir of [1,-1]){const nr=(r+dir+4)%4,table=kicks[dir>0?r:nr];
   for(const k of table){const kx=dir>0?k[0]:-k[0],ky=dir>0?k[1]:-k[1];if(free(nr,x+kx,y+ky)){push(nr,x+kx,y+ky);break}}}}
 return out.sort((a,b)=>a.mv.low-b.mv.low||Math.min(a.mv.ex,7-a.mv.ex)-Math.min(b.mv.ex,7-b.mv.ex))}
function pcPlace(f,H,mv){const g=f.slice(0,H);mv.m.rows.forEach((r,i)=>g[mv.y+i]|=r<<mv.x);const rest=g.filter(r=>r!=1023),n=rest.length;while(rest.length<4)rest.push(0);return [rest,n]}
function pcOk(f,H){ // 空きマスのかたまりがすべて4の倍数か (ビットを広げて数える)
 const e=[0,0,0,0];for(let y=0;y<H;y++)e[y]=1023&~f[y];
 for(let y=0;y<H;y++)while(e[y]){const g=[0,0,0,0];g[y]=e[y]&-e[y];
  for(let grew=true;grew;){grew=false;for(let k=y;k<H;k++){const v=(g[k]|g[k]<<1|g[k]>>1|(k?g[k-1]:0)|(k<3?g[k+1]:0))&e[k];if(v!=g[k]){g[k]=v;grew=true}}}
  let n=0;for(let k=y;k<H;k++){let v=g[k];e[k]&=~v;while(v){v&=v-1;n++}}if(n&3)return false}
 return true}
const PCC=new Map(); // 同じ形の置き方は覚えて使い回す
const pcKey=f=>(f[0]+f[1]*1024)+(f[2]+f[3]*1024)*1048576,PID={I:0,J:1,L:2,O:3,S:4,T:5,Z:6};
function pcNext(f,H,p){const k=pcKey(f)*64+H*8+PID[p];let r=PCC.get(k);
 if(!r){r=[];for(const m of pcReach(f,H,p)){const [g,n]=pcPlace(f,H,m.mv);if(!n||pcOk(g,n))r.push([g,n])}if(PCC.size>200000)PCC.clear();PCC.set(k,r)}return r}
// 縦パリティ: 奇数列と偶数列の空きの差は、L・J・Tで2、Iで4までしか埋められない (ライン消去では変わらない)
function columnOk(f,H,q,i,hold){let diff=0,need=0;
 for(let y=0;y<H;y++){let e=1023&~f[y];for(let x=0;e;x++,e>>=1)if(e&1){diff+=x&1?-1:1;need++}}
 need/=4;let can=0;const add=p=>{can+=p=='I'?4:p=='L'||p=='J'||p=='T'?2:0};
 if(hold)add(hold);for(let k=i;k<i+need+(hold?0:1)&&k<q.length;k++)add(q[k]);
 return Math.abs(diff)<=can}
function pcDFS(f,H,q,i,hold,memo,budget){
 if(H==0)return true;if(--budget.n<0)return false;
 const cur=q[i];if(!cur&&!hold)return false;
 const key=pcKey(f)*256+i*8+(hold?PID[hold]:7);if(memo.has(key))return false;if(!columnOk(f,H,q,i,hold)){memo.add(key);return false}
 const ch=[];if(cur)ch.push([cur,hold,i+1]);
 if(hold){if(hold!=cur&&cur)ch.push([hold,cur,i+1])}else if(q[i+1])ch.push([q[i+1],cur,i+2]);
 for(const [p,h,j] of ch)for(const [g,n] of pcNext(f,H,p)){if(pcDFS(g,n,q,j,h,memo,budget))return true}
 memo.add(key);return false}
function pcSolve(rows,cur,hold,next,guess,unseen,minWin){
 const f=[0,1,2,3].map(y=>rows[23-y]);if(rows.slice(0,20).some(r=>r))return null;
 const filled=f.reduce((n,r)=>{while(r){r&=r-1;n++}return n},0),known=[cur,...next];
 let H=filled?Math.max(1,f.reduce((t,r,y)=>r?y+1:t,0)):4;
 let pick=null,rate=0;
 for(;H<=4;H++){const need=(H*10-filled)/4;if(!Number.isInteger(need)||need<1)continue;
  if(!guess&&need>known.length+(hold?1:0))continue;
  // 見えない先のミノを想定する
  const samples=[];for(let s=0;s<(guess&&need>=known.length?14:1);s++){const q=[...known];
   if(guess){const bag=[...(unseen||'IJLOSTZ')];
    while(q.length<need+2){if(!bag.length)bag.push(...'IJLOSTZ');q.push(bag.splice(Math.random()*bag.length|0,1)[0])}}samples.push(q)}
  const cand=[];const add=(p,h,j,used)=>{for(const {mv} of pcReach(f,H,p)){const [g,n]=pcPlace(f,H,mv);if(!pcOk(g,n))continue;cand.push({mv,g,n,h,j,used,win:0})}};
  add(cur,hold,1,false);if(hold){if(hold!=cur)add(hold,cur,1,true)}else if(next[0])add(next[0],cur,2,true);
  let list=cand;const until=Date.now()+500;const run=(from,to,limit)=>{for(const c of list)for(let s=from;s<to&&s<samples.length&&(s==0||Date.now()<until);s++)if(pcDFS(c.g,c.n,samples[s],c.j,c.h,new Set(),{n:limit}))c.win++};
  const sorted=()=>list.sort((a,b)=>b.win-a.win||a.mv.low-b.mv.low||a.mv.ex-b.mv.ex);
  run(0,3,600);list=sorted().slice(0,8);run(3,8,1500);list=sorted().slice(0,3);const early=list[0]&&list[0].win>=Math.min(8,samples.length);if(!early)run(8,14,3000);
  const best=sorted()[0],r=best?best.win/Math.min(early?8:14,samples.length):0;
  if(best&&best.win&&(samples.length==1||best.win>=(minWin||1))&&r>rate){rate=r;pick={hold:best.used,cells:best.mv.cells};if(r>=0.9)break}}
 return pick}

// 自分で描いた形(テンプレ)を組む。どのミノで埋めるかはAIが決める
// shapes: [{rows:[上の段, …, 下の段]}]  各段は10ビット
function shapeBuild(b,cur,held,next,shapes){
 let top=b.findIndex(r=>r);if(top<0)top=24;
 const bits=v=>{let c=0;while(v){v&=v-1;c++}return c};
 let best=null;const cache=new Map(); // 同じ盤面の置き場所は使い回す
 const spots=(b,p)=>{const k=b.join()+p;let r=cache.get(k);if(!r){r=places(b,p,true);cache.set(k,r)}return r};
 for(const s of shapes)for(const flip of [false,true]){
  const t=s.rows.map(r=>flip?[...Array(10).keys()].reduce((v,x)=>v|(r>>x&1)<<(9-x),0):r);
  while(t.length&&!t[0])t.shift();
  for(let dy=0;dy<=6;dy++){ // 盤面の下のほうに合わせる
   const y0=24-t.length-dy;if(y0<2)break;
   // 平らな土台の列は、描いた高さより上に3段まではみ出してよい(T-Spinの穴の列は除く)
   const free=Array(24).fill(0),hs=[];
   for(let x=0;x<10;x++){let h=0;while(h<t.length&&t[t.length-1-h]>>x&1)h++;hs[x]=t.some((r,i)=>i<t.length-h&&r>>x&1)?0:h}
   const mx=Math.max(...hs);
   for(let x=0;x<10;x++)if(mx&&hs[x]==mx)for(let y=24-dy-mx-1;y>=Math.max(2,24-dy-mx-3);y--)free[y]|=1<<x;
   if(top<y0-3)continue;
   if(b.slice(0,y0).some((r,y)=>r&~free[y]))continue;
   if(t.some((r,i)=>b[y0+i]&~r&~free[y0+i]))continue; // 空けておくマスが埋まっていたら使わない
   const goal=Array(24).fill(0);t.forEach((r,i)=>goal[y0+i]=r&~b[y0+i]);
   const left=goal.reduce((n,r)=>n+bits(r),0);if(left<4)continue;
   const done=t.reduce((n,r)=>n+bits(r),0)-left;if(done<(s.min||0))continue;
   let nodes=0;const memo=new Map();
   const dfs=(b,g,c,h,i)=>{
    const key=b.join()+c+h+i;if(memo.has(key))return memo.get(key);
    let res={n:0,move:null};
    if(c&&++nodes<120){const ch=[[c,h,i,false]];
     if(h)ch.push([h,c,i,true]);else if(i<next.length)ch.push([next[i],c,i+1,true]);
     for(const [p,nh,ni,used] of ch)for(const m of spots(b,p)){
      const inside=m.cells.filter(([x,y])=>g[y]>>x&1).length;
      if(inside<2||!m.cells.every(([x,y])=>g[y]>>x&1||free[y]>>x&1))continue;
      const [nb,lines]=aLock(b,m.cells);if(lines||holeCount(nb)>holeCount(b))continue;
      const ng=g.slice();for(const [x,y] of m.cells)ng[y]&=~(1<<x);
      if(m.cells.some(([x,y])=>y<23&&ng[y+1]>>x&1))continue; // 下に埋める予定の穴を残さない
      const sub=dfs(nb,ng,next[ni],nh,ni+1),n=sub.n+inside/4-(p=='T'?0.3:0); // TはT-Spin用に温存
      if(n>res.n)res={n,move:{cells:m.cells,hold:used,tspin:false,key:m.key,prev:m.prev}}}}
    memo.set(key,res);return res};
   const r=dfs(b,goal,cur,held,0),need=Math.min(1.5,left/8);
   if(r.move&&r.n>=need){const score=r.n*4+done-dy*0.1;if(!best||score>best.score)best={score,move:r.move}}
  }}
 return best&&best.move}

// ===== かんたん評価 (主エンジン): 5モード + 事後精算つき先読み =====
// 学習対象: 穴,覆い,段差2乗,高さ,積み過ぎ,井戸,TSD形,余分な井戸,B2B,市松,左右差,新しい穴,境界A,境界B
const SK=['holes','cover','sq','height','top','well','slot','wells','b2b','parity','balance','newHole','A','B'];
const SDEF=[12,1.5,0.25,0.15,6,3,6,3,12,0.3,0.5,45,7,9];
function sgClamp(v){return v.map((x,k)=>k==12?Math.max(6,Math.min(9,x)):k==13?Math.max(8,Math.min(11,x)):Math.max(SDEF[k]*([0,1,11].includes(k)?1:0.6),Math.min(SDEF[k]*([0,1,11].includes(k)?2.5:1.6),x)))}
function swOf(v){const o={};sgClamp(v&&v.length==SDEF.length?v:SDEF).forEach((x,k)=>o[SK[k]]=x);return o}
const bitCount=v=>{let c=0;while(v){v&=v-1;c++}return c};
const heightsOf=b=>{const h=[0,0,0,0,0,0,0,0,0,0];let seen=0;for(let y=0;y<24&&seen!=1023;y++){let v=b[y]&~seen;seen|=b[y];for(let x=0;v;x++,v>>=1)if(v&1)h[x]=24-y}return h};
const maxH=b=>{const y=b.findIndex(r=>r);return y<0?0:24-y};
function dirt(b){let holes=0,cover=0;for(let x=0;x<10;x++){let d=0;for(let y=0;y<24;y++){if(b[y]>>x&1)d++;else if(d){holes++;cover+=d}}}return [holes,cover]}
// 置き場所探索の高速版 (ビット演算。文字列や経路の記録を作らない)
const FM={},FSEEN=new Int32Array(4*13*28*3),FQ=new Int32Array(4*13*28*3);let FSTAMP=0;
function fmask(p){return FM[p]||(FM[p]=SHAPES[p].map(s=>{const at=[];for(let x=-3;x<10;x++){if(s.some(([cx])=>x+cx<0||x+cx>9)){at[x+3]=null;continue}const m=[0,0,0,0];for(const [cx,cy] of s)m[cy]|=1<<(x+cx);at[x+3]=m}return {s,at}}))}
function fastPlaces(b,p){
 const sh=fmask(p),kicks=p=='I'?IKICK:KICK,out=[],found=new Set();
 const free=(r,x,y)=>{if(x<-3||x>9)return false;const m=sh[r].at[x+3];if(!m)return false;for(let k=0;k<4;k++){if(!m[k])continue;const Y=y+k;if(Y<0||Y>23||b[Y]&m[k])return false}return true};
 const solid=(x,y)=>x<0||x>9||y>23||(y>=0&&b[y]>>x&1);
 if(!free(0,3,2))return out;FSTAMP++;let head=0,tail=0;
 const push=(r,x,y,f)=>{const id=(((r*13+x+3)*28+y+4)*3)+f;if(FSEEN[id]!=FSTAMP){FSEEN[id]=FSTAMP;FQ[tail++]=id}};
 push(0,3,2,0);
 while(head<tail){const id=FQ[head++],f=id%3,t=id/3|0,y=t%28-4,u=t/28|0,x=u%13-3,r=u/13|0;
  if(free(r,x-1,y))push(r,x-1,y,0);if(free(r,x+1,y))push(r,x+1,y,0);
  if(free(r,x,y+1))push(r,x,y+1,0);
  else{const ts=p=='T'&&f>0&&solid(x,y)+solid(x+2,y)+solid(x,y+2)+solid(x+2,y+2)>=3&&(f==2||[[[0,0],[2,0]],[[2,0],[2,2]],[[0,2],[2,2]],[[0,0],[0,2]]][r].every(([i,j])=>solid(x+i,y+j)));
   const m=sh[r].at[x+3],key=(y*4096+m[0]+m[1]*1024)*4194304+(m[2]+m[3]*1024)*2+(ts?1:0);
   if(!found.has(key)){found.add(key);out.push({cells:sh[r].s.map(([cx,cy])=>[x+cx,y+cy]),tspin:ts})}}
  if(p!='O')for(const dir of [1,-1]){const nr=(r+dir+4)%4,tb=kicks[dir>0?r:nr];
   for(let k=0;k<5;k++){const kx=dir>0?tb[k][0]:-tb[k][0],ky=dir>0?tb[k][1]:-tb[k][1];if(free(nr,x+kx,y-ky)){push(nr,x+kx,y-ky,k==4?2:1);break}}}}
 return out}
// 幅3・深さ2~3の浅いくぼみ (STMBケイブ)。4段以上は深すぎ
function cave(h,wx){let good=0,deep=0;for(let x=0;x<=7;x++){if(wx>=x&&wx<=x+2)continue;const L=x?h[x-1]:99,R=x<7?h[x+3]:99,top=Math.max(h[x],h[x+1],h[x+2]),d=Math.min(L,R)-top;
  if(d>=4)deep=Math.max(deep,d-3);else if(d>=2&&d<=3&&L<99&&R<99&&top-Math.min(h[x],h[x+1],h[x+2])<=1&&!good)good=x+1}return [good,deep]}
// TST判定は封印。消した後に穴が残らないTSDの形だけを切り出す
function tCutout(b){const d=tslot(b);return d.v>=11&&holeCount(d.b)<=holeCount(b)?{b:d.b,v:1}:{b,v:Math.min(d.v,8)/22}}
// 低い列が2列以上並ぶと、その分だけ減点 (中央のSTMBケイブは除く)
function trench(h,cv){const m=[...h].sort((a,b)=>a-b)[5];let pen=0,run=0,dep=0;
 for(let x=0;x<=10;x++){if(x<10&&h[x]<=m-2&&!(cv&&x>=cv-1&&x<=cv+1)){run++;dep+=m-h[x]}else{if(run>=2)pen+=dep;run=0;dep=0}}return pen}
function simpleShape(b,w,f,soonT){
 const h=heightsOf(b),[holes,cover]=dirt(b),[col,ready]=wellTop(b),wx=ready?31-Math.clz32(col):h.indexOf(Math.min(...h));
 let sq=0,prev=-1,extra=0,wells=0,mx=0,sum=0,parity=0;
 const [cv,deep]=cave(h,wx),use=cv&&soonT&&Math.max(...h)<=9,c0=cv-1;
 for(let x=0;x<10;x++){mx=Math.max(mx,h[x]);sum+=h[x];if(x!=wx){if(prev>=0&&!(use&&(x==c0||x==c0+3)))sq+=(h[x]-prev)**2;prev=h[x];
   const dep=Math.min(x?h[x-1]:99,x<9?h[x+1]:99)-h[x];if(dep>=3){extra++;wells+=(extra==1?0.6:2)+(dep>5?dep-4:0)}}}
 for(let y=24-mx;y<24;y++){const v=b[y];parity+=bitCount(v&(y&1?0x155:0x2aa))-bitCount(v&(y&1?0x2aa:0x155))}
 const avg=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null,l=avg(h.slice(0,wx)),r=avg(h.slice(wx+1));
 const bal=(l===null||r===null?0:Math.abs(l-r))+(wx>0&&wx<9?Math.abs(h[wx-1]-h[wx+1])*0.5:0);
 return -(w.holes*holes+w.cover*cover)*f-w.sq*sq-w.height*sum-w.top*Math.max(0,mx-10)**1.6+w.well*Math.min(ready,4)-w.wells*wells
   -w.parity*Math.abs(parity)-w.balance*bal+(ready&&(wx==2||wx==7)?1.5:0)+(use?5:0)-deep*8-trench(h,use?cv:0)*1.5}
// ctx: mode(atk|dig|stack|ren), garbage(段数), pats(成功したドネイトの形)
function simpleThink(board,cur,held,next,b2b,ren,ctx,depth=6,width=20,w=swOf(),plan=null){
 ctx=ctx||{};const mode=ctx.mode||'atk',root=dirt(tCutout(board).b)[0],g=ctx.garbage||0,e=g>0&&g<20?1023&~board[24-g]:0,gh=e&&!(e&(e-1))?e:0,gx=gh?31-Math.clz32(gh):-1;
 const cache=new Map(),spots=(b,p)=>{const k=b.join()+p;let r=cache.get(k);if(!r){r=fastPlaces(b,p);cache.set(k,r)}return r};
 let beam=[{b:board,c:cur,h:held,i:0,bb:b2b,rn:ren,rew:0,first:null,path:[]}],best=null,line=[];
 for(let d=0;d<depth;d++){const out=[],seen=new Map(),f=d<depth-1?0.7:1; /* 途中の穴は軽く、最後に精算 */
  for(const n of beam){if(!n.c)continue;const mx=maxH(n.b),sat=tCutout(n.b).v>=1&&wellTop(n.b)[1]>=4,pinch=mx>=10||mode=='dig',ch=[[n.c,n.h,n.i,false]];
   if(n.h)ch.push([n.h,n.c,n.i,true]);else if(n.i<next.length)ch.push([next[n.i],n.c,n.i+1,true]);
   for(const [p,nh,ni,used] of ch)for(const m of spots(n.b,p)){
    if(m.cells.every(c=>c[1]<4))continue;
    const [nb,l]=aLock(n.b,m.cells),[a,bb,rn]=attack(l,m.tspin,n.bb,n.rn,nb),pc=l&&!nb.some(v=>v);
    let r=a*3+(pc?40:0);
    if(l){if(m.tspin){r+=l>=2?l*5*(mode=='atk'?1.25:1):pinch?1:-5;if(l>=2&&g&&mx<=8&&mode!='dig'&&m.cells.some(c=>c[1]>=24-g))r+=6}else if(l==4)r+=8;else if(!pinch&&!pc&&rn<7)r-=7;
      if(n.bb&&!bb&&mode!='dig')r-=12;
      if(mode=='dig')r+=l*3+a*5+(l&&rn>0?rn*6:0)+(a>=4?10:0);
      if(mode=='stack'&&!pc&&!sat)r-=a>=4?0:5;
      if(sat&&(l==4||m.tspin&&l>=2))r+=8}
    if(ctx.fire)r+=a*3; // 予告が来たか相手が高い: 溜めた火力を続けて撃つ
    if(mode=='ren')r+=l?100+a*3:-300;
    if(p=='T'&&!(m.tspin&&l))r-=pinch?2:tslot(n.b).v>=3?14:6; // TSDの溝があるときはTを温存
    if(used)r-=0.3;
    if(!(m.tspin&&l)&&m.cells.some(([x,y])=>{for(let k=0;k<y;k++)if(n.b[k]>>x&1)return true;return false}))r-=3;
    if(gh){if(!l&&mx>7&&m.cells.some(([x,y])=>x==gx&&y<24-g))r-=mode=='dig'?60:4;
      const [col,ready]=wellTop(nb);if(col==gh&&ready>=2){r+=1.5;if(l&&l<4&&!m.tspin&&mode!='dig')r-=8}}
    const slot=tCutout(nb),full=slot.v>=1,now=dirt(slot.b)[0],bad=Math.max(0,now-root);
    let score=n.rew+r+simpleShape(full?slot.b:nb,w,f,nh=='T'||next.slice(ni,ni+5).includes('T'))+(full?3+w.slot*(nh=='T'||next.slice(ni,ni+4).includes('T')?1.5:1)*(mode=='atk'?1.25:1)+(g&&mx<=8&&mode!='dig'&&nb.slice(24-Math.min(g,8)).some((v,k,a)=>k&&(1023&~v)!=(1023&~a[k-1]))?1.5:0):slot.v*w.slot)
      +(bb?w.b2b:0)+(nh=='T'?3:0)+(nh=='I'?2:0)-w.newHole*bad*(d<depth-1?f:4);
    if(mode=='stack')score+=wellTop(nb)[1]*2;
    if(ctx.pats&&!bad)for(let x=0;x<7;x++){const k=patternKey(nb,x);if(k&&ctx.pats.has(k)){score+=4;break}}
    const node={b:nb,c:next[ni],h:nh,i:ni+1,bb,rn,rew:n.rew+r,score,path:n.path.concat(sig(m.cells)),
      first:n.first||{cells:m.cells,hold:used,tspin:m.tspin,lines:l}};
    const k=nb.join()+nh+ni+bb+rn,o=seen.get(k);if(o===undefined){seen.set(k,out.length);out.push(node)}else if(out[o].score<score)out[o]=node}}
  if(!out.length)break;out.sort((x,y)=>y.score-x.score);beam=out.slice(0,width);
  if(plan){const keep=out.find((o,k)=>k>=width&&o.path.every((v,j)=>v==plan[j]));if(keep)beam.push(keep)}
  best=beam[0].first;line=beam[0].path}
 if(best)best.plan=line.slice(1);return best}
// 見えているミノだけで確定するパフェ。消去回数が少なく、Oが残る手順を優先
function pcBest(rows,cur,hold,next){
 if(rows.slice(0,18).some(r=>r))return null;
 const f=[0,1,2,3].map(y=>rows[23-y]),top=f.reduce((t,r,y)=>r?y+1:t,0),filled=f.reduce((n,r)=>n+bitCount(r),0),q=[cur,...next];
 if(maxH(rows)>4)return null;
 let best=null,nodes=0,found=0;const dead=new Set();
 for(let H=Math.max(1,top);H<=4;H++){const need=(H*10-filled)/4;if(!Number.isInteger(need)||need<1||need>q.length)continue;
  const dfs=(f,H,i,h,clears,first)=>{
   if(H==0){found++;const s=-0.5*clears+(h=='O'?1.5:0);if(!best||s>best.s)best={s,first};return true}
   if(++nodes>6000||found>=25)return false;const c=q[i];if(!c&&!h)return false;
   const key=pcKey(f)*256+i*8+(h?PID[h]:7);if(dead.has(key))return false;
   const ch=[];if(c)ch.push([c,h,i+1,false]);if(h){if(c&&h!=c)ch.push([h,c,i+1,true])}else if(q[i+1])ch.push([q[i+1],c,i+2,true]);
   let any=false;
   for(const [p,nh,j,used] of ch)for(const {mv} of pcReach(f,H,p)){const [g,n]=pcPlace(f,H,mv);if(n&&!pcOk(g,n))continue;
     if(dfs(g,n,j,nh,clears+(n<H),first||{cells:mv.cells,hold:used}))any=true;if(found>=25)return true}
   if(!any)dead.add(key);return any};
  dfs(f,H,0,hold,0,null)}
 return best&&best.first}
// 5~6段からのパフェ (NEXT12用、7手まで)。消したぶん残りの段が減る
function pcDeep(rows,cur,hold,next){
 const filled=rows.reduce((n,r)=>n+bitCount(r),0),q=[cur,...next],dead=new Set(),until=Date.now()+250;
 const regions=(b,L)=>{const e=[];for(let y=24-L;y<24;y++)e.push(1023&~b[y]);
  for(let y=0;y<L;y++)while(e[y]){const g=Array(L).fill(0);g[y]=e[y]&-e[y];
   for(let grew=true;grew;){grew=false;for(let k=y;k<L;k++){const v=(g[k]|g[k]<<1|g[k]>>1|(k?g[k-1]:0)|(k<L-1?g[k+1]:0))&e[k];if(v!=g[k]){g[k]=v;grew=true}}}
   let c=0;for(let k=y;k<L;k++){c+=bitCount(g[k]);e[k]&=~g[k]}if(c&3)return false}
  return true};
 const dfs=(b,L,i,h)=>{if(Date.now()>until)return null;const c=q[i];if(!c&&!h)return null;const key=b.slice(24-L).join()+i+h;if(dead.has(key))return null;
  const ch=[];if(c)ch.push([c,h,i+1,false]);if(h){if(c&&h!=c)ch.push([h,c,i+1,true])}else if(q[i+1])ch.push([q[i+1],c,i+2,true]);
  for(const [p,nh,j,used] of ch)for(const m of fastPlaces(b,p).sort((x,y)=>Math.max(...y.cells.map(c=>c[1]))-Math.max(...x.cells.map(c=>c[1])))){
   if(m.cells.some(c=>c[1]<24-L))continue;const [nb,l]=aLock(b,m.cells);
   if(l==L||regions(nb,L-l)&&dfs(nb,L-l,j,nh))return {cells:m.cells,hold:used}}
  dead.add(key);return null};
 for(let L=Math.max(1,maxH(rows));L<=6;L++){const need=(L*10-filled)/4;if(!Number.isInteger(need)||need<1||need>7||!regions(rows,L))continue;const r=dfs(rows,L,0,hold);if(r)return r}
 return null}
// モードの司令塔。state は手番ごとに持ち回る
function decide(d,state){
 const w=swOf(d.sg),h=maxH(d.rows),oh=d.opp?maxH(d.opp.rows):0,after=h+(d.pending||0);
 const ready=[d.cur,d.hold||d.next[0]].some(p=>p&&places(d.rows,p,true).some(m=>{const l=aLock(d.rows,m.cells)[1];return l==4||m.tspin&&l>=2}));
 const clear=[d.cur,d.hold||d.next[0]].some(p=>p&&places(d.rows,p,false).some(m=>aLock(d.rows,m.cells)[1]>0));
 if(h<=6)state.dig=false;
 if((h>=w.B||after>=15)&&!ready)state.dig=true;
 if(state.released&&h<=4)state.released=false;
 if(oh>=10||h>=w.A||d.pending>0){if(state.stack)state.released=true;state.stack=false}
 else if(h<=6&&!d.pending&&!state.released)state.stack=true;
 let mode=d.ren>=2&&clear&&!(h<=6&&ready)?'ren':state.dig?'dig':null;
 if(!mode){const n=d.rows.reduce((s,r)=>s+bitCount(r),0);
  const deep=d.next.length>=12;
  if(h<=6&&n%2==0&&n<=(deep?28:20)&&n>0&&!holeCount(d.rows)){const m=h<=4?pcBest(d.rows,d.cur,d.hold,d.next):deep?pcDeep(d.rows,d.cur,d.hold,d.next):null;if(m)return {mode:'pc',move:m}}
  mode=state.stack?'stack':'atk'}
 return {mode,w,fire:oh>=10||d.pending>0}}
function withPath(rows,d,m){
 const p=m.hold?(d.hold||d.next[0]):d.cur,same=places(rows,p,true).filter(v=>sig(v.cells)==sig(m.cells));
 const v=same.find(v=>v.tspin==!!m.tspin)||same[0];if(!v)return null;
 const path=[];for(let k=v.key;v.prev.has(k);k=v.prev.get(k)[0])path.unshift(v.prev.get(k)[1]);
 return {cells:m.cells,hold:m.hold,path,spin:!!v.tspin&&aLock(rows,m.cells)[1]>0}}
// 学習用の1人プレイ。APMは 置く時間+消去硬直+操作の無駄 で見積もる
function soloGame(v,seed,pieces){
 const w=swOf(v);let s=seed;const rnd=()=>(s=s*48271%2147483647)/2147483647;
 const q=[];while(q.length<pieces+8){const bag=[...'IJLOSTZ'];while(bag.length)q.push(bag.splice(rnd()*bag.length|0,1)[0])}
 let b=Array(24).fill(0),hold=null,i=0,bb=false,ren=-1,atk=0,time=0,n=0,dig=false,g=0,hx=rnd()*10|0,dead=false;
 for(;n<pieces;n++){const cur=q[i++],h=maxH(b);if(h<=6)dig=false;if(h>=w.B)dig=true;
  const m=simpleThink(b,cur,hold,q.slice(i,i+5),bb,ren,{mode:dig?'dig':'atk',garbage:g},2,5,w);if(!m)break;
  if(m.hold){if(!hold)i++;hold=cur;time+=0.03}const [nb,l]=aLock(b,m.cells);let a;[a,bb,ren]=attack(l,m.tspin,bb,ren,nb);b=nb;atk+=a;
  time+=0.35+(l?[0,0.58,0.67,0.67,0.75][l]:0.12)+(m.tspin?0.1:0);
  if(n%12==11){for(let k=0;k<2;k++){if(rnd()<0.3)hx=(hx+1+(rnd()*9|0))%10;if(b[0])dead=true;b=b.slice(1).concat(1023^(1<<hx))}g+=2;if(dead||b.slice(0,4).some(r=>r)){dead=true;break}}
  if(g)g=b.filter(r=>bitCount(r)==9).length}
 const alive=dead||n<pieces?n/pieces:1;return {apm:alive<1?0:atk*60/(time||1),alive,dead:alive<1}}
// ドネイト特訓: 数手でTSDを決めて穴ゼロにできたら加点
function donateTest(v){
 const w=swOf(v),row=t=>[...t].reduce((a,c,x)=>c=='#'?a|1<<x:a,0);
 const low=['#########.','#########.']; // テトリスの井戸の上に、TSDの溝がある盤面
 const cases=[[['###...####','####.#####',...low],'LTIOS'],[['####...###','#####.####',...low],'JTIOS'],[['##...#####','###.######',...low],'LTOIJ']];
 let ok=0;for(const [rows,seq] of cases){const q=[...seq];let b=Array(24).fill(0),hold=null,i=0;rows.forEach((r,k)=>b[24-rows.length+k]=row(r));
  for(let t=0;t<5&&i<q.length;t++){const cur=q[i++],m=simpleThink(b,cur,hold,q.slice(i),false,-1,{},3,8,w);if(!m)break;
   if(m.hold){if(!hold)i++;hold=cur}const [nb,l]=aLock(b,m.cells);b=nb;if(m.tspin&&l==2){if(!holeCount(b))ok++;break}}}
 return ok}
