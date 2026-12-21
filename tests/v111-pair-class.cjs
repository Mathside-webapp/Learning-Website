const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const privacy=read('js/privacy-v88.js'),app=read('js/app.js'),pt=read('js/v15-performance-tasks.js'),classes=read('js/v12-archive-features.js'),html=read('index.html'),sql=read('supabase/migrations/20261221_v111_pair_submission.sql'),sw=read('service-worker.js');
assert(privacy.includes('el.required=signup;el.disabled=false'));
assert(app.includes("!$('#msRegistrationTerms')?.checked || !$('#msRegistrationNotice')?.checked"));
assert(html.includes('grid-template-columns:22px minmax(0,1fr)'));
assert(pt.includes("performanceMode() === 'pair' && !legacyTeacherPair()"));
assert(pt.includes('mathside_pair_candidates'));assert(pt.includes('mathside_submit_pair'));assert(pt.includes('marks both of you as submitted'));
assert(sql.includes('for update;'));assert(sql.includes('mathside_private.student_in_section(a.section_id,partner)'));assert(sql.includes('mathside_private.has_saved_work(a.id,m.student_id)'));
assert(sql.includes('public.mathside_submissions.is_class_mirror'));assert(sql.includes('mathside_clear_student_pair_mirror'));
assert(html.includes('name="delete_class_accounts" value="keep" checked'));
assert(classes.includes("fresh.data || []"));assert(sql.includes('other.section_id<>p_section_id'));
for(const handler of ['confirmArchiveClassBtn','confirmArchiveAssignmentBtn']){
 const body=classes.slice(classes.indexOf("$('#"+handler+"')?.addEventListener"),classes.indexOf('\n  });',classes.indexOf("$('#"+handler+"')?.addEventListener")));
 assert(body.includes('await'));assert(!/exportClassRecord|downloadClassRecord|downloadPreparedClassRecord/.test(body));
}
for(const asset of ['js/app.js?v=114','js/privacy-v88.js?v=113','js/v15-performance-tasks.js?v=113','js/v12-archive-features.js?v=111']){assert(html.includes(asset));assert(sw.includes(asset));}
console.log('PASS V111 registration, pair atomicity contract, shared status, safe account choice, no auto-export, and cache wiring.');
