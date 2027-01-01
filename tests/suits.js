// Plays out each recommended plan against every layout and every defence.
const S=new Function(require('fs').readFileSync(__dirname+'/../public/suits/solver.js','utf8')+';return Suit')();let x=5;const r=()=>(x=(x*1103515245+12345)%2147483648)/2147483648;
function worst(st,need,R,w,first){ // tricks (AVG) or success under best defence in layout w
  const avg=need===S.AVG;if(!avg&&need<=0)return 1;if(!st.nT&&!st.sT)return 0;if(!st.gT)return avg?Math.max(st.nT,st.sT):+(Math.max(st.nT,st.sT)>=need);
  const [h,i]=first?[first.h,first.i]:S.leadChoice(st,need,R);let m=99;
  for(const a of S.moves(st)){if(!S.secondOk(st,h,a)(w))continue;const t=first&&a===st.g.length-1?first.t:S.thirdChoice(st,h,i,a,need,R);
    for(const b of S.moves(st)){if(a<0&&b<0)continue;const W=h==='N'?b:a,E=h==='N'?a:b;if(W===E&&st.g[W]<2)continue;const q=S.step(st,h==='N'?i:t,h==='N'?t:i,W,E);if(q.map[w]<0)continue;
      m=Math.min(m,worst(q.nx,avg?need:need-q.won,S.carry(st,q,need,R),q.map[w])+(avg?q.won:0));}}
  return m;}
let n=0,bad=0,slow=0,mx=0;
for(let k=0;k<160;k++){const tot=5+Math.floor(r()*6),c=[...S.RANKS].sort(()=>r()-.5).slice(0,tot),j=1+Math.floor(r()*(tot/2));const N=c.slice(0,j).join(''),Q=c.slice(j).join('');S.reset();const p=S.setup(N,Q);
 for(const need of [S.AVG,1+Math.floor(r()*Q.length)]){try{S.begin(8000);const t=Date.now(),L=S.lines(p,need),b=S.best(p,need);mx=Math.max(mx,Date.now()-t);if(Math.abs(L[0].p-b.p)>1e-9){bad++;console.log('best mismatch',N,Q,need,L[0].p,b.p)}
  for(const l of [L[0],L[L.length>>1]]){n++;for(let w=0;w<p.st.W;w++){const g=worst(p.st,need,l.v,w,l),want=S.at(l.v,w);if(g<want){bad++;console.log('plan fails',N,Q,need,'layout',w,g,want);break}}}}catch(e){if(e instanceof S.TooBig){slow++;console.log('slow',N,Q,need)}else throw e}}}
console.log('plans checked',n,'bad',bad,'slow',slow,'slowest ms',mx);
const near=(a,b,t,w)=>{S.reset();S.begin(0);const g=S.best(S.setup(a,b),t).p;if(Math.abs(g-w)>.0006){bad++;console.log('odds',a,b,t,g,w)}};
near('AJT','432',2,.76);near('JT543','A2',3,.646);near('AT4','Q32',2,.7448);near('AT42','953',2,.5751);near('AQ932','KT54',5,1);
console.log(bad?'FAILED':'All good');process.exitCode=bad?1:0;
