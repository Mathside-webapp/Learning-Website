const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {Blob,Request,Response,Headers,URL,URLSearchParams}=globalThis;
const src=p=>fs.readFileSync(p,'utf8');

async function testWorker(){
 const events={},put=[],notices=[],requests=[];
 const origin='https://mathside-webapp.pages.dev';
 // Read the public app script URL independently from the actual HTML entry
 // point so release bumps cannot leave this regression test on an old version.
 const appScripts=[...src('index.html').matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)]
  .map(match=>new URL(match[1],origin+'/'))
  .filter(url=>url.origin===origin && url.pathname==='/js/app.js');
 assert.equal(appScripts.length,1,'Expected exactly one same-origin app.js script in index.html');
 const appScript=appScripts[0].pathname+appScripts[0].search;
 const unlistedAppScript=new URL(appScripts[0]);
 unlistedAppScript.searchParams.set('security-regression-test','unlisted');

 const self={location:{origin},registration:{scope:origin+'/',showNotification:async(title,options)=>notices.push({title,options})},addEventListener:(name,fn)=>events[name]=fn,clients:{matchAll:async()=>[],openWindow:async()=>{}}};
 let fetchResponse;
 const ctx={self,URL,URLSearchParams,Request,Response,Date,Set,AbortController,setTimeout,clearTimeout,caches:{open:async()=>({put:async(r)=>put.push(r.url)}),match:async()=>new Response('offline')},fetch:async r=>{requests.push(r.url);return fetchResponse||new Response('public')}};
 vm.runInNewContext(src('service-worker.js'),ctx);
 async function request(path,{navigate=false,headers={}}={}){
  const req={method:'GET',url:origin+path,mode:navigate?'navigate':'cors',headers:new Headers(headers)};
  let response;events.fetch({request:req,respondWith:p=>response=p});
  return response?await response:null;
 }
 assert(await request(appScript));assert.equal(put.length,1);
 assert.equal(await request('/unknown?token=test'),null);
 assert.equal(await request(unlistedAppScript.pathname+unlistedAppScript.search),null);
 assert.equal(await request(appScript,{headers:{Range:'bytes=0-9'}}),null);
 assert.equal(await request('/downloads/Mathside.apk'),null);
 assert.equal(await request(appScript,{headers:{Authorization:'Bearer fake'}}),null);
 fetchResponse=new Response('private',{headers:{'Cache-Control':'private,no-store'}});await request(appScript);assert.equal(put.length,1);
 await request('/?push_notification=private-test',{navigate:true});assert.equal(put.length,1);
 fetchResponse=new Response('server error',{status:503});
 assert.equal(await (await request('/',{navigate:true})).text(),'offline');
 assert.equal(await (await request('/assets/exi-recovery-v109.webp')).text(),'offline');
 for(const asset of ['exi-offline-v134.webp','exi-server-recovery-v134.webp','exi-restored-v134.webp']){
  assert(fs.existsSync('assets/'+asset),'Missing recovery asset '+asset);
  assert.equal(await (await request('/assets/'+asset)).text(),'offline');
  assert.equal(await request('/assets/'+asset+'?private=1'),null);
 }
 assert.equal(await request('/health-v109.json?t=1'),null);
 fetchResponse=new Response('not found',{status:404});
 assert.equal((await request('/not-found',{navigate:true})).status,404);
 fetchResponse=null;
 assert.equal(await (await request('/',{navigate:true})).text(),'public');

 let pending;
 events.push({data:{json:()=>({title:'Synthetic student name',body:'Synthetic grade 90',relatedAssignmentId:'secret',notificationId:'11111111-1111-1111-1111-111111111111'})},waitUntil:p=>pending=p});await pending;
 events.push({data:{json:()=>({kind:'new_performance_task',title:'Synthetic student name',body:'Synthetic grade 90',notificationId:'11111111-1111-1111-1111-111111111111'})},waitUntil:p=>pending=p});await pending;
 assert.equal(notices[1].title,'New performance task');assert.equal(notices[1].options.body,'A new performance task is available.');
 assert(!JSON.stringify(notices[1]).includes('Synthetic'));
 assert.equal(notices[0].title,'Mathside');assert(!JSON.stringify(notices).includes('Synthetic'));assert(!JSON.stringify(notices).includes('secret'));assert.equal(notices[0].options.data.notificationId,'11111111-1111-1111-1111-111111111111');
 console.log('PASS worker: public asset allowlist, no private/query cache, APK bypass, privacy-safe lock screen');
}
async function testRecoveryArt(){
 const nodes=new Map(),events={},clicks={},headline={firstChild:{textContent:''},querySelector:()=>headline.em,em:{textContent:''}};
 for(const id of ['recovery-art','connection-label','description','device-status','website-status','account-status','hint','retry','check','status']){
  nodes.set(id,{dataset:{},textContent:'',addEventListener:(_,fn)=>clicks[id]=fn});
 }
 nodes.set('headline',headline);
 const navigator={onLine:false},navigations=[];
 let reachable=false;
 const location={href:'https://mathside-webapp.pages.dev/offline.html',replace:url=>navigations.push(url.href)};
 const window={addEventListener:(name,fn)=>events[name]=fn};
 const ctx={window,navigator,location,document:{body:{hasAttribute:()=>true},getElementById:id=>nodes.get(id)},
  URL,Date,AbortController,clearTimeout:()=>{},setTimeout:(fn,ms)=>{if(ms===900)fn();return 1},
  fetch:async()=>({ok:reachable,json:async()=>({mathside:'ready'})})};
 vm.runInNewContext(src('js/recovery-v109.js'),ctx);
 assert.equal(nodes.get('recovery-art').src,'./assets/exi-offline-v134.webp');
 await clicks.retry();assert.equal(navigations.length,0);
 navigator.onLine=true;
 await clicks.retry();assert.equal(nodes.get('recovery-art').src,'./assets/exi-server-recovery-v134.webp');assert.equal(navigations.length,0);
 reachable=true;
 await clicks.retry();assert.equal(nodes.get('recovery-art').src,'./assets/exi-restored-v134.webp');
 assert.equal(navigations[0],'https://mathside-webapp.pages.dev/');
 console.log('PASS recovery art: offline, failed service, verified reconnect and automatic return');
}
async function testStorage(){
 let calls=0,signed='https://files.example.test/a';
 const ctx={window:{},URL,Uint8Array,Error,Blob,config:{SUPABASE_URL:'https://project.example.test',SUPABASE_PUBLISHABLE_KEY:'public'},db:{auth:{getSession:async()=>({data:{session:{access_token:'fake'}}})}},fetch:async url=>{calls++;return {ok:true,json:async()=>url.includes('action=sign')?{signedUrl:signed}:{path:'file'}}}};
 vm.runInNewContext(src('js/r2-storage.js'),ctx);
 const api=ctx.window.MathsideR2.from('mathside-assignment-images');
 const img=new Blob([new Uint8Array([255,216,255,0])],{type:'image/jpeg'});
 assert.equal((await api.upload('a.jpg',img)).error,null);
 const bad=new Blob(['not an image'],{type:'image/jpeg'});assert((await api.upload('fake.jpg',bad)).error);assert.equal(calls,1);
 assert((await api.upload('huge.png',new Blob([new Uint8Array(11*1024*1024)],{type:'image/png'}))).error);
 assert.equal(calls,1);
 assert.equal((await api.createSignedUrl('a.jpg')).data.signedUrl,signed);
 signed='javascript:alert(1)';assert((await api.createSignedUrl('a.jpg')).error);
 signed='https://user:pass@example.test/a';assert((await api.createSignedUrl('a.jpg')).error);
 console.log('PASS storage: JPEG allowed; forged signature/oversize blocked; insecure URL rejected');
}
async function testPush(){
 let user={id:'teacher-a'},saved=0,removed=0,fail=true,subscription=null,unsub=0;
 const entries=new Map(),listeners={};
 const key=new Uint8Array(65);key[0]=4;
 function makeSub(){return {endpoint:'https://push.example.test/a',options:{applicationServerKey:key.buffer},toJSON:()=>({endpoint:'https://push.example.test/a',keys:{p256dh:'test',auth:'test'}}),unsubscribe:async()=>{unsub++;subscription=null;return true}}}
 const reg={active:true,pushManager:{getSubscription:async()=>subscription,subscribe:async()=>{subscription=makeSub();return subscription}},update:async()=>{}};
 const document={getElementById:()=>null,querySelector:()=>null,body:{}};
 const Notification={permission:'granted',requestPermission:async()=>'granted'};
 const navigator={userAgent:'Mock',platform:'Mock',serviceWorker:{ready:Promise.resolve(reg),getRegistration:async()=>reg,addEventListener:()=>{}}};
 const db={auth:{getSession:async()=>({data:{session:user?{user}:null}}),onAuthStateChange:fn=>listeners.auth=fn},functions:{invoke:async()=>({data:{publicKey:Buffer.from(key).toString('base64url')}})},rpc:async(name)=>{if(name==='mathside_register_push_subscription'){saved++;return fail?{error:new Error('registration failed')}:{data:'ok'}}removed++;return{data:true}}};
 const window={navigator,Notification,PushManager:function(){},isSecureContext:true,matchMedia:()=>({matches:true}),addEventListener:()=>{}};
 const ctx={window,navigator,document,Notification,db,state:{profile:{role:'teacher'}},MutationObserver:class{},localStorage:{getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)},console,Date,Promise,Uint8Array,setTimeout,clearTimeout,atob,Error};
 vm.runInNewContext(src('js/push-notifications.js'),ctx);
 const api=window.MathsidePush;
 assert.equal(await api.enable({quiet:true}),false);
 assert.equal((await api.status()).enabled,false);
 assert.equal(api.getDiagnostic().stage,'database');
 fail=false;
 // The original permission grant survives a failed save; no repeat click.
 assert.equal(await api.syncExistingSubscription({force:true}),true);
 assert.equal(api.getDiagnostic(),null);
 assert.equal((await api.status()).enabled,true);
 const before=saved;user={id:'student-b'};
 assert.equal(await api.syncExistingSubscription({force:true}),false);
 assert.equal(saved,before);
 assert.equal((await api.status()).enabled,false);
 user={id:'teacher-a'};
 assert.equal(await api.disable(),true);assert.equal(unsub,1);assert.equal(removed,1);
 assert.equal((await api.status()).enabled,false);
 assert.equal(await api.syncExistingSubscription({force:true}),false);
 // A new page must restore independently persisted consent, not merely rely
 // on the old last-successful-registration timestamp.
 assert.equal(await api.enable({quiet:true}),true);
 entries.delete('mathside_push_last_sync_v1');subscription=null;
 vm.runInNewContext(src('js/push-notifications.js'),ctx);
 assert.equal(await window.MathsidePush.syncExistingSubscription({force:true}),true);
 assert.equal((await window.MathsidePush.status()).enabled,true);
 console.log('PASS push: failed DB save not shown enabled; success confirmed; account switch not auto-registered; disable cleans up');
}
async function testPushOffer(){
 let user={id:'a'},shown=0,permissionRequests=0;
 const entries=new Map(),nodes=new Map(),handlers={};
 const dlg={open:false,dataset:{},querySelector:sel=>({addEventListener:(event,fn)=>handlers[sel]=fn}),addEventListener:()=>{},showModal(){this.open=true;shown++},close(){this.open=false}};
 const document={getElementById:id=>nodes.get(id)||null,querySelector:()=>dlg.open?dlg:null,createElement:()=>dlg,body:{appendChild:d=>nodes.set(d.id,d)}};
 const Notification={permission:'default',requestPermission:async()=>{permissionRequests++;return 'denied'}};
 const navigator={userAgent:'Mock',platform:'Mock',serviceWorker:{addEventListener:()=>{}}};
 const db={auth:{getSession:async()=>({data:{session:{user}}}),onAuthStateChange:()=>{}}};
 const state={get user(){return user},profile:{role:'student'}};
 const window={navigator,Notification,PushManager:function(){},isSecureContext:true,matchMedia:()=>({matches:true}),addEventListener:()=>{}};
 const ctx={window,navigator,document,Notification,db,state,MutationObserver:class{},localStorage:{getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)},console,Date,Promise,Uint8Array,setTimeout,clearTimeout,atob,Error};
 vm.runInNewContext(src('js/push-notifications.js'),ctx);
 await window.MathsidePush.checkConsent();assert.equal(shown,1);
 await handlers['#mathsidePushLaterBtn']();await window.MathsidePush.checkConsent();assert.equal(shown,1);
 vm.runInNewContext(src('js/push-notifications.js'),ctx);await window.MathsidePush.checkConsent();assert.equal(shown,1);
 user={id:'b'};await window.MathsidePush.checkConsent();assert.equal(shown,2);assert.equal(permissionRequests,0);
 console.log('PASS push consent: decline persists after reload; account change offers once; browser permission never requested automatically');
}
async function testNotificationRace(){
 const state={user:{id:'a'},profile:{role:'teacher'},assignments:[]};
 let pendingA,initialA=new Promise(resolve=>pendingA=resolve);
 const rows={a:initialA,b:Promise.resolve({data:[{id:'b-note',title:'B only',body:'B data',type:'system',created_at:new Date().toISOString()}]})};
 const nodes=new Map();
 for(const id of ['v10NotificationList','v10MarkAllRead','v10ClearNotifications','teacherNotificationBadge','studentNotificationBadge','studentFeedbackNavBadge']){
  nodes.set(id,{innerHTML:'',textContent:'',hidden:false,addEventListener:()=>{}});
 }
 const document={getElementById:id=>nodes.get(id)||null};
 const window={addEventListener:()=>{}};
 const db={rpc:async()=>({}),from:()=>{let owner;const q={select:()=>q,eq:(_,id)=>{owner=id;return q},gte:()=>q,order:()=>q,limit:()=>rows[owner]};return q}};
 const ctx={state,db,document,window,MutationObserver:class{},setTimeout:()=>{},setInterval:()=>{},clearTimeout:()=>{},Date,Intl,Set,console,esc:s=>String(s||'')};
 // Execute the actual classroom feature IIFE; the subsequent independent
 // viewport/layout IIFEs are irrelevant to this isolated state-race test.
 vm.runInNewContext(src('js/v10-features.js').split('/* Mathside V10.8:')[0],ctx);
 const api=window.MathsideV10;
 const a=api.refreshNotifications({force:true});await Promise.resolve();await Promise.resolve();
 state.user={id:'b'};await api.refreshNotifications({force:true});
 pendingA({data:[{id:'a-note',title:'A private',body:'A data',type:'system',created_at:new Date().toISOString()}]});await a;
 assert(nodes.get('v10NotificationList').innerHTML.includes('B only'));assert(!nodes.get('v10NotificationList').innerHTML.includes('A private'));
 api.resetNotifications();assert(!nodes.get('v10NotificationList').innerHTML.includes('B only'));
 console.log('PASS bell: stale response cannot overwrite new account; reset clears old notifications');
}
(async()=>{await testWorker();await testRecoveryArt();await testStorage();await testPush();await testPushOffer();await testNotificationRace()})().catch(e=>{console.error(e);process.exitCode=1});


require("./lrn-v95.cjs");
