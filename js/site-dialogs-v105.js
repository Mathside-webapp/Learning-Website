/* Mathside accessible, asynchronous site dialogs. Browser/OS permissions remain native. */
(()=>{
'use strict';
let dialog, active=null, serial=0;
function ensure(){
 if(dialog)return dialog;
 dialog=document.createElement('dialog');
 dialog.id='ms105Dialog';dialog.className='modal message-modal ms105-dialog';
 dialog.setAttribute('aria-labelledby','ms105Title');dialog.setAttribute('aria-describedby','ms105Text');
 dialog.innerHTML='<div class="modal-box message-box ms105-box"><div class="ms119-message-head"><div class="message-icon ms105-icon" aria-hidden="true"></div><button class="ms105-x ms119-popup-close" type="button" aria-label="Close" title="Close"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><div class="ms105-eyebrow">MATHSIDE • NOTICE</div><h2 id="ms105Title"></h2><p id="ms105Text"></p><div class="ms105-copy" hidden><label for="ms105Value">Mathside link</label><input id="ms105Value" readonly type="url" autocomplete="off"><p role="status" class="ms105-copy-status"></p></div><div class="ms105-actions"><button type="button" class="ms105-cancel btn btn-light"></button><button type="button" class="ms105-accept btn btn-orange"></button></div></div>';
 document.body.append(dialog);
 dialog.querySelector('.ms105-x').addEventListener('click',()=>finish(false));
 dialog.querySelector('.ms105-cancel').addEventListener('click',()=>finish(false));
 dialog.querySelector('.ms105-accept').addEventListener('click',async()=>{
  if(!active)return;
  if(active.mode!=='copy'){finish(true);return}
  const token=active.token,input=dialog.querySelector('#ms105Value');
  try{await navigator.clipboard.writeText(input.value);if(active?.token===token){dialog.querySelector('.ms105-copy-status').textContent='Link copied.';}}
  catch{if(active?.token===token){input.focus();input.select();dialog.querySelector('.ms105-copy-status').textContent='Select and copy the link using your browser or keyboard.';}}
 });
 dialog.addEventListener('cancel',e=>{e.preventDefault();finish(false)});
 dialog.addEventListener('close',()=>{if(active&&!dialog.open)finish(false)});
 return dialog;
}
function finish(value){
 const item=active;if(!item)return;
 active=null;
 if(dialog.open)dialog.close();
 dialog.querySelector('#ms105Value').value='';
 if(item.focus?.isConnected)try{item.focus.focus({preventScroll:true})}catch{}
 item.resolve(Boolean(value));
}
function present(options,mode){
 if(active)return Promise.resolve(false);
 const d=ensure(),focus=document.activeElement;
 const title=d.querySelector('#ms105Title'),message=d.querySelector('#ms105Text'),cancel=d.querySelector('.ms105-cancel'),accept=d.querySelector('.ms105-accept');
 d.dataset.tone=options.tone==='danger'?'danger':'notice';
 d.querySelector('.ms105-icon').textContent=mode==='copy'?'↗':options.tone==='danger'?'!':'!';
 d.querySelector('.ms105-eyebrow').textContent=options.tone==='danger'?'MATHSIDE • IMPORTANT':'MATHSIDE • NOTICE';
 title.textContent=String(options.title||'Please check');message.textContent=String(options.message||'');
 const copy=d.querySelector('.ms105-copy');copy.hidden=mode!=='copy';
 d.querySelector('#ms105Value').value=mode==='copy'?String(options.value||''):'';
 d.querySelector('.ms105-copy-status').textContent='';
 cancel.hidden=mode!=='confirm';cancel.textContent=options.cancelLabel||'Cancel';
 accept.hidden=mode==='notice';d.querySelector('.ms105-actions').hidden=mode==='notice';
 accept.textContent=mode==='copy'?'Copy link':options.acceptLabel||(mode==='notice'?'Close':'Continue');
 return new Promise(resolve=>{
  active={resolve,focus,mode,token:++serial};
  try{d.showModal();(mode==='confirm'?cancel:d.querySelector('.ms105-x')).focus({preventScroll:true});}
  catch{finish(false);}
 });
}
window.MathsideDialog={
 ask:options=>present(options,'confirm'),
 notice:options=>present(options,'notice'),
 copyLink:(message,value)=>present({title:'Open in Safari',message,value},'copy'),
 dismiss:()=>finish(false)
};
})();
