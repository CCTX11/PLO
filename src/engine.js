/* ===== PLO engine (pure) ===== */
var R=x=>Math.round(x*100)/100;
var clone=o=>JSON.parse(JSON.stringify(o));
function order(s,from){ // seats clockwise starting after `from`
  const n=s.players.length,out=[];for(let i=1;i<=n;i++)out.push((from+i)%n);return out;}
function nextWhere(s,from,f){for(const i of order(s,from)){if(f(s.players[i]))return i}return -1}
function pot(s){return R(s.players.reduce((a,p)=>a+p.total,0))}
function put(p,amt){ // move chips from stack into bet, returns actual
  if(p.stack!=null){amt=Math.min(amt,p.stack);p.stack=R(p.stack-amt);if(p.stack<=0)p.allIn=true}
  p.bet=R(p.bet+amt);p.total=R(p.total+amt);return amt}
function newHand(cfg){
  const n=cfg.seats,s={cfg:clone(cfg),street:0,currentBet:0,lastRaise:cfg.bb,raiseId:0,raised:false,limpers:0,toAct:-1,done:false,winner:null,log:[]};
  s.players=Array.from({length:n},(_,i)=>({seat:i+1,inHand:!cfg.out[i],folded:false,allIn:false,bet:0,total:0,
    stack:(cfg.stacks&&cfg.stacks[i]!=null&&cfg.stacks[i]!=='')?+cfg.stacks[i]:null,acted:false,seen:-1}));
  for(const p of s.players)if(!p.inHand)p.folded=true;
  const live=s.players.filter(p=>p.inHand).length;
  if(live<2){s.error='Need at least 2 players in the hand';return s}
  let btn=cfg.button%n;if(!s.players[btn].inHand)btn=nextWhere(s,btn,p=>p.inHand);
  s.button=btn;
  const inH=p=>p.inHand;
  let sb,bb;
  if(live===2){sb=btn;bb=nextWhere(s,btn,inH)}else{sb=nextWhere(s,btn,inH);bb=nextWhere(s,sb,inH)}
  s.sbSeat=sb;s.bbSeat=bb;
  if(cfg.bomb>0){ // bomb pot: everyone antes, no blinds, straight to the flop
    for(const p of s.players)if(p.inHand){put(p,cfg.bomb);p.bet=0}
    s.bomb=cfg.bomb;s.street=1;s.currentBet=0;s.lastRaise=cfg.bb;s.raiseId=1;s.big=cfg.bb;s.sbSeat=-1;s.bbSeat=-1;
    s.toAct=nextWhere(s,btn,p=>p.inHand&&!p.folded&&!p.allIn);s.log.push('Bomb pot '+cfg.bomb+' each, flop');return s}
  put(s.players[sb],cfg.sb);put(s.players[bb],cfg.bb);
  let big=cfg.bb,last=bb;
  if(cfg.mode==='tour'&&cfg.ante>0){const p=s.players[bb];let a=cfg.ante;if(p.stack!=null){a=Math.min(a,p.stack);p.stack=R(p.stack-a);if(p.stack<=0)p.allIn=true}p.total=R(p.total+a);s.antePaid=a}
  const stype=cfg.straddle===true?'utg':(cfg.straddle||'off');
  if(cfg.mode==='cash'&&stype==='utg'&&live>2){const st=nextWhere(s,bb,inH);if(st!==btn||live>3){put(s.players[st],cfg.bb*2);big=cfg.bb*2;last=st;s.straddleSeat=st}}
  if(cfg.mode==='cash'&&stype==='button'&&live>3){put(s.players[btn],cfg.bb*2);big=cfg.bb*2;last=btn;s.straddleSeat=btn;s.btnStr=true}
  s.currentBet=big;s.lastRaise=big;s.big=big;
  s.toAct=nextWhere(s,last,p=>p.inHand&&!p.folded&&!p.allIn);
  s.log.push('New hand');
  return s}
function needs(s,p){return p.inHand&&!p.folded&&!p.allIn&&(!p.acted||p.bet<s.currentBet)}
function limits(s){
  const p=s.players[s.toAct];if(!p)return null;const c=s.cfg;
  const toCall=R(Math.min(s.currentBet-p.bet,p.stack==null?Infinity:p.stack));
  const cap=p.stack==null?Infinity:R(p.bet+p.stack); // max total for street
  // preflop the BB ante is left out of the pot-limit math (house rule); it counts from the flop on
  const potForLimit=R(pot(s)-(s.street===0?(s.antePaid||0):0));
  let maxTo=R(s.currentBet+potForLimit+(s.currentBet-p.bet));
  let fiveX=false;
  if(c.mode==='cash'&&c.fiveX&&s.street===0&&!s.raised){maxTo=R(5*s.big+(c.limpAdd??5)*Math.max(0,s.limpers-1));fiveX=true}
  let minTo=R(s.currentBet+Math.max(s.lastRaise,c.bb));
  const others=s.players.filter((q,i)=>i!==s.toAct&&q.inHand&&!q.folded&&!q.allIn).length;
  let canRaise=p.seen!==s.raiseId&&cap>s.currentBet&&others>0;
  // facing a raise that cannot be re-raised by anyone else still lets them call only
  const rt=+c.roundTo||0;
  if(rt>0){maxTo=R(Math.ceil(maxTo/rt-1e-9)*rt);minTo=R(Math.ceil(minTo/rt-1e-9)*rt);if(maxTo<minTo)maxTo=minTo}
  if(minTo>cap)minTo=cap; if(maxTo>cap)maxTo=cap;
  return{toCall,minTo,maxTo,canRaise,cap,fiveX,isBet:s.currentBet===0,potNow:pot(s)}}
function act(s0,type,to){
  const s=clone(s0),i=s.toAct,p=s.players[i];if(!p||s.done)return s0;
  const L=limits(s);
  if(type==='fold'){p.folded=true;s.log.push(`Seat ${p.seat} folds`)}
  else if(type==='call'){const amt=L.toCall;if(s.street===0&&!s.raised&&amt>0)s.limpers++;put(p,amt);s.log.push(amt>0?`Seat ${p.seat} calls ${amt}`:`Seat ${p.seat} checks`)}
  else if(type==='raise'||type==='allin'){
    if(type==='allin'&&p.stack!=null)to=L.canRaise?Math.min(L.cap,L.maxTo):Math.min(L.cap,s.currentBet);
    to=R(to);if(!(to>p.bet))return s0;
    put(p,to-p.bet);
    if(p.stack===0||(type==='allin'&&p.stack==null))p.allIn=true;
    const size=R(p.bet-s.currentBet);
    if(p.bet>s.currentBet){
      if(size>=Math.max(s.lastRaise,s.cfg.bb)||s.currentBet===0&&size>=s.cfg.bb){s.lastRaise=size;s.raiseId++}
      else s.shortNote=`Seat ${p.seat} all-in for less than a full raise: players who already acted can only call or fold`;
      s.currentBet=p.bet;s.raised=true;
      s.log.push(`Seat ${p.seat} ${p.allIn?'all-in':(s0.currentBet===0?'bets':'raises to')} ${p.bet}`);
    }else s.log.push(`Seat ${p.seat} all-in for ${p.bet} (call)`);
  }
  p.acted=true;p.seen=s.raiseId;
  return advance(s,i)}
function advance(s,from){
  const alive=s.players.filter(p=>p.inHand&&!p.folded);
  if(alive.length===1){s.done=true;s.winner=s.players.indexOf(alive[0]);s.toAct=-1;return s}
  const nx=nextWhere(s,from,p=>needs(s,p));
  if(nx>=0){s.toAct=nx;return s}
  const canBet=alive.filter(p=>!p.allIn).length;
  if(s.street===3||canBet<=1){s.showdown=true;s.done=true;s.toAct=-1;s.runout=s.street<3;return s}
  s.street++;s.currentBet=0;s.lastRaise=s.cfg.bb;s.raiseId++;s.raised=false;s.shortNote=null;
  for(const p of s.players){p.bet=0;p.acted=false;p.seen=-1}
  s.toAct=nextWhere(s,s.button,p=>p.inHand&&!p.folded&&!p.allIn);
  s.log.push(['Preflop','Flop','Turn','River'][s.street]);
  return s}
function pots(s){ // side pots from total contributions
  const ps=s.players,live=ps.filter(p=>p.inHand&&!p.folded);
  const levels=[...new Set(live.map(p=>p.total))].sort((a,b)=>a-b);
  const out=[];let prev=0;
  for(const L of levels){
    const amt=R(ps.reduce((a,p)=>a+Math.max(0,Math.min(p.total,L)-Math.min(p.total,prev)),0));
    const elig=live.filter(p=>p.total>=L).map(p=>ps.indexOf(p));
    if(amt>0){
      if(out.length&&out[out.length-1].elig.length===elig.length)out[out.length-1].amt=R(out[out.length-1].amt+amt);
      else out.push({amt,elig})}
    prev=L}
  // money from folded players above the top live level goes into the last pot
  const extra=R(ps.reduce((a,p)=>a+Math.max(0,p.total-prev),0));if(extra&&out.length)out[out.length-1].amt=R(out[out.length-1].amt+extra);
  let returned=null;
  if(out.length&&out[out.length-1].elig.length===1){const r=out.pop();returned={seat:r.elig[0],amt:r.amt}}
  return{pots:out,returned}}
function splitAmt(amt,winners,unit,orderIdx){ // winners: indices; returns map
  const res={};const n=winners.length;if(!n)return res;
  const units=Math.round(amt/unit),each=Math.floor(units/n);let rem=units-each*n;
  const sorted=orderIdx.filter(i=>winners.includes(i));
  for(const w of sorted){res[w]=R(each*unit+(rem>0?unit:0));if(rem>0)rem--}
  // leftover below one unit (amount not multiple of unit)
  const diff=R(amt-Object.values(res).reduce((a,b)=>a+b,0));if(diff)res[sorted[0]]=R(res[sorted[0]]+diff);
  return res}
function payouts(s,picks){ // picks[k]={hi:[idx],lo:[idx]}
  const {pots:P,returned}=pots(s),unit=s.cfg.unit||1,ord=order(s,s.button),tot={};
  const add=m=>{for(const k in m)tot[k]=R((tot[k]||0)+m[k])};
  const detail=P.map((pt,k)=>{const pk=picks[k]||{hi:[],lo:[]};
    if(!pk.hi.length)return{amt:pt.amt,ready:false};
    if(s.cfg.game==='PLO8'&&pk.lo.length){
      const units=Math.round(pt.amt/unit),loU=Math.floor(units/2),lo=R(loU*unit),hi=R(pt.amt-lo);
      const a=splitAmt(hi,pk.hi,unit,ord),b=splitAmt(lo,pk.lo,unit,ord);add(a);add(b);return{amt:pt.amt,ready:true,hi,lo,a,b}}
    const a=splitAmt(pt.amt,pk.hi,unit,ord);add(a);return{amt:pt.amt,ready:true,hi:pt.amt,a}});
  if(returned)tot[returned.seat]=R((tot[returned.seat]||0)+returned.amt);
  return{tot,detail,returned}}
function quickMax(potAll,cur,own){return R(cur+potAll+(cur-own))}
function livePots(s){ // during betting: split only at all-in levels
  const ps=s.players,live=ps.filter(p=>p.inHand&&!p.folded);
  const levels=[...new Set(live.filter(p=>p.allIn).map(p=>p.total))].sort((a,b)=>a-b);
  const out=[];let prev=0;
  for(const L of levels){
    const amt=R(ps.reduce((a,p)=>a+Math.max(0,Math.min(p.total,L)-Math.min(p.total,prev)),0));
    const elig=live.filter(p=>p.total>=L||!p.allIn).map(p=>ps.indexOf(p));
    if(amt>0)out.push({amt,elig});prev=L}
  const rest=R(ps.reduce((a,p)=>a+Math.max(0,p.total-prev),0));
  if(rest>0)out.push({amt:rest,elig:live.filter(p=>!p.allIn).map(p=>ps.indexOf(p)),open:true});
  return out}

