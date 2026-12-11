/* ===== UI ===== */
var $=id=>document.getElementById(id);
var KEY='plo-dealer-v1';
var DEF={mode:'cash',game:'PLO',tab:'hand',seats:9,button:0,out:[],stacks:[],
  cash:{sb:1,bb:3,straddle:false,fiveX:true,limpAdd:5,unit:1,roundTo:5},tour:{sb:500,bb:1000,ante:1000,unit:100}};
var S,state,hist=[],picks=[],entry='',padAllIn=false;
try{S=Object.assign(clone(DEF),JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){S=clone(DEF)}
if(S.cash.limpAdd==null)S.cash.limpAdd=5;if(S.cash.roundTo==null)S.cash.roundTo=5;
function save(){try{localStorage.setItem(KEY,JSON.stringify({...S,_state:state,_hist:hist.slice(-40),_picks:picks}))}catch(e){}}
function cfg(){const m=S[S.mode];return{mode:S.mode,game:S.game,seats:S.seats,button:S.button,out:S.out.slice(0,S.seats),stacks:S.stacks.slice(0,S.seats),
  sb:+m.sb,bb:+m.bb,ante:S.mode==='tour'?+m.ante:0,straddle:S.mode==='cash'&&m.straddle,fiveX:S.mode==='cash'&&m.fiveX,limpAdd:+(m.limpAdd??5),unit:+m.unit||1,roundTo:S.mode==='cash'?+(m.roundTo??5):+m.unit||0}}
var fmt=x=>{if(x==null||!isFinite(x))return'–';const t=(+x).toLocaleString(undefined,{maximumFractionDigits:2});return S.mode==='cash'?'$'+t:t};
var bbs=x=>S.mode==='tour'&&state?(' · '+(x/state.cfg.bb).toFixed(1)+' BB'):'';
function startHand(){const c=cfg();if(S.bombNext){c.bomb=S.bombNext;S.bombNext=0}state=newHand(c);hist=[];picks=[];save();render()}
function nextHand(){const n=S.seats;let b=(state&&state.button!=null?state.button:S.button);
  if(S.btnPending){b=S.button;S.btnPending=false}else{for(let i=1;i<=n;i++){const k=(b+i)%n;if(!S.out[k]){b=k;break}}}S.button=b;
  // carry stacks forward if known
  if(state&&state.players.some(p=>p.stack!=null)){
    state.players.forEach((p,i)=>{if(p.stack!=null){
      // at a showdown the app doesn't know who won, so those players' stacks become unknown instead of wrong
      if(state.showdown&&p.inHand&&!p.folded){S.stacks[i]=null;return}
      let st=p.stack;if(state.winner===i)st+=pot(state);S.stacks[i]=R(st)}})}
  startHand()}
function doAct(t,to){const ns=act(state,t,to);if(ns!==state){hist.push(state);state=ns;picks=[];save();render()}}
function undo(){if(hist.length){state=hist.pop();picks=[];save();render()}}
function seg(id,val,on){const el=$(id);el.querySelectorAll('button[data-v]').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.v===val);b.onclick=()=>on(b.dataset.v)})}
function render(){
  document.body.dataset.mode=S.mode;
  seg('modeSeg',S.mode,v=>{if(v!==S.mode){S.mode=v;startHand()}});
  seg('gameSeg',S.game,v=>{S.game=v;if(state)state.cfg.game=v;picks=[];save();render()});
  $('bpB').hidden=S.mode!=='cash';$('bpB').setAttribute('aria-pressed',!!state.bomb);$('bpB').onclick=bomb;
  seg('tabSeg',S.tab,v=>{S.tab=v;save();render()});
  $('handView').hidden=S.tab!=='hand';$('quickView').hidden=S.tab!=='quick';
  const c=state.cfg;
  $('stakes').innerHTML=(state.bomb?`<span class="modebadge">Bomb pot ${fmt(state.bomb)}</span>`:'')+(S.mode==='cash'
    ?`<span><b>${fmt(c.sb)}/${fmt(c.bb)}</b> cash</span>${c.straddle&&c.straddle!=='off'?`<span>${c.straddle==='button'?'Button':'UTG'} straddle</span>`:''}${c.fiveX?`<span>5x open, +${fmt(c.limpAdd)}/limper</span>`:''}${c.roundTo>1?`<span>Bets round to ${fmt(c.roundTo)}</span>`:''}<span>${S.game}</span>`
    :`<span class="modebadge">Tournament</span><span>Blinds <b>${fmt(c.sb)}/${fmt(c.bb)}</b></span><span>BB ante <b>${fmt(c.ante)}</b></span><span>${S.game}</span>`);
  if(S.tab==='quick'){quick();return}
  drawTable();drawSide()}
function drawTable(){
  const t=$('table'),n=state.players.length,gap=28;
  t.querySelectorAll('.seat,.bet').forEach(e=>e.remove());
  $('potV').textContent=fmt(pot(state));
  const anyAI=state.players.some(p=>p.inHand&&!p.folded&&p.allIn);let pl=$('potList');
  if(!pl){pl=document.createElement('div');pl.id='potList';pl.className='potlist';document.querySelector('.center').appendChild(pl)}
  if(anyAI){const P=state.showdown?pots(state).pots:livePots(state);
    const chipCol=['#e8b53a','#c62828','#1f8a4c','#1e5a8b','#222','#7b3fa0'];
    const stack=(amt,k)=>{const n=Math.max(1,Math.min(6,1+Math.floor(Math.log(amt/state.cfg.bb+1)/Math.log(3))));let h='';for(let j=0;j<n;j++)h+=`<i style="bottom:${j*4}px;background:${chipCol[k%chipCol.length]}"></i>`;return `<span class="stk" style="height:${12+(n-1)*4}px">${h}</span>`};
    pl.innerHTML=P.map((pt,k)=>`<div>${stack(pt.amt,k)}<b>${k===0?'Main':'Side '+k}</b> <span class="num">${fmt(pt.amt)}</span> <span class="el">seats ${pt.elig.map(i=>state.players[i].seat).join(', ')}</span></div>`).join('');
  }else pl.innerHTML='';
  document.querySelector('.center').classList.toggle('hasp',!!pl.innerHTML);document.querySelector('.feltlogo').style.display=pl.innerHTML?'none':'';
  $('street').textContent=state.done?(state.showdown?'Showdown':'Hand over'):['Preflop','Flop','Turn','River'][state.street];
  state.players.forEach((p,i)=>{
    const a=(90+gap+i*(360-2*gap)/(n-1))*Math.PI/180,x=50+45*Math.cos(a),y=50+44*Math.sin(a);
    const d=document.createElement('button');d.type='button';d.dataset.i=i;
    const outNext=!!S.out[i]&&p.inHand;
    d.className='seat'+(outNext?' outnext':'')+(!p.inHand?' out':p.folded?' fold':'')+(i===state.toAct?' act':'')+(p.allIn?' ai':'');
    d.style.left=x+'%';d.style.top=y+'%';
    let tag=outNext?'out next hand':!p.inHand?'dealt out':p.folded?'fold':p.allIn?'ALL-IN':i===state.sbSeat?'SB':i===state.bbSeat?'BB':i===state.straddleSeat?(state.btnStr?'BTN STR':'STR'):'';
    if(p.stack!=null&&p.inHand&&!p.folded&&!p.allIn)tag=(tag?tag+' · ':'')+fmt(p.stack);
    d.innerHTML=`<div class="disc">${p.seat}${i===state.button&&!S.btnPending?'<span class="dealer">D</span>':''}${S.btnPending&&i===S.button?'<span class="dealer" style="background:var(--gold)">D</span>':''}</div><div class="tag${p.allIn?' ai':''}">${tag}</div>`;
    d.setAttribute('aria-label',`Seat ${p.seat}: tap to deal ${S.out[i]?'in':'out'}`);
    d.onclick=()=>seatTap(i);
    t.appendChild(d);
    if(p.bet>0){const b=document.createElement('div');b.className='bet num';b.textContent=fmt(p.bet);
      b.style.left=(50+34*Math.cos(a))+'%';b.style.top=(50+(Math.sin(a)<0?31:25)*Math.sin(a))+'%';t.appendChild(b)}
  })}
function drawSide(){
  const el=$('side'),s=state;
  if(s.error){el.innerHTML=`<div class="panel"><div class="note">${s.error}. Open Setup to seat players.</div></div>`;return}
  if(s.done&&!s.showdown){
    el.innerHTML=`<div class="panel sd"><h2>Hand over</h2><div class="sub">Everyone else folded.</div>
    <button class="primary" id="nh">Next hand</button><div class="row2"><button id="un">Undo</button></div></div>`;
    $('nh').onclick=nextHand;$('un').onclick=undo;return}
  if(s.showdown){showdown(el);return}
  const p=s.players[s.toAct],L=limits(s);
  const callLbl=L.toCall>0?`Call<small>${fmt(L.toCall)}</small>`:'Check';
  const r=L.isBet?'Bet':'Raise';
  const shortAI=p.stack!=null&&L.cap<=s.currentBet;
  el.innerHTML=`<div class="panel">
   <div class="who"><div class="t">Seat <b>${p.seat}</b> to act</div><div class="sub">${L.toCall>0?'To call '+fmt(L.toCall):'Nothing to call'}${p.stack!=null?' · stack '+fmt(p.stack):''}</div></div>
   <div class="big"><div class="stat max"><div class="k">${L.canRaise?(L.isBet?'Pot bet':'Pot raise to')+(L.fiveX?' (5x rule)':''):'No raise allowed'}</div><div class="v num">${L.canRaise?fmt(L.maxTo):'–'}</div><div class="sub">${L.canRaise?bbs(L.maxTo).replace(' · ',''):''}</div></div>
   <div class="stat"><div class="k">Min ${r.toLowerCase()}${L.isBet?'':' to'}</div><div class="v num">${L.canRaise?fmt(L.minTo):'–'}</div></div></div>
   <div class="acts">
    <button class="fold w2" id="aF">Fold</button>
    <button class="w2" id="aC">${shortAI?`All-in call<small>${fmt(L.cap-p.bet)}</small>`:callLbl}</button>
    <button class="pot w2" id="aP" ${L.canRaise?'':'disabled'}>Pot<small>${L.canRaise?fmt(L.maxTo):'–'}</small></button>
    <div style="grid-column:span 6;display:grid;grid-template-columns:4fr 1fr;grid-gap:8px;gap:8px">
     <button class="raise" id="aR" ${L.canRaise?'':'disabled'}>${r} amount…</button>
     <button class="ai" id="aA">${p.stack!=null&&Math.min(L.cap,L.canRaise?L.maxTo:s.currentBet)<L.cap?'Max bet':'All-in'}${p.stack!=null?`<small>${fmt(Math.min(L.cap,L.canRaise?L.maxTo:s.currentBet))}</small>`:''}</button></div>
   </div>
   <div class="row2"><button id="un" ${hist.length?'':'disabled'}>Undo</button>${S.mode==='cash'?(()=>{const st=S.cash.straddle===true?'utg':(S.cash.straddle||'off');const cs=s.cfg.straddle===true?'utg':(s.cfg.straddle||'off');return `<button id="stB" class="strad" aria-pressed="${st!=='off'}">Straddle: ${{off:'Off',utg:'UTG',button:'Button'}[st]}<br><span class="num">${st==='off'?'tap for UTG':fmt(2*S.cash.bb)}${st!==cs?' · next hand':''}</span></button>`})():''}<button id="nh">New hand</button></div>
   <div class="sub" style="margin-top:8px">Tap a seat to deal it out or in. Double-tap a seat to give it the button.</div>
   ${s.shortNote?`<div class="note">${s.shortNote}.</div>`:''}
   <details class="log"><summary>Hand log</summary>${s.log.slice(-14).join('<br>')}</details></div>`;
  $('aF').onclick=()=>doAct('fold');$('aC').onclick=()=>doAct(shortAI?'allin':'call');
  $('aA').onclick=()=>{if(p.stack!=null)doAct('allin');else openPad(true)};
  $('aR').onclick=()=>openPad(false);$('aP').onclick=()=>doAct(L.maxTo>=L.cap&&p.stack!=null?'allin':'raise',L.maxTo);
  $('un').onclick=undo;$('nh').onclick=()=>{if(hist.length===0||confirmInline('nh'))nextHand()};
  if($('stB'))$('stB').onclick=toggleStraddle;
}
function fresh(){return hist.length===0&&!state.done}
var tapT=null,tapI=-1;
function seatTap(i){if(tapT&&tapI===i){clearTimeout(tapT);tapT=null;tapI=-1;moveButton(i);return}
  if(tapT)clearTimeout(tapT);tapI=i;tapT=setTimeout(()=>{tapT=null;tapI=-1;toggleOut(i)},320)}
function moveButton(i){S.button=i;S.btnPending=true;if(fresh()){S.btnPending=false;startHand()}else{save();render()}}
function toggleOut(i){S.out[i]=!S.out[i];if(fresh())startHand();else{save();render()}}
function bomb(){const el=$('bombSheet');const bb=S.cash.bb;
  el.innerHTML=`<div><h2 style="font:700 26px Barlow Condensed;margin:0 0 4px">Bomb pot</h2><div class="sub">Every dealt-in player puts in this amount, then it goes straight to the flop.</div>
   <div class="sizes" style="grid-template-columns:repeat(5,minmax(0,1fr))">${[5,10,15,20,25].map(v=>`<button data-bp="${v}">${fmt(v)}<br><span class="num">each</span></button>`).join('')}</div>
   <div class="form"><label class="f">Other amount<input type="number" inputmode="decimal" id="bpX" placeholder="e.g. 50"></label></div>
   <button class="primary" id="bpGo">Deal bomb pot</button><div class="row2"><button id="bpC">Cancel</button></div></div>`;
  el.classList.add('on');
  const go=v=>{v=+v;if(!(v>0))return;el.classList.remove('on');S.bombNext=v;if(fresh())startHand();else nextHand()};
  el.querySelectorAll('[data-bp]').forEach(b=>b.onclick=()=>go(b.dataset.bp));
  $('bpGo').onclick=()=>go($('bpX').value);$('bpC').onclick=()=>el.classList.remove('on');el.onclick=ev=>{if(ev.target===el)el.classList.remove('on')}}
function toggleStraddle(){const cur=S.cash.straddle===true?'utg':(S.cash.straddle||'off');S.cash.straddle={off:'utg',utg:'button',button:'off'}[cur];if(fresh())startHand();else{save();render()}}
function confirmInline(id){const b=$(id);if(b.dataset.sure){return true}b.dataset.sure=1;b.textContent='Tap again to deal next hand';setTimeout(()=>{if(b.isConnected){delete b.dataset.sure;b.textContent='New hand'}},2500);return false}
function showdown(el){
  const s=state,{returned}=pots(s);
  el.innerHTML=`<div class="panel sd"><h2>${s.runout?'All-in: run it out':'Showdown'}</h2>
   ${returned?`<div class="note">Return uncalled ${fmt(returned.amt)} to seat ${s.players[returned.seat].seat} first.</div>`:''}
   <button class="primary" id="nh">Next hand</button>
   <div class="row2"><button id="un">Undo last action</button></div></div>`;
  $('nh').onclick=nextHand;$('un').onclick=undo}
/* ---- amount pad ---- */
function chipSet(){const bb=state.cfg.bb;if(S.mode==='cash'){return bb<=3?[5,25,100,500]:bb<=5?[5,25,100,1000]:[25,100,500,1000]}
  const u=[25,100,500,1000,5000,25000,100000,500000];const st=u.filter(v=>v>=bb/4);return st.slice(0,4)}
function padVal(){if(entry==='')return null;let v=+entry;const rt=state&&+state.cfg.roundTo||0;if(rt>0&&!padAllIn)v=R(Math.ceil(v/rt-1e-9)*rt);return v}
function openPad(ai){entry='';padAllIn=ai;$('padAI').checked=ai;$('pad').classList.add('on');drawPad()}
function closePad(){$('pad').classList.remove('on')}
function drawPad(){
  const s=state,p=s.players[s.toAct],L=limits(s),v=padVal(),u=s.cfg.unit||1;
  const unknown=p.stack==null;$('aiWrap').hidden=!unknown;
  const r=L.isBet?'Bet':'Raise to';$('padT').textContent=padAllIn?'All-in, total in front':r;
  $('padV').textContent=v==null?fmt(0):fmt(v);
  const ok=v!=null&&(padAllIn?(v>p.bet&&v<=(L.canRaise?L.maxTo:s.currentBet)+1e-9):(L.canRaise&&v>=L.minTo-1e-9&&v<=L.maxTo+1e-9));
  $('padV').classList.toggle('bad',v!=null&&!ok);
  $('padS').innerHTML=(p.bet>0?`Already in front: ${fmt(p.bet)}<br>`:'')+(v!=null&&v>s.currentBet&&!L.isBet?`Call ${fmt(s.currentBet-p.bet)} + raise ${fmt(v-s.currentBet)}<br>`:'')+`Min ${fmt(L.minTo)} · Max ${fmt(L.maxTo)}`;
  $('chips').innerHTML=chipSet().map(c=>`<button data-c="${c}">+${fmt(c)}</button>`).join('');
  const frac=f=>{const pa=L.potNow+L.toCall;let x=s.currentBet+f*pa;x=Math.round(x/u)*u;return R(Math.min(L.maxTo,Math.max(L.minTo,x)))};
  const sz=[['Min',L.minTo],['Pot',L.maxTo]];
  $('sizes').innerHTML=sz.map(([n,x])=>`<button data-x="${x}">${n}<br><span class="num">${fmt(x)}</span></button>`).join('');
  $('keys').innerHTML=['1','2','3','4','5','6','7','8','9','00','0','⌫'].map(k=>`<button data-k="${k}">${k}</button>`).join('');
  const lbl=padAllIn?`All-in ${fmt(v)}`:(L.isBet?'Bet ':'Raise to ')+fmt(v);
  $('padOK').disabled=!ok;$('padOK').textContent=ok?lbl:(v==null?'Enter an amount':padAllIn?`All-in can't be over ${fmt(L.canRaise?L.maxTo:s.currentBet)}`:`Min ${fmt(L.minTo)} · max ${fmt(L.maxTo)}`);
  $('chips').querySelectorAll('button').forEach(b=>b.onclick=()=>{const base=v==null?p.bet:v;entry=String(R(base+ +b.dataset.c));drawPad()});
  $('sizes').querySelectorAll('button').forEach(b=>b.onclick=()=>{entry=b.dataset.x;drawPad()});
  $('keys').querySelectorAll('button').forEach(b=>b.onclick=()=>{const k=b.dataset.k;entry=k==='⌫'?entry.slice(0,-1):(entry+k).replace(/^0+(?=\d)/,'');drawPad()});
}
$('padAI').onchange=e=>{padAllIn=e.target.checked;drawPad()};
$('padX').onclick=closePad;$('pad').onclick=e=>{if(e.target.id==='pad')closePad()};
$('padOK').onclick=()=>{const v=padVal();closePad();doAct(padAllIn?'allin':'raise',v)};
/* ---- quick calc ---- */
function quick(){
  const g=id=>+$(id).value||0;
  const mx=quickMax(g('qPot'),g('qCur'),g('qOwn'));$('qOut').textContent=(g('qCur')>0?'Raise to ':'Bet ')+fmt(mx);
  $('qSub').textContent=g('qCur')>0?`Call ${fmt(g('qCur')-g('qOwn'))}, then raise the pot after the call (${fmt(g('qPot')+g('qCur')-g('qOwn'))}).`:'No bet yet: the max bet is the pot.';
  const cu=g('cU')||1,cn=Math.max(1,Math.round(g('cN'))),sp=splitAmt(g('cAmt'),[...Array(cn).keys()],cu,[...Array(cn).keys()]);
  const vals=Object.values(sp),lo=Math.min(...vals),odd=vals.filter(x=>x>lo).length;
  $('cOut').textContent=fmt(lo)+' each';$('cSub').textContent=odd?`Plus one extra ${fmt(cu)} chip to ${odd} player${odd>1?'s':''}, starting left of the button.`:'Splits evenly.';
  const hu=g('hU')||1,hh=Math.max(1,Math.round(g('hH'))),hl=Math.max(0,Math.round(g('hL'))),A=g('hAmt');
  if(!hl){$('hOut').textContent='High scoops '+fmt(A);$('hSub').textContent='No qualifying low.';}
  else{const loT=R(Math.floor(Math.round(A/hu)/2)*hu),hiT=R(A-loT);
    const a=Object.values(splitAmt(hiT,[...Array(hh).keys()],hu,[...Array(hh).keys()])),b=Object.values(splitAmt(loT,[...Array(hl).keys()],hu,[...Array(hl).keys()]));
    $('hOut').textContent=`High ${fmt(hiT)} · Low ${fmt(loT)}`;
    $('hSub').textContent=`Each high: ${a.map(fmt).join(', ')}. Each low: ${b.map(fmt).join(', ')}. Odd chip goes to the high half.`}}
document.querySelectorAll('#quickView input').forEach(i=>i.oninput=quick);
/* ---- setup ---- */
var draft;
function openSetup(){draft=clone(S);$('setup').classList.add('on');drawSetup()}
function drawSetup(){
  const m=draft[draft.mode],cash=draft.mode==='cash';
  const pre=[[1,2],[1,3],[2,5],[5,10]];
  $('setupBody').innerHTML=`<h2 style="font:700 26px Barlow Condensed;margin:0">Setup: ${cash?'cash game':'tournament'}</h2>
   ${cash?`<h3>Stakes</h3><div class="presets">${pre.map(([a,b])=>`<button data-p="${a},${b}" aria-pressed="${+m.sb===a&&+m.bb===b}">$${a}/$${b}</button>`).join('')}</div>`:''}
   <div class="form">
    <label class="f">Small blind<input type="number" inputmode="decimal" id="sSb" value="${m.sb}"></label>
    <label class="f">Big blind<input type="number" inputmode="decimal" id="sBb" value="${m.bb}"></label>
    ${cash?'':`<label class="f">Big blind ante<input type="number" inputmode="decimal" id="sAn" value="${m.ante}"></label>`}
    <label class="f">Smallest chip in play<input type="number" inputmode="decimal" id="sU" value="${m.unit}"></label>
    ${cash?`<label class="f">Round bets to<input type="number" inputmode="decimal" id="sRt" value="${m.roundTo??5}"></label>`:''}
    <label class="f">Seats at table<select id="sN">${[2,3,4,5,6,7,8,9,10].map(k=>`<option ${k===draft.seats?'selected':''}>${k}</option>`).join('')}</select></label>
   </div>
   ${cash?`<label class="f" style="max-width:320px">Straddle (2x big blind)<select id="sSt">${[['off','Off'],['utg','UTG'],['button','Button']].map(([v,l])=>`<option value="${v}" ${(m.straddle===true?'utg':(m.straddle||'off'))===v?'selected':''}>${l}</option>`).join('')}</select></label>
   <label class="chk"><input type="checkbox" id="s5" ${m.fiveX?'checked':''}> First preflop raise can go to 5x the big blind</label>
   <label class="f" style="max-width:320px">Each limper after the first adds<input type="number" inputmode="decimal" id="sLa" value="${m.limpAdd??5}"></label>`:''}
   <h3>Seats</h3><div class="sub">Tap a seat to sit it out or back in. Tap D to give it the button. Stacks are optional; enter them to get one-tap all-ins.</div>
   <div class="seatgrid">${Array.from({length:draft.seats},(_,i)=>`<div><button class="${draft.out[i]?'off':''}" data-o="${i}">Seat ${i+1}</button>
     <button class="${draft.button===i?'btn':''}" data-b="${i}">D</button>
     <input type="number" inputmode="decimal" placeholder="Stack" data-s="${i}" value="${draft.stacks[i]??''}"></div>`).join('')}</div>
   <button class="primary" id="sOK">Save and deal a new hand</button><div class="row2"><button id="sX">Cancel</button><button id="sClr">Clear stacks</button></div>`;
  const B=$('setupBody'),rd=()=>{m.sb=+$('sSb').value;m.bb=+$('sBb').value;m.unit=+$('sU').value||1;if(!cash)m.ante=+$('sAn').value||0;
    if(cash){m.roundTo=+$('sRt').value||0;m.straddle=$('sSt').value;m.fiveX=$('s5').checked;m.limpAdd=+$('sLa').value||0}
    B.querySelectorAll('[data-s]').forEach(x=>{draft.stacks[+x.dataset.s]=x.value===''?null:+x.value})};
  B.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{rd();const [a,c]=b.dataset.p.split(',').map(Number);m.sb=a;m.bb=c;m.unit=1;drawSetup()});
  B.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{rd();const i=+b.dataset.o;draft.out[i]=!draft.out[i];drawSetup()});
  B.querySelectorAll('[data-b]').forEach(b=>b.onclick=()=>{rd();draft.button=+b.dataset.b;drawSetup()});
  $('sN').onchange=e=>{rd();draft.seats=+e.target.value;if(draft.button>=draft.seats)draft.button=0;drawSetup()};
  $('sClr').onclick=()=>{draft.stacks=[];drawSetup()};
  $('sX').onclick=()=>$('setup').classList.remove('on');
  $('sOK').onclick=()=>{rd();const {tab,game,mode}=S;S=Object.assign(draft,{tab,game,mode});$('setup').classList.remove('on');startHand()}}
$('setupBtn').onclick=openSetup;
/* ---- boot ---- */
if(S._state&&S._state.players&&S._state.players.length===S.seats){state=S._state;hist=S._hist||[];picks=S._picks||[];delete S._state;delete S._hist;delete S._picks;render()}
else{delete S._state;delete S._hist;delete S._picks;startHand()}
