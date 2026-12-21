const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const nodes=new Map(),handlers=new Map();
function node(){return {textContent:'',value:'',hidden:false,isConnected:true,focus(){},select(){this.selected=true},addEventListener(e,fn){handlers.set(this.id+':'+e,fn)}}}
const dlg={...node(),id:'dialog',dataset:{},open:false,querySelector(s){if(!nodes.has(s)){const n=node();n.id=s;nodes.set(s,n)}return nodes.get(s)},setAttribute(){},showModal(){this.open=true},close(){this.open=false}};
const document={activeElement:node(),createElement:()=>dlg,body:{append(){}}};
const window={};vm.runInNewContext(read('js/site-dialogs-v105.js'),{window,document,navigator:{clipboard:{writeText:async()=>{throw Error('denied')}}},Promise,Boolean,String});
(async()=>{
 const api=window.MathsideDialog;
 let n=api.notice({title:'Success',message:'Done'});
 assert.equal(nodes.get('.ms105-actions').hidden,true);assert.equal(nodes.get('.ms105-accept').hidden,true);
 handlers.get('.ms105-x:click')();await n;assert.equal(dlg.open,false);
 let a=api.ask({title:'Download?',message:'Private credentials',acceptLabel:'Download Excel',tone:'danger'});
 assert.equal(dlg.open,true);assert.equal(nodes.get('.ms105-actions').hidden,false);assert.equal(nodes.get('.ms105-accept').hidden,false);assert.equal(nodes.get('#ms105Text').textContent,'Private credentials');
 assert.equal(await api.ask({title:'Duplicate'}),false);
 handlers.get('.ms105-cancel:click')();assert.equal(await a,false);
 a=api.ask({title:'Discard?'});handlers.get('.ms105-accept:click')();assert.equal(await a,true);
 a=api.ask({title:'Escape'});handlers.get('ms105Dialog:cancel')({preventDefault(){}});assert.equal(await a,false);
 a=api.copyLink('Copy it','https://mathside-webapp.pages.dev/');await handlers.get('.ms105-accept:click')();assert.equal(nodes.get('#ms105Value').selected,true);handlers.get('.ms105-x:click')();assert.equal(await a,false);assert.equal(nodes.get('#ms105Value').value,'');
 for(const p of ['js/app.js','js/pwa.js','js/teacher-submissions-v39.js','js/competency-tracker.js'])assert(!/\b(?:window\.(?:alert|confirm|prompt)|(?<![\w.])alert)\s*\(/.test(read(p)),p);
 console.log('PASS: confirmation/cancel/Escape, duplicate action blocked, copy fallback, no remaining website-controlled browser dialogs.');
})().catch(e=>{console.error(e);process.exitCode=1});
