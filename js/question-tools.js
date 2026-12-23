/* Mathside question presentation helpers. No score or answer-key changes. */
(function (root) {
  'use strict';
  function hashString(value) {
    let h = 2166136261;
    for (const char of String(value || '')) {
      h ^= char.charCodeAt(0);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  function randomFrom(seed) {
    let s = seed >>> 0;
    return function () {
      s += 0x6D2B79F5;
      let t = s;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function shuffleArray(rows, seed) {
    const copy = rows.slice();
    const rng = randomFrom(hashString(seed));
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  function studentQuestionOrder(questions, assignmentId, studentId, enabled) {
    // Student + assignment make a repeatable order across refreshes, drafts and resubmissions.
    if (!enabled || questions.length < 2 || !studentId) return questions.slice();
    return shuffleArray(questions, `mathside-qorder-v1|${assignmentId}|${studentId}`);
  }
  function studentOptionOrder(question, assignmentId, studentId) {
    // Shuffle within ONE question. Including question.id prevents distractors
    // moving between questions or being associated with the wrong answer key.
    const options = Array.isArray(question?.options) ? question.options.slice() : [];
    if (options.length < 2 || !question?.id || !assignmentId || !studentId) return options;
    return shuffleArray(options, `mathside-option-order-v1|${assignmentId}|${question.id}|${studentId}`);
  }
  function parseNumber(text) {
    const value = String(text || '').trim().replace(/,/g, '');
    const fraction = value.match(/^(-?\d+)\s*\/\s*(-?\d+)$/);
    if (fraction && +fraction[2] !== 0) return +fraction[1] / +fraction[2];
    const plain = value.match(/^(?:x\s*=\s*)?([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/i);
    return plain ? +plain[1] : null;
  }
  function formatNumber(n, original) {
    if (!Number.isFinite(n)) return '';
    const fixed = +n.toFixed(4);
    if (original && /^\s*[+-]?\d+\s*\/\s*\d+\s*$/i.test(original)) {
      const v = Math.round(fixed * 1000);
      for (let denom = 2; denom <= 20; denom++) {
        const num = Math.round(fixed * denom);
        if (Math.abs(num / denom - fixed) < 0.00001) return `${num}/${denom}`;
      }
    }
    return /^\s*x\s*=/i.test(original || '') ? `x = ${fixed}` : String(fixed);
  }
  function getMathExpressions(question) {
    return String(question || '')
      .replace(/\\times|\\cdot/g, '*').replace(/[×·]/g, '*')
      .replace(/[÷]/g, '/').replace(/\u2212/g, '-')
      .replace(/[?]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function buildSuggestion(questionText, correctAnswer) {
    const correct = String(correctAnswer || '').trim();
    const question = getMathExpressions(questionText);
    if (!correct || !question) return { ok: false, reason: 'Enter the question and its correct answer first.' };
    const number = parseNumber(correct);
    let candidates = [];
    let reason = '';
    if (number !== null && Number.isFinite(number)) {
      const flat = question.replace(/\s+/g, '');
      // One-step/two-step linear equations: ax + b = c.
      const equation = flat.match(/([+-]?\d*(?:\.\d+)?)x([+-]\d+(?:\.\d+)?)?=([+-]?\d+(?:\.\d+)?)(?:$|[^\d.])/i);
      if (equation) {
        const coefficient = equation[1] === '-' ? -1 : equation[1] === '' || equation[1] === '+' ? 1 : +equation[1];
        const constant = +(equation[2] || 0);
        const right = +equation[3];
        const solved = (right - constant) / coefficient;
        if (coefficient === 0 || Math.abs(solved - number) > 0.0001) return { ok: false, reason: 'The correct answer does not match the equation. Check the answer key first.' };
        candidates = [(right + constant) / coefficient, right - constant, right / coefficient, (right - constant) / -coefficient, right + constant];
        reason = 'Common equation-solving mistakes (signs, moving terms, division)';
      }
      // Arithmetic statistics: use common mean/median/range mistakes as distractors.
      if (!candidates.length && /\b(mean|average|arithmetic mean)\b/i.test(question)) {
        const quantities = question.match(/-?\d+(?:\.\d+)?/g)?.map(Number) || [];
        if (quantities.length >= 3 && quantities.length <= 15) {
          const sum = quantities.reduce((a, b) => a + b, 0);
          const mean = sum / quantities.length;
          if (Math.abs(mean - number) <= 0.02) {
            const sorted = quantities.slice().sort((a, b) => a - b);
            const mid = Math.floor(sorted.length / 2);
            const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
            candidates = [median, sum, Math.max(...quantities) - Math.min(...quantities), sum / (quantities.length - 1), sum / (quantities.length + 1)];
            reason = 'Common mistakes with the mean, median, range, and number of values';
          }
        }
      }
      // Basic expression with two numbers (including a visible calculation in a word problem).
      if (!candidates.length) {
        const expression = flat.match(/([+-]?\d+(?:\.\d+)?)([+*/^-])([+-]?\d+(?:\.\d+)?)/);
        if (expression) {
          const a = +expression[1], b = +expression[3];
          const operation = expression[2];
          const actual = operation === '+' ? a + b : operation === '-' ? a - b : operation === '*' ? a * b : b ? a / b : NaN;
          if (Number.isFinite(actual) && Math.abs(actual - number) < 0.0001) {
            candidates = [a + b, a - b, a * b, b ? a / b : NaN, b - a, number * -1];
            reason = 'Common operation mistakes';
          }
        }
      }
      if (!candidates.length) {
        // Numeric distractors are suggestions, not a claim of semantic correctness.
        const step = Math.abs(number) < 1 ? 0.25 : Number.isInteger(number) ? 1 : 0.5;
        candidates = [number + step, number - step, -number, number + 2 * step, number - 2 * step, number * 2, number / 2];
        reason = 'Nearby numerical answers (review mathematical plausibility)';
      }
      // The correct answer belongs to the TEACHER, not the suggestion engine.
      // Return only three distinct, incorrect distractors for A-C.
      const values = [];
      candidates.map(n => formatNumber(n, correct)).filter(Boolean).forEach(value => {
        if (values.length < 3 && parseNumber(value) !== number && !values.some(item => item.toLowerCase() === value.toLowerCase())) values.push(value);
      });
      let k = 1;
      while (values.length < 3 && k <= 8) {
        const candidate = formatNumber(number + (k * (number < 0 ? -1 : 1)), correct);
        if (!values.includes(candidate)) values.push(candidate);
        k += 1;
      }
      if (values.length !== 3) return { ok: false, reason: 'Could not generate three distinct incorrect choices. Add them manually.' };
      return { ok: true, distractors: shuffleArray(values, `distractors|${question}|${correct}`), reason };
    }
    // Closed-domain conceptual terms; never fabricate distractors for arbitrary prose.
    const categories = [
      ['mean', 'median', 'mode', 'range'],
      ['linear', 'quadratic', 'exponential', 'logarithmic'],
      ['addition', 'subtraction', 'multiplication', 'division'],
      ['integer', 'rational', 'irrational', 'natural'],
      ['acute', 'obtuse', 'right', 'straight'],
      ['true', 'false']
    ];
    const group = categories.find(items => items.includes(correct.toLowerCase()) && (items.some(item => question.toLowerCase().includes(item)) || /which|identify|classify|type|measure|statement|property/i.test(question)));
    if (group && group.length >= 4) {
      const distractors = group.filter(item => item !== correct.toLowerCase()).map(item => item.charAt(0).toUpperCase() + item.slice(1));
      if (distractors.length === 3) return { ok: true, distractors: shuffleArray(distractors, `distractors-concept|${question}|${correct}`), reason: 'Related concepts from a supported mathematics category' };
    }
    if (group && group.length < 4) return { ok: false, reason: 'True/False has only two valid choices. Enter those two manually instead of generating three incorrect options.' };
    return { ok: false, reason: 'This answer needs teacher-written choices. Automatic suggestions support numerical mathematics and selected concept categories; no unverified choices were generated.' };
  }
  // V94: bounded, exact-arithmetic question analysis. No eval or student grade writes.
  function normalizedMath(raw) {
    let s=String(raw??'').trim().replace(/\\\(|\\\)|\\\[|\\\]|\\left|\\right|\\,/g,'')
      .replace(/\\(?:cdot|times)|[×·]/g,'*').replace(/\\div|÷/g,'/').replace(/[−–]/g,'-')
      .replace(/\\sqrt\s*\{(\d+)\}/g,'√$1')
      .replace(/\\(?:dfrac|tfrac|frac)\s*\{([+-]?\d+)\}\s*\{([+-]?\d+)\}/g,'($1/$2)')
      .replace(/\^\{([+-]?\d+)\}/g,'^$1');
    return s.replace(/\$|\\(?:;|!|quad\b|displaystyle\b)/g,'')
      .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,t=>'^'+[...t].map(c=>'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join(''))
      .replace(/\\(?:dfrac|tfrac|frac)\s*\{([a-z]\^\d+)\}\s*\{([a-z]\^\d+)\}/gi,'$1/$2')
      .replace(/√\s*(?=\d)/g,'√');
  }
  const gcd=(a,b)=>{a=Math.abs(a);b=Math.abs(b);while(b){[a,b]=[b,a%b]}return a||1};
  function rational(n,d=1){if(!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||d===0||Math.abs(n)>1e10||Math.abs(d)>1e10)throw Error('Outside supported exact range');if(d<0){n=-n;d=-d}const g=gcd(n,d);return [n/g,d/g]}
  const plus=(a,b)=>rational(a[0]*b[1]+b[0]*a[1],a[1]*b[1]);
  const neg=a=>[-a[0],a[1]],minus=(a,b)=>plus(a,neg(b)),times=(a,b)=>rational(a[0]*b[0],a[1]*b[1]),divide=(a,b)=>rational(a[0]*b[1],a[1]*b[0]);
  const show=a=>a[1]===1?String(a[0]):a[0]+'/'+a[1], equal=(a,b)=>a[0]===b[0]&&a[1]===b[1];
  function decimal(s){if(!/^\d+(?:\.\d{1,6})?$|^\.\d{1,6}$/.test(s))throw Error('bad number');let [a,b='']=s.split('.');return rational(Number((a||'0')+b),10**b.length)}
  function exactArithmetic(source){
    const s=String(source).replace(/\s+/g,'');
    if(!s||s.length>120||!/^[0-9.+*/^()-]+$/.test(s))return null;
    let k=0,depth=0;
    const atom=()=>{if(s[k]==='('){if(++depth>12)throw Error('depth');k++;const v=expr();if(s[k++]!==')')throw Error('parenthesis');depth--;return v}const m=s.slice(k).match(/^(?:\d+(?:\.\d+)?|\.\d+)/);if(!m)throw Error('number');k+=m[0].length;return decimal(m[0])};
    const power=()=>{let a=atom();if(s[k]==='^'){k++;let b=unary();if((!a[0]&&!b[0])||b[1]!==1||Math.abs(b[0])>10)throw Error('exponent');let ans=[1,1];for(let n=0;n<Math.abs(b[0]);n++)ans=times(ans,a);if(b[0]<0)ans=divide([1,1],ans);return ans;}return a};
    const unary=()=>{if(s[k]==='+'){k++;return unary()}if(s[k]==='-'){k++;return neg(unary())}return power()};
    const term=()=>{let a=unary();while(s[k]==='*'||s[k]==='/'){const op=s[k++],b=unary();a=op==='*'?times(a,b):divide(a,b)}return a};
    const expr=()=>{let a=term();while(s[k]==='+'||s[k]==='-'){const op=s[k++],b=term();a=op==='+'?plus(a,b):minus(a,b)}return a};
    try{const a=expr();return k===s.length?a:null}catch{return null}
  }
  function poly(raw) {
    const s=String(raw).replace(/\s+/g,'').replace(/(\d)\*(?=[a-z])/gi,'$1');
    if(!s||s.length>100||!/^[-+\da-z.^/]+$/i.test(s))return null;
    const terms=s.match(/[+-]?[^+-]+/g);if(!terms||terms.join('')!==s)return null;
    const map=new Map();let variable='';
    try{for(const t of terms){const m=t.match(/^([+-]?)(\d+(?:\.\d+)?(?:\/\d+)?|\.\d+)?([a-z])?(?:\^(\d+))?$/i);
      if(!m||(!m[2]&&!m[3])||(!m[3]&&m[4]))return null;
      const v=(m[3]||'').toLowerCase();if(v&&variable&&v!==variable)return null;if(v)variable=v;
      const power=v?Number(m[4]??1):0;if(!Number.isInteger(power)||power<0||power>12)return null;
      let c=m[2]?exactArithmetic(m[2]):[1,1];if(!c)return null;if(m[1]==='-')c=neg(c);
      map.set(power,plus(map.get(power)||[0,1],c));
    }}catch{return null}
    return {variable,map};
  }
  function polyText(p){let out='';for(const [e,c] of [...p.map].sort((a,b)=>b[0]-a[0])){if(!c[0])continue;const abs=rational(Math.abs(c[0]),c[1]);const coef=e&&equal(abs,[1,1])?'':show(abs);const part=coef+(e?p.variable+(e===1?'':'^'+e):'');out+=(c[0]<0?'-':out?'+':'')+part;}return out||'0'}
  function radical(raw){const m=String(raw).replace(/\s+/g,'').replace(/sqrt(?=\(?\d)/ig,'√').match(/^([+-]?\d*)\*?√(?:\((\d+)\)|(\d+))$/);if(!m)return null;
    let a=m[1]==='-'?-1:m[1]==='+'||!m[1]?1:Number(m[1]),n=Number(m[2]??m[3]);if(!Number.isSafeInteger(a)||Math.abs(a)>1e5||!Number.isInteger(n)||n<0||n>1e6)return null;
    if(!n||!a)return {key:'n:0',text:'0'};for(let k=Math.floor(Math.sqrt(n));k>1;k--){if(n%(k*k)===0){a*=k;n/=k*k;break}}
    return n===1?{key:'n:'+a,text:String(a)}:{key:'r:'+a+':'+n,text:(a===1?'':a===-1?'-':a)+'√'+n};
  }
  // Compare unordered real roots while keeping single-answer checks strict.
  function rootKey(raw){
    let t=normalizedMath(raw).trim().toLowerCase().replace(/\\pm|\+\/-/g,'±')
      .replace(/sqrt\s*\((\d+)\)/g,'√$1').replace(/sqrt(?=\d)/g,'√')
      .replace(/^x\s*=\s*/,'').replace(/^\\?\{(.*)\\?\}$/,'$1').replace(/\\$/,'');
    const pm=t.match(/^(.*?)±\s*(.+)$/);
    const parts=pm?[pm[1]+'+'+pm[2],pm[1]+'-'+pm[2]]:t.split(/\s*(?:[,;]|\bor\b|\band\b)\s*/);
    if(parts.length!==2)return null;
    const keys=parts.map(a=>{
      const v=a.replace(/^x\s*=\s*/,'').replace(/\s+/g,'');
      const n=exactArithmetic(v);
      if(n)return 'n:'+show(n);
      const r=radical(v);
      if(r)return r.key;
      const pair=v.match(/^([+-]?\d+)([+-]\d*√\d+)$/);
      if(!pair)return null;
      const term=radical(pair[2]);
      return term?.key.startsWith('r:')?Number(pair[1])+'|'+term.key:null;
    });
    return keys.every(Boolean)?'roots:'+keys.sort().join(';'):null;
  }
  function equationModel(f){
    const body=f.replace(/^(?:solve(?:forx)?|find(?:the)?(?:real)?(?:roots|solutions)(?:of|for)?|find(?:the)?valueofx)(?:intherealnumbersystem|overthereals|inr)?:?/,'');
    if(!body.includes('=')||body.split('=').length!==2)return null;
    if(/x\^0/.test(body))return null;
    const [left,right]=body.split('=').map(poly);
    if(!left||!right||[left,right].some(p=>p.variable&&p.variable!=='x'||[...p.map.keys()].some(k=>k>2)))return null;
    const [a,b,c]=[2,1,0].map(k=>{
      const [n,d]=minus(left.map.get(k)||[0,1],right.map.get(k)||[0,1]);
      if(d!==1||Math.abs(n)>400)throw Error('Outside template');
      return n;
    });
    if(!a)return b&&right.variable&&left.variable?{type:'both-sides',b,c,answer:show(rational(-c,b))}:null;
    const D=b*b-4*a*c,base={a,b,c};
    if(D<0)return {...base,type:'negative-discriminant',answer:'No real solution'};
    const d=Math.sqrt(D);
    if(!d)return {...base,type:'double-root',answer:show(rational(-b,2*a))};
    if(Number.isInteger(d)){
      const roots=[-d,d].map(v=>show(rational(-b+v,2*a)));
      return {...base,type:b?'two-roots':'square-roots',answer:roots.join(', ')};
    }
    // Keep the same real-root category when the source has irrational roots.
    const center=show(rational(-b,2*a)),den=2*Math.abs(a);
    const offset=D/(den*den);
    const answer=Number.isInteger(offset)&&!center.includes('/')?(+center?center+' ':'')+'± '+radical('√'+offset).text:
      '('+(-b)+' ± √'+D+')/('+(2*a)+')';
    return {...base,type:'surd-roots',answer};
  }
  function canonical(raw){
    const roots=rootKey(raw);if(roots)return roots;
    const s=normalizedMath(raw).trim().replace(/^x\s*=\s*/i,'').replace(/\s+/g,'');
    if(/^(?:norealsolutions?|norealroots?|nosolution|nosolutions|∅|\\emptyset|\\varnothing)$/.test(s.toLowerCase()))return 'no-real-solution';
    const n=exactArithmetic(s);if(n)return 'n:'+show(n);
    const r=radical(s);if(r)return r.key;
    const p=poly(s);if(p){const t=polyText(p);return /[a-z]/i.test(t)?'p:'+t:'n:'+t;}
    return null;
  }
  function equivalent(a,b){const x=canonical(a),y=canonical(b);return x!==null&&y!==null&&x===y}
  function analyze(raw){try{return analyzeInternal(raw)}catch{return null}}
  function analyzeInternal(raw){
    let s=normalizedMath(raw).toLowerCase().trim().replace(/[?!.]+$/,'').trim();
    s=s.replace(/^(?:what is|calculate|compute|evaluate|simplify(?: the (?:following )?(?:radical|expression))?|combine(?: the)? like terms|add(?: the)? polynomials|subtract(?: the)? polynomials)\s*[: ]\s*/,'').trim();
    let f=s.replace(/\s+/g,'').replace(/^(\w+)\^(\d+)(?=[a-z]\^)/,'$1^$2*')
      .replace(/^sqrt\((\d+)\)$/,'√$1').replace(/^sqrt(\d+)$/,'√$1');
    const pow=f.match(/^\(([a-z])\^(\d+)\)\^(\d+)$/);
    if(pow&&+pow[2]>0&&+pow[3]>0&&pow[2]*pow[3]<=12)
      return {type:'power-of-power',v:pow[1],a:+pow[2],b:+pow[3],answer:pow[1]+'^'+pow[2]*pow[3]};
    const sum=f.match(/^(\d*)√(\d+)([+-])(\d*)√(\d+)$/);
    if(sum){
      const terms=[sum[1]+'√'+sum[2],sum[3]+sum[4]+'√'+sum[5]].map(t=>radical(t)?.key.split(':'));
      if(terms.every(t=>t?.[0]==='r')&&terms[0][2]===terms[1][2]){
        const k=+terms[0][1]+Number(terms[1][1]);
        return {type:'like-radicals',expr:f,op:sum[3],answer:radical(k+'√'+terms[0][2]).text};
      }
    }
    f=f.replace(/^solvethe(?:quadratic)?equation:?/,'').replace(/^findthe(?:real)?rootsofthe(?:quadratic)?equation:?/,'');
    const number=exactArithmetic(f);if(number&&/[+*/^−-]/.test(f.replace(/^[+-]/,'')))return {type:'arithmetic',expr:f,answer:show(number),reason:'Arithmetic operation and sign errors'};
    const rad=radical(f);if(rad&&/^√(?:\d+|\(\d+\))$/.test(f))return {type:'radical',radicand:Number(f.match(/\d+\)?$/)[0].replace(/\)/g,'')),answer:rad.text,reason:'Common square-factor errors'};
    const q=f.replace(/^solve(?:forx)?(?:intherealnumbersystem|overthereals)?:?/,'').match(/^x\^2([+-]\d+)=0$/);
    if(q&&Number.isSafeInteger(+q[1])&&Math.abs(+q[1])<=10000&&+q[1]>0)return {type:'quadratic-no-real',c:+q[1],answer:'No real solution'};
    const eq=f.replace(/^solve(?:forx)?:?/,'').match(/^([+-]?\d*)x([+-]\d+)?=([+-]?\d+)$/);
    if(eq){const a=eq[1]==='-'?-1:eq[1]==='+'||!eq[1]?1:+eq[1],b=+(eq[2]||0),c=+eq[3];try{if(a)return {type:'linear',a,b,c,answer:show(rational(c-b,a)),reason:'Sign and division errors'}}catch{}return null}
    const equation=equationModel(f);if(equation)return equation;
    const exp=f.match(/^([a-z])\^(\d+)([*/])\1\^(\d+)$/);
    if(exp&&+exp[2]<=12&&+exp[4]<=12){const a=+exp[2],b=+exp[4],power=exp[3]==='*'?a+b:a-b;if(power>=0&&power<=12)return {type:'exponent',v:exp[1],a,b,op:exp[3],answer:power===0?'1':exp[1]+(power===1?'':'^'+power),reason:'Adding, subtracting or multiplying exponents'};}
    const polynomial=poly(f);if(polynomial&&polynomial.variable&&/[+-]/.test(f.slice(1))){const terms=f.match(/[+-]?[^+-]+/g);return {type:'polynomial',p:polynomial,expr:f,terms,answer:polyText(polynomial),reason:'Combining coefficients and powers incorrectly'};}
    const disc=f.match(/^(?:find|compute|calculate|determine)?(?:the)?discriminant(?:of|for)?:?([+-]?\d*)x\^2([+-]\d*)x([+-]\d+)=0$/);
    if(disc){const coeff=x=>x==='-'?-1:x==='+'||!x?1:+x;const a=coeff(disc[1]),b=coeff(disc[2]),c=+disc[3];if(a&&[a,b,c].every(x=>Number.isSafeInteger(x)&&Math.abs(x)<1000))return {type:'discriminant',a,b,c,answer:String(b*b-4*a*c),reason:'Errors in b² − 4ac'};}
    const diameter=s.match(/^(?:find |calculate )?(?:the )?radius of (?:a )?circle (?:with |whose )?diameter(?: is| =)?\s*(\d+)(?:\s*(?:cm|m|units))?$/);
    if(diameter)return {type:'circle-radius',d:+diameter[1],answer:show(rational(+diameter[1],2)),reason:'Confusing radius and diameter'};
    const rect=s.match(/^(?:find )?(?:the )?area of (?:a )?rectangle (?:with )?length\s*=?\s*(\d+)\s*(?:and|,)\s*width\s*=?\s*(\d+)$/);
    if(rect)return {type:'rectangle',a:+rect[1],b:+rect[2],answer:String(+rect[1]*+rect[2]),reason:'Confusing area and perimeter'};
    return null;
  }
  const integer=(n)=>[n,1];
  function verifiedSuggestions(question,correctAnswer){try{return verifiedSuggestionsInternal(question,correctAnswer)}catch{return {ok:false,reason:'This question is outside the supported range. Enter choices manually.'}}}
  // Answer-based drafts for an unsupported question. These are verified to
  // be algebraically distinct, but the teacher must verify the answer key.
  function algebraDrafts(question,correct){
    const p=poly(normalizedMath(correct));if(!p||!p.variable||!canonical(correct)?.startsWith('p:'))return null;
    const candidates=[];
    for(const [e,c] of p.map){
      if(!c[0])continue;
      for(const delta of [1,-1,2,-2]){
        const map=new Map(p.map); map.set(e,plus(c,integer(delta)));
        candidates.push(polyText({variable:p.variable,map}));
      }
      const signMap=new Map(p.map);signMap.set(e,neg(c));candidates.push(polyText({variable:p.variable,map:signMap}));
      if(e>0&&e<12){const map=new Map(p.map);map.delete(e);map.set(e+1,plus(map.get(e+1)||[0,1],c));candidates.unshift(polyText({variable:p.variable,map}));}
    }
    const unique=new Map(),key=canonical(correct);
    for(const candidate of candidates){const k=canonical(candidate);if(k&&k!==key&&!unique.has(k))unique.set(k,candidate);}
    if(unique.size<3)return null;
    return {ok:true,draft:true,distractors:shuffleArray([...unique.values()].slice(0,3),'draft|'+question+'|'+correct),reason:'Based on the entered algebraic answer; question itself has not been solved. Verify the correct answer and choices before posting.'};
  }
  function verifiedSuggestionsInternal(question,correctAnswer){
    const a=analyze(question),correct=String(correctAnswer??'').trim();
    if(!correct)return {ok:false,reason:'Enter the correct answer first.'};
    if(!a)return algebraDrafts(question,correct)||{ok:false,reason:'This question or answer format needs teacher-written choices.'};
    if(!equivalent(a.answer,correct))return {ok:false,reason:'The entered answer does not match the verified result. Check the answer key.'};
    let candidates=[];
    if(a.type==='polynomial'){
      const p=a.p, terms=a.terms.map(t=>poly(t)).filter(Boolean);for(const [e,c] of p.map){for(const delta of [1,-1,2,-2]){const map=new Map(p.map);map.set(e,plus(c,integer(delta)));candidates.push(polyText({variable:p.variable,map}));}}
      if(terms.length>=2){let sum=[0,1],degree=0;for(const term of terms)for(const [e,c] of term.map){sum=plus(sum,c);degree+=e;}if(degree<=12)candidates.unshift(polyText({variable:p.variable,map:new Map([[degree,sum]])}));}
    }else if(a.type==='exponent'){for(const e of [a.a*a.b,a.a+a.b,a.a-a.b,a.b,a.a,2])if(e>=0&&e<=12)candidates.push(e===0?'1':a.v+(e===1?'':'^'+e));}
    else if(a.type==='radical'){const n=a.radicand;const r=radical(a.answer);candidates.push(String(n),String(Math.floor(Math.sqrt(n))), '√'+(n+1),'√'+(n+2),'√'+(n+3));if(r&&/√/.test(r.text))candidates.unshift(r.text.replace(/^-?\d*/, '1'));}
    else{
      const n=exactArithmetic(a.answer);if(!n)return {ok:false,reason:'Could not verify numerical choices.'};
      if(a.type==='linear'){for(const [x,y] of [[a.c+a.b,a.a],[a.c-a.b,1],[a.c,a.a],[a.c-a.b,-a.a]])try{candidates.push(show(rational(x,y)))}catch{}}
      if(a.type==='discriminant')candidates.push(String(a.b*a.b+4*a.a*a.c),String(a.b-4*a.a*a.c),String(a.b*a.b-2*a.a*a.c));
      if(a.type==='circle-radius')candidates.push(String(a.d),String(a.d*2),String(a.d/4));
      if(a.type==='rectangle')candidates.push(String(2*(a.a+a.b)),String(a.a+a.b),String(a.a*a.a));
      if(a.type==='arithmetic'){const m=a.expr.match(/^([+-]?\d+(?:\.\d+)?)([+*/^-])([+-]?\d+(?:\.\d+)?)$/);if(m){const x=exactArithmetic(m[1]),y=exactArithmetic(m[3]);for(const op of [plus,minus,times,divide])try{candidates.push(show(op(x,y)))}catch{}}}
      for(const k of [1,-1,2,-2,3])try{candidates.push(show(plus(n,integer(k))))}catch{}
      candidates.push(show(neg(n)));
    }
    const unique=new Map(),correctKey=canonical(correct);
    for(const c of candidates){const k=canonical(c);if(k!==null&&k!==correctKey&&!unique.has(k))unique.set(k,c);}
    if(unique.size<3)return {ok:false,reason:'Could not generate three mathematically distinct choices. Enter them manually.'};
    return {ok:true,distractors:shuffleArray([...unique.values()].slice(0,3),'verified|'+question+'|'+correct),reason:a.reason};
  }
  function makeVerifiedPractice(raw,previous=''){
    const model=analyze(raw);if(!model)return null;
    const random=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
    for(let i=0;i<40;i++){
      let prompt='',solution='';
      const x=random(2,9),y=random(2,9),z=random(1,8);
      switch(model.type){
        case 'arithmetic':{
          const m=model.expr.match(/^([+-]?\d+(?:\.\d+)?)([+*/^-])([+-]?\d+(?:\.\d+)?)$/);
          if(m){const op=m[2];if(op==='^')prompt='Evaluate '+x+'^'+random(2,4);else if(/\./.test(model.expr))prompt='Evaluate '+(x/10).toFixed(1)+' '+op+' '+(y/10).toFixed(1);else prompt='Evaluate '+x+' '+op+' '+y;}
          else {const frac=model.expr.match(/^\([+-]?\d+\/\d+\)([+*/-])\([+-]?\d+\/\d+\)$/);if(frac)prompt='Evaluate ('+x+'/'+y+') '+frac[1]+' ('+z+'/'+random(2,9)+')';else return null;}
          break;
        }
        case 'polynomial':{
          const terms=model.terms.map(t=>poly(t));if(terms.some(t=>!t))return null;
          const newTerms=terms.map(t=>{const [e,c]=[...t.map][0];return {e,c:(c[0]<0?-1:1)*random(2,9)}});
          const v=model.p.variable;prompt='Simplify '+newTerms.map(({e,c},k)=>(c<0?'-':k?'+':'')+Math.abs(c)+(e?v+(e===1?'':'^'+e):'')).join(' ');break;
        }
        case 'quadratic-no-real':{const c=x*x;prompt='Solve for x in the real number system: x^2 + '+c+' = 0';solution='x² = −'+c+'. A real square cannot be negative, so there is no real solution.';break}
        case 'both-sides':{
          const c=x*y+z;
          prompt='Solve for x: '+(x+z)+'x + '+z+' = '+z+'x + '+c;
          solution='Subtract '+z+'x and '+z+' from both sides. Then '+x+'x = '+x*y+', so x = '+y+'.';break;
        }
        case 'power-of-power':{
          const a=random(2,4),b=random(2,3);
          prompt='Simplify ('+model.v+'^'+a+')^'+b;
          solution='Multiply the exponents. '+a+' × '+b+' = '+a*b+', giving '+model.v+'^'+(a*b)+'.';break;
        }
        case 'like-radicals':{
          const n=[2,3,5,7][random(0,3)],a=x+y,b=y,k=model.op==='+'?a+b:a-b;
          prompt='Simplify √'+(a*a*n)+' '+model.op+' √'+(b*b*n);
          solution='Extract square factors. '+a+'√'+n+' '+model.op+' '+b+'√'+n+' = '+k+'√'+n+'.';break;
        }
        case 'negative-discriminant':case 'double-root':case 'two-roots':case 'square-roots':case 'surd-roots':{
          const center=model.type==='square-roots'||(model.type==='surd-roots'&&!model.b)?0:(random(0,1)?x:-x);
          const delta=model.type==='negative-discriminant'?-z:model.type==='double-root'?0:
            model.type==='surd-roots'?[2,3,5,6,7][random(0,4)]:y*y;
          const signed=k=>k<0?' - '+(-k):' + '+k;
          const b=-2*center,c=center*center-delta;
          prompt='Solve for x over the reals: x^2'+(b?signed(b)+'x':'')+(c?signed(c):'')+' = 0';
          const square=center?'(x'+signed(-center)+')²':'x²';
          solution=(center?'Complete the square. ':'Isolate x². ')+square+' = '+delta+'. ';
          if(delta<0)solution+='A real square cannot be negative. No real solution.';
          else if(!delta)solution+='The only root is x = '+center+'.';
          else solution+='Take both square roots. x = '+(center?center+' ':'')+'± '+radical('√'+delta).text+'.';
          break;
        }
        case 'linear':{const a=random(2,8),b=model.b<0?-z:z,c=a*y+b;prompt='Solve for x: '+a+'x '+(b<0?'- '+(-b):'+ '+b)+' = '+c;solution=a+'x = '+(c-b)+'. Divide both sides by '+a+': x = '+y+'.';break}
        case 'radical':{const n=[2,3,5,6,7][random(0,4)];prompt='Simplify √'+x*x*n;solution='√'+x*x*n+' = √('+x*x+' × '+n+') = '+x+'√'+n+'.';break}
        case 'exponent':{const a=random(3,6),b=model.op==='/'?random(1,a):random(1,6);prompt='Simplify '+model.v+'^'+a+' '+model.op+' '+model.v+'^'+b;solution='For the same base, '+(model.op==='*'?'add':'subtract')+' the exponents: '+a+(model.op==='*'?' + ':' − ')+b+' = '+(model.op==='*'?a+b:a-b)+'.';break}
        case 'discriminant':prompt='Find the discriminant of '+x+'x^2 + '+y+'x + '+z+' = 0';solution='D = b² − 4ac = '+y+'² − 4('+x+')('+z+') = '+(y*y-4*x*z)+'.';break;
        case 'circle-radius':prompt='Find the radius of a circle with diameter '+(2*x);solution='Radius = diameter ÷ 2 = '+(2*x)+' ÷ 2 = '+x+'.';break;
        case 'rectangle':prompt='Find the area of a rectangle with length '+x+' and width '+y;solution='Area = length × width = '+x+' × '+y+' = '+(x*y)+'.';break;
      }
      if(!prompt||normalizedMath(prompt).replace(/\s+/g,'')===normalizedMath(previous).replace(/\s+/g,'')||normalizedMath(prompt).replace(/\s+/g,'')===normalizedMath(raw).replace(/\s+/g,''))continue;
      const verified=analyze(prompt);if(!verified||verified.type!==model.type||canonical(verified.answer)===null)continue;
      const signature=a=>a.expr||[a.type,a.a,a.b,a.c,a.d,a.radicand,a.op,a.v].join('|');
      if(signature(verified)===signature(model))continue;
      const prior=analyze(previous);if(prior&&signature(verified)===signature(prior))continue;
      if(['two-roots','square-roots'].includes(model.type))solution+=' The roots are '+verified.answer+'.';
      if(model.type==='polynomial')solution='Group like terms by power of '+model.p.variable+', then add their coefficients: '+verified.expr+' = '+verified.answer+'.';
      if(model.type==='arithmetic')solution='Apply the indicated operation using exact arithmetic: '+verified.expr+' = '+verified.answer+'.';
      return {prompt,answer:verified.answer,solution:solution||('Simplify to '+verified.answer+'.')};
    }
    return null;
  }
  root.MathsideQuestionTools = { studentQuestionOrder, studentOptionOrder, buildSuggestion:verifiedSuggestions, makePractice:makeVerifiedPractice, equivalent, analyze, shuffleArray };
})(typeof window !== 'undefined' ? window : globalThis);
