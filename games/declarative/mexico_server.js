"use strict";
const KIND="mexico";
function settle(s,ctx){const h=ctx.players.filter(p=>p.kind==="human"&&p.active!==false),o={},w=s.winner===null?null:ctx.players[s.winner];if(!h.length)return o;if(w&&w.kind==="human"&&w.active!==false){h.forEach(p=>o[p.id]=p.id===w.id?ctx.pot:0);return o;}const q=Math.floor(ctx.pot/h.length),r=ctx.pot%h.length;h.forEach((p,i)=>o[p.id]=q+(i<r?1:0));return o;}
function random(s,n=6){s.seed=(s.seed*1664525+1013904223)>>>0;return Math.floor(s.seed/4294967296*n);}
function die(s,n=6){return random(s,n)+1;}
function initial(ctx){const seed=Math.floor(ctx.random()*4294967296);const s={seat:0,round:1,scores:[0,0],seed,roll:[],bank:0,done:false,winner:null,data:{}};
 if(KIND==="macao")s.data={stopped:[false,false]};
 if(KIND==="beetle")s.data={parts:[[0,0,0,0,0,0],[0,0,0,0,0,0]]};
 if(KIND==="pigs")s.data={poses:[],contact:0};
 if(KIND==="hazard")s.data={main:0,chance:0,losses:0,trials:0};
 if(KIND==="barbut")s.data={vari:false};
 if(KIND==="dreidel"){s.data={pool:2};s.scores=[3,3];}
 if(KIND==="mexico"){s.data={leader:0,rolls:0,limit:3,values:[0,0],taken:[false,false],double:false};s.scores=[4,4];}
 if(KIND==="poker")s.data={rolls:0,limit:3,hands:[[],[]],values:[0,0]};
 if(KIND==="cosmic")s.data={remaining:[0,1,2,3,4],flash:0,clearing:false};
 return s;}
function finish(s,w){s.done=true;s.winner=w;}
function top(s){return s.scores[0]===s.scores[1]?null:s.scores[0]>s.scores[1]?0:1;}
function pass(s){s.seat=1-s.seat;if(s.seat===0)s.round++;s.bank=0;}
function pokerValue(d){const counts=Array(7).fill(0);d.forEach(n=>counts[n]++);const groups=[];for(let n=1;n<=6;n++)if(counts[n])groups.push([counts[n],n]);groups.sort((a,b)=>b[0]-a[0]||b[1]-a[1]);const g=groups.map(x=>x[0]),u=[...new Set(d)].sort((a,b)=>a-b),straight=u.length===5&&u[4]-u[0]===4;const cat=g[0]===5?8:g[0]===4?7:g[0]===3&&g[1]===2?6:straight?5:g[0]===3?4:g[0]===2&&g[1]===2?3:g[0]===2?2:1;const order=straight?[u[4]]:groups.map(x=>x[1]);let value=cat;for(let i=0;i<5;i++)value=value*7+(order[i]||0);return value;}
function mexicoValue(d){const hi=Math.max(...d),lo=Math.min(...d);return hi===2&&lo===1?1000:hi===lo?100+hi:hi*10+lo;}
function options(s){if(s.done)return [];if(KIND==="hazard"){if(!s.data.main)return [5,6,7,8,9].map(n=>({a:"main",n}));return [{a:"roll"}];}if(KIND==="barbut")return [{a:"roll",n:0},{a:"roll",n:1}];if(KIND==="beetle"||KIND==="dreidel")return [{a:"roll"}];if(KIND==="macao")return [{a:"roll"},...(s.bank>0?[{a:"bank"}]:[])];if(KIND==="pigs")return [{a:"roll"},...(s.bank>0?[{a:"bank"}]:[])];if(KIND==="mexico")return [...(s.data.rolls<s.data.limit?[{a:"roll"}]:[]),...(s.data.rolls>0?[{a:"bank"}]:[])];if(KIND==="poker")return [...(s.data.rolls<s.data.limit?Array.from({length:s.data.rolls?31:1},(_,i)=>({a:"roll",n:s.data.rolls?i+1:31})):[]),...(s.data.rolls>0?[{a:"bank"}]:[])];if(KIND==="cosmic"){const can=s.bank>0&&!s.data.clearing&&s.data.remaining.length<5&&(s.scores[s.seat]>0||s.bank>=35)&&s.scores[s.seat]+s.bank!==s.scores[1-s.seat];return [{a:"roll"},...(can?[{a:"bank"}]:[])];}return [];}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function bankPoker(s){const d=s.data;d.hands[s.seat]=[...s.roll];d.values[s.seat]=pokerValue(s.roll);s.scores[s.seat]=d.values[s.seat];if(s.seat===0){d.limit=d.rolls;d.rolls=0;s.seat=1;s.roll=[];}else finish(s,top(s));}
function bankMexico(s) {
  const d = s.data;
  d.values[s.seat] = mexicoValue(s.roll);
  d.taken[s.seat] = true;
  if (d.values[s.seat] === 1000) d.double = true;

  if (s.seat === d.leader) {
    d.limit = d.rolls;
    d.rolls = 0;
    s.seat = 1 - s.seat;
    s.roll = [];
    return;
  }

  const [first, second] = d.values;
  const loser = first === second ? null : first < second ? 0 : 1;
  const chipsLost = loser === null ? 0 : Math.min(s.scores[loser], d.double ? 2 : 1);
  d.lastRound = {number: s.round, values: [...d.values], loser, chipsLost};
  if (loser !== null) {
    s.scores[loser] -= chipsLost;
    d.leader = loser;
    if (s.scores[loser] === 0) finish(s, 1 - loser);
  }

  s.seat = d.leader;
  if (!s.done) s.round++;
  d.rolls = 0;
  d.limit = 3;
  d.values = [0, 0];
  d.taken = [false, false];
  d.double = false;
  s.roll = [];
}
function cosmicRoll(s){const d=s.data,ids=[...d.remaining],raw=ids.map(i=>{const n=die(s);return {id:i,n:i===4&&n===3?0:n===1?10:n};});s.roll=raw.map(x=>x.n);const values=raw.map(x=>x.n),sun=values.includes(0);let assignment=10;const count=n=>values.filter(v=>v===n).length;if(sun){const pairs=[2,3,4,5,6,10].filter(n=>count(n)>=2);if(pairs.length)assignment=pairs.sort((a,b)=>b-a)[0];}const assigned=raw.map(x=>({...x,n:x.n||assignment})),counts={};assigned.forEach(x=>counts[x.n]=(counts[x.n]||0)+1);
 if(assigned.length===5&&Object.values(counts).some(n=>n===5)){const face=assigned[0].n;if(face===6){finish(s,s.seat);return;}if(face===10){finish(s,1-s.seat);return;}s.bank+=100*face;d.remaining=[0,1,2,3,4];d.clearing=true;d.flash=face;return;}
 if(d.clearing&&assigned.some(x=>x.n===d.flash)){return;}
 let score=0,flash=0;const kept=new Set();for(const key of Object.keys(counts)){const n=Number(key);if(counts[key]>=3){score+=n*10;flash=n;assigned.filter(x=>x.n===n).slice(0,3).forEach(x=>kept.add(x.id));}}
 assigned.forEach(x=>{if(!kept.has(x.id)&&(x.n===5||x.n===10)){score+=x.n;kept.add(x.id);}});
 if(!score){pass(s);d.remaining=[0,1,2,3,4];d.flash=0;d.clearing=false;return;}s.bank+=score;d.remaining=ids.filter(i=>!kept.has(i));d.clearing=flash!==0;d.flash=flash;if(!d.remaining.length){d.remaining=[0,1,2,3,4];d.clearing=true;} }
function apply(state,id,m,ctx){const allowed=options(state);if(!m||typeof m!=="object"||Array.isArray(m)||state.done||ctx.players[state.seat].id!==id||!allowed.some(a=>same(a,m)))throw new InvalidMove("Choose a legal move.");const s=JSON.parse(JSON.stringify(state)),d=s.data,seat=s.seat;
 if(KIND==="macao"){if(m.a==="bank"){s.scores[seat]=s.bank;d.stopped[seat]=true;pass(s);if(d.stopped.every(Boolean))finish(s,top(s));}else{s.roll=[die(s)];s.bank+=s.roll[0];if(s.bank>=9){s.scores[seat]=s.bank===9?9:0;d.stopped[seat]=true;pass(s);if(d.stopped.every(Boolean))finish(s,top(s));}}}
 if(KIND==="beetle"){const face=die(s);s.roll=[face];const p=d.parts[seat],max=[2,2,6,2,1,1];if(face===6||p[5]){if((face!==1&&face!==2)||p[4])p[face-1]=Math.min(max[face-1],p[face-1]+1);}s.scores[seat]=p.reduce((a,b)=>a+b,0);if(p.every((n,i)=>n===max[i]))finish(s,seat);else pass(s);}
 if(KIND==="dreidel"){const face=die(s,4);s.roll=[face];if(face===2){s.scores[seat]+=d.pool;d.pool=0;}if(face===3){const n=Math.ceil(d.pool/2);s.scores[seat]+=n;d.pool-=n;}if(face===4){s.scores[seat]--;d.pool++;}if(d.pool===0){for(let i=0;i<2;i++){s.scores[i]--;d.pool++;}}if(s.scores.some(n=>n<=0)){const w=s.scores[0]===s.scores[1]?null:s.scores[0]>s.scores[1]?0:1;finish(s,w);}else pass(s);}
 if(KIND==="barbut"){s.roll=[die(s),die(s)];d.vari=!!m.n;const [a,b]=[...s.roll].sort((a,b)=>a-b);let win=(a===b&&[3,5,6].includes(a))||(a===5&&b===6),lose=(a===b&&[1,2,4].includes(a))||(a===1&&b===2);if(d.vari)[win,lose]=[lose,win];if(win||lose){const w=win?seat:1-seat;s.scores[w]++;s.round++;s.seat=w;if(s.scores[w]>=3)finish(s,w);}else pass(s);}
 if(KIND==="hazard"){if(m.a==="main"){d.main=m.n;d.chance=0;s.roll=[];}else{s.roll=[die(s),die(s)];const n=s.roll[0]+s.roll[1];let won=null;if(d.chance){if(n===d.chance)won=true;else if(n===d.main)won=false;}else if(n===d.main||(n===11&&d.main===7)||(n===12&&[6,8].includes(d.main)))won=true;else if(n===2||n===3||(n===11&&d.main!==7)||(n===12&&![6,8].includes(d.main)))won=false;else d.chance=n;if(won!==null){s.scores[won?seat:1-seat]++;d.losses=won?0:d.losses+1;d.trials++;s.round=d.trials+1;d.main=0;d.chance=0;if(d.losses>=3){s.seat=1-seat;d.losses=0;}if(d.trials>=8)finish(s,top(s));}}}
 if(KIND==="poker"){if(m.a==="bank")bankPoker(s);else{for(let i=0;i<5;i++)if(!d.rolls||(m.n&(1<<i)))s.roll[i]=die(s);d.rolls++;}}
 if(KIND==="mexico"){if(m.a==="bank")bankMexico(s);else{s.roll=[die(s),die(s)];d.rolls++;}}
 if(KIND==="pigs"){if(m.a==="bank"){s.scores[seat]+=s.bank;if(s.scores[seat]>=100){s.bank=0;finish(s,seat);}else pass(s);}else{d.contact=0;const contact=random(s,1000);if(contact===0){d.contact=2;finish(s,1-seat);}else if(contact<5){d.contact=1;s.scores[seat]=0;pass(s);}else{d.poses=[];for(let i=0;i<2;i++){const n=random(s,1000);d.poses.push(n<350?0:n<652?1:n<876?2:n<964?3:n<994?4:5);}s.roll=[...d.poses];const [a,b]=d.poses;if(a<2&&b<2){if(a!==b)pass(s);else s.bank++;}else{const pts=[0,0,5,5,10,15];s.bank+=(a===b?2:1)*(pts[a]+pts[b]);}}}}
 if(KIND==="cosmic"){if(m.a==="bank"){s.scores[seat]+=s.bank;if(s.scores[seat]>=300){s.bank=0;finish(s,seat);}else{pass(s);d.remaining=[0,1,2,3,4];d.flash=0;d.clearing=false;}}else cosmicRoll(s);}
 return {state:s,turn:s.done?null:[ctx.players[s.seat].id],...(s.done?{payouts:settle(s,ctx)}:{})};}
const game={newMatch(ctx){return {state:initial(ctx),turn:[ctx.players[0].id]};},applyMove:apply,viewFor(s,id,ctx){return {seat:s.seat,round:s.round,scores:s.scores,roll:s.roll,bank:s.bank,done:s.done,winner:s.winner,data:s.data,actions:!s.done&&ctx.players[s.seat].id===id?options(s):[]};},randomMove(s,id,ctx){const a=options(s);return a[Math.floor(ctx.random()*a.length)];},computerMove(s,id,ctx){const a=options(s);if(KIND==="macao"&&s.bank>=7&&a.some(m=>m.a==="bank"))return {a:"bank"};if((KIND==="pigs"&&s.bank>=15)||(KIND==="cosmic"&&s.bank>=40)){if(a.some(m=>m.a==="bank"))return {a:"bank"};}if(KIND==="poker"&&s.data.rolls){if(s.data.rolls>=s.data.limit)return {a:"bank"};const counts=Array(7).fill(0);s.roll.forEach(n=>counts[n]++);let keep=counts.indexOf(Math.max(...counts));let mask=0;s.roll.forEach((n,i)=>{if(n!==keep)mask|=1<<i;});return mask?{a:"roll",n:mask}:{a:"bank"};}if(KIND==="mexico"&&s.data.rolls){const value = mexicoValue(s.roll);
  const d = s.data;
  if (d.rolls >= d.limit || (s.seat === d.leader ? value >= 103 : value >= d.values[d.leader])) {
    return {a:"bank"};
  }
  return {a:"roll"};}if(KIND==="hazard"&&!s.data.main)return {a:"main",n:7};return a[Math.floor(ctx.random()*a.length)];}};

// Report the game's outcome independently of its token settlement.
{
  function matchOutcomeFromRules(state, ctx) {
    const roster = ctx.players;
    const win = winners => {
      const ids = winners.map(winner => {
        const player = Number.isInteger(winner) ? roster[winner] : roster.find(p => p.id === winner);
        if (!player) throw new Error('Match winner must be a roster player');
        return player.id;
      });
      return ids.length ? {kind: 'win', winner_ids: ids} : {kind: 'draw'};
    };
    const single = winner => winner == null || winner === -1 || winner === 'draw'
      ? {kind: 'draw'} : win([winner]);
    return single(state.winner);
  }
  const applyMove = game.applyMove;
  game.applyMove = function (state, playerId, move, ctx) {
    const result = applyMove.call(this, state, playerId, move, ctx);
    if (result.turn !== null || result.outcome !== undefined) return result;
    return { ...result, outcome: matchOutcomeFromRules(result.state, ctx) };
  };
}
