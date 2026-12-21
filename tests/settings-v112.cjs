const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8'),src=read('js/privacy-v88.js');
const prefix=src.slice(0,src.indexOf('// Public policy content lives in the app shell'))+';globalThis.preview={showCenter,showPermissions,showDevicePermissions,showSettingsCookies,showLegal,studentNoticeContent};})();';
const elements=new Map();
function element(id){if(elements.has(id))return elements.get(id);const e={attrs:{},classList:{toggle(){},remove(){},add(){}},open:false,hidden:false,innerHTML:'',textContent:'',setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},querySelectorAll(){return []},querySelector(){return null},addEventListener(){},replaceChildren(){this.innerHTML=''},showModal(){this.open=true},close(){this.open=false}};elements.set(id,e);return e}
let enabled=false, enableCalls=0, disableCalls=0, syncCalls=0;
const api={status:async()=>({supported:true,permission:'granted',enabled}),syncExistingSubscription:async()=>{syncCalls++},enable:async()=>{enableCalls++;enabled=true;return true},disable:async()=>{disableCalls++;enabled=false;return true}};
const doc={getElementById:element,createElement:()=>element('dialog'),body:{append(){}},addEventListener(){}};
const ctx={document:doc,state:{user:{id:'dummy'},profile:{role:'student'}},window:{MathsidePush:api},setTimeout};vm.createContext(ctx);vm.runInContext(prefix,ctx);
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
(async()=>{
 await ctx.preview.showCenter();assert(element('msPrivacyBody').innerHTML.includes('Access or correct information'));assert(!element('msPrivacyBody').innerHTML.includes('Student privacy and storage'));
 await ctx.preview.showPermissions();await tick();
 assert(element('msPrivacyBody').innerHTML.includes('role="switch"'));assert(!element('msPrivacyBody').innerHTML.includes('Send test alert'));assert(!element('msPrivacyBody').innerHTML.includes('Camera'));
 assert.equal(element('msPrivacyPush').attrs['aria-checked'],'false');await element('msPrivacyPush').onclick();assert.equal(enableCalls,1);assert.equal(element('msPrivacyPush').attrs['aria-checked'],'true');
 await element('msPrivacyPush').onclick();assert.equal(disableCalls,1);assert.equal(element('msPrivacyPush').attrs['aria-checked'],'false');assert.equal(syncCalls,1);
 ctx.preview.showDevicePermissions();assert(element('msPrivacyBody').innerHTML.includes('Camera'));assert(element('msPrivacyBody').innerHTML.includes('Photos &amp; files'));
 ctx.preview.showSettingsCookies();assert(element('msPrivacyBody').innerHTML.includes('Always active'));
 ctx.preview.showLegal();assert(element('msPrivacyBody').innerHTML.includes('Terms & conditions'));
 assert(ctx.preview.studentNoticeContent().includes('Who can see your work'));
 const html=read('index.html'),page=read('privacy.html'),sw=read('service-worker.js');for(const item of ['Updated 21 December 2026','teacher-managed mathematics learning and assessment','Archiving an activity permanently removes submitted responses']){assert(html.includes(item));assert(page.includes(item))}
 assert(html.includes('id="msPolicyNav"'));assert(html.includes('css/privacy-v88.css?v=112'));assert(sw.includes('css/privacy-v88.css?v=112'));assert(!src.includes('sendTest'));
 console.log('PASS V112 settings routes, simulated push switch, policy synchronization, and no test-alert control.');
})().catch(e=>{console.error(e);process.exitCode=1});
