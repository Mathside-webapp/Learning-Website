const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const src=read('js/v15-performance-tasks.js'),privacy=read('js/privacy-v88.js'),draft=read('js/student-popups.js'),css=read('css/forms-v113.css'),html=read('index.html'),sw=read('service-worker.js');
const a=src.indexOf('  const participationLevels ='),b=src.indexOf("  document.addEventListener('click', async event => {\n    const btn = event.target.closest('[data-save-class-participation]');",a);
assert(a>0&&b>a);
const member=id=>({id,display_name:'Student '+id});
const team={leader_id:'leader',is_leader:true,group:{id:'group'},members:[member('leader'),member('a'),member('b')]};
const select=(id,value)=>({dataset:{participationMember:id},value:String(value)});
const selects=[select('a',5),select('b','')];
const rows=selects.map(x=>{
 const radios=[1,2,3,4,5].map(value=>({value:String(value),checked:false}));
 const status={dataset:{},textContent:''};
 return {dataset:{ratingName:'student '+x.dataset.participationMember},hidden:false,querySelector(q){return q.includes('data-participation-member')?x:status},querySelectorAll(){return radios},radios,status};
});
const count={},progress={},empty={},review={},filter={checked:false},search={value:''};
const box={hidden:false,innerHTML:'',querySelector(q){return q.includes('member-search')?search:q.includes('unrated-only')?filter:q.includes('count')?count:q==='progress'?progress:q.includes('empty')?empty:review}};
const events={};
const ctx={window:{},document:{addEventListener(n,f){events[n]=f}},$:()=>box,$$:(q)=>q==='[data-rating-name]'?rows:selects,esc:s=>String(s),getPerformanceParticipationRatings:async()=>[{member_id:'a',rating:5}],db:{rpc:async(name,payload)=>{ctx.saved={name,payload};return {error:null}}}};
vm.createContext(ctx);vm.runInContext(src.slice(a,b)+'\nglobalThis.test={renderLeaderParticipationRatings,participationPayload,saveLeaderParticipationRatings,refreshParticipationRatings};',ctx);
(async()=>{
 await ctx.test.renderLeaderParticipationRatings({id:'t',collaboration_mode:'group',status:'published'},team);
 assert(box.innerHTML.includes('5</span>')&&box.innerHTML.includes('No deduction')&&box.innerHTML.includes('Unrated only'));
 assert.equal(count.textContent,'1 of 2 rated');
 assert.equal(rows[0].radios[4].checked,true);assert.equal(rows[1].radios.some(x=>x.checked),false);
 assert.throws(()=>ctx.test.participationPayload(team),/Rate every team member/);
 filter.checked=true;ctx.test.refreshParticipationRatings();assert.equal(rows[0].hidden,true);assert.equal(rows[1].hidden,false);
 selects[1].value='3';ctx.test.refreshParticipationRatings();assert.equal(count.textContent,'2 of 2 rated');
 assert.equal(rows[1].status.textContent,'Partial contribution · -2 pts');assert.equal(rows[1].radios[2].checked,true);
 const payload=JSON.parse(JSON.stringify(ctx.test.participationPayload(team)));assert.deepEqual(payload,[{member_id:'a',rating:5},{member_id:'b',rating:3}]);
 await ctx.test.saveLeaderParticipationRatings({id:'task',collaboration_mode:'group'},team);assert.equal(ctx.saved.name,'mathside_save_participation_ratings');assert.deepEqual(JSON.parse(JSON.stringify(ctx.saved.payload.p_ratings)),payload);
 assert(draft.includes('window.MathsideParticipation?.refresh()'));assert(privacy.includes('stroke="currentColor"'));assert(privacy.includes("settingsIcon('chevron')"));
 assert(css.includes('min-height:19px!important')&&css.includes('align-self:flex-start!important'));
 assert(privacy.includes('<input type="checkbox" required><span>I understand'));
 for(const v of ['css/forms-v113.css?v=113','js/privacy-v88.js?v=113','js/v15-performance-tasks.js?v=113','js/student-popups.js?v=119']){assert(html.includes(v));assert(sw.includes(v))}
 console.log('PASS V113 rubric markup, unrated filtering, progress, native radio state, unchanged rating payload, draft sync, outline icons and checkbox alignment rules.');
})().catch(e=>{console.error(e);process.exitCode=1});
