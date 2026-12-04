// Card titles are player-authored. The chosen icon determines the card's rule.
const card_foundry = {
  limit:16,
  setup:n => ({cards:[], bank:3, round:n}),
  options(s) {
    return s.step < s.data.round ? ["+2", "↔", "◆"].map((x,i) => textChoice(x,i))
      : s.data.cards.map((card,i) => option(card[0],i));
  },
  example:(_,o) => o.label + " ✦",
  board:s => ({wide:true,board:s.data.cards.map(([name,power]) => name+" · "+["+2","↔","◆"][power]), hint:s.step<s.data.round?"write":"choose"}),
  move(s,i,text) {
    const {cards} = s.data;
    if (s.step <= s.data.round) { cards.push([text,i]); return; }
    const [title,power] = cards[i];
    const next = (s.seat+1)%s.scores.length;
    if (power===0) s.scores[s.seat]+=2;
    if (power===1) { s.scores[s.seat]++; if (s.scores[next]) { s.scores[next]--; s.scores[s.seat]++; } }
    if (power===2) { s.scores[s.seat]+=s.data.bank; s.data.bank=0; }
    else s.data.bank++;
    record(s,title);
  },
};

const signal_lexicon = {
  limit:36,
  clues:["☾", "♨", "≈", "♣", "✣", "✧"],
  setup:(n,R) => ({phase:0, icon:Math.floor(R()*6), clue:"", author:0, dictionary:[]}),
  options:s => s.data.phase===0 ? [textChoice(ICONS[s.data.icon])] : picks(ICONS),
  example:s => SPEC.clues[s.data.icon],
  ai(s, options) {
    if (!s.data.phase) return options[0];
    const {clue, dictionary} = s.data;
    const known = dictionary.find(line => line.slice(0, line.lastIndexOf(" = ")) === clue);
    const remembered = known ? ICONS.indexOf(known.slice(known.lastIndexOf(" = ") + 3)) : -1;
    if (remembered >= 0) return options[remembered];
    const familiar = this.clues.indexOf(clue);
    if (familiar >= 0) return options[familiar];
    const symbol = ICONS.indexOf(clue);
    if (symbol >= 0) return options[symbol];
    // Base an unfamiliar guess on the public clue and round, without using the answer.
    let guess = s.step;
    for (const char of clue) guess = (31 * guess + char.codePointAt(0)) % options.length;
    return options[guess];
  },
  board:s => ({
    wide:true,
    board:s.data.phase ? [s.data.clue, ...s.data.dictionary] : s.data.dictionary,
    hint:s.data.phase ? "guess" : "write",
    last_guess:s.data.last_guess || null,
  }),
  move(s,i,text,R) {
    const d=s.data;
    if (!d.phase) { d.author=s.seat; d.clue=text; d.phase=1; return; }
    if (i===d.icon) { s.scores[s.seat]++; s.scores[d.author]++; }
    d.last_guess = {chosen:ICONS[i], answer:ICONS[d.icon]};
    d.dictionary.unshift(d.clue+" = "+ICONS[d.icon]);
    d.dictionary=d.dictionary.slice(0,4);
    d.phase=0;
    d.icon=(d.icon+1+Math.floor(R()*5))%6;
    return {seat:(d.author+1)%s.scores.length};
  },
};

const crossroads_journal = {
  limit:15,
  setup:(n,R) => ({map:range(7).map(() => Math.floor(R()*6)), visits:range(7).map(() => 0), position:0,
    collections:range(n).map(() => [])}),
  options:s => [1,2].map(distance=>(s.data.position+distance)%7)
    .map(i=>textChoice(String(i+1)+" "+ICONS[s.data.map[i]],i)),
  example:(_,o) => o.label+" → ✧",
  board:s => ({board:s.data.map.map((icon,i)=>String(i+1)+" "+ICONS[icon]+(s.data.position===i?" ●":"")+" · "+s.data.visits[i]), hint:"write"}),
  move(s,i,text) {
    const d=s.data;
    d.position=i; d.visits[i]++;
    const symbol=d.map[i], album=d.collections[s.seat];
    if (!album.includes(symbol)) { album.push(symbol); s.scores[s.seat]+=2; }
    else if (d.visits[i]===2) s.scores[s.seat]++;
    record(s,text);
  },
};

const trouble_ledger = {
  limit:18,
  actions:["▲ +2", "▼ −2", "◆ ↔"],
  setup:() => ({risk:3, reserve:2, scenes:0, latest:null}),
  options(s) {
    return this.actions.slice(0, s.data.reserve > 0 ? 3 : 2)
      .map((label, index) => textChoice(label, index));
  },
  ai(s, options) {
    const {risk, reserve, scenes} = s.data;
    if (reserve > 0 && (reserve >= 2 || risk >= 5 || scenes >= 10)) return options[2];
    return options[risk >= 5 ? 1 : 0];
  },
  example:(_,o) => o.label+" … ✦",
  board(s) {
    const {risk, reserve, scenes, latest} = s.data;
    return {board:["▲ " + risk, "◆ " + reserve, "✦ " + scenes], hint:"write",
      ledger:{risk, reserve, scenes, latest:latest ?? null}};
  },
  move(s, index, text) {
    const ledger = s.data;
    const scoreBefore = s.scores[s.seat];
    if (index === 0) {
      ledger.risk += 2;
      ledger.reserve++;
      s.scores[s.seat] += 2;
    } else if (index === 1) {
      ledger.risk = Math.max(0, ledger.risk - 2);
      ledger.scenes++;
      s.scores[s.seat]++;
    } else {
      ledger.risk = Math.max(0, ledger.risk - 1);
      ledger.reserve--;
      ledger.scenes += 2;
      s.scores[s.seat] += 2;
    }
    const crisis = ledger.risk >= 7;
    if (crisis) {
      s.scores[s.seat] = Math.max(0, s.scores[s.seat] - 3);
      ledger.risk = 3;
      ledger.reserve = 1;
    }
    ledger.latest = {seat:s.seat, index, points:s.scores[s.seat] - scoreBefore, crisis};
    record(s, text);
    return ledger.scenes >= 12 ? {finish:true, winners:rank(s.scores)} : null;
  },
};

const alibi_archive = {
  limit:25,
  fileSymbols:[0, 1, 2, 0, 1],
  setup:(n,R) => ({answer:Math.floor(R()*8), hints:[], accused:[], checks:range(5).map(()=>0)}),
  options(s) {
    const d = s.data;
    const inspect = d.checks.flatMap((shown, i) => shown ? [] : [choice("🔎 " + (i+1), i)]);
    const accuse = range(8).filter(i => !d.accused.includes(i)).map(i => choice("⚑ " + (i+1), i+5));
    return [...inspect, ...accuse];
  },
  hasSymbol(suspect, bit) {
    return Boolean(suspect & (1 << bit));
  },
  board(s) {
    const d = s.data;
    const clues = new Map(d.hints);
    return {
      board:range(8).map(i => String(i+1) + " " +
        range(3).map(bit => this.hasSymbol(i, bit) ? ICONS[bit] : "·").join(" ") +
        (d.accused.includes(i) ? " ×" : "")),
      hint:"guess",
      archive:{
        files:this.fileSymbols.map((bit, i) => ({bit, result:d.checks[i] ? clues.get(bit) : null})),
        cleared:d.accused,
        culprit:s.over && s.winners.length === 1 ? d.answer : null,
        latest:d.lastAction ?? null,
      },
    };
  },
  move(s, i) {
    const d = s.data;
    d.lastAction = i;
    if (i < this.fileSymbols.length) {
      const bit = this.fileSymbols[i];
      const present = this.hasSymbol(d.answer, bit);
      d.checks[i] = 1;
      d.hints.push([bit, present]);
      record(s, "🔎 " + ICONS[bit] + (present ? " ✓" : " ×"));
      return;
    }
    const suspect = i - this.fileSymbols.length;
    if (suspect === d.answer) {
      s.scores[s.seat] += 3;
      return {finish:true, winners:[s.seat]};
    }
    d.accused.push(suspect);
    record(s, "⚑ " + (suspect+1) + " ×");
  },
  ai(s, options) {
    const {hints, accused} = s.data;
    const candidates = range(8).filter(i => !accused.includes(i) &&
      hints.every(([bit, present]) => this.hasSymbol(i, bit) === present));
    if (candidates.length > 1) {
      const usefulFile = options.find(o => {
        const bit = this.fileSymbols[o.index];
        return bit !== undefined && candidates.some(i => this.hasSymbol(i, bit)) &&
          candidates.some(i => !this.hasSymbol(i, bit));
      });
      if (usefulFile) return usefulFile;
    }
    return options.find(o => o.index === candidates[0] + this.fileSymbols.length);
  },
};

const era_weavers = {
  limit:14,
  setup:(n,R) => ({timeline:[[20,"🌿"],[80,"⚙"]], year:21+Math.floor(R()*59)}),
  options:s => range(s.data.timeline.length+1).map(i=>textChoice("↳ "+(i+1),i)),
  example:s => "✦ "+s.data.year,
  board:s => ({wide:true,board:["◆ "+s.data.year,...s.data.timeline.map(([year,title],i)=>String(i+1)+". "+year+" · "+title)],hint:"write"}),
  move(s,i,text,R) {
    const d=s.data, year=d.year;
    const correct=d.timeline.findIndex(item=>item[0]>year);
    const slot=correct===-1?d.timeline.length:correct;
    if (i===slot) { d.timeline.splice(i,0,[year,text]); s.scores[s.seat]+=2; record(s,"✓ "+text); }
    else { record(s,"× "+text); }
    const unused=range(99).map(i=>i+1).filter(y=>!d.timeline.some(t=>t[0]===y));
    d.year=take(unused,R);
    if (d.timeline.length>=9) return {finish:true,winners:rank(s.scores)};
  },
  ai(s,options) {
    const d=s.data;
    const i=d.timeline.findIndex(item=>item[0]>d.year);
    return options[i===-1?d.timeline.length:i];
  },
};

const thread_and_tale = {
  cooperative:true, limit:24,
  setup:(n,R) => ({link:Math.floor(R()*6), used:[], thread:3}),
  options:s => ICONS.map((icon,i)=>textChoice(ICONS[s.data.link]+" → "+icon,i)).filter(o=>o.index!==s.data.link),
  example:s => [
    "Moonlight revealed a path through the mist.",
    "A spark lit a lantern beside the path.",
    "A wave carried a message to shore.",
    "A vine curled around the garden gate.",
    "A rusty gear turned and the door swung open.",
    "A star showed the travelers the way home.",
  ][s.data.link],
  board:s => ({
    board:["◆ "+s.data.thread, ...s.data.used.map(i=>ICONS[i]), "→ "+ICONS[s.data.link]],
    hint:"write",
    relay:{icon:s.data.link, used:s.data.used, threads:s.data.thread,
      repeated:s.data.repeated === true, lastSeat:s.last?.seat ?? null},
  }),
  move(s,i,text) {
    const d=s.data;
    d.repeated=d.used.includes(i);
    if (d.repeated) d.thread--;
    else { d.used.push(i); s.scores[s.seat]++; }
    s.history.push(text);
    d.link=i;
    if (d.used.length===6) return {finish:true,winners:range(s.scores.length)};
    if (!d.thread) return {finish:true,winners:null};
  },
  ai:(s,options)=>options.find(o=>!s.data.used.includes(o.index))||options[0],
};

const relay_nine = {
  cooperative:true, limit:27,
  setup:(n,R) => ({cells:range(3).map(()=>3), hull:5, round:0,
    waves:range(9).map(()=>[Math.floor(R()*3),Math.floor(R()*3)]), plan:[]}),
  options:s => range(3).map(i=>option(ICONS[i]+" +2",i)).filter(o=>s.data.cells[o.index]<5)
    .concat(range(3).map(i=>option(ICONS[i]+" ◆",i+3)).filter(o=>s.data.cells[o.index-3]>0),[option("♡ +1",6)]),
  board(s) {
    const d = s.data;
    const threats = s.over ? [] : d.waves[d.round];
    return {
      board:d.cells.map((p,i)=>ICONS[i]+" "+p).concat(["♡ "+d.hull,
        ...threats.map(i=>"⚠ "+ICONS[i]), ...d.plan.map(i=>"✓ "+ICONS[i])]),
      hint:"choose",
      relay:{
        cells:d.cells, hull:d.hull, round:d.round,
        incoming:range(3).map(lane => threats.filter(i => i === lane).length),
        queued:range(3).map(lane => d.plan.filter(i => i === lane).length),
        last:d.last ?? null, hits:d.hits ?? null,
      },
    };
  },
  move(s,i) {
    const d=s.data;
    const before = i < 3 ? d.cells[i] : d.hull;
    if (i<3) d.cells[i]=Math.min(5,d.cells[i]+2);
    else if (i<6) { d.cells[i-3]--; d.plan.push(i-3); }
    else d.hull=Math.min(5,d.hull+1);
    d.last = {seat:s.seat, index:i, gain:i < 3 ? d.cells[i] - before : i === 6 ? d.hull - before : 0};
    if (s.step%s.scores.length) return;
    d.hits = 0;
    for (const lane of d.waves[d.round]) {
      const defense=d.plan.indexOf(lane);
      if (defense>=0) d.plan.splice(defense,1);
      else d.hits++;
    }
    d.hull = Math.max(0, d.hull - d.hits);
    d.plan=[];
    d.round++;
    record(s,"♡ "+d.hull);
    if (d.hull===0) return {finish:true,winners:null};
    if (d.round===d.waves.length) return {finish:true,winners:range(s.scores.length)};
  },
  ai(s,options) {
    const d=s.data;
    const missing=[...d.waves[d.round]];
    for (const defense of d.plan) {
      const i=missing.indexOf(defense);
      if (i>=0) missing.splice(i,1);
    }
    return options.find(o=>o.index>=3&&o.index<6&&missing.includes(o.index-3))
      || (d.hull<5 ? options.find(o=>o.index===6) : options.find(o=>o.index<3)) || options[0];
  },
};

const impossible_postcards = {
  limit:18,
  setup:(n,R) => ({author:0,phase:0,chosen:Math.floor(R()*6),entries:[],vote:0}),
  options:s => s.data.phase===0?[textChoice(ICONS[s.data.chosen])] : s.data.phase===1
    ? [textChoice("✉")] : picks(s.data.entries),
  example:s => (s.data.phase===0?ICONS[s.data.chosen]:"✧")+" … ✉",
  board:s => ({wide:true,board:s.data.phase===2?[ICONS[s.data.chosen],...s.data.entries]:[],hint:s.data.phase===2?"guess":"write"}),
  move(s,i,text,R) {
    const d=s.data,n=s.scores.length;
    if (!d.phase) { d.author=s.seat; d.entries=[text]; d.phase=1; return; }
    if (d.phase===1) {
      d.entries.push(text);
      d.vote=Math.floor(R()*2);
      if (d.vote) d.entries.reverse();
      d.phase=2;
      return;
    }
    if (i===d.vote) s.scores[s.seat]+=2; else s.scores[(d.author+1)%n]+=2;
    record(s,"✓ "+d.entries[d.vote]);
    d.phase=0;
    d.chosen=Math.floor(R()*6);
    return {seat:(d.author+1)%n};
  },
};

const barnyard_relay = {
  cooperative:true, limit:21,
  setup:(n,R) => ({route:range(7).map(()=>Math.floor(R()*6)),known:[],gate:0,tries:4}),
  options:s => s.step <= s.data.route.length ? [option("▶",0)] : picks(ICONS),
  board(s) {
    const d = s.data;
    const studying = s.step <= d.route.length;
    return {
      board:studying ? d.known.map(i => ICONS[i]) : [],
      hint:studying ? "remember" : "choose",
      relay:{
        recalled:d.gate, chances:d.tries,
        last_guess:d.lastCorrect === undefined ? null : {
          symbol:s.last.label, correct:d.lastCorrect,
        },
      },
    };
  },
  move(s,i) {
    const d = s.data;
    if (s.step <= d.route.length) { d.known.push(d.route[d.known.length]); return; }
    if (s.step === d.route.length + 1) return;
    d.lastCorrect = i === d.route[d.gate];
    if (d.lastCorrect) { d.gate++; s.scores[s.seat]++; }
    else d.tries--;
    if (d.gate===d.route.length) return {finish:true,winners:range(s.scores.length)};
    if (!d.tries) return {finish:true,winners:null};
  },
  ai:(s,options)=>options[s.step <= s.data.route.length ? 0 : s.data.route[s.data.gate]],
};

const four_seasons_commons = {
  limit: 24,
  cap: 8,
  setup: () => ({grid: range(9).map(() => -1), water: 3, season: 0}),
  placementPoints(data, index) {
    const row = Math.floor(index / 3);
    const column = index % 3;
    const neighbors = data.grid.filter((cell, i) =>
      cell >= 0 && cell !== data.season &&
      Math.abs(Math.floor(i / 3) - row) + Math.abs(i % 3 - column) === 1);
    return 1 + neighbors.length + (data.season === 0 && data.water > 0 ? 2 : 0);
  },
  options(state) {
    const {grid, water, season} = state.data;
    const options = grid.flatMap((cell, i) =>
      cell === -1 ? [option(String(i + 1) + " " + ["🌿", "🌊", "⚙"][season], i)] : []);
    if (water < this.cap) options.push(option("💧 +" + Math.min(2, this.cap - water), 9));
    return options;
  },
  board(state) {
    const {grid, water, season, lastAction} = state.data;
    return {
      board: grid.map((cell, i) => String(i + 1) + " " + (["🌿", "🌊", "⚙"][cell] || "·"))
        .concat(["🌊 " + water]),
      hint: "choose",
      commons: {
        grid, water, project: season, cap: this.cap,
        points: grid.map((cell, index) => cell === -1 ? this.placementPoints(state.data, index) : 0),
        last: lastAction || null,
      },
    };
  },
  move(state, index) {
    const data = state.data;
    const {season, water} = data;
    const refill = index === 9;
    const points = refill ? 1 : this.placementPoints(data, index);
    if (refill) {
      data.water = Math.min(this.cap, water + 2);
    } else {
      data.grid[index] = season;
      if (season === 0 && water > 0) data.water--;
      if (season === 1) data.water = Math.min(this.cap, water + 1);
    }
    state.scores[state.seat] += points;
    data.lastAction = {seat: state.seat, index, project: season, points, waterChange: data.water - water};
    data.season = (season + 1) % 3;
    if (data.grid.every(cell => cell >= 0)) return {finish: true, winners: rank(state.scores)};
  },
};

const straight_face_studio = {
  startSeat:1, limit:24,
  setup:(n,R) => ({judge:0, phase:0, cue:Math.floor(R()*6), submissions:[]}),
  options:s => s.data.phase===0?[textChoice(ICONS[s.data.cue])] : picks(s.data.submissions.map(x=>x.line)),
  example:s => ICONS[s.data.cue]+" "+ICONS[(s.seat+2)%6],
  board(s) {
    const d = s.data;
    return {
      wide:true,
      board:d.phase ? d.submissions.map(entry => entry.line) : [ICONS[d.cue]],
      hint:d.phase ? "choose" : "write",
      studio:{
        cue:ICONS[d.cue],
        judge:d.judge,
        submitted:d.submissions.length,
        lastWinner:d.lastWinner ?? null,
      },
    };
  },
  move(s,i,text,R) {
    const d=s.data,n=s.scores.length;
    if (!d.phase) {
      if (!/[^\s\p{Default_Ignorable_Code_Point}\p{Cc}]/u.test(text)) {
        throw new InvalidMove("Write a visible punchline.");
      }
      d.submissions.splice(Math.floor(R()*(d.submissions.length+1)),0,{seat:s.seat,line:text});
      if (d.submissions.length===n-1) { d.phase=1; return {seat:d.judge}; }
      return;
    }
    const selected=d.submissions[i];
    s.scores[selected.seat]+=2;
    d.lastWinner=selected.seat;
    record(s,selected.line);
    d.judge=(d.judge+1)%n;
    d.cue=(d.cue+1+Math.floor(R()*5))%6;
    d.phase=0; d.submissions=[];
    return {seat:(d.judge+1)%n};
  },
};
