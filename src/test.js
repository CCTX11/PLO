const fs=require('fs');eval(fs.readFileSync(__dirname+'/engine.js','utf8'));
let fails=0;const eq=(a,b,m)=>{if(JSON.stringify(a)!==JSON.stringify(b)){fails++;console.log('FAIL',m,'got',JSON.stringify(a),'want',JSON.stringify(b))}else console.log('ok',m)};
const base={mode:'cash',game:'PLO',seats:6,sb:1,bb:3,ante:0,straddle:false,fiveX:false,unit:1,out:[],stacks:[],button:0};
// $1/$3 no 5x: UTG (seat4, idx3) max 10
let s=newHand(base);eq(s.toAct,3,'UTG to act');eq(limits(s).maxTo,10,'1/3 pot open 10');eq(limits(s).minTo,6,'min raise 6');
s=newHand({...base,fiveX:true});eq(limits(s).maxTo,15,'5x open 15');
s=act(s,'raise',15);eq(limits(s).maxTo,15+ (1+3+15) +15,'reraise normal math');// 15+19+15=49
s=newHand({...base,sb:1,bb:2});eq(limits(s).maxTo,7,'1/2 open 7');
s=newHand({...base,sb:1,bb:2,straddle:true});eq(limits(s).maxTo,15,'straddle 4 -> 15');eq(s.toAct,4,'left of straddle');
// tournament BBA 1000/2000/2000: ante left out preflop -> 7000; counts postflop
s=newHand({...base,mode:'tour',sb:1000,bb:2000,ante:2000,unit:100});eq(limits(s).maxTo,7000,'BBA open 7000 (no ante)');
// postflop: pot 100, bet 50 -> 250
s=newHand({...base,seats:2,sb:1,bb:2});// HU: button idx0 sb acts first
eq(s.toAct,0,'HU button acts first');
s=act(s,'raise',2*0+ 6);// button raises to 6? max is 2+3... just check pot math later
s=act(s,'call');eq(s.street,1,'flop');eq(pot(s),12,'pot 12');eq(s.toAct,1,'BB first postflop');
s=act(s,'raise',6);eq(limits(s).maxTo,6+18+6,'pot 12 bet 6 -> 30');eq(limits(s).minTo,12,'min raise 12');
// min raise chain: bet 50 raise to 150 -> next min 250
s=newHand({...base,seats:3,sb:1,bb:2});s=act(s,'call');s=act(s,'call');s=act(s,'call');eq(s.street,1,'flop 3way');
s=act(s,'raise',50);s=act(s,'raise',150);eq(limits(s).minTo,250,'min 250');
// side pots
s=newHand({...base,seats:3,sb:1,bb:2,stacks:[100,40,200]});
s=act(s,'raise',100);// btn idx0 all-in 100
s=act(s,'raise',40);// sb idx1 all-in 40
s=act(s,'call');// bb calls 100
let P=pots(s);eq(s.showdown,true,'runout');eq(P.pots.map(p=>[p.amt,p.elig.length]),[[120,3],[120,2]],'side pots');eq(P.returned,null,'nothing returned');
// uncalled returned
s=newHand({...base,seats:3,sb:1,bb:2,stacks:[300,120,500]});s=act(s,'fold');s=act(s,'allin');s=act(s,'raise',300);
s=act(s,'fold'); // can't: sb all-in, so bb's raise... check
P=pots(s);console.log(JSON.stringify(P),s.done,s.showdown);
// splits
eq(splitAmt(205,[0,1],5,[1,2,0]),{"1":105,"0":100},'chop odd chip left of button');
s=newHand({...base,game:'PLO8',seats:3,sb:1,bb:2,unit:1});s.players.forEach(p=>p.total=70);s.showdown=true;
let pay=payouts(s,[{hi:[0],lo:[1,2]}]);eq(pay.tot,{"0":105,"1":53,"2":52},'hilo 210');
pay=payouts(s,[{hi:[0],lo:[]}]);eq(pay.tot,{"0":210},'no low scoop');
eq(quickMax(150,50,0),250,'quick 250');
// short all-in doesn't reopen
s=newHand({...base,seats:3,sb:1,bb:2,stacks:[500,500,13]});
s=act(s,'raise',10);s=act(s,'call');s=act(s,'allin');// bb all-in 13 short raise of 3
eq(s.toAct,0,'back to opener');eq(limits(s).canRaise,false,'cannot re-raise after short all-in');eq(limits(s).toCall,3,'call 3');
s=newHand({...base,fiveX:true});s=act(s,'call');eq(limits(s).maxTo,15,'1 limper 15');s=act(s,'call');eq(limits(s).maxTo,20,'2 limpers 20');s=act(s,'call');eq(limits(s).maxTo,25,'3 limpers 25');
s=act(s,'raise',25);eq(limits(s).maxTo,25+(1+3+9+25)+24,'reraise after 5x open normal math');
s=newHand({...base,fiveX:false,roundTo:5});eq([limits(s).minTo,limits(s).maxTo],[10,10],'rounded open 1/3');
s=newHand({...base,fiveX:true,roundTo:5});s=act(s,'raise',15);s=act(s,'call');eq(limits(s).maxTo,65,'64 rounds to 65');eq(limits(s).minTo,30,'27 rounds up to 30');
s=newHand({...base,fiveX:false,roundTo:5,seats:3,sb:1,bb:2});s=act(s,'call');s=act(s,'call');s=act(s,'call');s=act(s,'raise',10);eq(limits(s).maxTo,40,'pot 6+10, bet 10 -> 36 rounds up to 40');
s=newHand({...base,seats:4,sb:1,bb:2,stacks:[null,null,null,15]});s=act(s,'raise',15);s=act(s,'raise',50);
eq(livePots(s).map(p=>[p.amt,p.elig.length,!!p.open]),[[33,4,false],[35,3,true]],'live pots split only at all-in');
s=newHand({...base,straddle:'button'});eq(s.toAct,1,'btn straddle: SB first');eq(s.players[0].bet,6,'button posts 6');
s=act(s,'call');eq(s.toAct,2,'then BB');s=act(s,'call');eq(s.toAct,3,'then UTG');s=act(s,'call');s=act(s,'call');s=act(s,'call');eq(s.toAct,0,'button last');s=act(s,'call');eq(s.street,1,'flop after button checks');
s=newHand({...base,bomb:20,out:[false,false,false,false,true,false]});eq([pot(s),s.street,s.toAct,s.currentBet],[100,1,1,0],'bomb pot 5x20, flop, SB first');eq(limits(s).maxTo,100,'pot bet 100 on flop');
console.log(fails?fails+' FAILED':'ALL PASS');
// all-in with a big known stack is capped at the pot limit
{const c={mode:'cash',game:'PLO',seats:6,button:0,out:[],stacks:[1000,1000,1000,1000,1000,1000],sb:1,bb:3,ante:0,straddle:false,fiveX:false,limpAdd:5,unit:1,roundTo:5};
 let s=newHand(c);const mx=limits(s).maxTo;s=act(s,'allin');const p=s.players.find(x=>x.bet===s.currentBet&&x.bet>3);
 console.log(p&&p.bet===mx&&!p.allIn?'ok all-in capped at pot '+mx:'FAIL all-in cap '+(p&&p.bet));}
