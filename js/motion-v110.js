/* Adaptive Rhythm: finite decorative motion, never a prerequisite for actions. */
(() => {
  'use strict';
  const doc = document;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const enabled = () => !reduced.matches && !doc.hidden;
  const running = new Map();
  let observer = null;
  let homePlayed = false;
  let epoch = 0;
  const enter = 'cubic-bezier(.16,1,.3,1)';
  const order = {
    teacher: ['dashboard','classes','assignments','performance','submissions','records','competencies','archive'],
    student: ['overview','activities','grades','calendar','notebook','account']
  };
  function cancelAll() {
    for (const a of running.values()) a.cancel();
    running.clear();
  }
  function stopObserver() {
    observer?.disconnect();
    observer = null;
  }
  function visible(el) {
    if (!el || !el.isConnected || el.closest('[hidden]')) return false;
    const bounds = el.getBoundingClientRect();
    return bounds.height > 0 && bounds.width > 0 &&
      bounds.bottom > 0 && bounds.top < window.innerHeight;
  }
  function play(el, axis='y', distance=10, delay=0, duration=320) {
    if (!enabled() || !visible(el) || typeof el.animate !== 'function') return;
    running.get(el)?.cancel();
    const supported = window.CSS?.supports?.('translate','1px 0px');
    const start = {opacity:.18};
    const end = {opacity:1};
    if (supported) {
      start.translate = axis === 'x' ? distance+'px 0px' : '0px '+distance+'px';
      end.translate='0px 0px';
    }
    // No fill mode: final geometry always belongs to existing CSS.
    const a = el.animate([start,end], {duration,delay,easing:enter,fill:"backwards"});
    running.set(el,a);
    const clear = () => {if(running.get(el)===a)running.delete(el)};
    a.onfinish = clear;
    a.oncancel = clear;
  }
  function listVisible(container, selector, limit) {
    if (!container) return [];
    const items=[];
    for(const node of container.querySelectorAll(selector)){
      if(!items.some(parent=>parent.contains(node)) && visible(node)) items.push(node);
      if(items.length===limit)break;
    }
    return items;
  }
  function page(role, previous, next) {
    if (previous === next) return;
    // Defer only the visual layer so wrapper renderers finish their synchronous
    // updates. The app switches pages and updates focus immediately.
    const token = ++epoch;
    cancelAll();
    queueMicrotask(() => {
      if (epoch!==token || !enabled()) return;
      const shell = doc.getElementById(role === 'teacher' ? 'teacherApp' : 'studentApp');
      if (!shell || shell.hidden) return;
      const container = role==='teacher' ? doc.getElementById('view-'+next) : doc.getElementById('nbView');
      if(!container || (role==='teacher'&&!container.classList.contains('active')))return;
      const positions = order[role] || [];
      const backwards = positions.indexOf(next)<positions.indexOf(previous);
      const sign = backwards ? -1 : 1;
      // Animate only visible header and a bounded set of cards, not long
      // app containers, sticky controls, editable forms or large tables.
      const header = container.querySelector('header, .nb-banner, .pm-hero, [class$="-hero"], h1, h2');
      play(header,'x',sign*10,0);
      if(role==='student' && header?.classList.contains('nb-banner')) {
        const art=header.querySelector('img');
        if(visible(art)&&window.CSS?.supports?.('scale','1')&&typeof art.animate==='function') {
          const a=art.animate([{scale:1},{scale:1.012},{scale:1}], {duration:1600,easing:'ease-in-out'});
          running.set(art,a);
          const clear=()=>{if(running.get(art)===a)running.delete(art)};
          a.onfinish=clear;a.oncancel=clear;
        }
      }
      const targets = listVisible(container,role==='teacher'
        ? '.pm-class-card, .pm-list-card, .ms32-class-card, .pm-metric, .ms32-summary-card, .ms35-stat, .ms37-stat, .ms39-metrics, .ms41-table-top, .ms43-metrics, .ms-records-toolbar, .ct-toolbar'
        : '.nb-card, .nb-focus, .nb-tools, .nb-study-cloud',4)
        .filter(el => el!==header && !header?.contains(el));
      targets.forEach((el,i)=>play(el,'y',12,i*32,300));
    });
  }
  function home() {
    if (homePlayed || !enabled()) return;
    const section=doc.getElementById('publicSite');
    if(!section||section.hidden)return;
    homePlayed=true;
    const nodes=section.querySelectorAll('#home .hero-copy > *, #home .hero-visual');
    Array.from(nodes).slice(0,5).forEach((el,i)=>play(el,'y',9,i*35,420));
    if(typeof IntersectionObserver!=='function')return;
    observer=new IntersectionObserver(entries=>{
      if(!enabled()||section.hidden)return;
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        observer?.unobserve(entry.target);
        play(entry.target,'y',10,0,340);
      }
    },{threshold:.17});
    section.querySelectorAll('#how .feature-card,#teacher .class-preview > button').forEach(el=>observer.observe(el));
  }
  function shellChanged() {
    ++epoch;cancelAll();stopObserver();
    home();
  }
  function loading(title,overlay) {
    if (!overlay) return;
    const read = /^(opening|preparing your activity|loading|welcome back)/i.test(String(title||''));
    overlay.dataset.ms110Loading=read?'read':'write';
  }
  // Animate the new results only on user input, never on background sync.
  let frame=0, searchTimer;
  function reveal(target,selector,axis='y',distance=7) {
    if(!enabled() || !window.requestAnimationFrame)return;
    window.cancelAnimationFrame(frame);
    const token=epoch;
    frame=window.requestAnimationFrame(()=>{
      if(token!==epoch||!enabled())return;
      const root=target?.isConnected?target:doc;
      listVisible(root,selector,3).forEach((item,i)=>play(item,axis,distance,i*24,215));
    });
  }
  const results='.nb-tasks,.nb-study-list,.nb-calendar,.ms32-class-grid > :nth-child(-n+3),.assignment-list > :nth-child(-n+3),.archive-center-list > :nth-child(-n+3),tbody > tr:nth-child(-n+3),.ms113-rating-member:not([hidden])';
  doc.addEventListener('click',event=>{
    const button=event.target.closest?.('button');
    if(!button||button.disabled||!enabled())return;
    if(button.closest('.ms-settings-nav,.ms-settings-back,.ms-settings-list')){
      reveal(doc,'.ms-settings-dialog[open] .ms-settings-content, .ms-privacy-dialog[open]:not(.ms-settings-dialog) .ms-privacy-card','x',button.matches('.ms-settings-back')?-12:12);
    } else if(button.closest('.nb-tabs,.ms35-tabs,.ms37-tabs,.ms-records-tabs,.ms-archive-category-tabs,.submission-review-tabs,.submission-section-tabs,[data-month],.aw-tabs')){
      reveal(button.closest('dialog,.app-view,#nbView'),results+',.aw-buttons');
    }
  },true);
  doc.addEventListener('input',event=>{
    const el=event.target;
    if(!el.matches?.('input[type=search],#nbSearch,.ms32-search input,.ms35-search input,.ms37-search input,.ms41-search input,.ms43-search input'))return;
    const scope=el.closest('dialog,.app-view,#studentApp');
    clearTimeout(searchTimer);
    if(scope)searchTimer=setTimeout(()=>{if(scope.isConnected && doc.activeElement===el)reveal(scope,results,'y',3)},110);
  },true);
  doc.addEventListener('change',event=>{
    const el=event.target;
    if(el.matches?.('.ms113-choice input')) {
      play(el.closest('fieldset')?.querySelector('.ms113-rating-summary'),'y',4,0,180);
    }
  });
  function cleanup() {++epoch;cancelAll();stopObserver();}
  reduced.addEventListener?.('change',cleanup);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)cleanup();});
  window.addEventListener('pagehide',cleanup);
  window.MathsideMotion = Object.freeze({page,home,shellChanged,loading});
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',home,{once:true});else home();
})();
