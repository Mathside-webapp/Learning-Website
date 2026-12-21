const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const src=fs.readFileSync('js/action-icons-v101.js','utf8'),css=fs.readFileSync('css/action-icons-v101.css','utf8');
function node(tag,text=''){
 const attrs={},classes=new Set(),styles={};
 const n={tag,nodeType:tag==='#text'?3:1,isConnected:true,hidden:false,parentElement:null,childNodes:[],attrs,classes,
 get children(){return this.childNodes.filter(c=>c.nodeType===1)},
 get textContent(){return this.nodeType===3?text:this.childNodes.map(c=>c.textContent).join('')},
 set textContent(v){this.childNodes=[];this.append(node('#text',v))},
 append(...children){for(const c of children){if(c.parentElement)c.parentElement.childNodes=c.parentElement.childNodes.filter(x=>x!==c);this.childNodes.push(c);c.parentElement=this}},
 replaceWith(...children){const p=this.parentElement,i=p.childNodes.indexOf(this);p.childNodes.splice(i,1,...children);children.forEach(c=>c.parentElement=p);this.parentElement=null},
 matches:s=>s==='button'&&tag==='button',closest:s=>s==='button'&&tag==='button'?n:null,
 getAttribute:k=>attrs[k]??null,hasAttribute:k=>k in attrs,setAttribute:(k,v)=>attrs[k]=v,removeAttribute:k=>delete attrs[k],
 classList:{add:(...x)=>x.forEach(c=>classes.add(c)),remove:(...x)=>x.forEach(c=>classes.delete(c))},
 querySelector:s=>s==='[data-ms-icon-content]'?n.children.find(c=>c.hasAttribute('data-ms-icon-content')):null,
 querySelectorAll:s=>s==='button'&&tag==='body'?n.children:[],
 style:{setProperty:(k,v,p)=>styles[k]=[v,p],getPropertyValue:k=>styles[k]?.[0]||'',getPropertyPriority:k=>styles[k]?.[1]||'',removeProperty:k=>delete styles[k]}
 };
 if(text&&tag!=='#text')n.append(node('#text',text));return n;
}
let b=node('button','Add question'),keep=node('button','Create class'),body=node('body'),frames=[],observer;
const original=b.childNodes[0];b.style.setProperty('font-size','12px','important');body.append(b,keep);
const document={body,readyState:'complete',createElement:tag=>node(tag)};
vm.runInNewContext(src,{document,requestAnimationFrame:f=>{frames.push(f);return frames.length},MutationObserver:class{constructor(f){observer=f}observe(){}}});
const scan=()=>{observer([{type:'attributes',target:b}]);while(frames.length)frames.shift()()};
assert(b.classes.has('ms-ai-plus'));assert(!keep.classes.has('ms-action-icon'));
assert.equal(b.style.getPropertyValue('font-size'),'0');assert.equal(b.style.getPropertyPriority('font-size'),'important');
assert.equal(b.style.getPropertyValue('width'),'44px');assert.equal(b.getAttribute('aria-label'),'Add question');
assert.equal(b.querySelector('[data-ms-icon-content]').childNodes[0],original);
assert.equal(b.textContent,'Add question');assert(css.includes('button.ms-action-icon > [data-ms-icon-content]{display:none!important}'));
const saved=[...b.childNodes];b.setAttribute('aria-busy','true');b.textContent='Working…';scan();
assert(!b.classes.has('ms-action-icon'));assert.equal(b.style.getPropertyValue('font-size'),'12px');
b.childNodes=[];b.append(...saved);b.removeAttribute('aria-busy');scan();
assert(b.classes.has('ms-ai-plus'));assert.equal(b.textContent,'Add question');
b.hidden=true;scan();assert(!b.classes.has('ms-action-icon'));assert.equal(b.style.getPropertyValue('font-size'),'12px');
for(const file of ['index.html','service-worker.js'])assert(fs.readFileSync(file,'utf8').includes('action-icons-v101.js?v=117'));
console.log('PASS V115 preserved text nodes and accessible names, important style isolation, primary text, busy restore and hidden controls');
