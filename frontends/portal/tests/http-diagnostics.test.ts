import assert from 'node:assert/strict';
import {test} from 'node:test';
import {observeHttpResponses} from '../src/platform/http-diagnostics';

test('Android retries a 504 once for affected public reads',async()=>{
  for(const path of [
    '/auth/config','/i18n/bundle/en','/games/00000000-0000-0000-0000-000000000001/versions/3/cover',
  ]){
    let attempts=0;
    const fetcher=observeHttpResponses(async()=>new Response(null,{status:++attempts===1?504:200}),true);
    assert.equal((await fetcher('https://buildplay.fun'+path)).status,200);
    assert.equal(attempts,2);
  }
});

test('Android keeps the error after a second 504 and leaves other requests alone',async()=>{
  let attempts=0;
  const fetcher=observeHttpResponses(async()=>{
    attempts++;
    return new Response(null,{status:504});
  },true);
  const config='https://buildplay.fun/auth/config';
  assert.equal((await fetcher(config)).status,504);
  assert.equal(attempts,2);
  await fetcher(config,{method:'POST'});
  await fetcher('https://buildplay.fun/matches/example');
  await fetcher('https://buildplay.fun.example/auth/config');
  const abort=new AbortController();
  abort.abort();
  await fetcher(config,{signal:abort.signal});
  assert.equal(attempts,6);
});
