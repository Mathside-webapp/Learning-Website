/* Mathside R2 adapter — private uploads through authenticated Edge Function.
 * Existing Supabase Storage objects remain readable using their existing RLS.
 * No R2 secrets or service-role keys are ever sent to the browser.
 */
(() => {
  "use strict";
  const extensionTypes = { jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",
    pdf:"application/pdf",doc:"application/msword",xls:"application/vnd.ms-excel",
    docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
  function endpoint(action,bucket,path,extra={}) {
    const url = new URL(config.SUPABASE_URL.replace(/\/$/,"")+"/functions/v1/mathside-storage");
    for(const [k,v] of Object.entries({action,bucket,path,...extra})) url.searchParams.set(k,String(v));
    return url.href;
  }
  function fileType(file,path,explicit) {
    const type=explicit||file.type;
    return type && type!=="application/octet-stream" ? type : (extensionTypes[path.split(".").pop().toLowerCase()]||"application/octet-stream");
  }
  async function accessToken() {
    const {data,error}=await db.auth.getSession();
    if(error||!data?.session?.access_token) throw new Error("Sign in again to access your files.");
    return data.session.access_token;
  }
  function headers(token,contentType) {
    return {apikey:config.SUPABASE_PUBLISHABLE_KEY,Authorization:"Bearer "+token,
      ...(contentType?{"Content-Type":contentType}:{})};
  }
  async function request(action,bucket,path,opts={}) {
    const token=await accessToken();
    const response=await fetch(endpoint(action,bucket,path,opts.extra),{
      method:"POST",headers:headers(token,opts.body?fileType(opts.body,path,opts.contentType):undefined),body:opts.body,
      cache:"no-store"
    });
    if(!response.ok) {
      const body=await response.json().catch(()=>({}));
      const raw=String(body.error||body.message||"Storage request failed. Please try again.");
      const error=new Error(/supabase|cloudflare|\bR2\b|edge function|sql migration/i.test(raw)
        ? (body.code==="DELETE_PENDING"?"Photo removed; cleanup is pending. Retry from Storage Management.":"The file service is temporarily unavailable. Please try again or contact your administrator.")
        :raw);
      error.code=body.code;
      error.status=response.status;
      throw error;
    }
    return action==="download" ? response.blob() : response.json();
  }
  async function result(action,bucket,path,opts) {
    try { return {data:await request(action,bucket,path,opts),error:null}; }
    catch(error) {
      // Old object paths remain supported. Never retry failed R2 uploads on
      // another provider, and never remove a submitted proof.
      if(error.code==="LEGACY_OBJECT") {
        const legacy=db.storage.from(bucket);
        if(action==="sign") return legacy.createSignedUrl(path,Math.min(900,Number(opts?.extra?.seconds)||900));
        if(action==="download") return legacy.download(path);
        if(action==="remove"&&bucket!=="mathside-submission-proofs") return legacy.remove([path]);
      }
      return {data:null,error};
    }
  }
  function from(bucket) {
    return {
      upload(path,file,options={}) {
        return result("upload",bucket,path,{body:file,contentType:options.contentType});
      },
      createSignedUrl(path,seconds=900) { return result("sign",bucket,path,{extra:{seconds}}); },
      download(path) { return result("download",bucket,path); },
      async remove(paths) {
        if(bucket==="mathside-submission-proofs") return {data:[],error:null,retained:true};
        const removed=[];
        for(const path of [...new Set((paths||[]).filter(Boolean))]) {
          const item=await result("remove",bucket,path);
          if(item.error) return {data:removed,error:item.error};
          removed.push(item.data);
        }
        return {data:removed,error:null};
      }
    };
  }
  function transfer(file,bucket,path,token,signal,update) {
    return new Promise((resolve,reject)=>{
      if(signal.aborted) return reject(new DOMException("Upload cancelled","AbortError"));
      const xhr=new XMLHttpRequest();
      xhr.open("POST",endpoint("upload",bucket,path));
      for(const [name,value] of Object.entries(headers(token,fileType(file,path)))) xhr.setRequestHeader(name,value);
      xhr.timeout=120000;
      xhr.upload.onprogress=(e)=>{if(e.lengthComputable) update(e.loaded/e.total);};
      xhr.onload=()=>{
        if(xhr.status>=200&&xhr.status<300) return resolve();
        let msg="Upload failed. Check your photo and try again.";
        try { msg=JSON.parse(xhr.responseText).error||msg; } catch{}
        reject(new Error(msg));
      };
      xhr.onerror=xhr.ontimeout=()=>reject(new Error("Network request failed"));
      xhr.onabort=()=>reject(new DOMException("Upload cancelled","AbortError"));
      const cancel=()=>xhr.abort();
      signal.addEventListener("abort",cancel,{once:true});
      xhr.onloadend=()=>signal.removeEventListener("abort",cancel);
      xhr.send(file);
    });
  }
  window.MathsideR2={from,transfer,
    listPhotos(filters={}) { return request("list-photos","mathside-submission-proofs","",{extra:filters}); },
    deletePhoto(path) { return request("delete-photo","mathside-submission-proofs",path); },
    cleanupArchive() { return request("cleanup-archive","mathside-submission-proofs",""); },
    cleanupProfile() { return request("cleanup-profile","mathside-avatars",""); },
    checkCleanup(kind="archive") { return request(kind==="avatar"?"cleanup-profile":"cleanup-archive",kind==="avatar"?"mathside-avatars":"mathside-submission-proofs","",{extra:{check:1}}); }
  };
})();
function mathsideStorage(bucket) { return window.MathsideR2.from(bucket); }
