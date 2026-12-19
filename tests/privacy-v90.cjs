const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('js/privacy-v88.js','utf8');
const start=source.indexOf('// Public policy content lives in the app shell'),end=source.indexOf('const auth=by(',start);
assert(start>=0&&end>start);
const moduleCode=source.slice(start,end);
const storage=new Map();
function create(){
 const elements=new Map(),events={};
 function el(id){if(elements.has(id))return elements.get(id);const o={id,hidden:false,open:false,isConnected:true,handlers:{},children:[],textContent:'',scrollTop:12,focus(){this.focused=true},closest(){return null},replaceChildren(){this.children=[]},append(c){this.children.push(c)},addEventListener(n,f){this.handlers[n]=f},showModal(){this.open=true},close(){this.open=false;this.handlers.close?.()},cloneNode(){return {textContent:this.textContent,removeAttribute(){},querySelector(){return {textContent:'Policy',remove(){}}}}},querySelector(){return null}};elements.set(id,o);return o}
 const sections=['privacy','terms','storage','contact','deletion'];el('msPolicyContent').content={querySelector(selector){if(selector==='[data-policy-publication]')return el('stamp');const section=selector.match(/article\[id="([^"]+)"\]/)?.[1];return sections.includes(section)?el(section):null}};
 const doc={activeElement:el('trigger'),addEventListener(n,f){events[n]=f}};
 const ctx={by:el,document:doc,location:{href:'https://mathside-webapp.pages.dev/',origin:'https://mathside-webapp.pages.dev'},URL,Date,Set,JSON,noticeKey:'mathside_cookie_preferences',localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}};
 vm.runInNewContext(moduleCode,ctx);
 return {el,events}
}
let {el,events}=create();assert.equal(el('msCookieNote').hidden,false);
for(const name of ['privacy','terms','storage','contact','deletion']){
 let prevented=false,stopped=false;
 const a={getAttribute(){return './privacy.html#'+name},isConnected:true,focus(){this.focused=true},closest(){return null}};
 events.click({target:{closest:s=>s==='a[href]'?a:null},preventDefault(){prevented=true},stopPropagation(){stopped=true}});
 assert(prevented&&stopped);assert.equal(el('msPolicyDialog').open,true);assert.equal(el('msPolicyBody').children.length,2);
 el('msPolicyDone').onclick();assert.equal(el('msPolicyDialog').open,false);assert(a.focused);
}
el('msCookieSettings').onclick();assert(el('msPolicyDialog').open);assert(el('msPolicyBody').innerHTML.includes('Always active'));el('msSaveCookieChoice').onclick();assert(el('msCookieNote').hidden);assert(!el('msPolicyDialog').open);
const choice=JSON.parse(storage.get('mathside_cookie_preferences'));assert(choice.essential&&!choice.optional);assert.equal(choice.version,1);
({el,events}=create());assert(el('msCookieNote').hidden); // preference restored on reload
storage.clear();({el,events}=create());el('msCookieGotIt').onclick();assert(el('msCookieNote').hidden);assert(storage.has('mathside_cookie_preferences'));
storage.clear();storage.set('mathside_cookie_preferences_v90',JSON.stringify({version:90,essential:true,optional:false}));({el,events}=create());assert(el('msCookieNote').hidden);assert(storage.has('mathside_cookie_preferences'));
storage.clear();storage.set('mathside_storage_notice_v88','1');({el,events}=create());assert(el('msCookieNote').hidden);assert(storage.has('mathside_cookie_preferences'));
console.log('PASS modal routing, closing, cookie preferences, persistence and direct accept using simulated DOM');
