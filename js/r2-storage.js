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
  // Client-side checks are a usability defense; the storage service must
  // independently enforce authentication, ownership, format and byte limits.
  async function validateUpload(bucket,path,file,explicit) {
    if (!file || typeof file.slice !== 'function' || !Number.isFinite(file.size) || file.size <= 0) throw new Error("Choose a non-empty file.");
    const max=bucket==="mathside-avatars"?5*1024*1024:10*1024*1024;
    if(file.size>max) throw new Error("This file exceeds the upload size limit.");
    const type=fileType(file,path,explicit).split(";")[0].trim().toLowerCase();
    const families=["image/jpeg","image/png","image/webp"];
    if(bucket!=="mathside-avatars") families.push("application/pdf");
    if(bucket==="mathside-assignment-images") families.push(extensionTypes.doc,extensionTypes.xls,extensionTypes.docx,extensionTypes.xlsx);
    if(!families.includes(type)) throw new Error("Unsupported file type. Choose a supported image or document.");
    const bytes=new Uint8Array(await file.slice(0,12).arrayBuffer());
    const begins=a=>a.every((v,i)=>bytes[i]===v);
    const valid=type==="image/jpeg"?begins([255,216,255]):type==="image/png"?begins([137,80,78,71,13,10,26,10]):type==="image/webp"?begins([82,73,70,70])&&bytes[8]===87&&bytes[9]===69&&bytes[10]===66&&bytes[11]===80:type==="application/pdf"?begins([37,80,68,70,45]):type.includes("openxmlformats")?begins([80,75,3,4]):begins([208,207,17,224,161,177,26,225]);
    if(!valid) throw new Error("File contents do not match the selected format.");
    return type;
  }
  function verifiedSignedResult(result) {
    if(result?.error) return result;
    try {
      const link=new URL(result?.data?.signedUrl);
      if(link.protocol!=="https:" || link.username || link.password) throw Error();
      return result;
    }catch{ return {data:null,error:new Error("The file service returned an invalid secure link.")}; }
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
    try {
      if(action==="upload") await validateUpload(bucket,path,opts?.body,opts?.contentType);
      const value={data:await request(action,bucket,path,opts),error:null};
      return action==="sign"?verifiedSignedResult(value):value;
    }
    catch(error) {
      // Old object paths remain supported. Never retry failed R2 uploads on
      // another provider, and never remove a submitted proof.
      if(error.code==="LEGACY_OBJECT") {
        const legacy=db.storage.from(bucket);
        if(action==="sign") return verifiedSignedResult(await legacy.createSignedUrl(path,Math.min(900,Number(opts?.extra?.seconds)||900)));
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
  async function transfer(file,bucket,path,token,signal,update) {
    await validateUpload(bucket,path,file);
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
