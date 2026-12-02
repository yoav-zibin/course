import fs from 'node:fs';
import path from 'node:path';
import {test,expect,type Page} from '@playwright/test';
import {ensureMatchMenuOpen,createUser,loginAs,uniqueName} from './helpers';

// Castle Rows (declarative): a full match against the computer (three epochs),
// played only through the board: drawing and placing tiles, placing castles of
// several ranks and your own tile, each confirmed with ✓ or by tapping again.
const EVIDENCE=process.env.CASTLEROWS_EVIDENCE_DIR;
async function shot(page:Page,name:string,project:string){
  if(!EVIDENCE)return;fs.mkdirSync(EVIDENCE,{recursive:true});
  await page.screenshot({path:path.join(EVIDENCE,`castlerows-${name}-${project}.png`)});
}
async function press(page:Page,name:string|RegExp,isMobile:boolean){
  const control=page.getByRole('button',{name,exact:typeof name==='string'}).first();
  try{if(isMobile)await control.tap({timeout:15000});else await control.click({timeout:15000});}
  catch(error){throw new Error(`could not press ${String(name)}: ${String(error).slice(0,300)}`);}
}
async function boardText(page:Page){return (await page.getByTestId('game-stage').innerText().catch(()=>''));}

test('Castle Rows: a full match against the computer ends with a result',async({page,request,isMobile},info)=>{
  test.setTimeout(1800000);
  // The portal's sandboxed runtime frame reports this for every game
  // (Tic-tac-toe too); it is not raised by this package. Any other error fails.
  const PLATFORM_NOISE="SecurityError: Failed to read the 'localStorage' property from 'Window': The document is sandboxed and lacks the 'allow-same-origin' flag.";
  const errors:string[]=[];page.on('pageerror',error=>{if(String(error)!==PLATFORM_NOISE)errors.push(String(error));});
  const payload=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../../games/declarative/castlerows.json'),'utf8'));
  payload.game_addition_request_id_and_secret=uniqueName('castlerows-secret');
  const submitted=await request.post('/games/declarative',{data:payload});
  expect(submitted.status(),await submitted.text()).toBe(201);
  const id=(await submitted.json()).id;
  await loginAs(page,{...await createUser(request,'Ana'),linked:[],picture_url:''});
  await page.goto(`/portal#game=${id}`);
  await page.getByTestId('play-computer').getByRole('button',{name:'Players: 2',exact:true}).click();
  await page.getByTestId('play-computer').getByRole('button',{name:'Play against the computer',exact:true}).click();
  // The match menu is a panel over the board: open it only at the end.
  const stage=page.getByTestId('game-stage');
  const outcome=stage.getByText(/^You win with the most gold!$|wins with the most gold$|^The richest players share the win$/).first();
  const draw=page.getByRole('button',{name:/^Draw a tile /});
  const square=page.getByRole('button',{name:/^Put it at /});
  const pickCastle=(rank:number)=>page.getByRole('button',{name:`Choose a rank-${rank} castle`,exact:true});
  const pickOwn=page.getByRole('button',{name:/^Choose your own tile /});
  const pass=page.getByRole('button',{name:'Pass',exact:true});
  const ready=async()=>(await draw.count())+(await square.count())+(await pickCastle(1).count())+(await pickOwn.count())+(await pass.count())>0;
  let placed=0,castles=0,own=0,moves=0;
  const confirmAt=async(which:'first'|'last')=>{
    const target=which==='first'?square.first():square.last();
    const name=(await target.getAttribute('aria-label'))||'';
    await press(page,name,isMobile);
    if(placed===1){await page.waitForTimeout(400);await shot(page,'preview',info.project.name);}
    if(placed%2)await press(page,'Confirm this move',isMobile);else await press(page,name,isMobile);
    placed++;
  };
  for(let rounds=0;moves<400&&rounds<4000;rounds++){
    await expect.poll(async()=>(await outcome.isVisible())||await ready(),{timeout:90000}).toBe(true);
    if(await outcome.isVisible())break;
    // The buttons can flicker while the board replays the computer's moves:
    // decide only once they have settled.
    await page.waitForTimeout(600);
    if(!(await ready()))continue;
    const before=await boardText(page);
    try{
      if(await square.count()){await confirmAt('first');}   // a drawn tile waiting to be placed
      else if(await pass.count()){await press(page,'Pass',isMobile);}
      else{
        const ranks=[4,3,2,1];let chosen=0;
        for(const r of ranks)if(!chosen&&(await pickCastle(r).count())&&(moves%3===1||!(await draw.count())))chosen=r;
        if(chosen){await press(page,`Choose a rank-${chosen} castle`,isMobile);await confirmAt('last');castles++;}
        else if(own===0&&moves>=4&&(await pickOwn.count())){await press(page,/^Choose your own tile /,isMobile);await confirmAt('first');own++;}
        else if(await draw.count()){await press(page,/^Draw a tile /,isMobile);}
        else if(await pickOwn.count()){await press(page,/^Choose your own tile /,isMobile);await confirmAt('first');own++;}
        else continue;
      }
    }catch(error){
      if(await outcome.isVisible({timeout:5000}).catch(()=>false))break;
      throw error;
    }
    moves++;
    await expect.poll(async()=>(await outcome.isVisible())||(await boardText(page))!==before,{timeout:60000}).toBe(true);
    if(moves===14)await shot(page,'midgame',info.project.name);
  }
  await expect(outcome).toBeVisible({timeout:90000});
  await page.waitForTimeout(1500);
  await shot(page,'end',info.project.name);
  await ensureMatchMenuOpen(page);
  await expect(page.getByTestId('match-outcome')).toHaveText(/won|lost|draw|tie/i);
  expect(placed>=4&&castles>=2&&own>=1).toBe(true);
  await shot(page,'result',info.project.name);
  expect(errors).toEqual([]);
});
