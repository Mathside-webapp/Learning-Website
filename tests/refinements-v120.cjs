const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8'),source=read('js/student-popups.js'),html=read('index.html'),css=read('css/refinements-v120.css');
let shown,stack=[];
const document={createElement(){const events={};const d={className:'',innerHTML:'',events,classList:{add(){}},setAttribute(){},addEventListener:(ev,fn)=>events[ev]=fn,showModal(){shown=d;stack.push(d)},close(){d.closed=true},remove(){d.removed=true}};return d},body:{append(){}}};
const ctx={document,Promise,matchMedia:()=>({matches:true}),esc:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;'),navigator:{onLine:true}};
vm.runInNewContext(source.slice(source.indexOf('  const paths ='),source.indexOf('  // Files are kept'))+'\nthis.test={message,success,confirmSubmit,missing};',ctx);
(async()=>{
 for(const [tone,title,copy,compact] of [['success','Notifications enabled','App alerts enabled on this device.',true],['danger','Unable to connect','Please try again after checking your internet connection.',true],['orange','Please check','A reminder about this activity.',false]]){
  const promise=ctx.test.message(copy,tone,title);const d=shown;
  assert.equal(d.className.includes('sp-alert'),compact);
  assert(d.innerHTML.indexOf('sp-visual-head')<d.innerHTML.indexOf('sp-copy'));
  assert(d.innerHTML.includes('aria-label="Close"')&&d.innerHTML.includes('data-sp="done"'));
  assert((d.innerHTML.match(/class="sp-close"/g)||[]).length===1);
  d.events.click({target:{closest:()=>({dataset:{sp:'done'}})}});assert.equal(await promise,'done');assert(d.closed&&d.removed);
 }
 const confirm=ctx.test.confirmSubmit();assert(shown.innerHTML.includes('data-sp="submit"')&&shown.innerHTML.includes('data-sp="cancel"'));shown.events.click({target:{closest:()=>({dataset:{sp:'submit'}})}});assert.equal(await confirm,true);
 assert(css.includes('grid-template-columns:42px minmax(0,1fr) 44px!important')&&css.includes('grid-template-columns:34px minmax(0,1fr) 44px!important'));
 assert(css.includes('grid-template-columns:44px minmax(0,1fr) 44px')&&css.includes('content:none!important;display:none!important'));
 const asset='assets/teacher-art-v120/classes-classroom.webp';
 assert(fs.statSync(asset).size<250000);assert(html.includes(asset));assert(html.includes('width="1440" height="649"'));
 for(const file of ['index.html','service-worker.js'])for(const x of ['css/refinements-v120.css?v=120','js/student-popups.js?v=120',asset])assert(read(file).includes(x));
 console.log('PASS V120 classroom asset, reserved responsive grid tracks, compact success/error and full warning layout markup, dismiss/confirm semantics.');
})().catch(e=>{console.error(e);process.exitCode=1});
