import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createReporter} from '../src/core/reporting';
import type {BugReportBody} from '../src/core/bug-report-outbox';
test('diagnostic reports redact remembered credentials and URL secrets and carry no auth headers',async()=>{
  const requests:any[]=[];const report=createReporter('https://example.test',()=>['old-password','current-password'],async(...args)=>{requests.push(args);});
  report('script_error',new Error('old-password current-password token=provider-token https://example.test/path?code=proof#password=hidden'));
  await new Promise(resolve=>setImmediate(resolve));
  const [url,request]=requests[0];assert.equal(url,'https://example.test/client-errors');assert.deepEqual(request.headers,{'Content-Type':'application/json'});
  const body=JSON.parse(request.body);for(const secret of ['old-password','current-password','provider-token','proof','hidden'])assert.ok(!body.message.includes(secret));assert.equal(body.page,'/portal');
});
test('diagnostics deduplicate and cap requests and never throw on network failure',async()=>{
  let calls=0;const report=createReporter('',()=>[],async()=>{calls++;throw new Error('offline');});
  for(let index=0;index<10;index++){report('script_error','failure '+index);report('script_error','failure '+index);}
  report('invalid-kind','failure');await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,5);
});

test('unexpected errors silently create bounded automatic reports with current identity and redacted evidence',async()=>{
  const automatic:{account:string;body:BugReportBody}[]=[];
  let account='first-user';
  const jwt='eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJmaXh0dXJlLXN1YmplY3QifQ.signature';
  const report=createReporter('https://example.test',()=>['fixture-current-password'],async()=>{},
    {submit:async body=>{automatic.push({account,body});},context:()=>({screen:'match'})});
  const error=new Error(`Unexpected fixture-current-password Authorization: Basic fixture-basic ${jwt}`);
  report('script_error',error);report('script_error',error);
  account='second-user';
  report('render_error','another render failure');
  report('storage_error','a recoverable cache problem');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(automatic.map(report=>report.account),['first-user','second-user']);
  for(const {body} of automatic){
    const diagnostics=body.diagnostics as {context:{screen:string};automatic_error:{kind:string}};
    assert.equal(body.automatic,true);assert.equal(body.screenshot,null);
    assert.equal(diagnostics.context.screen,'match');
    assert.ok(diagnostics.automatic_error.kind);
    for(const secret of ['fixture-current-password','fixture-basic',jwt])assert.ok(!JSON.stringify(body).includes(secret));
  }
});

test('automatic queue failures are swallowed without opening a user flow',async()=>{
  let calls=0;
  const report=createReporter('',()=>[],async()=>{calls++;throw new Error('offline');},{submit:async()=>{calls++;throw new Error('storage unavailable');}});
  for(let index=0;index<10;index++)report('unhandled_rejection',`failure ${index}`);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls,10,'at most five telemetry events and five automatic reports');
});
