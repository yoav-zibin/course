import fs from 'node:fs';
import path from 'node:path';
import {test,expect,type Page} from '@playwright/test';
import {ensureMatchMenuOpen,createUser,loginAs,uniqueName} from './helpers';

// Three Thirteen (declarative): a full match against the computer (eleven
// rounds), played only through the board: drawing from the stock or taking the
// discard, then discarding with ✓ or by tapping the card again.
const EVIDENCE=process.env.THREETHIRTEEN_EVIDENCE_DIR;
async function shot(page:Page,name:string,project:string){
  if(!EVIDENCE)return;fs.mkdirSync(EVIDENCE,{recursive:true});
  await page.screenshot({path:path.join(EVIDENCE,`threethirteen-${name}-${project}.png`)});
}
async function press(page:Page,name:string|RegExp,isMobile:boolean){
  const control=page.getByRole('button',{name,exact:typeof name==='string'}).first();
  try{if(isMobile)await control.tap({timeout:15000});else await control.click({timeout:15000});}
  catch(error){throw new Error(`could not press ${String(name)}: ${String(error).slice(0,300)}`);}
}
async function boardText(page:Page){return (await page.getByTestId('game-stage').innerText().catch(()=>''));}

test('Three Thirteen: a full match against the computer ends with a result',async({page,request,isMobile},info)=>{
  test.setTimeout(2400000);
  // The portal's sandboxed runtime frame reports this for every game
  // (Tic-tac-toe too); it is not raised by this package. Any other error fails.
  const PLATFORM_NOISE="SecurityError: Failed to read the 'localStorage' property from 'Window': The document is sandboxed and lacks the 'allow-same-origin' flag.";
  const errors:string[]=[];page.on('pageerror',error=>{if(String(error)!==PLATFORM_NOISE)errors.push(String(error));});
  const payload=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../../games/declarative/threethirteen.json'),'utf8'));
  payload.game_addition_request_id_and_secret=uniqueName('threethirteen-secret');
  const submitted=await request.post('/games/declarative',{data:payload});
  expect(submitted.status(),await submitted.text()).toBe(201);
  const id=(await submitted.json()).id;
  await loginAs(page,{...await createUser(request,'Ana'),linked:[],picture_url:''});
  await page.goto(`/portal#game=${id}`);
  await page.getByTestId('play-computer').getByRole('button',{name:'Players: 2',exact:true}).click();
  await page.getByTestId('play-computer').getByRole('button',{name:'Play against the computer',exact:true}).click();
  // The match menu is a panel over the board: open it only at the end.
  const stage=page.getByTestId('game-stage');
  const outcome=stage.getByText(/^You win with the lowest total!$|wins with the lowest total$|^The lowest totals share the win$/).first();
  const stock=page.getByRole('button',{name:'Draw from the stock',exact:true});
  const take=page.getByRole('button',{name:/^Take the /});
  const card=page.getByRole('button',{name:/^Discard the (?!raised)/});
  const ready=async()=>(await stock.count())+(await card.count())>0;
  let draws=0,takes=0,discards=0,moves=0;
  for(let rounds=0;moves<1500&&rounds<8000;rounds++){
    await expect.poll(async()=>(await outcome.isVisible())||await ready(),{timeout:90000}).toBe(true);
    if(await outcome.isVisible())break;
    // The buttons can flicker while the table replays the computer's moves:
    // decide only once they have settled.
    await page.waitForTimeout(600);
    if(!(await ready()))continue;
    const before=await boardText(page);
    try{
      if(await stock.count()){
        if(takes===0&&draws>=2&&(await take.count())){await press(page,/^Take the /,isMobile);takes++;}
        else{await press(page,'Draw from the stock',isMobile);draws++;}
      }else{
        // The last card shown is one that still counts (the hand is arranged: sets first).
        const name=(await card.last().getAttribute('aria-label'))||'';
        await press(page,name,isMobile);
        if(discards===1){await page.waitForTimeout(400);await shot(page,'raised',info.project.name);}
        if(discards%2)await press(page,'Discard the raised card',isMobile);else await press(page,name,isMobile);
        discards++;
      }
    }catch(error){
      if(await outcome.isVisible({timeout:5000}).catch(()=>false))break;
      throw error;
    }
    moves++;
    await expect.poll(async()=>(await outcome.isVisible())||(await boardText(page))!==before,{timeout:60000}).toBe(true);
    if(moves===12)await shot(page,'midgame',info.project.name);
  }
  await expect(outcome).toBeVisible({timeout:90000});
  await page.waitForTimeout(1500);
  await shot(page,'end',info.project.name);
  await ensureMatchMenuOpen(page);
  await expect(page.getByTestId('match-outcome')).toHaveText(/won|lost|draw|tie/i);
  expect(draws>=3&&takes>=1&&discards>=3).toBe(true);
  await shot(page,'result',info.project.name);
  expect(errors).toEqual([]);
});
