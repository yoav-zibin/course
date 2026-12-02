import fs from 'node:fs';
import path from 'node:path';
import {test,expect,type Page} from '@playwright/test';
import {ensureMatchMenuOpen,createUser,loginAs,uniqueName} from './helpers';

// Carioca (declarative): a full match against the computer (seven rounds),
// played only through the board: drawing, a group tried by hand, Suggest and
// Put down, adding to the table, and discarding.
const EVIDENCE=process.env.CARIOCA_EVIDENCE_DIR;
async function shot(page:Page,name:string,project:string){
  if(!EVIDENCE)return;fs.mkdirSync(EVIDENCE,{recursive:true});
  await page.screenshot({path:path.join(EVIDENCE,`carioca-${name}-${project}.png`)});
}
async function press(page:Page,name:string|RegExp,isMobile:boolean){
  const control=page.getByRole('button',{name,exact:typeof name==='string'}).first();
  try{if(isMobile)await control.tap({timeout:15000});else await control.click({timeout:15000});}
  catch(error){throw new Error(`could not press ${String(name)}: ${String(error).slice(0,300)}`);}
}
async function boardText(page:Page){return (await page.getByTestId('game-stage').innerText().catch(()=>''));}

test('Carioca: a full match against the computer ends with a result',async({page,request,isMobile},info)=>{
  test.setTimeout(2400000);
  // The portal's sandboxed runtime frame reports this for every game
  // (Tic-tac-toe too); it is not raised by this package. Any other error fails.
  const PLATFORM_NOISE="SecurityError: Failed to read the 'localStorage' property from 'Window': The document is sandboxed and lacks the 'allow-same-origin' flag.";
  const errors:string[]=[];page.on('pageerror',error=>{if(String(error)!==PLATFORM_NOISE)errors.push(String(error));});
  const payload=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../../games/declarative/carioca.json'),'utf8'));
  payload.game_addition_request_id_and_secret=uniqueName('carioca-secret');
  const submitted=await request.post('/games/declarative',{data:payload});
  expect(submitted.status(),await submitted.text()).toBe(201);
  const id=(await submitted.json()).id;
  await loginAs(page,{...await createUser(request,'Ana'),linked:[],picture_url:''});
  await page.goto(`/portal#game=${id}`);
  await page.getByTestId('play-computer').getByRole('button',{name:'Players: 2',exact:true}).click();
  await page.getByTestId('play-computer').getByRole('button',{name:'Play against the computer',exact:true}).click();
  // The match menu is a panel over the board: open it only at the end.
  const stage=page.getByTestId('game-stage');
  const outcome=stage.getByText(/^You win with the lowest total!$|wins with the lowest total\.$|^The win is shared by the lowest totals\.$/).first();
  const stock=page.getByRole('button',{name:'Draw from stock',exact:true});
  const pick=page.getByRole('button',{name:/^Select the /});
  const suggest=page.getByRole('button',{name:'Suggest the groups for the contract',exact:true});
  const meld=page.getByRole('button',{name:/^Add the selected cards to group /});
  // Unselect cards one at a time (the list changes after each tap).
  const unselect=page.getByRole('button',{name:/^Unselect the /});
  const unselectAll=async()=>{for(let k=0;k<20&&(await unselect.count());k++){await press(page,(await unselect.first().getAttribute('aria-label'))||/^Unselect the /,isMobile);await page.waitForTimeout(200);}};
  const ready=async()=>(await stock.count())+(await pick.count())>0;
  let draws=0,lays=0,discards=0,moves=0,triedByHand=false,added=false;
  for(let rounds=0;moves<1500&&rounds<8000;rounds++){
    await expect.poll(async()=>(await outcome.isVisible())||await ready(),{timeout:90000}).toBe(true);
    if(await outcome.isVisible())break;
    // The buttons can flicker while the table replays the computers' moves:
    // decide only once they have settled.
    await page.waitForTimeout(600);
    if(!(await ready()))continue;
    const before=await boardText(page);
    try{
      if(await stock.count()){await press(page,'Draw from stock',isMobile);draws++;}
      else if(await suggest.count()){
        if(!triedByHand){
          // Select three cards and try "New meld" by hand once (it may not fit), then clear.
          for(let k=0;k<3;k++){const name=(await pick.nth(k).getAttribute('aria-label'))||'';await press(page,name,isMobile);}
          await shot(page,'selected',info.project.name);
          const newMeld=page.getByRole('button',{name:'Make group',exact:true});
          if(await newMeld.count())await press(page,'Make group',isMobile);
          const clear=page.getByRole('button',{name:'Clear groups',exact:true});
          if(await clear.count())await press(page,'Clear groups',isMobile);
          await unselectAll();
          triedByHand=true;continue;
        }
        await press(page,'Suggest the groups for the contract',isMobile);
        if(lays===0){await page.waitForTimeout(400);await shot(page,'suggest',info.project.name);}
        await press(page,'Put down',isMobile);lays++;
      }else{
        await unselectAll();
        const name=(await pick.first().getAttribute('aria-label'))||'';
        await press(page,name,isMobile);
        if(!added&&(await meld.count())){
          // Try adding it to the table; if it does not fit, discard it instead.
          await press(page,/^Add the selected cards to group /,isMobile);
          await page.waitForTimeout(800);
          if(!(await stage.getByText('Those cards do not fit there').isVisible())){added=true;moves++;continue;}
        }
        await press(page,/^Discard the /,isMobile);discards++;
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
  expect(draws>=3&&discards>=3).toBe(true);
  await shot(page,'result',info.project.name);
  expect(errors).toEqual([]);
});
