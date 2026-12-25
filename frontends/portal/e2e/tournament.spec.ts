import {expect,test,type APIRequestContext,type Page} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {expectPaintedMarks,loginAs,selectDrawerItem} from './helpers';

type Account = {id:string;display_name:string;password:string};
type Pair = {players:string[];bye:boolean;winner:string|null;games:{code:string;checked_in?:boolean}[]};
type Bracket = {id:string;start:string;status:string;can_enter:boolean;entrant_count:number;
  rounds:{pairs:Pair[]}[];winner_tokens:number;runner_up_tokens:number;champion:string;runner_up:string};
type Push = {recipient:string;tag:string;body:string};
type Match = {id:string;status:string;move_count:number;players:{user_id:string;player_index:number}[];
  outcome?:{kind:string;winner_indices:number[]}};
type Frame = {file:string;time:string;title:string;subtitle:string;seconds:number};

async function read<T>(request:APIRequestContext,path:string,account?:Account):Promise<T> {
  const response=await request.get(path,{headers:account?
    {'X-User-Id':account.id,'X-User-Password':account.password}:undefined});
  expect(response.ok(),await response.text()).toBeTruthy();
  return response.json();
}

test('five entrants play a three-day Tic-tac-toe tournament and receive prizes',async({browser,baseURL,request},info)=>{
  const demo=process.env.TOURNAMENT_DEMO==='1';
  const frames:Frame[]=[];
  const demoDirectory=info.outputPath('tournament-demo');
  if(demo)await mkdir(demoDirectory,{recursive:true});
  const fixture=await read<{accounts:Account[];code:string;game_id:string;now:string}>(request,'/__tournament/fixture');
  let now=fixture.now;
  const {accounts,code}=fixture;
  let edition:string|undefined;
  const query=()=>edition?`tier=regular&edition=${edition}`:'tier=regular';
  const pages=new Map<string,Page>();
  const contexts=await Promise.all(accounts.map(async account=>{
    const context=await browser.newContext({
      baseURL,viewport:{width:620,height:900},timezoneId:'America/New_York',locale:'en-US',reducedMotion:'reduce',
      serviceWorkers:'block',recordVideo:demo?{dir:info.outputPath('recordings'),size:{width:620,height:900}}:undefined,
    });
    const page=await context.newPage();
    await page.clock.setFixedTime(new Date(now));
    await loginAs(page,account);
    pages.set(account.display_name,page);
    return context;
  }));
  const pageFor=(name:string)=>pages.get(name)!;
  const accountFor=(name:string)=>accounts.find(account=>account.display_name===name)!;
  const localTime=()=>new Intl.DateTimeFormat('en-US',{
    timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short',
  }).format(new Date(now));
  const capture=async(name:string,title:string,subtitle='',seconds=4)=>{
    if(!demo)return;
    const file=`screen-${String(frames.length+1).padStart(3,'0')}.png`;
    await pageFor(name).screenshot({path:`${demoDirectory}/${file}`,animations:'disabled'});
    frames.push({file,time:localTime(),title,subtitle:`${name}’s view${subtitle?'  /  '+subtitle:''}`,seconds});
  };
  const advance=async(iso:string)=>{
    const response=await request.post('/__tournament/clock',{data:{now:iso}});
    expect(response.ok(),await response.text()).toBeTruthy();
    now=iso;
    await Promise.all(Array.from(pages.values(),page=>page.clock.setFixedTime(new Date(now))));
  };
  const bracket=(name?:string)=>read<Bracket>(request,`/tournaments/${code}?${query()}`,name?accountFor(name):undefined);
  const showBracket=async(name:string)=>{
    const page=pageFor(name);
    await page.goto(`/tournament/${code}?${query()}`);
    await expect(page.getByTestId('tournament-page')).toBeVisible();
    return page.getByTestId('tournament-page');
  };
  const enter=async(name:string,fromGame=false)=>{
    const page=pageFor(name);
    const card=page.getByTestId('tournament-page');
    const entry=card.getByRole('button',{name:'Enter for 300 tokens',exact:true});
    if(fromGame){
      await page.goto(`/game/${fixture.game_id}`);
      await page.getByTestId('play-regular-tournament').getByRole('button',{name:'Regular tournament'}).click();
      await expect(entry).toBeVisible();
      await capture(name,'Enter the Regular tournament','300 tokens per player',5);
    }else await showBracket(name);
    await entry.click();
    await card.getByRole('button',{name:'Confirm entry',exact:true}).click();
    await expect(card.getByText('You’re entered.',{exact:true})).toBeVisible();
  };
  const showNotification=async(name:string,body:RegExp)=>{
    const page=pageFor(name);
    await page.goto('/portal');
    await selectDrawerItem(page,'notifications');
    const notice=page.getByRole('button').filter({hasText:body}).first();
    await expect(notice).toBeVisible();
    return notice;
  };

  const atEleven=async(day:number,names:string[],tag:string,body:RegExp)=>{
    await advance(`2026-12-${day}T15:59:00Z`);
    const before=await read<Push[]>(request,'/__tournament/push');
    expect(before.filter(push=>push.tag.endsWith(tag))).toHaveLength(0);
    await advance(`2026-12-${day}T16:00:00Z`);
    const delivered=(await read<Push[]>(request,'/__tournament/push')).filter(push=>push.tag.endsWith(tag));
    expect(delivered.map(push=>push.recipient).sort()).toEqual(names.map(name=>accountFor(name).id).sort());
    for(const [index,name] of names.entries()){
      const notice=await showNotification(name,body);
      if(index===0||day===15)await capture(name,'Clock advances to 11:00 a.m. EST','One-hour reminder',5);
      await notice.click();
      await expect(pageFor(name).getByTestId('tournament-page')).toBeVisible();
      await expect(pageFor(name).getByRole('button',{name:'I’m ready',exact:true})).toHaveCount(0);
    }
    // Pumping the same tick again must not send the reminder twice.
    await advance(`2026-12-${day}T16:00:00Z`);
    expect((await read<Push[]>(request,'/__tournament/push')).filter(push=>push.tag.endsWith(tag))).toHaveLength(names.length);
  };

  const checkIn=async(pair:Pair,title:string)=>{
    const code=pair.games[0].code;
    const [a,b]=pair.players;
    for(const name of [a,b]){
      await showBracket(name);
      const ready=pageFor(name).getByRole('button',{name:'I’m ready',exact:true});
      await expect(ready).toBeVisible();
      if(demo)await ready.scrollIntoViewIfNeeded();
    }
    const preview=await read<{match:Match}>(request,`/invites/${code}`);
    const matchPath=`/matches/${preview.match.id}`;
    expect(preview.match.status).toBe('waiting_for_players');
    await capture(a,`${title} opens at noon EST`,'Both players must check in',5);

    await pageFor(a).getByRole('button',{name:'I’m ready',exact:true}).click();
    await expect(pageFor(a)).toHaveURL(new RegExp(`/match/${code}$`));
    await advance(now);
    expect((await read<Match>(request,matchPath)).status).toBe('waiting_for_players');
    await expect(pageFor(a).getByText('Waiting for players',{exact:true})).toBeVisible();
    await capture(a,'First player checked in','The board is still waiting',4);
    await capture(b,'Second player checks in','The match clock is still stopped',4);
    await pageFor(b).getByRole('button',{name:'I’m ready',exact:true}).click();
    await expect(pageFor(b)).toHaveURL(new RegExp(`/match/${code}$`));
    await advance(now);
    const running=await read<Match>(request,matchPath);
    expect(running.status).toBe('ongoing');

    const names=running.players.map(seat=>accounts.find(account=>account.id===seat.user_id)!.display_name);
    for(const name of names){
      await pageFor(name).reload();
      await expect(pageFor(name).getByTestId('game-stage')).toBeVisible();
      await capture(name,'Both players ready','The board and turn clock start',4);
    }
    await expect(pageFor(names[0]).getByRole('button',{name:'Cell 1',exact:true})).toBeEnabled();
    return {matchPath,names,title};
  };

  const play=async({matchPath,names,title}:Awaited<ReturnType<typeof checkIn>>)=>{
    for(const [index,cell] of [1,4,2,5,3].entries()){
      const mover=names[index%2];
      const page=pageFor(mover);
      const move=page.waitForResponse(response=>new URL(response.url()).pathname===matchPath+'/moves'&&response.ok());
      await page.getByRole('button',{name:`Cell ${cell}`,exact:true}).click();
      await move;
      if(demo)await expectPaintedMarks(page,index+1);
      await capture(mover,`${title} · Move ${index+1}`,`${mover} plays cell ${cell}`,3);
    }
    const result=await read<Match>(request,matchPath);
    expect(result.status).toBe('over');
    expect(result.move_count).toBe(5);
    expect(result.outcome).toEqual({kind:'win',winner_indices:[0]});
    for(const name of names){
      await expect(pageFor(name).getByTestId('finished-match')).toBeVisible();
      await capture(name,`${names[0]} wins ${title.toLowerCase()}`,'Completed board',5);
    }
    return {winner:names[0],loser:names[1]};
  };

  try{
    const [ava,ben,cam,dee,eli]=accounts.map(account=>account.display_name);
    const balance=async(name:string)=>(await read<{token_balance:number}>(request,`/users/${accountFor(name).id}`,accountFor(name))).token_balance;
    const initialBalance=await balance(ava);
    await enter(ava,true);
    expect(await balance(ava)).toBe(initialBalance-300);
    const card=pageFor(ava).getByTestId('tournament-page');
    await card.getByRole('button',{name:'Leave tournament',exact:true}).click();
    await expect(card.getByText('Registration open · 0 entered',{exact:true})).toBeVisible();
    await expect(card.getByText('You’re entered.',{exact:true})).toHaveCount(0);
    expect(await balance(ava)).toBe(initialBalance);
    for(const name of [ava,ben,cam,dee])await enter(name);
    const scheduled=await bracket();
    expect(scheduled.entrant_count).toBe(4);
    edition=scheduled.id;
    expect(scheduled.can_enter).toBe(true);
    await expect((await showBracket(ava)).getByText('You’re entered.',{exact:true})).toBeVisible();
    await expect(card.getByRole('button',{name:'Leave tournament',exact:true})).toHaveCount(0);
    expect(new Date(scheduled.start).toISOString()).toBe('2026-12-15T17:00:00.000Z');
    await capture(dee,'Four players schedule the tournament','Registration stays open until noon',5);
    await advance('2026-12-15T15:45:00Z');
    await enter(eli);
    expect((await bracket()).entrant_count).toBe(5);
    await capture(eli,'Fifth player joins before 11:00 a.m.','The start time stays the same',5);

    await atEleven(15,[ava,ben,cam,dee,eli],'-reminder',/tournament starts within an hour/i);
    await advance('2026-12-15T17:00:00Z');
    const opening=(await bracket()).rounds[0].pairs;
    const byes=opening.filter(pair=>pair.bye);
    const playIn=opening.filter(pair=>!pair.bye);
    expect(byes).toHaveLength(3);
    expect(playIn).toHaveLength(1);
    for(const bye of byes){
      const name=bye.players[0];
      const card=await showBracket(name);
      await expect(card.getByText('Advances with a bye').first()).toBeVisible();
      await expect(card.getByRole('button',{name:'I’m ready',exact:true})).toHaveCount(0);
      if(demo)await card.getByText(`${name} · Your pairing`,{exact:true}).scrollIntoViewIfNeeded();
      await capture(name,'Round 1 opens at noon EST',`${name} advances with a bye`,4);
    }
    const first=await play(await checkIn(playIn[0],'Opening match'));
    await advance('2026-12-15T17:00:10Z');

    const semifinalists=[first.winner,...byes.map(pair=>pair.players[0])];
    await atEleven(16,semifinalists,'-reminder-2',/next .* round starts within an hour/i);
    await advance('2026-12-16T17:00:00Z');
    const semifinals=(await bracket()).rounds[1].pairs;
    expect(semifinals).toHaveLength(2);
    const semifinalMatches=[];
    for(const [index,pair] of semifinals.entries())semifinalMatches.push(await checkIn(pair,`Semifinal ${index+1}`));
    const finalists=[];
    for(const match of semifinalMatches)finalists.push((await play(match)).winner);
    await advance('2026-12-16T17:00:10Z');

    await atEleven(17,finalists,'-reminder-3',/next .* round starts within an hour/i);
    await advance('2026-12-17T17:00:00Z');
    const final=(await bracket()).rounds[2].pairs;
    expect(final).toHaveLength(1);
    const {winner,loser}=await play(await checkIn(final[0],'Final'));
    const before=await Promise.all(accounts.map(account=>balance(account.display_name)));
    await advance('2026-12-17T17:00:10Z');
    const awarded=await bracket();
    expect(awarded).toMatchObject({status:'awarded',champion:winner,runner_up:loser,winner_tokens:1500,runner_up_tokens:150});
    const after=await Promise.all(accounts.map(account=>balance(account.display_name)));
    expect(after.map((total,index)=>total-before[index])).toEqual(accounts.map(account=>
      account.display_name===winner?1500:account.display_name===loser?150:0));
    await advance(now);
    expect(await Promise.all(accounts.map(account=>balance(account.display_name)))).toEqual(after);

    await showNotification(winner,/won .* tournament and received 1500 tokens/);
    await capture(winner,'Winner receives 1,500 tokens','5 entrants × 300 tokens',7);
    await showNotification(loser,/placed second .* tournament and received 150 tokens/);
    await capture(loser,'Second place receives 150 tokens','10% bonus',7);
    const standings=await showBracket(winner);
    await expect(standings.getByText(/Tournament complete/)).toBeVisible();
    await capture(winner,'Final standings','One opening match, two semifinals, one final',7);
  }finally{
    await Promise.all(contexts.map(context=>context.close()));
    if(demo)await writeFile(`${demoDirectory}/frames.json`,JSON.stringify(frames,null,2));
  }
});
