import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.117.2";

const origin="https://mathside-webapp.pages.dev";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-supabase-api-version","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store","Content-Type":"application/json","Vary":"Origin"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
const failure=()=>reply({error:"Unable to sign in with this LRN and password. Check both, or ask your teacher."},401);
async function limitedJson(req:Request){
 const reader=req.body?.getReader();if(!reader)throw Error("Empty");
 const decoder=new TextDecoder();let size=0,body="";
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();throw Error("Too large");}body+=decoder.decode(value,{stream:true});}body+=decoder.decode();return JSON.parse(body);}finally{reader.releaseLock();}
}
async function hmac(secret:string,value:string){
 const e=new TextEncoder(); const key=await crypto.subtle.importKey("raw",e.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,e.encode(value))),b=>b.toString(16).padStart(2,"0")).join("");
}
Deno.serve(async(req:Request)=>{
 if(req.headers.get("origin") && req.headers.get("origin")!==origin)return reply({error:"Origin not allowed."},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 let body:any;try{body=await limitedJson(req);}catch{return reply({error:"Invalid request."},400);}
 const lrn=typeof body?.lrn==="string"?body.lrn.trim():"";
 const password=typeof body?.password==="string"?body.password:"";
 if(!/^\d{12}$/.test(lrn)||!password||password.length>1024)return reply({error:"Enter a 12-digit LRN and your current password."},400);
 const url=Deno.env.get("SUPABASE_URL"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),anon=Deno.env.get("SUPABASE_ANON_KEY");
 if(!url||!service||!anon)return reply({error:"Sign-in temporarily unavailable."},503);
 const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
 try{
  const admin=createClient(url,service,opts),client=createClient(url,anon,opts);
  const bucket=await hmac(service,"mathside-lrn-signin:"+lrn);
  const {data:allowed,error:limitError}=await admin.rpc("mathside_lrn_signin_attempt",{p_bucket:bucket});
  if(limitError)return reply({error:"Sign-in temporarily unavailable."},503);
  if(!allowed)return reply({error:"Too many attempts. Wait 10 minutes before trying again."},429);
  // Registration data remains private: never return an account identifier before verifying the password.
  const {data:record,error:lookupError}=await admin.from("mathside_student_lrns").select("student_id,mathside_profiles!inner(role)").eq("lrn",lrn).eq("mathside_profiles.role","student").maybeSingle();
  if(lookupError)return reply({error:"Sign-in temporarily unavailable."},503);
  const id=record?.student_id;
  const {data:userData,error:userError}=await admin.auth.admin.getUserById(id||"00000000-0000-4000-8000-000000000000");
  const email=id&&!userError&&userData.user?.id===id&&userData.user.email?userData.user.email:"missing-"+bucket+"@students.mathside.invalid";
  const {data,error}=await client.auth.signInWithPassword({email,password});
  if(error||!id||data.user?.id!==id||!data.session)return failure();
  return reply({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
 }catch{return reply({error:"Sign-in temporarily unavailable."},503);}
});
