const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {webcrypto, createHmac} = require('node:crypto');
const vm = require('node:vm');

const env = {
  SUPABASE_SERVICE_ROLE_KEY:'mock', SUPABASE_URL:'https://example.invalid', HELP_HMAC_KEY:'test-only',
  HELP_RECOVERY_ENABLED:'true', OPENAI_API_KEY:'mock'
};
const calls = [];
let handler, allowed = true;
vm.runInNewContext(readFileSync('supabase/functions/mathside-help/index.js','utf8'), {
  Deno:{env:{get:key=>env[key]},serve:fn=>{handler=fn}},
  crypto:webcrypto, TextEncoder, Response, AbortSignal,
  fetch:async (url, options)=>{
    calls.push({url,body:JSON.parse(options.body)});
    if(url.endsWith('_allow'))return Response.json(allowed);
    if(url.endsWith('_username'))return Response.json('alex01');
    assert.equal(url,'https://api.openai.com/v1/responses');
    return Response.json({output:[{content:[{type:'output_text',text:'Three sides.'}]}]});
  }
});
const send = data=>handler(new Request('https://example.invalid',{method:'POST',body:JSON.stringify(data)}));
(async()=>{
  assert.deepEqual(await (await send({action:'status'})).json(),{ask:true,recover:true});
  const match={action:'recover',fullName:'Example, Alex',grade:'8',section:'Beryl',lrn:'012345678901',school:'Example High'};
  for(const key of ['fullName','grade','section','lrn','school']){
    assert.equal((await send({...match,[key]:''})).status,400);
  }
  assert.equal((await send({...match,lrn:'12345678901'})).status,400);
  assert.deepEqual(await (await send(match)).json(),{username:'alex01'});
  assert.equal(calls.at(-1).body.learner_mac,createHmac('sha256',env.HELP_HMAC_KEY).update('lrn:'+match.lrn).digest('hex'));
  assert(!JSON.stringify(calls).includes(match.lrn));
  assert(!calls.some(c=>c.url.includes('openai')));
  for(const question of ['0123 4567 8901','my password is secret','student@example.org']){
    assert.equal((await send({action:'ask',question})).status,400);
  }
  const question='How many sides does a triangle have?';
  assert.deepEqual(await (await send({...match,action:'ask',question})).json(),{answer:'Three sides.'});
  assert.equal(calls.at(-1).body.input,question);
  assert.equal(calls.at(-1).body.store,false);
  assert(!JSON.stringify(calls.at(-1)).includes(match.fullName));
  allowed=false;
  assert.equal((await send(match)).status,429);
  assert.equal((await send({action:'ask',question})).status,429);
  env.HELP_RECOVERY_ENABLED='false';
  assert.equal((await send(match)).status,503);
  console.log('PASS: five-field validation, username-only response, AI isolation, limits, disabled recovery');
})().catch(e=>{console.error(e);process.exitCode=1});
