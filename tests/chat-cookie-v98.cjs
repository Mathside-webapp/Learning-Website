const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
assert(html.includes('body:has(#msCookieNote:not([hidden])) #msExiLauncher'));
assert(!html.includes('z-index:2147483000!important'));
const nodes=new Map(),frame=[];
function node(id){
 const n={id,hidden:false,open:false,children:[],handlers:{},style:{},value:'',scrollHeight:0,
 classList:{contains:()=>false,remove(){}},append(x){x.parentNode=this;this.children.push(x)},replaceChildren(){this.children=[]},addEventListener(k,f){this.handlers[k]=f},reset(){},setAttribute(){},focus(){},getClientRects(){return this.hidden?[]:[{}]},showModal(){this.open=true},close(){this.open=false;this.handlers.close?.()}};
 nodes.set(id,n);return n;
}
const body=node('body');for(const id of ['msExiLauncher','msExiChat','msExiMessages','msExiOptions','msExiScroll','publicSite','studentApp','teacherApp','authDialog','appLoading','msExiInput','msExiCompose','msRecovery','msRecoveryCancel','msExiClose','msExiReset','msCookieNote','msPolicyDialog'])node(id);
nodes.get('studentApp').hidden=nodes.get('teacherApp').hidden=true;
const document={body,getElementById:id=>nodes.get(id),createElement:()=>node('temp'+nodes.size),addEventListener(){},querySelector(){return nodes.get('msPolicyDialog').open?nodes.get('msPolicyDialog'):null}};
const code=html.match(/<script id="msExiLauncherScript">([\s\S]*?)<\/script>/)[1];
let observer, selectedMode=null;
vm.runInNewContext(code,{setAuthMode:(mode,role)=>{selectedMode={mode,role}},openDialog:id=>nodes.get(id).showModal(),document,window:{addEventListener(){}},getComputedStyle:()=>({display:'block'}),requestAnimationFrame:f=>frame.push(f),MutationObserver:class{constructor(f){observer=f}observe(){}}});
function flush(){observer();while(frame.length)frame.shift()()}
const launcher=nodes.get('msExiLauncher'),chat=nodes.get('msExiChat'),cookie=nodes.get('msCookieNote'),policy=nodes.get('msPolicyDialog');
assert(launcher.hidden);launcher.handlers.click();assert(!chat.open);
cookie.hidden=true;flush();assert(!launcher.hidden);launcher.handlers.click();assert(chat.open);
policy.open=true;flush();assert(!chat.open);assert(launcher.hidden);
policy.open=false;flush();assert(!launcher.hidden);
cookie.hidden=false;flush();assert(launcher.hidden);assert(!chat.open);
console.log('PASS: cookie banner and policy dialogs take priority; chat restored after dismissal, modal cannot block consent.');

function ask(value, expected){
  nodes.get('msExiInput').value=value;
  nodes.get('msExiCompose').handlers.submit({preventDefault(){}});
  assert.match(nodes.get('msExiMessages').children.at(-1).textContent,expected);
}
ask('Saan ko makikita ang grades ko?',/Buksan ang Grades/);
ask('Paano magpasa ng activity?',/ilakip/);
ask('Where are my activities?',/Open Tasks/);
ask('What is a fraction?',/equal parts/);
ask('Magkano ang 25% ng 80?',/= 20$/);
ask('1/2 + 1/4',/= 3\/4$/);
ask('square root of 144',/= 12$/);
ask('1/0 + 1/3',/undefined/);
ask('What is 36 ÷ 4?',/= 9$/);
ask('Something else',/I can help/);
ask('forgot my password',/teacher/);
console.log('PASS: local English and Filipino help, arithmetic, fractions and recovery guidance');

// Account recovery does not send or return personal identifiers in chat.
cookie.hidden=true;flush();launcher.handlers.click();
ask('find my account',/Sign in with LRN/);
const action=nodes.get('msExiMessages').children.at(-1);action.handlers.click();
assert.equal(selectedMode.mode,'lrn');assert.equal(selectedMode.role,'student');assert(!chat.open);assert(nodes.get('authDialog').open);
assert(!code.includes('/functions/v1/mathside-help'));
console.log('PASS: Find account opens secure LRN login and leaves bilingual chat local.');
