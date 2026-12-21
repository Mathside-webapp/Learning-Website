/* V115: Preserve text, event handlers and native button semantics; icons are presentational. */
(()=>{
 const labels={"create class":"plus","create activity":"plus","new performance task":"plus","new activity":"plus","new assignment":"plus","add question":"plus","add row":"plus","new note":"plus","add competency":"plus","new competency":"plus","new":"plus","view all classes":"arrow","view all":"arrow","view competencies":"arrow","all activities":"arrow","open review desk":"arrow","view work":"arrow","view tasks":"arrow","view submissions":"arrow","review missed tasks":"arrow","open attached rubric":"arrow","view students":"people","view roster":"people","generate team preview":"people","create team":"people","generate student accounts":"userplus","reuse students":"userplus","add lrn":"idcard","register lrn":"idcard","done":"check","apply to selected":"check","apply design":"check","save team leaders":"check","save participation ratings":"check","save individual adjustments":"check","save note":"check","save photo":"check","check answer":"check","save performance task":"check","save changes":"check","save grade":"check","set new password":"key","reset password":"key","reset passwords":"key","download excel":"download","export excel":"download","download image":"download","download accounts":"download","export class record":"download","import excel":"upload","import groups":"upload","import file":"upload","preview":"eye","preview submission":"eye","view response":"eye","view":"eye","show solution":"eye","open":"eye","edit":"edit","back to edit":"edit","edit performance task":"edit","archive":"archive","archive selected":"archive","archive class":"archive","unarchive":"unarchive","unarchive selected":"unarchive","delete":"trash","delete selected":"trash","remove":"trash","delete note":"trash","delete photo":"trash","remove photo":"trash","delete class":"trash","delete competency":"trash","remove equation":"trash","math keyboard":"keyboard","insert equation":"keyboard","suggest 3 incorrect choices":"sparkles","generate incorrect choices":"sparkles","generate similar questions":"sparkles","generate similar question":"sparkles","practice similar":"sparkles","generate practice question":"sparkles","generate another":"sparkles","generate another practice question":"sparkles","generate question":"sparkles","generate practice":"sparkles","generate":"sparkles","reshuffle groups":"shuffle","refresh":"refresh","refresh progress":"refresh","retry file cleanup":"refresh","try again":"refresh","retry":"refresh","sync now":"refresh","repair and retry":"refresh","filter":"filter","clear filters":"clearfilter","clear":"clearfilter","review":"clipboard","review again":"clipboard","class record":"clipboard","previous":"left","back":"left","next":"right","take photo":"camera","edit profile picture":"camera","choose from gallery":"image","add your solution":"attach","calendar":"calendar","copy result to answer":"copy","copy link":"copy","change class design":"palette","send test alert":"bell","close":"close","close manager":"close","cancel":"close","sign out":"logout","roster management":"settings"};
 const primaryText=new Set(['create class','new class','create activity','new activity','new assignment','create assignment','create performance task','new performance task','generate students','generate student accounts','post assignment','post activity','post performance task']);
 const selector='button';
 const originals=new WeakMap();
 // Preserve the original nodes and their listeners. A hidden label stays
 // available to textContent-based actions, even if a panel forces font-size.
 const layout={width:'44px','min-width':'44px','max-width':'44px',height:'44px','min-height':'44px','max-height':'44px',padding:'0',flex:'0 0 44px','align-items':'center','justify-content':'center',gap:'0','box-sizing':'border-box','font-size':'0','line-height':'0','white-space':'nowrap',overflow:'hidden','text-indent':'0'};
 function unwrap(b){
  for(const content of Array.from(b.children||[])){
   if(content.hasAttribute('data-ms-icon-content'))content.replaceWith(...content.childNodes);
  }
 }
 function protectLayout(b,record){
  if(!b.style)return;
  for(const [key,value] of Object.entries(layout)){
   record.styles[key]=[b.style.getPropertyValue(key),b.style.getPropertyPriority(key)];
   b.style.setProperty(key,value,'important');
   record.applied[key]=b.style.getPropertyValue(key);
  }
  if(b.childNodes?.length){
   unwrap(b);
   const content=document.createElement('span');
   content.setAttribute('data-ms-icon-content','');
   content.append(...b.childNodes);
   b.append(content);
  }
 }
 const excluded='.ms32-action-menu,.pm-account-menu,.side-link,.rg-manage-toggle,nav,[role="navigation"],[role="tablist"],[role="tab"],[role="menu"],[role="menuitem"],.ms-records-tabs,.ms-policy-dialog,.ms-privacy-dialog,.ms-cookie-note,#authDialog,#mathKeyboardModal,#mathCalculatorModal,#scientificCalculator,#msScientificCalculator,#msExiChat,#msExiLauncher,.pwa-dialog,#ms105Dialog,#publicSite,#nbNav,#studentApp .nb-nav,.nb-bottom-nav,.nb-top-nav,.nb-tabs,.ms35-tabs,.ms37-tabs,.submission-section-tabs,.submission-review-tabs,.ms-archive-category-tabs,[data-nb-go],[data-nb-filter]';
 const critical='#deleteStudentModal,#deleteClassModal,#deleteAssignmentModal,#archiveAssignmentModal,#archiveClassModal,#clearSubmissionModal,#resubmissionConfirmModal,#missingAnswerModal,#resetPasswordsModal,#ctDeleteDialog,#ms82ConfirmActions';
 function labelOf(button){
  return (button.textContent||'').replace(/\s+/g,' ').trim().replace(/^(?:[+＋✨∑↻]|ƒx|\s)+/u,'').replace(/\s*[→›↗]$/u,'').replace(/\s*\(\d+\)$/,'').replace(/^(Filter)\s+\d+$/i,'$1').trim();
 }
 function restore(b){
  const old=originals.get(b);
  if(!old){unwrap(b);return}
  unwrap(b);
  for(const [key,[value,priority]] of Object.entries(old.styles)){
   if(b.style.getPropertyValue(key)===old.applied[key]&&b.style.getPropertyPriority(key)==='important'){
    if(value)b.style.setProperty(key,value,priority);else b.style.removeProperty(key);
   }
  }
  b.classList.remove('ms-action-icon','ms-ai-'+old.icon);
  if(b.getAttribute('aria-label')===old.addedLabel){if(old.aria===null)b.removeAttribute('aria-label');else b.setAttribute('aria-label',old.aria)}
  if(b.getAttribute('title')===old.addedTitle){if(old.title===null)b.removeAttribute('title');else b.setAttribute('title',old.title)}
  originals.delete(b);
 }
 function update(b){
  if(!b?.matches?.(selector))return;
  const label=labelOf(b),key=label.toLowerCase(),icon=Object.prototype.hasOwnProperty.call(labels,key)?labels[key]:null,old=originals.get(b);
  const blocked=b.hidden||primaryText.has(key)||b.closest(excluded)||b.matches('[role="tab"],[aria-selected],.nb-task-card,.nb-nav-button')||
    (b.closest(critical)&&!['cancel','close'].includes(key))||
    b.getAttribute('aria-busy')==='true';
  if(!icon||blocked){restore(b);return}
  if(old?.icon===icon&&old?.text===label&&(!b.childNodes||!b.childNodes.length||b.querySelector('[data-ms-icon-content]')))return;
  restore(b);
  const aria=b.getAttribute('aria-label'),title=b.getAttribute('title');
  const record={icon,text:label,aria,title,addedLabel:aria||label,addedTitle:title||label,styles:{},applied:{}};
  originals.set(b,record);b.setAttribute('aria-label',record.addedLabel);b.setAttribute('title',record.addedTitle);
  b.classList.add('ms-action-icon','ms-ai-'+icon);protectLayout(b,record);
 }
 const pending=new Set();let frame=0;
 function queue(node){
  if(node?.nodeType===3)node=node.parentElement;
  if(!node?.closest)return;
  const button=node.closest(selector);if(button)pending.add(button);
  node.querySelectorAll?.(selector).forEach(b=>pending.add(b));
 }
 function flush(){frame=0;for(const b of pending)if(b.isConnected)update(b);pending.clear()}
 function schedule(){if(!frame)frame=requestAnimationFrame(flush)}
 function start(){queue(document.body);flush();new MutationObserver(records=>{for(const r of records){if(r.type==='childList'){queue(r.target.closest?.(selector));r.addedNodes.forEach(queue)}else queue(r.target)}schedule()}).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['aria-busy','hidden']});}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
