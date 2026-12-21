/* Recovery screen only — no account data, credentials or private content cached. */
(() => {
  'use strict';
  const isServiceError = error => {
    const status = Number(error?.status ?? error?.statusCode);
    const message = String(error?.message || error || '');
    return navigator.onLine === false || status >= 500 && status <= 599
      || error?.name === 'AuthRetryableFetchError'
      || error?.name === 'AbortError'
      || /failed to fetch|fetch failed|networkerror|network request failed|load failed|connection (?:refused|reset|timed out)|service unavailable|bad gateway|gateway timeout/i.test(message);
  };
  window.MathsideRecovery = { isServiceError, open: () => location.replace(new URL('./offline.html?reason=service', location.href)) };
  const $ = id => document.getElementById(id);
  if (!document.body?.hasAttribute('data-mathside-recovery')) return;
  let busy = false, timer, delay = 10000;
  const config = window.MATHSIDE_CONFIG || {};
  function updateCopy() {
    const offline = navigator.onLine === false;
    $('connection-label').textContent = offline ? 'You’re offline' : 'Connection interrupted';
    $('headline').firstChild.textContent = offline ? 'No internet? ' : 'We’ll be back ';
    $('headline').querySelector('em').textContent = offline ? 'No worries.' : 'in a moment.';
    $('description').textContent = offline ? 'Exi is waiting for your connection. Turn on Wi-Fi or mobile data, then try again.' : 'Exi is checking the connection. Mathside may be temporarily unavailable. Please try again shortly.';
  }
  async function fetchTimed(url, options = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7500);
    try { return await fetch(url, {...options, cache:'no-store', signal:controller.signal}); }
    finally { clearTimeout(timeout); }
  }
  async function checkWebsite() {
    try {
      const url = new URL('./health-v109.json', location.href);
      url.searchParams.set('t', Date.now());
      const response = await fetchTimed(url);
      return response.ok && (await response.json()).mathside === 'ready';
    } catch (_) { return false; }
  }
  async function checkAccount() {
    if (!config.SUPABASE_URL || !config.SUPABASE_PUBLISHABLE_KEY) return null;
    try {
      const response = await fetchTimed(new URL('/auth/v1/health', config.SUPABASE_URL), {headers:{apikey:config.SUPABASE_PUBLISHABLE_KEY}});
      if (response.ok) return true;
      return response.status >= 500 ? false : null;
    } catch (_) { return null; }
  }
  function schedule() {
    clearTimeout(timer);
    if (navigator.onLine === false) return;
    timer = setTimeout(() => document.hidden ? schedule() : run(true), delay);
    delay = Math.min(delay * 2, 60000);
  }
  async function run(retry) {
    if (busy) return;
    clearTimeout(timer); updateCopy();
    if (navigator.onLine === false) {
      $('device-status').textContent = 'Offline';
      $('website-status').textContent = $('account-status').textContent = 'Not checked';
      $('hint').textContent = 'Waiting for your internet connection.';
      return;
    }
    busy = true; $('retry').disabled = $('check').disabled = true;
    $('hint').textContent = 'Checking your connection…';
    $('device-status').textContent = 'Network available';
    $('website-status').textContent = $('account-status').textContent = 'Checking…';
    try {
      const [website, account] = await Promise.all([checkWebsite(), checkAccount()]);
      $('website-status').textContent = website ? 'Reachable' : 'Not reachable';
      $('account-status').textContent = account === true ? 'Reachable' : account === false ? 'Not reachable' : 'Could not verify';
      if (retry && website && account !== false && navigator.onLine !== false) {
        $('hint').textContent = 'Reopening Mathside…';
        location.replace(new URL('./', location.href)); return;
      }
      $('hint').textContent = website && account !== false ? 'You can try reopening Mathside.' : 'Still having trouble. We’ll check again shortly.';
    } finally { busy = false; $('retry').disabled = $('check').disabled = false; schedule(); }
  }
  $('retry').addEventListener('click', () => { delay = 10000; run(true); });
  $('check').addEventListener('click', () => {
    const status = $('status'); status.hidden = !status.hidden;
    $('check').setAttribute('aria-expanded', String(!status.hidden));
    if (!status.hidden) run(false);
  });
  window.addEventListener('online', () => { delay = 1000; updateCopy(); run(true); });
  window.addEventListener('offline', () => { clearTimeout(timer); updateCopy(); $('hint').textContent = 'Waiting for your internet connection.'; });
  updateCopy(); schedule();
})();
