const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=p=>fs.readFileSync(p,'utf8');
const animations=[],callbacks=[],events={},prefEvents={},els={};
let preference=false;
const fake=(name,children=[])=>({
 name,isConnected:true,hidden:false,dataset:{},classList:{contains:c=>c==='active'||(name==='student-banner'&&c==='nb-banner')},
 getBoundingClientRect:()=>({top:10,bottom:90,width:200,height:80}),
 closest(){return this.hidden?this:null},
 contains:()=>false,
 querySelector(selector){return selector==='img'?children.find(x=>x.name==='art'):children[0]||null},
 querySelectorAll:()=>children.filter(x=>x.name!=='head'&&x.name!=='student-banner'),
 animate(frames,options){const a={name,frames,options,cancelled:false,cancel(){this.cancelled=true;this.oncancel?.();}};animations.push(a);return a;}
});
els.teacherApp=fake('teacherApp');els.studentApp=fake('studentApp');
els['view-dashboard']=fake('dashboard',[fake('head'),...Array.from({length:6},(_,i)=>fake('card'+i))]);
els.nbView=fake('student',[fake('student-banner',[fake('art')]),fake('student-card')]);
els['view-classes']=fake('classes',[fake('classes-header')]);
const media={get matches(){return preference},addEventListener:(n,f)=>prefEvents[n]=f};
const document={readyState:'loading',hidden:false,getElementById:id=>els[id],addEventListener:(name,fn)=>events[name]=fn};
const window={innerHeight:800,CSS:{supports:()=>true},matchMedia:()=>media,addEventListener:(n,f)=>events[n]=f};
vm.runInNewContext(src('js/motion-v110.js'),{document,window,queueMicrotask:f=>callbacks.push(f)});
const motion=window.MathsideMotion;
const flush=()=>{while(callbacks.length)callbacks.shift()()};
motion.page('teacher','classes','dashboard');flush();
assert.equal(animations.length,5,'at most one header plus four cards');
assert.equal(animations[0].frames[0].translate,'-10px 0px');
let count=animations.length;
motion.page('teacher','dashboard','dashboard');flush();assert.equal(animations.length,count,'same page refresh not animated');
motion.page('teacher','dashboard','classes');motion.page('teacher','classes','dashboard');flush();
assert(animations.slice(0,count).every(a=>a.cancelled),'interrupt previous transitions');
assert(!animations.some(a=>a.name==='classes-header'),'rapid navigation skips stale panel');
motion.page('student','overview','grades');flush();assert(animations.some(a=>a.name==='art'),'flat banner gets finite breathing');
preference=true;prefEvents.change();count=animations.length;
motion.page('teacher','dashboard','classes');flush();assert.equal(animations.length,count,'reduced motion disables WAAPI');
preference=false;document.hidden=true;events.visibilitychange();motion.page('teacher','dashboard','classes');flush();assert.equal(animations.length,count,'no background animation');
document.hidden=false;els.teacherApp.hidden=true;motion.page('teacher','dashboard','classes');flush();assert.equal(animations.length,count,'no hidden workspace animation');
let overlay={dataset:{}};motion.loading('Opening submission…',overlay);assert.equal(overlay.dataset.ms110Loading,'read');motion.loading('Saving grade…',overlay);assert.equal(overlay.dataset.ms110Loading,'write');
const index=src('index.html'),worker=src('service-worker.js'),offline=src('offline.html'),css=src('css/motion-v110.css'),app=src('js/app.js');
for(const asset of ['css/motion-v110.css?v=110','js/motion-v110.js?v=110','js/app.js?v=110']){assert(index.includes(asset));assert(worker.includes(asset))}
assert(offline.includes('css/motion-v110.css?v=110'));
assert(css.includes('prefers-reduced-motion:reduce'));assert(css.includes('env(safe-area-inset-bottom'));
assert(app.includes("window.MathsideMotion?.page('student', previousMotionPanel, activeStudentPanel)"));
assert(app.includes('window.MathsideMotion?.loading(title, overlay)'));
console.log('PASS V110: bounded navigation, direction, cancellation, refresh behavior, reduced motion, offscreen/hidden suppression, finite Exi, truthful loading, offline cache wiring.');
