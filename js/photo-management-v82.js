/* V82 teacher-only photo management. The Edge Function, not the browser,
   authorizes each deletion. Ordinary grading and uploads remain unchanged. */
(() => {
  'use strict';
  const by = id => document.getElementById(id);
  const controls = by('view-submissions')?.querySelector('.ms39-top-controls');
  if (!controls) return;
  const bucket = 'mathside-submission-proofs';
  const html = value => esc(String(value ?? ''));
  const size = n => {
    n = Number(n)||0;
    return n >= 1024**3 ? (n/1024**3).toFixed(2)+' GB' :
      n >= 1024**2 ? (n/1024**2).toFixed(2)+' MB' : n >= 1024 ? (n/1024).toFixed(1)+' KB' : n+' B';
  };
  const gear = document.createElement('button');
  gear.type='button';gear.className='btn btn-light ms82-launch';gear.textContent='Storage management';
  controls.append(gear);
  const panel=document.createElement('dialog');panel.className='ms82-dialog ms82-panel';
  panel.setAttribute('aria-labelledby','ms82Title');
  panel.innerHTML=`
    <header class="ms82-head"><div><h2 id="ms82Title">Storage management</h2><p>Manage solution and performance task photos.</p></div><button type="button" class="ms82-close" aria-label="Close storage management">×</button></header>
    <div class="ms82-body">
      <div class="ms82-metrics"><div><small>Registered photo storage</small><strong id="ms82Bytes">—</strong></div><div><small>Submitted photos</small><strong id="ms82Count">—</strong></div><div><small>Ready to delete</small><strong id="ms82Eligible">—</strong></div><div><small>Pending cleanup</small><strong id="ms82Pending">—</strong></div></div>
      <div class="ms82-filters"><label>Search<input id="ms82Search" type="search" placeholder="Student, activity, class or school year" maxlength="150"></label><label>Activities<select id="ms82Scope"><option value="all">All activities</option><option value="active">Active</option><option value="archived">Archived</option></select></label><label>Photo status<select id="ms82Filter"><option value="all">All photos</option><option value="eligible">Ready to delete</option><option value="pending">Pending cleanup</option></select></label><button type="button" class="btn btn-light" id="ms82Refresh">Refresh</button></div>
      <p class="ms82-note">Only checked photos are eligible. Unchecked work and allowed resubmissions are protected. Archived evidence requires a graded archive record. Profiles, teacher attachments and PDFs are not affected.</p>
      <div class="ms82-bulk"><label><input type="checkbox" id="ms82SelectAll"> Select eligible photos on this page</label><button type="button" class="ms82-danger" id="ms82Bulk" disabled>Delete selected (0)</button></div>
      <div id="ms82Status" class="ms82-status" role="status" aria-live="polite"></div>
      <div id="ms82Rows" class="ms82-rows"></div>
      <footer class="ms82-pages"><button type="button" class="btn btn-light" id="ms82Prev" disabled>Previous</button><span id="ms82Page">Page 1</span><button type="button" class="btn btn-light" id="ms82Next" disabled>Next</button></footer>
      <p class="ms82-note">Storage shown is the registered size of your submitted images, not your entire Cloudflare account or its bill.</p>
    </div>`;
  const confirm=document.createElement('dialog');confirm.className='ms82-dialog ms82-confirm';confirm.setAttribute('aria-labelledby','ms82ConfirmTitle');
  confirm.innerHTML=`<div class="ms82-confirm-body"><div class="ms82-delete-icon" aria-hidden="true">!</div><h2 id="ms82ConfirmTitle">Delete solution photo?</h2><p id="ms82ConfirmText"></p><p class="ms82-note">Photo deletion is permanent. Answers, scores, feedback and submission status will remain unchanged.</p><div id="ms82ConfirmActions"><button type="button" class="btn btn-light" id="ms82Cancel">Cancel</button><button type="button" class="ms82-danger" id="ms82ConfirmGo">Delete photo</button></div><p id="ms82ConfirmProgress" class="ms82-status" role="status" aria-live="polite" hidden></p></div>`;
  const preview=document.createElement('dialog');preview.className='ms82-dialog ms82-preview';preview.innerHTML='<header class="ms82-head"><h2>Solution photo</h2><button type="button" class="ms82-close" aria-label="Close photo">×</button></header><div class="ms82-preview-body"></div>';
  document.body.append(panel,confirm,preview);
  let rows=[],checked=new Set(),offset=0,matched=0,busy=false,loading=false,epoch=0,searchTimer;
  const setStatus=message=>{by('ms82Status').textContent=message;};
  const syncSelection=()=>{
    const eligible=rows.filter(r=>r.eligible);
    by('ms82SelectAll').checked=eligible.length>0&&eligible.every(r=>checked.has(r.path));
    by('ms82SelectAll').indeterminate=eligible.some(r=>checked.has(r.path))&&!by('ms82SelectAll').checked;
    by('ms82SelectAll').disabled=busy||loading||!eligible.length;
    by('ms82Bulk').disabled=busy||loading||!checked.size;
    by('ms82Bulk').textContent='Delete selected ('+checked.size+')';
  };
  const controlsDisabled=()=>{
    for(const id of ['ms82Search','ms82Scope','ms82Filter','ms82Refresh']) by(id).disabled=busy;
    by('ms82Prev').disabled=busy||loading||offset===0;
    by('ms82Next').disabled=busy||loading||offset+50>=matched;
    panel.querySelector('.ms82-close').disabled=busy;
    panel.querySelectorAll('.ms82-rows button,.ms82-rows input').forEach(el=>{el.disabled=busy||loading||el.dataset.protected==='true';});
    syncSelection();
  };
  function draw(){
    by('ms82Rows').innerHTML=rows.map((r,i)=>`<article class="ms82-row"><input type="checkbox" data-select="${i}" aria-label="Select photo of ${html(r.student)}" ${r.eligible?'':'disabled data-protected="true"'} ${checked.has(r.path)?'checked':''}><div class="ms82-row-main"><strong>${html(r.student)}</strong><span>${html(r.assignment)} · ${html(r.section)}${r.school_year?' · '+html(r.school_year):''}</span><small>${html(new Date(r.submitted_at).toLocaleDateString())} · ${size(r.bytes)} · ${r.assignment_status==='archived'?'Archived':'Active'}</small></div><span class="ms82-tag ${r.state==='deleting'?'pending':r.eligible?'ready':'protected'}">${r.state==='deleting'?'Pending cleanup':r.eligible?'Checked evidence':'Protected'}</span><div class="ms82-row-actions"><button type="button" class="btn btn-light" data-preview="${i}" ${r.state==='deleting'?'disabled data-protected="true"':''}>View</button><button type="button" class="ms82-danger ms82-small" data-delete="${i}" ${r.eligible?'':'disabled data-protected="true"'}>${r.state==='deleting'?'Retry':'Delete'}</button></div></article>`).join('')||'<div class="ms82-empty">No matching photos.</div>';
    by('ms82Page').textContent='Page '+(Math.floor(offset/50)+1)+' of '+Math.max(1,Math.ceil(matched/50))+' · '+matched+' photos';
    controlsDisabled();
  }
  async function load(reset=false){
    if(busy)return;
    if(reset)offset=0;checked.clear();rows=[];matched=0;loading=true;
    const request=++epoch;draw();setStatus('Loading storage…');
    try{
      const data=await MathsideR2.listPhotos({search:by('ms82Search').value.trim(),scope:by('ms82Scope').value,filter:by('ms82Filter').value,offset});
      if(request!==epoch||!panel.open)return;
      matched=Number(data.matched)||0;
      if(offset&&offset>=matched){offset=Math.max(0,Math.floor((matched-1)/50)*50);return load();}
      rows=Array.isArray(data.rows)?data.rows:[];
      by('ms82Bytes').textContent=size(data.total_bytes);by('ms82Count').textContent=data.total_files;
      by('ms82Eligible').textContent=data.eligible_files;by('ms82Pending').textContent=data.pending_files;
      setStatus('');
    }catch(e){if(request===epoch)setStatus(e.message||'Could not load photos.');}
    finally{if(request===epoch){loading=false;draw();}}
  }
  function detachLocal(path){
    signedUrlCache.delete(bucket+':'+path);
    for(const s of state.submissions||[]){
      if(s.proof_path!==path&&!(Array.isArray(s.proof_paths)&&s.proof_paths.includes(path)))continue;
      const remaining=submissionProofPaths(s).filter(p=>p!==path);
      s.proof_path=remaining[0]||null;s.proof_paths=remaining;
    }
    window.MathsideSubmissionsV39?.detachPhoto(path);
  }
  function ask(items){
    if(busy||!items.length||confirm.open)return;
    const unique=[...new Map(items.map(x=>[x.path,x])).values()];
    const n=unique.length, retry=unique.every(x=>x.state==='deleting');
    by('ms82ConfirmTitle').textContent=retry?'Retry photo cleanup?':n===1?'Delete solution photo?':'Delete '+n+' photos?';
    by('ms82ConfirmText').textContent=retry?'Retry permanently removing the selected pending photos from Cloudflare R2.':n===1?'The selected photo will be removed from the submission and permanently deleted from Cloudflare R2. For shared class outputs, it will be removed for everyone.':'The '+n+' selected photos will be removed from their submissions and permanently deleted from Cloudflare R2. Shared outputs are removed for everyone.';
    by('ms82ConfirmGo').textContent=retry?'Retry cleanup':n===1?'Delete photo':'Delete '+n+' photos';
    by('ms82ConfirmActions').hidden=false;by('ms82ConfirmProgress').hidden=true;
    confirm.showModal();by('ms82Cancel').focus();
    by('ms82ConfirmGo').onclick=async()=>{
      if(busy)return;
      busy=true;controlsDisabled();by('ms82ConfirmActions').hidden=true;by('ms82ConfirmProgress').hidden=false;
      let deleted=0,pending=0,failed=0,cancelled=0;
      const errors=[];
      for(let i=0;i<n;i++){
        if(!confirm.open){cancelled=n-i;break;}
        by('ms82ConfirmProgress').textContent='Removing photo '+(i+1)+' of '+n+'…';
        const path=unique[i].path;
        try{
          const result=await MathsideR2.deletePhoto(path);
          if(result?.deleted!==true)throw new Error('Deletion was not confirmed.');
          deleted++;detachLocal(path);
        }catch(e){
          if(e.code==='DELETE_PENDING'){pending++;detachLocal(path);}
          else {failed++;errors.push(e.message||'Unknown error');}
        }
      }
      busy=false;controlsDisabled();if(confirm.open)confirm.close();
      const msg=[deleted?deleted+' deleted':null,pending?pending+' detached; cleanup pending':null,failed?failed+' not confirmed':null,cancelled?cancelled+' not attempted':null].filter(Boolean).join('; ')+'.';
      if(panel.open){await load();setStatus(msg+(errors.length?' '+errors[0]:pending?' Retry pending cleanup from the photo status filter.':''));}
      else toast(msg+(errors.length?' '+errors[0]:pending?' Open Storage management to retry.':''),failed||pending?'orange':'green');
    };
  }
  by('ms82Cancel').onclick=()=>{if(!busy)confirm.close();};
  confirm.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  gear.onclick=()=>{if(!panel.open){panel.showModal();load(true);}};
  panel.querySelector('.ms82-close').onclick=()=>{if(!busy)panel.close();};
  panel.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  panel.addEventListener('close',()=>{epoch++;checked.clear();rows=[];loading=false;clearTimeout(searchTimer);by('ms82Rows').replaceChildren();});
  by('ms82Search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>load(true),300);};
  for(const id of ['ms82Filter','ms82Scope'])by(id).onchange=()=>load(true);
  by('ms82Refresh').onclick=()=>load();
  by('ms82Prev').onclick=()=>{offset=Math.max(0,offset-50);load();};
  by('ms82Next').onclick=()=>{offset+=50;load();};
  by('ms82SelectAll').onchange=e=>{checked=new Set(e.target.checked?rows.filter(r=>r.eligible).map(r=>r.path):[]);draw();};
  by('ms82Bulk').onclick=()=>ask(rows.filter(r=>r.eligible&&checked.has(r.path)));
  by('ms82Rows').addEventListener('change',e=>{
    const i=e.target.dataset.select;if(i===undefined||!rows[i]?.eligible)return;
    if(e.target.checked)checked.add(rows[i].path);else checked.delete(rows[i].path);syncSelection();
  });
  by('ms82Rows').addEventListener('click',async e=>{
    const del=e.target.closest('[data-delete]'),view=e.target.closest('[data-preview]');
    if(del&&!busy){const r=rows[del.dataset.delete];if(r?.eligible)ask([r]);}
    if(view&&!busy){
      const r=rows[view.dataset.preview];if(!r||r.state==='deleting')return;
      const body=preview.querySelector('.ms82-preview-body');body.textContent='Loading photo…';preview.showModal();
      try{const {data,error}=await mathsideStorage(bucket).createSignedUrl(r.path,120);if(error||!data?.signedUrl)throw new Error('Photo unavailable.');
        if(preview.open){const img=document.createElement('img');img.alt='Submitted solution photo';img.src=data.signedUrl;img.onerror=()=>{body.textContent='Photo unavailable.';};body.replaceChildren(img);}
      }catch(e){if(preview.open)body.textContent=e.message;}
    }
  });
  preview.querySelector('.ms82-close').onclick=()=>preview.close();
  preview.addEventListener('close',()=>preview.querySelector('.ms82-preview-body').replaceChildren());
  db?.auth?.onAuthStateChange?.(event=>{if(event==='SIGNED_OUT'){if(preview.open)preview.close();if(confirm.open)confirm.close();if(panel.open)panel.close();}});
  window.MathsidePhotoManagement={
    renderReviewControl(host,current,s){
      if(!host)return;host.replaceChildren();
      if(!current?.path||current.pdf||/\.pdf$/i.test(current.path)||!s)return;
      const button=document.createElement('button');button.type='button';button.className='ms82-danger ms82-small';
      button.textContent='Delete photo';button.disabled=s.status!=='graded'||s.resubmit_allowed||busy;
      if(button.disabled)button.title='Save the grade and finish any permitted resubmission before deleting.';
      button.onclick=()=>ask([{path:current.path}]);host.append(button);
      if(button.disabled){const note=document.createElement('small');note.textContent='Available after checking and resubmission is complete.';host.append(note);}
    }
  };
})();
