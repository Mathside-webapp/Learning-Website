const fs=require('node:fs'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8'),html=read('index.html'),css=read('css/actions-v118.css'),app=read('js/app.js'),photo=read('js/photo-management-v82.js');
const dialog=id=>html.match(new RegExp('<dialog[^>]*id="'+id+'"[^>]*>[\\s\\S]*?</dialog>'))?.[0]||'';
for(const id of ['registerLrnModal','accountsModal','resetPasswordsModal','resetPasswordsCompleteModal','classRecordExportModal','assignmentPreviewModal','deleteAssignmentModal','resubmissionConfirmModal','archiveAssignmentModal','clearSubmissionModal','archiveClassModal','deleteClassModal','studentResponseModal']) {
 assert.equal((dialog(id).match(new RegExp('data-close="'+id+'"','g'))||[]).length,1,id);
}
assert(dialog('reviewSubmissionModal').includes('grade-icon-action'),'inline review retains reachable cancel');
assert(dialog('deleteAssignmentModal').includes('ms-action-icon ms-ai-trash'));
assert(dialog('deleteClassModal').includes('ms-action-icon ms-ai-trash'));
assert(app.includes("button.setAttribute('aria-label', label)")&&app.includes('setDeleteLabel(`Delete from'));
assert(!photo.includes('controls.append(gear)')&&!photo.includes('gear.onclick'));
assert(photo.includes('renderReviewControl')&&photo.includes('MathsideR2.deletePhoto'));
for(const id of ['createClassBtn','postAssignmentBtn','postPerformanceTaskBtn'])assert(html.match(new RegExp('id="'+id+'"[^>]*><svg class="ms118-create-icon"')));
assert(css.includes('min-height:44px!important')&&css.includes('prefers-reduced-motion:reduce'));
for(const file of ['index.html','service-worker.js'])for(const asset of ['css/actions-v118.css?v=118','js/app.js?v=118','js/photo-management-v82.js?v=118','js/r2-storage.js?v=118'])assert(read(file).includes(asset));
console.log('PASS V118 flat creation buttons, 13 duplicate dismissals removed, accessible trash icon and storage shortcut removed without disabling photo cleanup.');
