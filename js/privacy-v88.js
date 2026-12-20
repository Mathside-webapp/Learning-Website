(()=>{'use strict';
const by=id=>document.getElementById(id), noticeKey='mathside_cookie_preferences';
let policy=null, policyFetch=null, lastIdentity='', busy=false, currentMode='';
const client=()=>typeof db!=='undefined'?db:null;
const identity=()=>typeof state!=='undefined'?state.user?.id:null;
const role=()=>typeof state!=='undefined'?state.profile?.role:null;
const ready=()=>!!policy?.approved;
const routes='<a target="_blank" rel="noopener" href="./privacy.html#privacy">Privacy policy</a><a target="_blank" rel="noopener" href="./privacy.html#terms">Terms &amp; conditions</a><a target="_blank" rel="noopener" href="./privacy.html#storage">Storage &amp; cookies</a><a target="_blank" rel="noopener" href="./privacy.html#contact">Privacy contact</a>';
const dialog=document.createElement('dialog');dialog.className='ms-privacy-dialog ms-privacy';dialog.setAttribute('aria-labelledby','msPrivacyTitle');
dialog.innerHTML='<div class="ms-privacy-inner"><header class="ms-privacy-head"><div><h2 id="msPrivacyTitle"></h2><p id="msPrivacySubtitle"></p></div><button type="button" id="msPrivacyClose" aria-label="Close privacy center">×</button></header><div id="msPrivacyBody" class="ms-privacy-card"></div><p id="msPrivacyStatus" role="status" class="ms-privacy-status"></p></div>';
document.body.append(dialog);
const body=by('msPrivacyBody'), status=by('msPrivacyStatus');
const setStatus=s=>status.textContent=s;
const open=(title,sub,html,mode)=>{currentMode=mode;by('msPrivacyTitle').textContent=title;by('msPrivacySubtitle').textContent=sub;body.innerHTML=html;setStatus('');if(!dialog.open)dialog.showModal()};
by('msPrivacyClose').onclick=()=>dialog.close();
dialog.addEventListener('close',()=>{currentMode='';body.replaceChildren();setStatus('')});
const row=(title,copy,action,label)=>'<div class="ms-privacy-row"><div><strong>'+title+'</strong><p>'+copy+'</p></div><button type="button" data-privacy-action="'+action+'">'+label+'</button></div>';
async function getPolicy(){
 if(policyFetch)return policyFetch;
 policyFetch=(async()=>{try{
  if(!client())return null;
  const {data,error}=await client().from('mathside_privacy_configuration').select('approved,policy_version,effective_date').eq('id',true).maybeSingle();
  if(!error)policy=data;
 }catch{}return policy})().finally(()=>{policyFetch=null});
 return policyFetch;
}
function signUpMode(signup){
 const box=by('msPrivacySignup');if(!box)return;
 box.hidden=!signup;
 box.querySelectorAll('input').forEach(el=>{el.required=signup&&ready();el.disabled=!ready();if(!signup)el.checked=false});
 by('msPrivacySignupNote').textContent=ready()?'Only add learners and materials you are authorized to manage.':'Read the platform terms and privacy notice. Formal acceptance will be requested after school review.';
}
async function showCenter(){
 if(!identity())return;
 open('Privacy & security','Manage your data and device permissions.',
 row('Privacy policy','Read how your information is used.','policy','Open')+row('Cookie preferences','Manage essential browser storage.','cookies','Manage')+
 row('Device permissions','Notifications, camera and file access.','permissions','Manage')+
 row('Access or correct my information','Request a copy or report a correction.','requests','Request')+
 row('Account deletion','Review consequences and request deletion.','deletion','Request')+
 row('My privacy requests','Review receipts and request status.','history','View')+
 (role()==='teacher'?row('Student privacy and storage','Review data retention and safe handling.','teacher','Open'):'')+
 '<p class="ms-policy-links">'+routes+'</p>','center');
 await getPolicy();
}
async function showPermissions(){
 if(!identity())return;
 open('Notification settings','Manage phone alerts on this device.',
 '<div class="ms-privacy-row"><div><strong>Phone notifications</strong><p id="msPrivacyPushState" role="status">Checking…</p></div><button type="button" id="msPrivacyPush" disabled>Enable</button></div>'+
 '<div class="ms-privacy-actions"><button type="button" id="msPrivacyRepair" hidden>Repair and retry</button><button type="button" id="msPrivacyTest" hidden>Send test alert</button></div>'+
 '<div class="ms-privacy-row"><div><strong>Camera and files</strong><p>Access is requested when you upload a photo or take a picture. Change permissions in your device or browser settings.</p></div></div><p class="ms-privacy-note">In-app notifications remain available even when phone alerts are off.</p><button type="button" data-privacy-action="center">Back</button>','permissions');
 const uid=identity(),button=by('msPrivacyPush'),retry=by('msPrivacyRepair'),message=by('msPrivacyPushState'),test=by('msPrivacyTest'),api=window.MathsidePush;
 const active=()=>currentMode==='permissions'&&uid===identity()&&by('msPrivacyPush')===button;
 let running=false;
 const act=async(fn)=>{if(running||!active())return;running=true;button.disabled=retry.disabled=true;message.textContent='Updating…';try{const ok=await fn();if(active())setStatus(ok?'Notification settings updated.':'Could not complete the change. Check the status below.')}catch{if(active())setStatus('Could not complete the change. Try again when connected.')}finally{running=false;if(active())await render()}};
 const render=async()=>{
  let info,unreachable=false;try{info=await api?.status?.()}catch{unreachable=true}
  if(!active())return;
  const diagnostic=api?.getDiagnostic?.(),supported=info?.supported??(unreachable&&!!api);
  message.textContent=info?.enabled?'Enabled on this device.':info?.permission==='denied'?'Blocked in device/browser settings.':!supported?'Unsupported on this device. Use a compatible browser or iOS home-screen app.':diagnostic?.explanation||(info?.consent==='allowed'?'Permission granted; syncing device registration.':unreachable?'Unable to check phone alerts. Try repairing while connected.':'Not enabled on this device.');
  button.textContent=info?.enabled?'Turn off':'Enable';button.disabled=running||!supported||info?.permission==='denied'||unreachable;
  retry.hidden=!supported||info?.enabled||info?.permission==='denied'||(!diagnostic&&!unreachable);retry.disabled=running;
  button.onclick=()=>act(()=>info?.enabled?api.disable():api.enable({quiet:true}));
  retry.onclick=()=>act(()=>api.enable({quiet:true,repair:true}));
  if(test){test.hidden=!info?.enabled;test.disabled=running;test.onclick=async()=>{if(running||!active())return;test.disabled=true;try{await api.sendTest();if(active())setStatus('Test accepted by your phone’s push provider. Check the notification shade.')}catch(e){if(active())setStatus(e.message||'Test failed.')}finally{if(active())test.disabled=false}};}
 };
 (async()=>{try{await api?.syncExistingSubscription?.()}catch{}await render()})();
}
const options=[['access','Access or copy'],['correction','Correction'],['restriction','Objection or restriction'],['erasure','Erasure or blocking'],['withdrawal','Withdraw optional consent'],['account_deletion','Account deletion']];
async function requests(deletion=false){
 open(deletion?'Request account deletion':'Data request','Your school must verify your request before taking action.',
 '<p class="ms-privacy-note">'+(deletion?'Deleting your account may remove access to activities and feedback. Some school records may need to be kept. You will be informed before a verified deletion is completed.':'Choose the type of request. Do not include sensitive information. Your privacy representative will follow up through approved channels.')+'</p><form id="msPrivacyRequestForm"><label>Request type<select id="msPrivacyKind">'+options.map(([v,l])=>'<option value="'+v+'"'+(deletion&&v==='account_deletion'?' selected':'')+'>'+l+'</option>').join('')+'</select></label><p><label class="ms-policy-agreement"><input type="checkbox" required> I understand that my identity must be verified before action is taken.</label></p><div class="ms-privacy-actions"><button type="button" data-privacy-action="center">Back</button><button type="submit" class="ms-primary" id="msPrivacySend" disabled>Send request</button></div></form>','request');
 await getPolicy();if(currentMode!=='request')return;
 const send=by('msPrivacySend');send.disabled=!ready();
 if(!ready()){setStatus('Online request processing is not activated yet. Use the email link or contact your school privacy representative. Do not include sensitive student information in your initial message.');const a=document.createElement('a');a.href='mailto:learningmathside@gmail.com?subject=Mathside%20privacy%20request';a.textContent='Email Mathside privacy support';body.append(a);}
 by('msPrivacyRequestForm').onsubmit=async e=>{e.preventDefault();if(busy||!ready()||!identity())return;
 const uid=identity(),kind=by('msPrivacyKind').value;busy=true;send.disabled=true;setStatus('Sending…');
 try{const {data,error}=await client().from('mathside_privacy_requests').insert({request_type:kind}).select('id,status,created_at').single();if(error)throw error;
 if(uid===identity()&&currentMode==='request'){setStatus('Received. Reference: '+data.id+' · '+data.status);send.disabled=true;by('msPrivacyKind').disabled=true;}}
 catch{if(currentMode==='request'){setStatus('Request was not saved. An open request of this type may already exist; check My privacy requests or contact your school.');send.disabled=false}}finally{busy=false}};
}
async function history(){
 open('My privacy requests','Requests submitted through this account.','<p>Loading…</p><button type="button" data-privacy-action="center">Back</button>','history');
 const uid=identity();try{
 await getPolicy();if(uid!==identity()||currentMode!=='history')return;if(!ready()){body.innerHTML='<p>Online request history is not active yet. Contact <a href="mailto:learningmathside@gmail.com">Mathside privacy support</a> for requests made by email.</p><button type="button" data-privacy-action="center">Back</button>';return;}
 if(!client()||!uid)throw Error();
 const {data,error}=await client().from('mathside_privacy_requests').select('id,request_type,status,created_at').eq('user_id',uid).order('created_at',{ascending:false}).limit(50);
 if(error)throw error;if(uid!==identity()||currentMode!=='history')return;
 body.replaceChildren();
 if(!data.length){const p=document.createElement('p');p.textContent='No requests yet.';body.append(p)}
 for(const r of data){const el=document.createElement('div');el.className='ms-privacy-row';const div=document.createElement('div');const strong=document.createElement('strong');strong.textContent=options.find(x=>x[0]===r.request_type)?.[1]||'Request';const p=document.createElement('p');p.textContent=r.id+' · '+new Date(r.created_at).toLocaleDateString()+' · '+r.status;div.append(strong,p);el.append(div);body.append(el)}
 const back=document.createElement('button');back.type='button';back.dataset.privacyAction='center';back.textContent='Back';body.append(back);
 }catch{if(currentMode==='history')setStatus('Could not load requests. No request status has been assumed.')}}
function teacher(){
 if(role()!=='teacher')return;
 open('Student privacy and storage','Manage records responsibly in your assigned classes.',
 '<div class="ms-privacy-note">Review assessed solution photos before archiving. Existing cleanup permanently removes student solution photos when it succeeds. Answers, scores, feedback and teacher attachments remain. Confirm preservation obligations before archiving or deleting evidence.</div>'+
 row('Student solution photos','Review and delete eligible photos.','photos','Review')+row('Archived activities','View retained assessment records.','archive','Open')+row('Profile photo','Manage your own profile image.','profile','Manage')+row('Privacy requests','Review your requests; refer student requests through the approved school procedure.','history','View')+'<a target="_blank" rel="noopener" href="./privacy.html#retention">Retention guidance</a><button type="button" data-privacy-action="center">Back</button>','teacher')
}
async function checkNotice(){
 const uid=identity(),r=role();if(!uid||!r||uid===lastIdentity)return;
 lastIdentity=uid;await getPolicy();if(identity()!==uid)return;
 if(!ready()){if(document.querySelector('dialog[open]')){lastIdentity='';setTimeout(checkNotice,1600);return}const student=r==='student';let seen=false;const key='mathside_notice_v88_'+uid;try{seen=localStorage.getItem(key)==='1'}catch{}if(seen)return;open(student?'Your information at school':'Privacy & terms',student?'Mathside helps you do school activities and see feedback.':'Read the platform privacy notice and terms.','<p>'+(student?'Mathside uses your school account, class, answers and scores so your authorized teachers can review your work. Ask your teacher or parent if you need help.':'Read how Mathside uses information and how to contact privacy support. School-specific approval and formal acceptance remain separate.')+'</p><p class="ms-policy-links">'+routes+'</p><button type="button" class="ms-primary" id="msPrivacyRead">Got it</button>','notice-info');by('msPrivacyRead').onclick=()=>{if(identity()===uid){try{localStorage.setItem(key,'1')}catch{}dialog.close()}};return;}
 try{
 const {data,error}=await client().from('mathside_privacy_acknowledgments').select('id').eq('user_id',uid).eq('policy_version',policy.policy_version).eq('notice_kind',r==='teacher'?'teacher_agreement':'student_notice').maybeSingle();
 if(error){lastIdentity='';return}if(data||identity()!==uid)return;
 if(document.querySelector('dialog[open]')){lastIdentity='';setTimeout(checkNotice,1600);return}
 const student=r==='student';
 open(student?'Your information at school':'Terms and privacy notice',student?'Mathside helps you do school activities and see feedback.':'Review the current policies for your teaching account.',
 student?'<div class="ms-privacy-row"><div><strong>What we use</strong><p>Your school account, class, answers and scores.</p></div></div><div class="ms-privacy-row"><div><strong>Who can see it</strong><p>Your authorized teacher and staff who need it. Your work and scores are not public.</p></div></div><p>Ask your teacher or parent if you need help. This acknowledgment is not guardian consent.</p><p class="ms-policy-links">'+routes+'</p><button class="ms-primary" type="button" id="msPrivacyAcknowledge">I understand</button>':'<p><label class="ms-policy-agreement"><input type="checkbox" id="msTermsAck"> I have read and agree to the Terms &amp; Conditions.</label></p><p><label class="ms-policy-agreement"><input type="checkbox" id="msNoticeAck"> I have read the Privacy Notice and understand how my information is used.</label></p><p class="ms-policy-links">'+routes+'</p><button class="ms-primary" type="button" id="msPrivacyAcknowledge">Save acknowledgment</button>','notice');
 by('msPrivacyAcknowledge').onclick=async()=>{const b=by('msPrivacyAcknowledge');if(!student&&(!by('msTermsAck').checked||!by('msNoticeAck').checked)){setStatus('Please review both statements.');return}b.disabled=true;try{
 const {error}=await client().from('mathside_privacy_acknowledgments').insert({policy_version:policy.policy_version,notice_kind:student?'student_notice':'teacher_agreement'});if(error&&error.code!=='23505')throw error;if(uid===identity()&&currentMode==='notice')dialog.close();
 }catch{if(currentMode==='notice'){setStatus('Not recorded. Please try again.');b.disabled=false;lastIdentity=''}}};
 }catch{lastIdentity=''}
}
dialog.addEventListener('click',e=>{const b=e.target.closest('[data-privacy-action]');if(!b)return;switch(b.dataset.privacyAction){
 case 'policy':showPolicy('privacy',b);break;case 'cookies':showCookieSettings(b);break;case 'center':showCenter();break;case 'permissions':showPermissions();break;case 'requests':requests();break;case 'deletion':requests(true);break;case 'history':history();break;case 'teacher':teacher();break;
 case 'photos':dialog.close();if(role()==='teacher'){showTeacherView('submissions');by('view-submissions')?.querySelector('.ms82-launch')?.click()}break;
 case 'archive':dialog.close();if(role()==='teacher')showTeacherView('archive');break;
 case 'profile':dialog.close();by('teacherPhoto')?.click();break;
 }});
document.addEventListener('click',e=>{
 const control=e.target.closest('[data-open-privacy],[data-open-push-settings]');
 if(control){
  const menu=control.closest('#pmAccountMenu');
  if(menu){menu.hidden=true;by('pmAccountToggle')?.setAttribute('aria-expanded','false');by('pmAccountToggle')?.focus()}
  if(control.hasAttribute('data-open-push-settings'))showPermissions();else showCenter();
 }
});
// Public policy content lives in the app shell: no fetch, new tab or navigation required.
const storage=by('msCookieNote'),policyDialog=by('msPolicyDialog'),policyBody=by('msPolicyBody'),policyScroll=by('msPolicyScroll'),policyTemplate=by('msPolicyContent');
const policySections=new Set(['privacy','terms','storage','contact','deletion','retention']);
let policyTrigger=null,policyMode='',memoryChoice=null;
function readCookiePreference(){
 try{
  const valid=value=>value?.essential===true&&value.optional===false;
  const read=key=>{try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}};
  const stored=read(noticeKey);if(valid(stored))return stored;
  const legacy=read('mathside_cookie_preferences_v90');
  if(valid(legacy)||localStorage.getItem('mathside_storage_notice_v88')==='1'){
   const value={version:1,essential:true,optional:false,updatedAt:legacy?.updatedAt||new Date().toISOString()};
   memoryChoice=value;try{localStorage.setItem(noticeKey,JSON.stringify(value))}catch{}return value;
  }
 }catch{}
 return memoryChoice;
}
function saveCookiePreference(){
 const value={version:1,essential:true,optional:false,updatedAt:new Date().toISOString()};
 memoryChoice=value;
 try{localStorage.setItem(noticeKey,JSON.stringify(value))}catch{}
 if(storage)storage.hidden=true;
 if(policyDialog?.open&&policyMode==='cookies')policyDialog.close();
}
function presentPolicy(title,mode,trigger){
 if(!policyDialog||!policyBody||!policyScroll)return false;
 if(!policyDialog.open)policyTrigger=trigger||document.activeElement;
 policyMode=mode;by('msPolicyTitle').textContent=title;policyBody.replaceChildren();
 return true;
}
function openPolicyDialog(){
 if(!policyDialog.open){policyDialog.showModal();by('msPolicyClose').focus({preventScroll:true})}
 policyScroll.scrollTop=0;
}
function showPolicy(section,trigger){
 if(!policySections.has(section)||!policyTemplate)return false;
 const article=policyTemplate.content.querySelector('article[id="'+(section==='retention'?'storage':section)+'"]');
 if(!article)return false;
 const copy=article.cloneNode(true),title=copy.querySelector('h2')?.textContent||'Privacy & terms';
 if(!presentPolicy(section==='retention'?'Retention guidance':title,'policy',trigger))return false;
 copy.removeAttribute('id');copy.querySelector('h2')?.remove();
 if(section==='retention'){const heading=copy.querySelector('#retention');if(heading){while(copy.firstChild&&copy.firstChild!==heading)copy.firstChild.remove();heading.remove()}}
 const stamp=policyTemplate.content.querySelector('[data-policy-publication]');if(stamp)policyBody.append(stamp.cloneNode(true));
 policyBody.append(copy);openPolicyDialog();return true;
}
function showCookieSettings(trigger){
 if(!presentPolicy('Cookie preferences','cookies',trigger))return false;
 policyBody.innerHTML='<p>Manage the storage Mathside uses on this device. Your preference is saved in this browser.</p><div class="ms-cookie-options"><div class="ms-privacy-row"><div><strong>Essential cookies &amp; storage</strong><p>Needed for sign-in, security and basic app features.</p></div><span class="ms-cookie-required">Always active</span></div><div class="ms-privacy-row"><div><strong>Analytics &amp; advertising</strong><p>Mathside does not use optional tracking cookies.</p></div><span class="ms-cookie-off">Not used</span></div></div><p><a href="./privacy.html#storage">Read the full storage notice</a></p><div class="ms-privacy-actions"><button type="button" class="ms-primary" id="msSaveCookieChoice">Save preferences</button></div>';
 by('msSaveCookieChoice').onclick=saveCookiePreference;openPolicyDialog();return true;
}
if(policyDialog){
 by('msPolicyClose').onclick=by('msPolicyDone').onclick=()=>policyDialog.close();
 policyDialog.addEventListener('close',()=>{policyMode='';policyBody.replaceChildren();const target=policyTrigger;policyTrigger=null;if(target?.isConnected&&!target.closest('[hidden]'))target.focus({preventScroll:true})});
}
document.addEventListener('click',e=>{
 const settings=e.target.closest?.('[data-cookie-settings]');
 if(settings){e.preventDefault();e.stopPropagation();showCookieSettings(settings);return}
 const a=e.target.closest?.('a[href]');if(!a)return;
 let url;try{url=new URL(a.getAttribute('href'),location.href)}catch{return}
 if(url.origin!==location.origin||!url.pathname.endsWith('/privacy.html'))return;
 const section=url.hash.slice(1)||'privacy';
 if(!policySections.has(section))return;
 if(showPolicy(section,a)){e.preventDefault();e.stopPropagation()}
},true);
if(storage){storage.hidden=!!readCookiePreference();by('msCookieGotIt').onclick=saveCookiePreference;by('msCookieSettings').onclick=()=>showCookieSettings(by('msCookieSettings'))}

const auth=by('authDialog');
new MutationObserver(()=>signUpMode(typeof authMode!=='undefined'&&authMode==='signup')).observe(by('authHeading'),{childList:true,subtree:true,characterData:true});
getPolicy().then(()=>signUpMode(typeof authMode!=='undefined'&&authMode==='signup'));
for(const app of [by('teacherApp'),by('studentApp')])new MutationObserver(()=>{if(!app.hidden)setTimeout(checkNotice,900)}).observe(app,{attributes:true,attributeFilter:['hidden']});
client()?.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){lastIdentity='';if(dialog.open)dialog.close();if(policyDialog?.open)policyDialog.close()}});
window.MathsidePrivacy={getPolicy,ready,checkNotice,signUpMode};
})();
