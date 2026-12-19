(()=>{'use strict';
const by=id=>document.getElementById(id), noticeKey='mathside_storage_notice_v88';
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
 row('Privacy policy','Read how your information is used.','policy','Open')+
 row('Device permissions','Notifications, camera and file access.','permissions','Manage')+
 row('Access or correct my information','Request a copy or report a correction.','requests','Request')+
 row('Account deletion','Review consequences and request deletion.','deletion','Request')+
 row('My privacy requests','Review receipts and request status.','history','View')+
 (role()==='teacher'?row('Student privacy and storage','Review data retention and safe handling.','teacher','Open'):'')+
 '<p class="ms-policy-links">'+routes+'</p>','center');
 await getPolicy();
}
async function showPermissions(){
 open('Device permissions','Optional permissions are controlled by your device.',
 '<div class="ms-privacy-row"><div><strong>Phone notifications</strong><p id="msPrivacyPushState">Checking…</p></div><button type="button" id="msPrivacyPush" disabled>Manage</button></div>'+
 '<div class="ms-privacy-row"><div><strong>Camera and files</strong><p>Access is requested when you choose to upload a photo or take a picture. Change permissions in your device or browser settings.</p></div></div><p class="ms-privacy-note">Turning off phone alerts does not remove in-app notifications.</p><button type="button" data-privacy-action="center">Back</button>','permissions');
 const uid=identity();const render=async()=>{try{
  const info=await window.MathsidePush?.status?.();
  if(currentMode!=='permissions'||uid!==identity())return;
  const b=by('msPrivacyPush'), p=by('msPrivacyPushState');if(!b||!p)return;
  p.textContent=!info?.supported?'Unsupported on this device. Use a compatible browser or iOS home-screen app.':info.enabled?'Enabled on this device.':info.permission==='denied'?'Blocked in device/browser settings.':'Not enabled on this device.';
  b.textContent=info?.enabled?'Turn off':'Enable';b.disabled=!info?.supported||info.permission==='denied';
  b.onclick=async()=>{b.disabled=true;try{if(info.enabled)await window.MathsidePush.disable();else await window.MathsidePush.enable();}finally{if(currentMode==='permissions')render()}};
 }catch{if(by('msPrivacyPushState'))by('msPrivacyPushState').textContent='Unable to read permission status. Try again when connected.'}};
 render();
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
 case 'policy':window.open('./privacy.html#privacy','_blank','noopener');break;case 'center':showCenter();break;case 'permissions':showPermissions();break;case 'requests':requests();break;case 'deletion':requests(true);break;case 'history':history();break;case 'teacher':teacher();break;
 case 'photos':dialog.close();if(role()==='teacher'){showTeacherView('submissions');by('view-submissions')?.querySelector('.ms82-launch')?.click()}break;
 case 'archive':dialog.close();if(role()==='teacher')showTeacherView('archive');break;
 case 'profile':dialog.close();by('teacherPhoto')?.click();break;
 }});
document.addEventListener('click',e=>{if(e.target.closest('[data-open-privacy]'))showCenter();if(e.target.closest('[data-open-student-privacy]'))teacher()});
const storage=by('msCookieNote');if(storage){try{storage.hidden=localStorage.getItem(noticeKey)==='1'}catch{storage.hidden=false}by('msCookieGotIt').onclick=()=>{try{localStorage.setItem(noticeKey,'1')}catch{}storage.hidden=true}}
const auth=by('authDialog');
new MutationObserver(()=>signUpMode(typeof authMode!=='undefined'&&authMode==='signup')).observe(by('authHeading'),{childList:true,subtree:true,characterData:true});
getPolicy().then(()=>signUpMode(typeof authMode!=='undefined'&&authMode==='signup'));
for(const app of [by('teacherApp'),by('studentApp')])new MutationObserver(()=>{if(!app.hidden)setTimeout(checkNotice,900)}).observe(app,{attributes:true,attributeFilter:['hidden']});
client()?.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){lastIdentity='';if(dialog.open)dialog.close()}});
window.MathsidePrivacy={getPolicy,ready,checkNotice,signUpMode};
})();
