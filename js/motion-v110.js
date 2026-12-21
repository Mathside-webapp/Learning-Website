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
    student: ['overview','activities','grades','notebook','calendar','account']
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
  function play(el, axis='y', distance=10, delay=0, duration=270) {
    if (!enabled() || !visible(el) || typeof el.animate !== 'function') return;
    running.get(el)?.cancel();
    const supported = window.CSS?.supports?.('translate','1px 0px');
    const start = {opacity:.72};
    const end = {opacity:1};
    if (supported) {
      start.translate = axis === 'x' ? distance+'px 0px' : '0px '+distance+'px';
      end.translate='0px 0px';
    }
    // No fill mode: final geometry always belongs to existing CSS.
    const a = el.animate([start,end], {duration,delay,easing:enter});
    running.set(el,a);
    const clear = () => {if(running.get(el)===a)running.delete(el)};
    a.onfinish = clear;
    a.oncancel = clear;
  }
  function listVisible(container, selector, limit) {
    if (!container) return [];
    return Array.from(container.querySelectorAll(selector)).filter(visible).slice(0,limit);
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
        ? '.pm-class-card, .pm-list-card, .ms32-class-card, .pm-metric'
        : '.nb-card, .nb-focus, .nb-upcoming',4)
        .filter(el => el!==header && !header?.contains(el));
      targets.forEach((el,i)=>play(el,'y',6,i*35,role==='teacher'?220:270));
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
  function cleanup() {++epoch;cancelAll();stopObserver();}
  reduced.addEventListener?.('change',cleanup);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)cleanup();});
  window.addEventListener('pagehide',cleanup);
  window.MathsideMotion = Object.freeze({page,home,shellChanged,loading});
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',home,{once:true});else home();
})();
