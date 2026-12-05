const {runInNewContext}=require('node:vm');
const assert=require('node:assert/strict');
const {server_code}=require('../diagnostic-input/rules.json');
const {game,catOf,optionOrder,BANK}=runInNewContext(server_code+';({game,catOf,optionOrder,BANK})',{});
const players=[{id:'human',kind:'human'},{id:'bot',kind:'computer'}];
const pools={};
for(const [difficulty,accuracy] of [['easy',40],['standard',60],['hard',85]]){
  pools[difficulty]=Array.from({length:6},()=>new Set());
  for(let die=1;die<=6;die++)for(let pick=0;pick<10;pick++){
    const stream=[(die-.5)/6,(pick+.5)/10,.35,.52,.86];
    const ctx={players,random:()=>stream.shift(),pot:0};
    const fresh=game.newMatch(ctx).state;
    // Start on a non-wedge landing of each category.
    fresh.positions[0]=([6,1,2,3,10,5][die-1]+24-die)%24;
    const move=difficulty==='standard'?{type:'roll'}:{type:'roll',difficulty};
    const {state}=game.applyMove(fresh,'human',move,ctx);
    assert.equal(state.difficulty,difficulty);pools[difficulty][state.qcat].add(state.qidx);
    let correct=0;
    for(let k=0;k<100;k++){
      const answer=game.computerMove(state,'bot',{players,random:()=>(k+.5)/100});
      if(optionOrder(state)[answer.choice]===BANK[state.qcat][state.qidx][2])correct++;
    }
    assert.equal(correct,accuracy);
  }
}
for(let cat=0;cat<6;cat++){
  assert.equal(pools.standard[cat].size,10);assert.equal(pools.easy[cat].size,5);assert.equal(pools.hard[cat].size,5);
  for(const id of pools.easy[cat])assert(!pools.hard[cat].has(id));
}
console.log('Verified all six question pools and all three computer accuracy thresholds.');
