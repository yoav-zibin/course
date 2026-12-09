const LOCATION_ACTIONS = ['settle','develop','fortify','besiege','raid'];
const SIEGE_ACTIONS = ['leader','reinforce','withdraw'];
const FIXED_ACTIONS = ['pass','end','retrieve','decline'];

function renderAcres({state,v,t,names,active,tap,local,label,piece,hit,button,choice,line}) {
  const side = i => t(i === 0 ? 'britain' : i === 1 ? 'france' : 'neutral');
  const name = i => {
    const c = AF_C[i];
    return c.location >= 0 ? AF_L[c.location].name : t('c_'+c.kind);
  };
  const action = k => t('a_'+k);
  const cardNames = ids => ids.map(name).join(' / ');
  const hand = afDec(v.ownHand);
  const describeCard = i => {
    const card = AF_C[i];
    const symbols = card.symbols.replace(/\$\d+/g,'');
    const powers = [...new Set(symbols)].map(symbol => {
      const count = [...symbols].filter(s => s === symbol).length;
      return t('s_'+symbol)+(count > 1 ? ' ×'+count : '');
    });
    if (card.symbols.includes('$')) powers.push('+'+card.symbols.split('$')[1]+' ◉');
    if (card.cost) powers.push('−'+card.cost+' ◉');
    if (hand.includes(i) && v.usable[i] !== '1') powers.push(t('location_unusable'));
    return [name(i),...powers].join(' · ');
  };
  const shortMove = m => {
    const site = m.target >= 0 ? m.target : m.siege >= 0 ? v.sieges[m.siege].at : -1;
    return [site >= 0 ? AF_L[site].name : '',cardNames(m.cards),
      m.mode !== 'none' ? t(m.mode) : ''].filter(Boolean).join(' · ') || action(m.kind);
  };
  const terminal = v.phase === 'over' || state.status !== 'ongoing';
  const player = i => side(i)+(names[i] ? ' · '+names[i] : '');
  const turn = v.phase === 'over' && v.winner >= 0
    ? t('winner',{side:player(v.winner),reason:t('p_'+v.reason)})
    : terminal ? t('p_over') : t('turn_status',{
      side:player(v.seat),phase:t('p_'+v.phase),n:v.actions,
    });
  label('turn',turn,22,48,20);

  const points = v.captures.map(([villages,towns]) => 2*villages+4*towns);
  const pos = l => [24+l.x*.595,113+l.y*.50];
  for (const l of AF_L) {
    const owner = afOwner(v.board[l.id]);
    if (owner >= 0) points[owner] += l.vp*(v.board[l.id] === afTown(owner) ? 2 : 1);
  }
  points.forEach((score,i) => {
    const x = 22+i*324;
    label('side_'+i,side(i)+' · '+score+' VP · ◉ '+v.cash[i],x,82,18);
    label('deck_'+i,t('deck_status',{
      hand:v.handCounts[i],draw:v.drawCounts[i],discard:v.discard[i].length/2,
      reserve:v.reserve[i].length/2,
    }),x,108,13);
  });

  let feedback = '';
  if (v.notice === 'blocked') feedback = t('attack_blocked');
  else if (v.notice === 'raid' && v.phase === 'act') feedback = t('raid_captured');
  else if (v.notice === 'siege_result') feedback = t('siege_resolved');
  else if (AF_KINDS.includes(v.notice) && v.notice !== 'end') feedback = action(v.notice);
  if (v.pending.target >= 0) feedback = [AF_L[v.pending.target].name,feedback].filter(Boolean).join(' · ');
  if (feedback) label('feedback',feedback,22,567,17);
  v.sieges.forEach((z,i) => {
    if (z.at >= 0) label('siege_'+i,t('siege_status',{
      side:side(i),place:AF_L[z.at].name,balance:z.balance,
    }),22,594+i*23,15);
  });
  if (v.proof.player >= 0) label('proof',t('proof',{
    side:side(v.proof.player),cards:cardNames(afDec(v.proof.cards)),
  }),22,640,15);

  const book = {...v,hand:['','']};
  let candidates = [];
  if (active) {
    book.hand[v.mine] = v.ownHand;
    candidates = afCandidates(book,v.mine);
  }
  const legalTargets = new Set();
  let target = -1;
  if (candidates.length) {
    for (const m of candidates.filter(m => FIXED_ACTIONS.includes(m.kind))) {
      button('acres_quick_'+m.kind,action(m.kind),m);
    }
    if (v.suggestion && afValid(book,v.mine,v.suggestion) && !FIXED_ACTIONS.includes(v.suggestion.kind)) {
      const m = v.suggestion;
      button('table_recommend',[t('recommend'),action(m.kind),shortMove(m)].join(' · '),m);
    }

    const complex = candidates.filter(m => !FIXED_ACTIONS.includes(m.kind));
    if (complex.length) {
      const kinds = AF_KINDS.filter(k => complex.some(m => m.kind === k));
      const kind = choice('acres_action',t('action'),kinds.map(k => [k,action(k)]),kinds[0]);
      const group = complex.filter(m => m.kind === kind);
      const mode = choice('acres_style',t('cards'),
        [['guided',t('legal_choices')],['custom',t('composer')]],'guided');
      const draftKey = kind+':'+mode;
      if (local.draftKey !== draftKey) {
        local.draftKey = draftKey;
        local.cards = [];
        for (const id of ['acres_location','acres_siege','acres_power','acres_option','acres_page',
          'acres_source','acres_card','acres_self']) delete local.fields[id];
      }

      let siege = -1;
      if (LOCATION_ACTIONS.includes(kind)) {
        group.forEach(m => legalTargets.add(m.target));
        const siteTap = /^acres_site_(\d+)$/.exec(tap);
        if (siteTap && legalTargets.has(Number(siteTap[1]))) local.fields.acres_location = siteTap[1];
        target = +choice('acres_location',t('target'),AF_L.filter(l => legalTargets.has(l.id))
          .map(l => [l.id,l.name]),group[0].target);
      }
      if (SIEGE_ACTIONS.includes(kind)) {
        const sieges = [...new Set(group.map(m => m.siege))];
        siege = +choice('acres_siege',t('siege'),sieges.map(i =>
          [i,side(i)+' · '+AF_L[v.sieges[i].at].name]),sieges[0]);
      }
      const options = group.filter(m => m.target === target && m.siege === siege);
      if (mode === 'custom') {
        const powers = [...new Set(options.map(m => m.mode))];
        const power = powers[0] === 'none' ? 'none' : choice('acres_power',t('mode'),
          powers.map(m => [m,t(m)]),powers[0]);
        const zones = {hand,reserve:afDec(v.reserve[v.mine]),discard:afDec(v.discard[v.mine]),
          committed:options.flatMap(m => m.cards),
          available:options.flatMap(m => m.cards)};
        const sources = {draft:['available'],lose:['committed'],intendant:['hand','discard'],
          suffer:['hand','reserve'],yield:['hand','reserve']}[kind] || ['hand'];
        const zoneNames = sources.filter(z => zones[z].length);
        const zone = choice('acres_source',t('cards'),zoneNames.map(z => [z,t(z)]),zoneNames[0]);
        let cards = local.cards;
        if (tap === 'acres_clear') cards = [];
        if (zone) {
          const ids = [...new Set(zones[zone])];
          const card = +choice('acres_card',t(zone),ids.map(i =>
            [i,(cards.includes(i) ? '✓ ' : '')+describeCard(i)]),ids[0]);
          if (tap === 'acres_toggle') cards = cards.includes(card) ? cards.filter(i => i !== card) : [...cards,card];
          button('acres_toggle',(cards.includes(card) ? '− ' : '+ ')+name(card));
        }
        local.cards = cards;
        if (cards.length) button('acres_clear',t('clear')+' · '+cardNames(cards));
        const self = kind === 'intendant' && cards.length === 1 && AF_C[cards[0]].kind === 'intendant' &&
          choice('acres_self',t('self_intendant'),[['no',t('none')],['yes',t('self_intendant')]],'no') === 'yes';
        const move = afMove(kind,self ? [cards[0],cards[0]] : cards,target,siege,power);
        if (afValid(book,v.mine,move)) button('acres_confirm',t('submit')+' · '+shortMove(move),move);
        else label('draft_hint',t('invalid_draft'),22,665,14);
      } else {
        const size = 30;
        const pages = Math.ceil(options.length/size);
        const page = pages > 1 ? +choice('acres_page',t('legal_choices'),
          Array.from({length:pages},(_,i) => [i,t('table_page',{n:i+1,total:pages})]),0) : 0;
        const start = page*size;
        const option = +choice('acres_option',t('legal_choices'),options.slice(start,start+size)
          .map((m,i) => [start+i,shortMove(m)]),start);
        const move = options[option];
        if (move && afValid(book,v.mine,move)) button('acres_confirm',t('submit')+' · '+shortMove(move),move);
      }
    }
  }

  if (hand.length && !terminal) {
    choice('acres_inspect',t('hand'),hand.map(i => [i,describeCard(i)]),hand[0]);
  }

  AF_DATA.e.forEach(([a,b,mode],i) => {
    line('route_'+i,[pos(AF_L[a]),pos(AF_L[b])],
      mode === 'trail' ? '#849467' : mode === 'wagon' ? '#ad8757' : '#658e97',mode === 'trail' ? 1 : 2);
  });
  for (const l of AF_L) {
    const [x,y] = pos(l), owner = afOwner(v.board[l.id]);
    const type = owner < 0 ? 'atlas_neutral' : v.board[l.id] === afTown(owner)
      ? 'atlas_side_'+owner : 'atlas_village_'+owner;
    if (legalTargets.has(l.id)) piece('legal_'+l.id,'atlas_focus',x,y);
    if (v.forts[l.id] === '1') piece('fort_'+l.id,'atlas_fort',x,y);
    piece('town_'+l.id,type,x,y,v.sieges.some(z => z.at === l.id) ? '×' : l.port ? '•' : String(l.vp || ''));
    label('place_'+l.id,l.name,x-Math.min(31,l.name.length*2.8),y+13,10,
      target === l.id ? '#87470c' : '#1e383c');
    if (legalTargets.has(l.id)) hit('acres_site_'+l.id,x,y,24,26,l.name);
  }
}
