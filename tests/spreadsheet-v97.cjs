const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const XLSX=require('../vendor/sheetjs-0.20.3.js');
const src=fs.readFileSync('js/app.js','utf8'),ctx={};
vm.createContext(ctx);vm.runInContext(src.slice(src.indexOf('function studentImportCell('),src.indexOf('// Security: use the already-loaded ExcelJS')),ctx);
const rows=[['School Form 1 (SF 1) School Register'],[],[],[],['LRN','','NAME (Last Name, First Name, Middle Name)','','','','Sex (M/F)'],[],['012345678901','','Example, Alex','','','','M'],['','','<=== TOTAL MALE'],['123456789012','','Example, Bea','','','','F'],['','','<=== TOTAL FEMALE']];
let wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),'SF1');
let response;const self={postMessage:r=>response=r};vm.runInNewContext(fs.readFileSync('js/spreadsheet-worker.js','utf8'),{self,XLSX,importScripts:()=>{},Uint8Array,Error});
for(const format of ['xls','xlsx']){
 self.onmessage({data:{action:'template',format}});assert(!response.error,response.error);let template=XLSX.read(response.buffer,{type:'array'});assert.equal(template.Sheets.Learners.A1.v,'Name');
 let bytes=XLSX.write(wb,{type:'array',bookType:format==='xls'?'biff8':'xlsx'});
 if(format==='xls'){self.onmessage({data:{action:'read',buffer:bytes}});assert(!response.error,response.error);ctx.rows=response.sheets[0].rows;}
 else ctx.rows=XLSX.utils.sheet_to_json(XLSX.read(bytes,{type:'array'}).Sheets.SF1,{header:1,raw:false,defval:'',blankrows:true});
 let records=vm.runInContext('extractStudentRecordsFromRows(rows)',ctx).records;
 assert.equal(records.length,2);assert.equal(records[0].lrn,'012345678901');assert.equal(records[1].gender,'Female');
}
const bytes=XLSX.write(wb,{type:'array',bookType:'xlsx'});self.onmessage({data:{action:'convert',buffer:bytes}});assert(!response.error,response.error);assert.equal(new Uint8Array(response.buffer)[0],0xd0);
const html=fs.readFileSync('index.html','utf8');for(const id of ['clearSubmissionBtn','allowResubmissionBtn','aria-label="Save grade"'])assert(html.includes(id));
console.log('PASS: real BIFF8 and OOXML learner templates, SF1 rows, leading-zero LRNs, and XLS conversion.');
