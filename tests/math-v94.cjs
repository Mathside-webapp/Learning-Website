const assert=require('node:assert/strict');
require('../js/question-tools.js');
const t=global.MathsideQuestionTools;
const examples=[
 ['2x + 5x','7x'],['3x^2 + 2x - x^2','2x^2+2x'],
 ['Evaluate 2.5 + 1.5','4'],['Evaluate \\frac{1}{2}+\\frac{1}{3}','5/6'],
 ['Evaluate 3^2','9'],['Simplify √72','6√2'],
 ['Solve for x: 3x - 5 = 10','5'],['Simplify x^3*x^4','x^7'],
 ['Find the discriminant of 2x²+3x+4=0','-23'],
 ['Find the radius of a circle with diameter 12','6'],
 ['Find the area of a rectangle with length 5 and width 8','40']
];
for(const [q,a] of examples){
 assert(t.equivalent(t.analyze(q)?.answer,a),q);
 const c=t.buildSuggestion(q,a);assert(c.ok,q+': '+c.reason);assert.equal(c.distractors.length,3);
 for(let i=0;i<c.distractors.length;i++){
  assert(!t.equivalent(c.distractors[i],a),q);
  for(let j=0;j<i;j++)assert(!t.equivalent(c.distractors[i],c.distractors[j]),q);
 }
 let last='';
 for(let j=0;j<20;j++){
  const p=t.makePractice(q,last);assert(p,q);
  assert(t.equivalent(t.analyze(p.prompt)?.answer,p.answer),p.prompt);
  assert.notEqual(p.prompt,last);assert(p.solution);last=p.prompt;
 }
}
assert(t.equivalent('1/2','0.5'));
assert(t.equivalent('√72','6√2'));
assert(t.equivalent('3x+4x','7x'));
assert(!t.equivalent('2*3x','23x'));
assert(!t.equivalent('√(72','6√2'));
assert(!t.equivalent('2x','7x'));
assert(!t.buildSuggestion('2x+5x','8x').ok);
assert(!t.buildSuggestion('unsupported text','1').ok);
assert.equal(t.makePractice('unsupported text'),null);
assert.equal(t.makePractice('1/0'),null);
assert.equal(t.makePractice('Find the radius of a circle with diameter 999999999999999999999'),null);
console.log('PASS V94: 11 mathematical examples, 220 generated practices, 33 unique distractors, unsafe/unsupported input rejection.');

const draft=t.buildSuggestion('An unrecognized question','3x');
assert(draft.ok&&draft.draft);assert.equal(draft.distractors.length,3);
assert(draft.distractors.every(x=>!t.equivalent(x,'3x')));
assert(!t.buildSuggestion('2x+5x','3x').ok);
console.log('PASS: draft algebra answer 3x, known incorrect key still refused.');
