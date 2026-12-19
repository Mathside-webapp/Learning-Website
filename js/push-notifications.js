/* Mathside PWA Push Notifications — v6.12 Android repair
   - Works only for authenticated users.
   - Uses the installed PWA service worker + Web Push.
   - VAPID public key is fetched securely from the authenticated Edge Function.
*/
(() => {
  'use strict';

  const FUNCTION_NAME = 'send-push-notification';
  const PROMPT_KEY = 'mathside_push_prompt_dismissed_v1';
  const STUDENT_REOFFER_PREFIX = 'mathside_student_push_reoffer_v24_38_';
  const studentSession = () => typeof state !== 'undefined' && state?.profile?.role === 'student';
  const iosDevice = () => /iPhone|iPad|iPod/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const studentOfferKey = user => STUDENT_REOFFER_PREFIX + user.id;
  const PUSH_SYNC_KEY = 'mathside_push_last_sync_v1';
  const PUSH_SYNC_TTL_MS = 6 * 60 * 60 * 1000;
  let pushSyncPromise = null;
  let registered = null; // verified server save for this account and endpoint in this page
  let registrationEpoch = 0;
  let suspending = false;
  let pendingPushOpen = null;
  const readLocal = key => {try{return localStorage.getItem(key)||''}catch{return ''}};
  const writeLocal = (key,value) => {try{localStorage.setItem(key,value)}catch{}};
  const removeLocal = key => {try{localStorage.removeItem(key)}catch{}};
  const optedInUser = () => readLocal(PUSH_SYNC_KEY).split(':')[0];
  let busy = false;
  let promptTimer = null;
  let registrationFailure = null;
  let vapidCache = null;
  let lastFailedStage = null;
  let lastError = null;
  const SW_TIMEOUT_MS = 14000;

  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const supported = () =>
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  const currentUser = async () => {
    if (typeof db === 'undefined' || !db) return null;
    // This helper only needs the locally persisted session to decide whether the
    // UI should sync a push subscription. Authorization remains enforced by the
    // authenticated RPC itself, so avoid an extra Auth network request here.
    const { data } = await db.auth.getSession();
    return data?.session?.user || null;
  };

  const base64ToUint8Array = (base64String) => {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    return Uint8Array.from([...rawData].map(char => char.charCodeAt(0)));
  };

  function errorWithStage(stage, error) {
    const wrapped = error instanceof Error ? error : new Error(String(error || stage));
    wrapped.mathsideStage = stage;
    return wrapped;
  }

  function timeout(promise, ms, label) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(errorWithStage('service-worker', new Error(`${label} timed out.`))), ms);
      })
    ]).finally(() => clearTimeout(timer));
  }

  async function getRegistration({ refresh = false } = {}) {
    if (!window.isSecureContext) throw errorWithStage('secure-context', new Error('Mathside must be opened over HTTPS to receive push alerts.'));
    if (!supported()) throw errorWithStage('compatibility', new Error('This browser does not support Web Push. Open Mathside in Chrome or another Web Push-capable browser.'));
    const reg = await timeout(navigator.serviceWorker.ready, SW_TIMEOUT_MS, 'Mathside service worker');
    if (refresh) {
      try { await timeout(reg.update(), SW_TIMEOUT_MS, 'Service worker update'); }
      catch (error) { console.warn('Mathside service worker update check failed:', error); }
    }
    if (!reg.active) throw errorWithStage('service-worker', new Error('Mathside service worker has not activated. Reload the app and retry.'));
    return reg;
  }

  async function fetchVapidPublicKey() {
    if (vapidCache) return vapidCache;
    if (typeof db === 'undefined' || !db) throw errorWithStage('configuration', new Error('Mathside is temporarily disconnected.'));
    const { data, error } = await db.functions.invoke(FUNCTION_NAME, { method: 'GET' });
    if (error) throw errorWithStage('configuration', error);
    const key = String(data?.publicKey || '').trim();
    if (!key) throw errorWithStage('configuration', new Error('Push notifications are unavailable. Please contact your administrator.'));
    let raw;
    try { raw = base64ToUint8Array(key); }
    catch (error) { throw errorWithStage('configuration', new Error('Invalid VAPID public key encoding.')); }
    if (raw.length !== 65 || raw[0] !== 4) {
      throw errorWithStage('configuration', new Error('The public push key is invalid. Contact the Mathside administrator.'));
    }
    vapidCache = raw;
    return raw;
  }

  function keysMatch(subscription, key) {
    const existing = subscription?.options?.applicationServerKey;
    if (!existing) return true; // Older browsers may not expose the key.
    const a = new Uint8Array(existing);
    return a.length === key.length && a.every((value, i) => value === key[i]);
  }

  async function removeStaleSubscription(subscription) {
    if (!subscription) return;
    // Remove only this device's obsolete endpoint. Never delete user notifications.
    if (typeof db !== 'undefined' && db) {
      const { error } = await db.rpc('mathside_remove_push_subscription', { p_endpoint: subscription.endpoint });
      if (error) console.warn('Mathside old endpoint cleanup failed:', error.message);
    }
    const ok = await subscription.unsubscribe();
    if (!ok) throw errorWithStage('stale-subscription', new Error('Chrome could not replace the old push subscription.'));
    removeLocal(PUSH_SYNC_KEY);
  }

  function describeFailure(error, stage) {
    const message = String(error?.message || error || '').trim();
    const name = String(error?.name || 'Error');
    if (stage === 'push-service' && /push service|registration failed|aborterror|network/i.test(`${name} ${message}`)) {
      return 'Your Android browser could not register with its push provider. Mathside reached this step correctly. You can try Repair and retry; if it still fails, try Mathside in Firefox for Android to test a different push provider.';
    }
    if (stage === 'permission') return 'Notifications are blocked or were not allowed. Enable them for Chrome and Mathside in Android settings.';
    if (stage === 'service-worker') return 'Mathside could not activate its background service worker. Reload Mathside online and try again.';
    if (stage === 'secure-context') return 'Open Mathside through its secure HTTPS address.';
    if (stage === 'configuration') return message || 'Mathside notification configuration is unavailable.';
    if (stage === 'database') return 'Your phone registered, but Mathside could not save its subscription. Sign in again and retry.';
    if (stage === 'stale-subscription') return 'Chrome has an old device registration that needs repair.';
    return message || 'Mathside could not activate notifications.';
  }

  const safeErrorMessage=error=>String(error?.message||error||'').replace(/https?:\/\/[^\s]+/gi,'[link removed]').replace(/Bearer\s+[^\s]+/gi,'[token removed]').slice(0,400);
  function failureDiagnostic(error, stage) {
    return {
      stage,
      errorName: String(error?.name || 'Error'),
      errorMessage: safeErrorMessage(error),
      permission: supported() ? Notification.permission : 'unsupported',
      standalone: isStandalone(),
      secureContext: Boolean(window.isSecureContext),
      activeServiceWorker: Boolean(navigator.serviceWorker?.controller),
      browser: navigator.userAgent.slice(0, 200),
      checkedAt: new Date().toISOString()
    };
  }

  function showFailureDialog(error, stage) {
    lastFailedStage = stage;
    lastError = error;
    registrationFailure = failureDiagnostic(error, stage);
    let dlg = document.getElementById('mathsidePushRepairDialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'mathsidePushRepairDialog';
      dlg.className = 'pwa-dialog mathside-push-dialog';
      dlg.innerHTML = `<div class="pwa-card mathside-push-card" style="max-width:460px;text-align:left">
        <div class="pwa-card-eyebrow">MATHSIDE · APP ALERTS</div>
        <h2 style="margin:10px 0">Phone registration failed</h2>
        <p id="mathsidePushRepairExplanation" style="line-height:1.55"></p>
        <div class="mathside-push-note">This does not affect your grades, classes, submissions, or notifications in Mathside. A phone popup test checks local notification permission; it is not a push delivery test.</div>
        <p id="mathsidePushRepairStage" style="margin:8px 0;font-size:12px;color:#775b4c"></p>
        <div class="pwa-card-actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">
          <button type="button" class="pwa-btn pwa-btn-light" id="mathsidePushLocalTest">Test phone popup</button>
          <button type="button" class="pwa-btn pwa-btn-light" id="mathsidePushCopyError">Copy error</button>
          <button type="button" class="pwa-btn pwa-btn-orange" id="mathsidePushRepairButton">Repair and retry</button>
          <button type="button" class="pwa-btn pwa-btn-light" id="mathsidePushRepairClose">Close</button>
        </div>
      </div>`;
      document.body.appendChild(dlg);
      dlg.querySelector('#mathsidePushRepairClose').addEventListener('click', () => dlg.close());
      dlg.querySelector('#mathsidePushCopyError').addEventListener('click', async () => {
        const detail = JSON.stringify(registrationFailure || {}, null, 2);
        try { await navigator.clipboard.writeText(detail); if (typeof toast === 'function') toast('Error details copied.', 'success'); }
        catch (_) { window.prompt('Copy these details:', detail); }
      });
      dlg.querySelector('#mathsidePushLocalTest').addEventListener('click', async () => {
        try {
          if (Notification.permission !== 'granted') throw new Error('Notifications are not allowed on this phone.');
          const reg = await getRegistration();
          await reg.showNotification('Mathside notification test', {
            body: 'Your phone can display local Mathside alerts. This is not a push service delivery test.',
            icon: './icons/icon-192.png', tag: 'mathside-local-test'
          });
          if (typeof toast === 'function') toast('Phone popup test sent. Check your notifications.', 'success');
        } catch (err) { if (typeof toast === 'function') toast(String(err?.message || err), 'orange'); }
      });
      dlg.querySelector('#mathsidePushRepairButton').addEventListener('click', async () => {
        const button = dlg.querySelector('#mathsidePushRepairButton');
        if (button.disabled) return;
        button.disabled = true; button.textContent = 'Repairing…';
        try {
          const reg = await getRegistration({ refresh: true });
          if (repair) vapidCache=null;
      const key = await fetchVapidPublicKey();
          const existing = await reg.pushManager.getSubscription();
          if (existing && !keysMatch(existing, key)) await removeStaleSubscription(existing);
          dlg.close();
          await enable({ repair: true });
        } catch (err) { showFailureDialog(err, err.mathsideStage || 'service-worker'); }
        finally { button.disabled = false; button.textContent = 'Repair and retry'; }
      });
    }
    dlg.querySelector('#mathsidePushRepairExplanation').textContent = describeFailure(error, stage);
    dlg.querySelector('#mathsidePushRepairStage').textContent = `Failed at: ${stage}. ${error?.name || 'Error'}: ${safeErrorMessage(error).slice(0,150)}`;
    const prompt = document.getElementById('mathsidePushPrompt');
    if (prompt?.open) prompt.close();
    if (!dlg.open && typeof dlg.showModal === 'function') dlg.showModal();
  }

  async function saveSubscription(subscription, expectedUser, epoch) {
    const user = await currentUser();
    if (!user || user.id!==expectedUser || registrationEpoch!==epoch || suspending) throw new Error('Sign in before enabling app notifications.');
    const json = subscription.toJSON();
    const endpoint = String(json.endpoint || subscription.endpoint || '');
    const p256dh = String(json.keys?.p256dh || '');
    const auth = String(json.keys?.auth || '');
    if (!endpoint || !p256dh || !auth) throw new Error('The browser returned an incomplete push subscription.');

    const { error } = await db.rpc('mathside_register_push_subscription', {
      p_endpoint: endpoint,
      p_p256dh: p256dh,
      p_auth: auth,
      p_user_agent: navigator.userAgent || null,
      p_platform: navigator.platform || null
    });
    if (error) throw error;
    if(registrationEpoch!==epoch || suspending || (await currentUser())?.id!==expectedUser) throw new Error('The signed-in account changed.');
    registered={userId:expectedUser,endpoint};
    writeLocal(PUSH_SYNC_KEY, `${expectedUser}:${Date.now()}`);
  }

  async function syncExistingSubscription({ force = false } = {}) {
    if (suspending || busy || !supported() || Notification.permission !== 'granted') return false;
    const user = await currentUser();
    // Never transfer a device opted in by one account to another silently.
    if (!user || optedInUser()!==user.id) return false;
    const epoch=registrationEpoch;
    const registration = await getRegistration();
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription || suspending || epoch!==registrationEpoch) return false;
    const lastSync=Number(readLocal(PUSH_SYNC_KEY).split(':')[1]||0);
    if (!force && registered?.userId===user.id && registered.endpoint===subscription.endpoint && Date.now()-lastSync<PUSH_SYNC_TTL_MS) return true;
    if (pushSyncPromise) return pushSyncPromise;
    const job=(async()=>{
      try { await saveSubscription(subscription,user.id,epoch); updateUi(); return true; }
      catch(error) { if(epoch===registrationEpoch) registered=null; updateUi(); throw error; }
    })();
    pushSyncPromise=job;
    try{return await job}finally{if(pushSyncPromise===job)pushSyncPromise=null}
  }

  async function enable({ quiet = false, repair = false } = {}) {
    if (busy || suspending) return false;
    busy = true;
    const epoch=registrationEpoch;
    let stage = 'compatibility';
    updateUi();
    try {
      if (!supported()) throw errorWithStage(stage, new Error('This browser does not support Web Push.'));
      if (!window.isSecureContext) throw errorWithStage('secure-context', new Error('Mathside requires HTTPS.'));
      // Request permission before any network call while the user's tap is still active.
      stage = 'permission';
      let permission = Notification.permission;
      if (permission === 'default') permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        if (permission === 'denied') throw errorWithStage(stage, new Error('Notifications were blocked.'));
        return false;
      }
      stage = 'account';
      const user = await currentUser();
      if (!user) throw errorWithStage(stage, new Error('Sign in before enabling app notifications.'));
      stage = 'service-worker';
      const registration = await getRegistration({ refresh: repair });
      stage = 'configuration';
      const key = await fetchVapidPublicKey();
      stage = 'push-service';
      let subscription = await registration.pushManager.getSubscription();
      if (subscription && !keysMatch(subscription, key)) {
        stage = 'stale-subscription';
        await removeStaleSubscription(subscription);
        subscription = null;
      }
      if (!subscription) {
        stage = 'push-service';
        // Only subscribe following an explicit user tap (or the optional repair tap).
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key
        });
      }
      stage = 'database';
      await saveSubscription(subscription,user.id,epoch);
      removeLocal(PROMPT_KEY);
      writeLocal(studentOfferKey(user), '1');
      registrationFailure = null;
      if (!quiet && typeof toast === 'function') toast('App alerts enabled on this device.', 'success', 'Notifications enabled');
      updateUi();
      return true;
    } catch (error) {
      stage = error?.mathsideStage || stage;
      if(epoch===registrationEpoch)registered=null;
      console.warn('Mathside notification registration failed:', stage, error?.name);
      if (!quiet) showFailureDialog(error, stage);
      updateUi();
      return false;
    } finally {
      busy = false;
      updateUi();
    }
  }

  async function unregisterForCurrentUser({ unsubscribe = true } = {}) {
    suspending=true;
    const cleanupUser=(await currentUser())?.id;
    registrationEpoch++;
    registered=null;
    removeLocal(PUSH_SYNC_KEY);
    // Stop local delivery promptly, even if the database is unreachable.
    let localOK=true, serverOK=true;
    try {
      if(supported()){
        const reg=await navigator.serviceWorker.getRegistration();
        const subscription=await reg?.pushManager.getSubscription();
        const endpoint=subscription?.endpoint;
        if(endpoint){
          if(unsubscribe) {
            try { localOK=await subscription.unsubscribe() || !(await reg.pushManager.getSubscription()); }
            catch { localOK=false; }
          }
          // A running sync must finish before removing the endpoint, so it cannot
          // re-create a just-deleted registration. Bound the wait in sign-out.
          if(pushSyncPromise)await pushSyncPromise.catch(()=>{});
          if(typeof db!=='undefined'&&db&&cleanupUser&&(await currentUser())?.id===cleanupUser){
            try {const {error}=await db.rpc('mathside_remove_push_subscription',{p_endpoint:endpoint});serverOK=!error}
            catch {serverOK=false}
          }
        }
      }
    }catch{localOK=false;serverOK=false}
    updateUi();
    return {localOK,serverOK};
  }

  async function disable() {
    if (busy) return false;
    busy=true;
    try {
      const result=await unregisterForCurrentUser({unsubscribe:true});
      const user=await currentUser();
      if(user)writeLocal(studentOfferKey(user),'1');
      if(result.localOK && result.serverOK) {
        if(typeof toast==='function')toast('App notifications were turned off on this device.','success','Notifications off');
        return true;
      }
      if(typeof toast==='function')toast('Alert cleanup could not be fully confirmed. Check device notification settings and retry.','orange','Alerts need attention');
      return false;
    }finally{suspending=false;busy=false;updateUi()}
  }

  async function status() {
    if (!supported()) return {supported:false,enabled:false,permission:'unsupported',subscribed:false};
    const registration=await getRegistration();
    const subscription=await registration.pushManager.getSubscription();
    const user=await currentUser();
    return {
      supported:true,
      enabled: Notification.permission==='granted' && Boolean(subscription) && Boolean(user) && registered?.userId===user.id && registered.endpoint===subscription.endpoint && !suspending,
      subscribed:Boolean(subscription),
      permission:Notification.permission,
      standalone:isStandalone()
    };
  }

  function setStudentPushHint(message) {
    const hint = document.getElementById('mathsideStudentPushHint');
    if (!hint) return;
    hint.hidden = false;
    hint.querySelector('span').textContent = message;
  }

  function labelAlerts(button, label) {
    button.title = label;
    button.setAttribute('aria-label', label);
  }

  function explainUnavailable() {
    const message = iosDevice() && !isStandalone()
      ? 'On iPhone or iPad, open Mathside in Safari, choose Share > Add to Home Screen, then open the installed Mathside app and tap the phone icon in Notifications.'
      : 'Phone alerts require HTTPS, an enabled service worker and a browser with Web Push support. The Mathside notification bell will still work inside the app.';
    setStudentPushHint(message);
    if (typeof toast === 'function') toast(message, 'orange', 'Phone alerts');
  }

  async function updateUi() {
    const button = document.getElementById('v10PushNotificationBtn');
    if (!button) return;
    if (!supported()) {
      // Keep setup guidance discoverable for students on unsupported browsers.
      button.hidden = false;
      button.disabled = false;
      button.classList.remove('push-enabled');
      labelAlerts(button, iosDevice() && !isStandalone() ? 'Set up iPhone alerts' : 'Phone alerts help');
      setStudentPushHint(iosDevice() && !isStandalone()
        ? 'For phone alerts on iPhone, add Mathside to your Home Screen. In-app bell notifications already work.'
        : 'Phone alerts are not supported by this browser. In-app bell notifications still work.');
      return;
    }
    try {
      const info = await status();
      button.hidden = false;
      button.disabled = busy;
      button.classList.toggle('push-enabled', info.enabled);
      labelAlerts(button, busy ? 'Checking alerts' : info.enabled ? 'Turn off phone alerts on this device'
        : info.permission === 'denied' ? 'Phone alerts blocked. Show help' : 'Enable phone alerts on this device');
      setStudentPushHint(info.enabled
        ? 'Phone alerts are on for this device. New Mathside messages also appear in the bell.'
        : info.permission === 'denied'
          ? 'Phone alerts are blocked in your browser or device settings. Enable notifications for Mathside there, then return here.'
          : 'Receive activity, feedback and submission updates on this device.');
    } catch (_) {
      button.hidden = false;
      button.disabled = false;
      labelAlerts(button, 'Enable phone alerts');
      setStudentPushHint('In-app bell notifications work even if phone alerts are unavailable.');
    }
  }

  function ensurePromptDialog() {
    if (document.getElementById('mathsidePushPrompt')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'mathsidePushPrompt';
    dialog.className = 'pwa-dialog mathside-push-dialog';
    dialog.innerHTML = `
      <div class="pwa-card mathside-push-card">
        <div class="pwa-card-icon" aria-hidden="true">🔔</div>
        <div class="pwa-card-eyebrow">MATHSIDE APP ALERTS</div>
        <h2>Get deadline and class notifications</h2>
        <p>Turn on notifications for new activities, performance tasks, teacher feedback, submissions, and configured deadline reminders—even when the installed app is closed.</p>
        <div class="mathside-push-note">You can turn these off anytime from the notification bell.</div>
        <div class="pwa-card-actions">
          <button type="button" class="pwa-btn pwa-btn-light" id="mathsidePushLaterBtn">Not now</button>
          <button type="button" class="pwa-btn pwa-btn-orange" id="mathsidePushEnableBtn">Turn on notifications</button>
        </div>
      </div>`;
    document.body.appendChild(dialog);
    dialog.querySelector('#mathsidePushLaterBtn')?.addEventListener('click', async () => {
      const user=await currentUser();if(user)writeLocal(studentOfferKey(user),'1');
      dialog.close();
    });
    dialog.querySelector('#mathsidePushEnableBtn')?.addEventListener('click', async () => {
      const ok = await enable();
      if (ok) dialog.close();
    });
  }

  async function maybeOfferPush() {
    clearTimeout(promptTimer);
    promptTimer = setTimeout(async () => {
      try {
        if (!supported() || Notification.permission === 'denied' || suspending) return;
        const user = await currentUser();
        if (!user) return;
        if(optedInUser()===user.id){await syncExistingSubscription().catch(()=>{});}
        if (readLocal(studentOfferKey(user))==='1') return;
        const info = await status();
        if (info.enabled) {
          await syncExistingSubscription().catch(() => {});
          return;
        }
        if(document.querySelector('dialog[open]'))return;
        ensurePromptDialog();
        const dialog = document.getElementById('mathsidePushPrompt');
        if (dialog && !dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
      } catch (error) {
        console.warn('Mathside push prompt:', error);
      }
    }, 1400);
  }

  async function handlePushOpen(detail = {}) {
    const notificationId=String(detail.notificationId||'');
    const user=await currentUser();
    if(!user || typeof state==='undefined' || state.user?.id!==user.id || !state.profile){
      if(notificationId)pendingPushOpen={notificationId};
      return;
    }
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(notificationId)){
      await window.MathsideV10?.refreshNotifications?.({force:true});return;
    }
    try{
      const {data,error}=await db.from('mathside_notifications').select('id,title,type').eq('id',notificationId).eq('user_id',user.id).maybeSingle();
      if(error||!data||state.user?.id!==user.id)return;
      const result=await db.rpc('mathside_mark_notifications_read',{p_ids:[notificationId]});
      if(result.error||state.user?.id!==user.id)return;
      await window.MathsideV10?.refreshNotifications?.({force:true});
      if(state.user?.id===user.id)window.MathsideV10?.routeNotification?.(data);
    }catch(error){console.warn('Mathside push deep link:',error?.name)}
  }
  function consumePushQuery(){
    const url=new URL(location.href);
    const notificationId=url.searchParams.get('push_notification');
    if(!notificationId)return;
    url.searchParams.delete('push_notification');url.searchParams.delete('push_type');url.searchParams.delete('assignment');
    history.replaceState({},'',url.pathname+url.search+url.hash);
    pendingPushOpen={notificationId};
    settlePendingPush();
  }
  function settlePendingPush(){
    if(!pendingPushOpen||typeof state==='undefined'||!state.user||!state.profile)return;
    const detail=pendingPushOpen;pendingPushOpen=null;handlePushOpen(detail);
  }

  function bindNotificationButton() {
    const button = document.getElementById('v10PushNotificationBtn');
    if (!button || button.dataset.bound === '1') return;
    button.dataset.bound = '1';
    button.addEventListener('click', async () => {
      if (!supported()) { explainUnavailable(); return; }
      if (Notification.permission === 'denied') {
        const message = 'Notifications are blocked. Open your browser or phone settings, allow notifications for Mathside, then reload Mathside.';
        setStudentPushHint(message);
        if (typeof toast === 'function') toast(message, 'orange', 'Alerts blocked');
        return;
      }
      try {
        if(Notification.permission==='default'){await enable();return;}
        const info = await status();
        if (info.enabled) await disable();
        else await enable();
      } catch (error) { showFailureDialog(error, error.mathsideStage || 'service-worker'); }
    });
    updateUi();
  }

  function injectStyles() {
    if (document.getElementById('mathsidePushStyles')) return;
    const style = document.createElement('style');
    style.id = 'mathsidePushStyles';
    style.textContent = `
      .mathside-push-note{margin-top:14px;padding:11px 12px;border-radius:13px;background:#fff7ef;color:#6e4b34;font-size:12px;line-height:1.45;border:1px solid #ffe0c8}
    `;
    document.head.appendChild(style);
  }

  const observer = new MutationObserver(() => bindNotificationButton());
  window.addEventListener('DOMContentLoaded', () => {
    injectStyles();
    ensurePromptDialog();
    observer.observe(document.body, { childList: true, subtree: true });
    bindNotificationButton();
    consumePushQuery();
    // Re-offer opt-in once for signed-in students, including browser users.
    // Never call Notification.requestPermission without a button tap.
    for(const app of [document.getElementById('studentApp'),document.getElementById('teacherApp')]){
      if(app)new MutationObserver(()=>{if(!app.hidden){settlePendingPush();maybeOfferPush();}}).observe(app,{attributes:true,attributeFilter:['hidden']});
    }
    setTimeout(()=>{settlePendingPush();maybeOfferPush()},3000);
  });

  document.getElementById('studentNotificationBtn')?.addEventListener('click', () => setTimeout(updateUi, 10));
  window.addEventListener('appinstalled', () => maybeOfferPush());
  window.addEventListener('focus', () => {
    updateUi();
    if (supported() && Notification.permission === 'granted') syncExistingSubscription().catch(() => {});
  });
  navigator.serviceWorker?.addEventListener('message', event => {
    if (event.data?.type === 'MATHSIDE_PUSH_OPEN') handlePushOpen(event.data);
  });

  if (typeof db !== 'undefined' && db) {
    db.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
        if(event==='SIGNED_IN'||event==='INITIAL_SESSION')suspending=false;
        setTimeout(() => {
          syncExistingSubscription().catch(() => {});
          maybeOfferPush();
          updateUi();
        }, 1000);
      }
      if(event==='SIGNED_OUT'){
        registrationEpoch++;registered=null;suspending=false;removeLocal(PUSH_SYNC_KEY);pendingPushOpen=null;
        for(const id of ['mathsidePushPrompt','mathsidePushRepairDialog']){const dlg=document.getElementById(id);if(dlg?.open)dlg.close()}
        updateUi();
      }
    });
  }

  window.MathsidePush = {
    enable,
    disable,
    status,
    syncExistingSubscription,
    unregisterForCurrentUser,
    maybeOfferPush,
    resumeAfterSignOutFailure:()=>{suspending=false;updateUi()},
    getDiagnostic: () => registrationFailure
  };
})();
