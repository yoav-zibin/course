import assert from 'node:assert/strict';
import {test} from 'node:test';
import {observeHttpResponses} from '../src/platform/http-diagnostics';
import {diagnosticSnapshot} from '../src/core/diagnostics';

test('Android reports gateway response signals without saving raw headers or status text',async()=>{
  const responses=[
    new Response(null,{status:504,statusText:'Unsatisfiable Request (only-if-cached)',headers:{'x-request-id':'arbitrary-private-value'}}),
    new Response(null,{status:504,statusText:'Gateway Timeout',headers:{
      'x-request-id':'0123456789abcdef',via:'1.1 Caddy, 1.1 private-upstream',authorization:'private-authorization',
    }}),
  ];
  const fetcher=observeHttpResponses(async()=>responses.shift()!,true);
  assert.equal((await fetcher('https://buildplay.fun/auth/config')).status,504);
  const event=diagnosticSnapshot().events.at(-1);
  assert.deepEqual(JSON.parse(JSON.stringify(event)),{
    at:(event as {at:string}).at,
    name:'public_read_gateway_retry',
    metadata:{
      status:504,first:{status:504,caddy:false,cacheOnly:true},
      retry:{status:504,requestId:'0123456789abcdef',caddy:true,cacheOnly:false},
    },
  });
});

test('Android retries a 504 once for affected public reads',async()=>{
  for(const path of [
    '/auth/config','/i18n/bundle/en','/games/00000000-0000-0000-0000-000000000001/versions/3/cover',
    '/storage/capabilities','/games','/games?q=chess','/games/popular?limit=8',
    '/v2/games/carousels','/v2/games/carousels/paper-and-pencil','/v2/games/carousels/trick-taking?cursor=next',
  ]){
    let attempts=0;
    const fetcher=observeHttpResponses(async()=>new Response(null,{status:++attempts===1?504:200}),true);
    assert.equal((await fetcher('https://buildplay.fun'+path)).status,200);
    assert.equal(attempts,2);
  }
});

test('Android keeps the error after a second origin-marked 504 and leaves other requests alone',async()=>{
  let attempts=0;
  const fetcher=observeHttpResponses(async()=>{
    attempts++;
    return new Response(null,{status:504,headers:{via:'1.1 Caddy'}});
  },true);
  const config='https://buildplay.fun/auth/config';
  assert.equal((await fetcher(config)).status,504);
  assert.equal(attempts,2);
  await fetcher(config,{method:'POST'});
  await fetcher('https://buildplay.fun/matches/example');
  await fetcher('https://buildplay.fun/games/example');
  await fetcher('https://buildplay.fun/storage/capabilities-extra');
  await fetcher('https://buildplay.fun/games/popular',{method:'POST'});
  await fetcher('https://buildplay.fun.example/auth/config');
  const abort=new AbortController();
  abort.abort();
  await fetcher(config,{signal:abort.signal});
  await fetcher('https://buildplay.fun/v2/games/carousels/trick-taking/extra');
  assert.equal(attempts,10);
});

test('Android revalidates a public read once after two unmarked 504s',async()=>{
  const attempts:RequestInit[]=[];
  const fetcher=observeHttpResponses(async(_input,options)=>{
    attempts.push(options!);
    if(attempts.length<3)return new Response(null,{status:504});
    return new Response(null,{status:200,headers:{via:'1.1 Caddy'}});
  },true);
  const input=new Request('https://buildplay.fun/v2/games/carousels/trick-taking',{
    headers:{'Accept-Language':'es'},
  });
  assert.equal((await fetcher(input)).status,200);
  assert.equal(attempts.length,3);
  const headers=new Headers(attempts[2].headers);
  assert.equal(headers.get('Accept-Language'),'es');
  assert.equal(headers.get('Cache-Control'),'no-cache');
  assert.equal(attempts[2].cache,'no-store');
  const event=diagnosticSnapshot().events.at(-1) as {metadata:{revalidated:{status:number,caddy:boolean}}};
  assert.equal(event.metadata.revalidated.status,200);
  assert.equal(event.metadata.revalidated.caddy,true);
});
