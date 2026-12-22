(()=>{'use strict';
const by=id=>document.getElementById(id), noticeKey='mathside_cookie_preferences';
let policy=null, policyFetch=null, lastIdentity='', busy=false, currentMode='';
const client=()=>typeof db!=='undefined'?db:null;
const identity=()=>typeof state!=='undefined'?state.user?.id:null;
const role=()=>typeof state!=='undefined'?state.profile?.role:null;
const ready=()=>!!policy?.approved;
const routes='<a target="_blank" rel="noopener" href="./privacy.html#privacy">Privacy policy</a><a target="_blank" rel="noopener" href="./privacy.html#terms">Terms &amp; conditions</a><a target="_blank" rel="noopener" href="./privacy.html#storage">Storage &amp; cookies</a><a target="_blank" rel="noopener" href="./privacy.html#contact">Privacy contact</a>';
const dialog=document.createElement('dialog');dialog.className='ms-privacy-dialog ms-privacy';dialog.setAttribute('aria-labelledby','msPrivacyTitle');
// Consistent outline utility icons, drawn on one 24px grid.
const iconPaths={
 shield:'<path d="M12 3l8 3v6c0 5-3.6 8.4-8 10-4.4-1.6-8-5-8-10V6z"/><path d="m9 12 2 2 4-4"/>',
 bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-2 7-2 9h16c0-2-2-2-2-9M10 21h4"/>',
 device:'<rect x="5" y="2.5" width="14" height="19" rx="2"/><path d="M9 18h6M10 6h4"/>',
 cookie:'<path d="M20.5 10A8.8 8.8 0 1 1 14 3.5c-.6 3.6 2.9 7.2 6.5 6.5Z"/><path d="M9 8h.01M8 15h.01M14 16h.01M13 11h.01"/>',
 book:'<path d="M4 4h7a3 3 0 0 1 3 3v14a3 3 0 0 0-3-3H4zM14 7a3 3 0 0 1 3-3h3v14h-3a3 3 0 0 0-3 3"/>',
 terms:'<path d="M6 3h9l4 4v14H6zM15 3v5h4M9 11h7M9 15h7M9 18h5"/>',
 request:'<path d="M5 3h14v18H5zM8 8h8M8 12h5M8 16h8"/><path d="m16 14 2-2"/>',
 history:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7M14 10v7"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
 camera:'<path d="M4 7h4l2-3h4l2 3h4v13H4z"/><circle cx="12" cy="13" r="3"/>',
 file:'<path d="M6 3h9l4 4v14H6zM15 3v5h4"/><path d="m9 16 2-2 2 2 2-3 3 4"/>',
 check:'<path d="m4 12 5 5 11-11"/>',
 archive:'<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v12h14V9M10 13h4"/>',
 person:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4.1 2.8c-1 .4-1.1.7-1.1 2.2M12 17h.01"/>',
 chevron:'<path d="m9 6 6 6-6 6"/>'
};
const settingsIcon=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(iconPaths[name]||iconPaths.shield)+'</svg>';
const settingsNav=[['center','Privacy &amp; security','shield'],['notifications','Notifications','bell'],['permissions','Device permissions','device'],['cookies','Cookies &amp; storage','cookie'],['legal','Legal &amp; policies','book']];
dialog.innerHTML='<div class="ms-privacy-inner"><header class="ms-settings-top"><div><span class="ms-settings-brand">Mathside</span><strong>Settings</strong></div><button type="button" id="msSettingsClose" aria-label="Close settings">×</button></header><div class="ms-settings-layout"><nav id="msSettingsNav" class="ms-settings-nav" aria-label="Settings categories">'+settingsNav.map(([id,name,icon])=>'<button type="button" data-privacy-action="'+id+'" data-settings-nav="'+id+'"><span aria-hidden="true" class="ms-settings-icon">' +settingsIcon(icon)+'</span><span>'+name+'</span><span class="ms-settings-chevron" aria-hidden="true">'+settingsIcon('chevron')+'</span></button>').join('')+'</nav><section class="ms-settings-content"><button type="button" id="msSettingsBack" class="ms-settings-back">‹ All settings</button><header class="ms-privacy-head"><div><h2 id="msPrivacyTitle"></h2><p id="msPrivacySubtitle"></p></div><button type="button" id="msPrivacyClose" aria-label="Close privacy notice">×</button></header><div id="msPrivacyBody" class="ms-privacy-card"></div><p id="msPrivacyStatus" role="status" class="ms-privacy-status"></p></section></div></div>';
document.body.append(dialog);
const body=by('msPrivacyBody'), status=by('msPrivacyStatus');
const setStatus=s=>status.textContent=s;
const open=(title,sub,html,mode)=>{
 currentMode=mode;const isSettings=!['notice','notice-info'].includes(mode);
 dialog.classList.toggle('ms-settings-dialog',isSettings);dialog.classList.remove('ms-settings-mobile-menu');
 const selected=['request','history','teacher'].includes(mode)?'center':mode;
 by('msSettingsNav').querySelectorAll('[data-settings-nav]').forEach(b=>{if(b.dataset.settingsNav===selected)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 by('msPrivacyTitle').textContent=title;by('msPrivacySubtitle').textContent=sub;body.innerHTML=html;setStatus('');
 if(!dialog.open)dialog.showModal();
};
by('msPrivacyClose').onclick=by('msSettingsClose').onclick=()=>dialog.close();
by('msSettingsBack').onclick=()=>{dialog.classList.add('ms-settings-mobile-menu');by('msSettingsNav').querySelector('[aria-current]')?.focus()};
dialog.addEventListener('close',()=>{currentMode='';body.replaceChildren();setStatus('')});
const row=(title,copy,action,label)=>'<button type="button" class="ms-settings-row" data-privacy-action="'+action+'"><span class="ms-settings-icon" aria-hidden="true">'+settingsIcon(({policy:'shield',cookies:'cookie',cookieDialog:'cookie',permissions:'device',requests:'request',deletion:'trash',history:'history',teacher:'shield',photos:'camera',archive:'archive',profile:'person',legal:'book',notifications:'bell',contact:'mail',terms:'terms',storage:'cookie',deletionPolicy:'trash'}[action]||'shield'))+'</span><span class="ms-settings-copy"><strong>'+title+'</strong><small>'+copy+'</small></span><span class="ms-settings-chevron" aria-hidden="true">'+settingsIcon('chevron')+'</span></button>';
const group=(title,html)=>'<section class="ms-settings-group"><h3>'+title+'</h3><div class="ms-settings-list">'+html+'</div></section>';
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
 box.querySelectorAll('input').forEach(el=>{el.required=signup;el.disabled=false;if(!signup)el.checked=false});
 by('msPrivacySignupNote').textContent=ready()?'Only add learners and materials you are authorized to manage.':'Read both documents before creating your account. Formal acknowledgment is recorded when that feature is activated.';
}
async function showCenter(){
 if(!identity())return;
 open('Privacy & security','Manage your personal information and account privacy.',
 group('Your information',row('Privacy policy','How Mathside uses your information.','policy','Open')+row('Access or correct information','Request a copy or report a correction.','requests','Request')+row('My privacy requests','Review your request history.','history','View'))+
 group('Account management',row('Account deletion','Review what happens when you request deletion.','deletion','Request'))+
 group('Help and support',row('Privacy contact','Contact Mathside for privacy assistance.','contact','Open')+(role()==='teacher'?row('Student privacy and storage','Review responsible handling and retention.','teacher','Open'):'')),'center');
 await getPolicy();
}
function showDevicePermissions(){
 if(!identity())return;
 open('Device permissions','See when Mathside needs access to your device.',
 group('Permissions',row('Notifications','Manage alerts on this device.','notifications','Manage')+
 '<div class="ms-settings-static"><span class="ms-settings-icon" aria-hidden="true">'+settingsIcon('camera')+'</span><span class="ms-settings-copy"><strong>Camera</strong><small>Requested when you take a solution or profile photo.</small></span><span class="ms-settings-pill">As needed</span></div><div class="ms-settings-static"><span class="ms-settings-icon" aria-hidden="true">'+settingsIcon('file')+'</span><span class="ms-settings-copy"><strong>Photos &amp; files</strong><small>Mathside receives files you choose to upload.</small></span><span class="ms-settings-pill">As needed</span></div>')+
 '<p class="ms-settings-hint">Change blocked permissions in your browser or device settings. Mathside cannot override device permissions.</p>','permissions');
}
function showSettingsCookies(){
 if(!identity())return;
 open('Cookies & storage','Manage essential browser and app storage.',
 group('Storage preferences','<div class="ms-settings-static"><span class="ms-settings-icon" aria-hidden="true">'+settingsIcon('check')+'</span><span class="ms-settings-copy"><strong>Essential storage</strong><small>Required for login, drafts, settings and reliability.</small></span><span class="ms-settings-pill on">Always active</span></div><div class="ms-settings-static"><span class="ms-settings-icon" aria-hidden="true">'+settingsIcon('cookie')+'</span><span class="ms-settings-copy"><strong>Optional tracking</strong><small>No optional advertising or analytics cookies are in use.</small></span><span class="ms-settings-pill">Not used</span></div>'+row('Cookie preferences','Review and save preferences on this browser.','cookieDialog','Manage')+row('Storage notice','Read the full storage and retention notice.','storage','Open'))+
 '<p class="ms-settings-hint">Clearing browser data can sign you out and remove unsynced work. Save your work first.</p>','cookies');
}
function showLegal(){
 if(!identity())return;
 open('Legal & policies','Read the Mathside documents.',
 group('Documents',row('Terms & conditions','Rules for using Mathside.','terms','Read')+row('Privacy policy','What we collect and why.','policy','Read')+row('Cookies and retention','Browser storage and record handling.','storage','Read')+row('Account deletion and data requests','Your rights and request process.','deletionPolicy','Read')+row('Privacy contact','How to get help.','contact','Read')),'legal');
}
async function showPermissions(){
 if(!identity())return;
 open('Notifications','Choose how Mathside alerts you on this device.',
 group('On this device','<div class="ms-settings-static"><span class="ms-settings-icon" aria-hidden="true">'+settingsIcon('bell')+'</span><span class="ms-settings-copy"><strong>Push notifications</strong><small id="msPrivacyPushState" role="status">Checking device registration…</small></span><button type="button" class="ms-settings-switch" role="switch" aria-label="Push notifications" aria-checked="false" id="msPrivacyPush" disabled><span aria-hidden="true"></span></button></div><div class="ms-privacy-actions ms-settings-repair"><button type="button" id="msPrivacyRepair" hidden>Repair and retry</button></div>')+
 group('In Mathside','<div class="ms-settings-static"><span class="ms-settings-icon" aria-hidden="true">'+settingsIcon('check')+'</span><span class="ms-settings-copy"><strong>In-app notifications</strong><small>Available in your notification inbox even when push alerts are off.</small></span><span class="ms-settings-pill on">Always on</span></div>'),'notifications');
 const uid=identity(),button=by('msPrivacyPush'),retry=by('msPrivacyRepair'),message=by('msPrivacyPushState'),api=window.MathsidePush;
 const active=()=>currentMode==='notifications'&&uid===identity()&&by('msPrivacyPush')===button;
 let running=false;
 const act=async(fn)=>{if(running||!active())return;running=true;button.disabled=retry.disabled=true;message.textContent='Updating…';try{const ok=await fn();if(active())setStatus(ok?'Notification settings updated.':'Could not complete the change. Check the status below.')}catch{if(active())setStatus('Could not complete the change. Try again when connected.')}finally{running=false;if(active())await render()}};
 const render=async()=>{
  let info,unreachable=false;try{info=await api?.status?.()}catch{unreachable=true}
  if(!active())return;
  const diagnostic=api?.getDiagnostic?.(),supported=info?.supported??(unreachable&&!!api);
  message.textContent=info?.enabled?'Enabled on this device.':info?.permission==='denied'?'Blocked in device/browser settings.':!supported?'Unsupported on this device. Use a compatible browser or iOS home-screen app.':diagnostic?.explanation||(info?.consent==='allowed'?'Permission granted; syncing device registration.':unreachable?'Unable to check phone alerts. Try repairing while connected.':'Not enabled on this device.');
  button.setAttribute('aria-checked',String(Boolean(info?.enabled)));button.disabled=running||!supported||info?.permission==='denied'||unreachable;
  retry.hidden=!supported||info?.enabled||info?.permission==='denied'||(!diagnostic&&!unreachable);retry.disabled=running;
  button.onclick=()=>act(()=>info?.enabled?api.disable():api.enable({quiet:true}));
  retry.onclick=()=>act(()=>api.enable({quiet:true,repair:true}));

 };
 (async()=>{try{await api?.syncExistingSubscription?.()}catch{}await render()})();
}
const studentNoticeContent=()=>'<div class="ms-student-notice-list"><div class="ms-settings-static"><span class="ms-settings-icon" aria-hidden="true">'+settingsIcon('device')+'</span><span class="ms-settings-copy"><strong>What we use</strong><small>Your account, class, answers and scores.</small></span></div><div class="ms-settings-static"><span class="ms-settings-icon" aria-hidden="true">'+settingsIcon('shield')+'</span><span class="ms-settings-copy"><strong>Who can see your work</strong><small>Your authorized teacher and others who need access for legitimate educational duties.</small></span></div><div class="ms-settings-static"><span class="ms-settings-icon" aria-hidden="true">'+settingsIcon('help')+'</span><span class="ms-settings-copy"><strong>Need help?</strong><small>Ask your teacher or parent if you have questions about your information.</small></span></div></div><p><a href="./privacy.html#privacy">Read the full privacy policy</a></p>';
const options=[['access','Access or copy'],['correction','Correction'],['restriction','Objection or restriction'],['erasure','Erasure or blocking'],['withdrawal','Withdraw optional consent'],['account_deletion','Account deletion']];
async function requests(deletion=false){
 open(deletion?'Request account deletion':'Data request','Your identity must be verified before a request is processed.',
 '<p class="ms-privacy-note">'+(deletion?'Deleting your account may remove access to activities and feedback. Some school records may need to be kept. You will be informed before a verified deletion is completed.':'Choose the type of request. Do not include sensitive information. Mathside privacy support or the responsible teacher will follow up securely.')+'</p><form id="msPrivacyRequestForm"><label>Request type<select id="msPrivacyKind">'+options.map(([v,l])=>'<option value="'+v+'"'+(deletion&&v==='account_deletion'?' selected':'')+'>'+l+'</option>').join('')+'</select></label><p><label class="ms-policy-agreement"><input type="checkbox" required><span>I understand that my identity must be verified before action is taken.</span></label></p><div class="ms-privacy-actions"><button type="button" data-privacy-action="center">Back</button><button type="submit" class="ms-primary" id="msPrivacySend" disabled>Send request</button></div></form>','request');
 await getPolicy();if(currentMode!=='request')return;
 const send=by('msPrivacySend');send.disabled=!ready();
 if(!ready()){setStatus('Online request processing is not activated yet. Use the email link or contact Mathside privacy support or the responsible educator. Do not include sensitive student information in your initial message.');const a=document.createElement('a');a.href='mailto:learningmathside@gmail.com?subject=Mathside%20privacy%20request';a.textContent='Email Mathside privacy support';body.append(a);}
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
 open('Student privacy and storage','Manage student records responsibly in your assigned classes.',
 '<div class="ms-privacy-note">Review assessed solution photos before archiving. Existing cleanup permanently removes student solution photos when it succeeds. Archiving an activity removes response records and feedback, while preserving recorded Class Record scores and statuses and teacher attachments. Confirm preservation obligations before archiving or deleting evidence.</div>'+
 row('Student solution photos','Review and delete eligible photos.','photos','Review')+row('Archived activities','View retained assessment records.','archive','Open')+row('Profile photo','Manage your own profile image.','profile','Manage')+row('Privacy requests','Review your requests; refer student requests through the appropriate privacy support process.','history','View')+'<a target="_blank" rel="noopener" href="./privacy.html#retention">Retention guidance</a><button type="button" data-privacy-action="center">Back</button>','teacher')
}
async function checkNotice(){
 const uid=identity(),r=role();if(!uid||!r||uid===lastIdentity)return;
 lastIdentity=uid;await getPolicy();if(identity()!==uid)return;
 if(!ready()){if(document.querySelector('dialog[open]')){lastIdentity='';setTimeout(checkNotice,1600);return}const student=r==='student';let seen=false;const key='mathside_notice_v88_'+uid;try{seen=localStorage.getItem(key)==='1'}catch{}if(seen)return;open(student?'Your privacy at Mathside':'Privacy & terms',student?'Here is what you need to know as a learner.':'Read the platform privacy notice and terms.',(student?studentNoticeContent():'<p>Read how Mathside uses information and how to contact privacy support. Formal agreement and optional permissions are separate.</p><p class="ms-policy-links">'+routes+'</p>')+'<button type="button" class="ms-primary" id="msPrivacyRead">Got it</button>','notice-info');by('msPrivacyRead').onclick=()=>{if(identity()===uid){try{localStorage.setItem(key,'1')}catch{}dialog.close()}};return;}
 try{
 const {data,error}=await client().from('mathside_privacy_acknowledgments').select('id').eq('user_id',uid).eq('policy_version',policy.policy_version).eq('notice_kind',r==='teacher'?'teacher_agreement':'student_notice').maybeSingle();
 if(error){lastIdentity='';return}if(data||identity()!==uid)return;
 if(document.querySelector('dialog[open]')){lastIdentity='';setTimeout(checkNotice,1600);return}
 const student=r==='student';
 open(student?'Your privacy at Mathside':'Terms and privacy notice',student?'Here is what you need to know as a learner.':'Review the current policies for your teaching account.',
 student?studentNoticeContent()+'<p class="ms-settings-hint">This acknowledgment is not guardian consent.</p><button class="ms-primary" type="button" id="msPrivacyAcknowledge">I understand</button>':'<p><label class="ms-policy-agreement"><input type="checkbox" id="msTermsAck"><span>I have read and agree to the Terms &amp; Conditions.</span></label></p><p><label class="ms-policy-agreement"><input type="checkbox" id="msNoticeAck"><span>I have read the Privacy Notice and understand how my information is used.</span></label></p><p class="ms-policy-links">'+routes+'</p><button class="ms-primary" type="button" id="msPrivacyAcknowledge">Save acknowledgment</button>','notice');
 by('msPrivacyAcknowledge').onclick=async()=>{const b=by('msPrivacyAcknowledge');if(!student&&(!by('msTermsAck').checked||!by('msNoticeAck').checked)){setStatus('Please review both statements.');return}b.disabled=true;try{
 const {error}=await client().from('mathside_privacy_acknowledgments').insert({policy_version:policy.policy_version,notice_kind:student?'student_notice':'teacher_agreement'});if(error&&error.code!=='23505')throw error;if(uid===identity()&&currentMode==='notice')dialog.close();
 }catch{if(currentMode==='notice'){setStatus('Not recorded. Please try again.');b.disabled=false;lastIdentity=''}}};
 }catch{lastIdentity=''}
}
dialog.addEventListener('click',e=>{const b=e.target.closest('[data-privacy-action]');if(!b)return;switch(b.dataset.privacyAction){
 case 'policy':showPolicy('privacy',b);break;case 'terms':showPolicy('terms',b);break;case 'contact':showPolicy('contact',b);break;case 'storage':showPolicy('storage',b);break;case 'deletionPolicy':showPolicy('deletion',b);break;case 'cookies':showSettingsCookies();break;case 'cookieDialog':showCookieSettings(b);break;case 'center':showCenter();break;case 'notifications':showPermissions();break;case 'permissions':showDevicePermissions();break;case 'legal':showLegal();break;case 'requests':requests();break;case 'deletion':requests(true);break;case 'history':history();break;case 'teacher':teacher();break;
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
 policyMode=mode;by('msPolicyTitle').textContent=title;policyBody.replaceChildren();const nav=by('msPolicyNav');if(nav)nav.hidden=mode!=='policy';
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
 policyBody.append(copy);const nav=by('msPolicyNav');if(nav?.querySelectorAll)nav.querySelectorAll('a').forEach(a=>{if(a.getAttribute('href').endsWith('#'+section))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});openPolicyDialog();return true;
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
new MutationObserver(()=>signUpMode(typeof authMode!=='undefined'&&authMode==='signup'&&typeof teacherSignupStep!=='undefined'&&teacherSignupStep===2)).observe(by('authHeading'),{childList:true,subtree:true,characterData:true});
getPolicy().then(()=>signUpMode(typeof authMode!=='undefined'&&authMode==='signup'&&typeof teacherSignupStep!=='undefined'&&teacherSignupStep===2));
for(const app of [by('teacherApp'),by('studentApp')])new MutationObserver(()=>{if(!app.hidden)setTimeout(checkNotice,900)}).observe(app,{attributes:true,attributeFilter:['hidden']});
client()?.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){lastIdentity='';if(dialog.open)dialog.close();if(policyDialog?.open)policyDialog.close()}});
window.MathsidePrivacy={getPolicy,ready,checkNotice,signUpMode};
})();
