const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync('js/app.js','utf8');
const ctx={};vm.createContext(ctx);
vm.runInContext(src.slice(src.indexOf('function studentImportCell('),src.indexOf('// Security: use the already-loaded ExcelJS')),ctx);
const cases=[
 {rows:[['School Form 1'],['LRN','NAME (Last Name, First Name, Middle Name)','SEX'],['012345678901','Example, Alice','F'],['123456789012','Example, Bob','M'],['','Example, Charlie','M'],['TOTAL MALE','','']],expected:['012345678901','123456789012','']},
 {rows:[['LRN','Last Name','First Name','Middle Name','Gender'],['012345678901','Example','Alice','Q','Female']],expected:['012345678901']},
 {rows:[['Name','Gender'],['Example, Alice','Female']],expected:['']},
 {rows:[['LRN','Name','Gender'],['1234-56789012','Example, Alice','Female']],expected:['1234-56789012']}
];
for(const {rows,expected} of cases){ctx.rows=rows;const result=vm.runInContext('extractStudentRecordsFromRows(rows)',ctx);assert.deepEqual(Array.from(result.records,r=>r.lrn),expected);}
for(const value of ['012345678901','123456789012'])assert(ctx.looksLikeLrn(value));
for(const value of ['12345678901','1234567890123','1234-56789012','1.23456789012e11',''])assert(!ctx.looksLikeLrn(value));
assert(src.includes("action:'set_lrn'"));assert(src.includes("action:'lrn_status'"));
assert(src.includes('new Set(students.map(s=>s.lrn).filter(Boolean))'));
assert(!src.includes('Mathside does not store the LRN'));
const html=fs.readFileSync('index.html','utf8');assert(html.includes('id="registerLrnModal"'));assert(html.includes('LRN (12 digits, optional)'));
console.log('PASS: SF1 leading-zero, missing/invalid LRN, separate name columns, and manual validation checks.');
