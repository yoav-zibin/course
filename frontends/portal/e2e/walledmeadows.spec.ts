import fs from 'node:fs';
import path from 'node:path';
import {test,expect,type Page} from '@playwright/test';
import {ensureMatchMenuOpen,createUser,loginAs,uniqueName} from './helpers';

// Walled Meadows (based on Carcassonne): a full game against the computer,
// played only through the visible board: choosing a square, turning the tile
// (with the game's own button and with the renderer's keyboard rotate),
// placing followers.
const EVIDENCE=process.env.WALLEDMEADOWS_EVIDENCE_DIR;
async function shot(page:Page,name:string,project:string){
  if(!EVIDENCE)return;fs.mkdirSync(EVIDENCE,{recursive:true});
  await page.screenshot({path:path.join(EVIDENCE,`walledmeadows-${name}-${project}.png`)});
}
async function press(page:Page,name:string|RegExp,isMobile:boolean){
  const control=page.getByRole('button',{name,exact:typeof name==='string'}).first();
  try{if(isMobile)await control.tap({timeout:15000});else await control.click({timeout:15000});}
  catch(error){throw new Error(`could not press ${String(name)}: ${String(error).slice(0,300)}`);}
}

test('Walled Meadows: a full game against the computer, with tile rotation and followers, ends with a result',{tag:'@game-specific'},async({page,request,isMobile},info)=>{
  test.setTimeout(600000);
  // The portal's sandboxed runtime frame reports this for every game
  // (Tic-tac-toe too); it is not raised by this package. Any other error fails.
  const PLATFORM_NOISE="SecurityError: Failed to read the 'localStorage' property from 'Window': The document is sandboxed and lacks the 'allow-same-origin' flag.";
  const errors:string[]=[];page.on('pageerror',error=>{if(String(error)!==PLATFORM_NOISE)errors.push(String(error));});
  const payload=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../../games/declarative/walledmeadows.json'),'utf8'));
  payload.game_addition_request_id_and_secret=uniqueName('walledmeadows-secret');
  const submitted=await request.post('/games/declarative',{data:payload});
  expect(submitted.status(),await submitted.text()).toBe(201);
  const id=(await submitted.json()).id;
  await loginAs(page,{...await createUser(request,'Ana'),linked:[],picture_url:''});
  await page.goto(`/portal#game=${id}`);
  await page.getByRole('button',{name:'Players: 2',exact:true}).click();
  await page.getByTestId('play-computer').getByRole('button',{name:'Play against the computer',exact:true}).click();
  // The match menu is a panel over the board: open it only at the end.
  const stage=page.getByTestId('game-stage');
  const outcome=stage.getByText(/ wins with \d+!$|^Shared win: /).first();
  const cell=page.getByRole('button',{name:/^Put the tile here/});
  const place=page.getByRole('button',{name:'Place tile',exact:true});
  let buttonTurn=false,toolTurn=false,followers=0,turns=0;
  for(;turns<60;turns++){
    await expect.poll(async()=>(await outcome.isVisible())||((await cell.count())>0&&await cell.first().isEnabled()),{timeout:60000}).toBe(true);
    if(await outcome.isVisible())break;
    await page.waitForTimeout(300);
    if(turns===0)await shot(page,'1-start',info.project.name);
    // The portal's open match menu can cover part of the map: use the first
    // open square that a tap would really reach.
    let reachable=-1;
    for(let k=0,n=await cell.count();k<n&&reachable<0;k++){
      if(await cell.nth(k).click({trial:true,timeout:1500}).then(()=>true,()=>false))reachable=k;
    }
    expect(reachable,'an open square the player can reach').toBeGreaterThanOrEqual(0);
    if(isMobile)await cell.nth(reachable).tap({timeout:15000});else await cell.nth(reachable).click({timeout:15000});
    await expect(place.first()).toBeVisible();
    if(!buttonTurn){await press(page,'Turn tile clockwise',isMobile);buttonTurn=true;}
    else if(!toolTurn){
      // Select the tile in hand and turn it with the renderer's keyboard
      // rotate: selection exposes no host tools.
      // Select the tile from the keyboard: follower spots cover much of it.
      const hand=page.getByRole('button',{name:/^Your tile, /}).first();
      await hand.focus();await page.keyboard.press('Enter');
      await expect(page.getByRole('button',{name:'Rotate clockwise',exact:true})).toHaveCount(0);
      await page.keyboard.press('r');toolTurn=true;
      // The tile stays selected; its follower spots must still work.
    }
    const spot=page.getByRole('button',{name:/^Put a follower on the /});
    if(turns%3===0&&await spot.count()){
      await press(page,/^Put a follower on the /,isMobile);followers++;
      await expect(page.getByRole('img',{name:'Your follower',exact:true}).or(page.getByRole('button',{name:'Your follower',exact:true}))).toHaveCount(1);
      if(followers===1){await page.waitForTimeout(500);await shot(page,'2-follower',info.project.name);}
    }
    // Wait until the move is in (the tiles-left count changes), so the next
    // turn never acts on this turn's squares.
    const deck=stage.getByText(/^\d+ tiles left$/);
    const [before]=await deck.allTextContents();
    expect(before).toBeDefined();
    await press(page,'Place tile',isMobile);
    // The final move removes the counter. Read without waiting for it to
    // return so the poll can still observe the result on its next iteration.
    await expect.poll(async()=>{
      if (await outcome.isVisible()) return true;
      const [remaining]=await deck.allTextContents();
      return remaining!==undefined&&remaining!==before;
    },{timeout:30000}).toBe(true);
    if(turns===14){await page.waitForTimeout(1500);await shot(page,'3-midgame',info.project.name);}
  }
  await expect(outcome).toBeVisible({timeout:60000});
  // The game's own end screen first, then the portal's result in the match menu.
  await page.waitForTimeout(1500);
  await shot(page,'4-end',info.project.name);
  await ensureMatchMenuOpen(page);
  await expect(page.getByTestId('match-outcome')).toHaveText(/won|lost|draw|tie/i);
  expect(buttonTurn&&toolTurn&&followers>=2).toBe(true);
  await shot(page,'result',info.project.name);
  expect(errors).toEqual([]);
});
