const env = name => Deno.env.get(name);
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
};
const reply = (body, status = 200) => Response.json(body, {headers, status});

async function post(url, key, body, extra = {}) {
  const response = await fetch(url, {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: {'Content-Type':'application/json', Authorization:'Bearer '+key, ...extra},
    body: JSON.stringify(body)
  });
  if (!response.ok) throw Error('Service unavailable');
  return response.json();
}

function rpc(name, data) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  return post(env('SUPABASE_URL')+'/rest/v1/rpc/mathside_help_'+name, key, data, {apikey:key});
}

async function mac(value) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(env('HELP_HMAC_KEY')),
    {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
}

const valid = (v, max=160) => typeof v === 'string' && v.trim() && v.length <= max;
const allow = (bucket_name, ceiling_count) => rpc('allow', {bucket_name, ceiling_count});

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null,{headers});
  if (request.method !== 'POST') return reply({},405);
  try {
    if (Number(request.headers.get('content-length')) > 4096) return reply({},413);
    const data = await request.json();
    if (data.action === 'status') {
      const configured = Boolean(env('HELP_HMAC_KEY') && env('SUPABASE_SERVICE_ROLE_KEY'));
      return reply({recover: configured && env('HELP_RECOVERY_ENABLED') === 'true'});
    }
    if (data.action !== 'recover') return reply({},400);
    if (!env('HELP_HMAC_KEY') || env('HELP_RECOVERY_ENABLED') !== 'true') return reply({},503);
    const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const scope = data.action+':';
    if (!await allow(scope+'total', 300) ||
        !await allow(scope+await mac('ip:'+ip), 8)) return reply({},429);

    const {fullName,grade,section,lrn,school} = data;
    if (![fullName,section,school].every(v=>valid(v)) || typeof grade !== 'string' ||
        !/^(?:[789]|1[012])$/.test(grade) || typeof lrn !== 'string' || !/^\d{12}$/.test(lrn)) return reply({},400);
    if (!await allow('name:'+await mac(fullName.toLowerCase().replace(/\s/g,'')), 6)) return reply({},429);
    const username = await rpc('username', {
      full_name:fullName, grade, section_name:section, learner_mac:await mac('lrn:'+lrn), school_name:school
    });
    return reply({username:typeof username === 'string' ? username : null});
  } catch {
    return reply({},503);
  }
});
