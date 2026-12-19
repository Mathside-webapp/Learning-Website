(async()=>{'use strict';
const show = (selector,value)=>document.querySelectorAll(selector).forEach(el=>{el.textContent=value});
document.getElementById('resetStorageNotice')?.addEventListener('click',()=>{try{localStorage.removeItem('mathside_storage_notice_v88');localStorage.removeItem('mathside_cookie_preferences_v90');document.getElementById('storageStatus').textContent='The notice will appear the next time you visit Mathside.'}catch{document.getElementById('storageStatus').textContent='Your browser does not allow changes to local storage.'}});
try{
 const c=window.MATHSIDE_CONFIG||{};
 if(!window.supabase||!c.SUPABASE_URL||!c.SUPABASE_PUBLISHABLE_KEY)return;
 const client=window.supabase.createClient(c.SUPABASE_URL,c.SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await client.from('mathside_privacy_configuration').select('approved,controller_name,privacy_email,policy_version,effective_date').eq('id',true).maybeSingle();
 if(error||!data?.approved)return;
 show('[data-policy-controller]',data.controller_name);
 document.querySelectorAll('[data-policy-contact]').forEach(el=>{const a=document.createElement('a');a.textContent=data.privacy_email;a.href='mailto:'+data.privacy_email;el.replaceChildren(a)});
 show('#policyPublication','Effective '+data.effective_date+' · Version '+data.policy_version);
}catch{}
})();
