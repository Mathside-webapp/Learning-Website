(() => {
  if (!('serviceWorker' in navigator)) return;

  let registrationRef = null;
  let reloadingForUpdate = false;
  let applyingUpdate = false;
  let reloadRequired = false;
  let lastController = navigator.serviceWorker.controller;
  let updateDeadline = null;
  let snoozeUntil = 0;
  let lastInteraction = Date.now();
  let lastCheck = 0;
  let checkInFlight = null;
  const CHECK_INTERVAL = 5 * 60 * 1000;
  const REMIND_INTERVAL = 30 * 60 * 1000;
  let deferredInstallPrompt = null;

  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const isIos = () => {
    const ua = navigator.userAgent || '';
    const platform = navigator.platform || '';
    return /iphone|ipad|ipod/i.test(ua)
      || (platform === 'MacIntel' && Number(navigator.maxTouchPoints || 0) > 1);
  };

  const isAndroid = () => /android/i.test(navigator.userAgent || '');

  const isSamsungBrowser = () => /SamsungBrowser/i.test(navigator.userAgent || '');

  const isSafari = () => {
    const ua = navigator.userAgent || '';
    return /safari/i.test(ua)
      && !/chrome|chromium|crios|fxios|edg|opios|duckduckgo/i.test(ua);
  };

  function ensurePwaUi() {
    if (!document.getElementById('pwaOfflineBanner')) {
      const banner = document.createElement('div');
      banner.id = 'pwaOfflineBanner';
      banner.setAttribute('role', 'status');
      banner.innerHTML = '<strong>You are offline.</strong><span> Some Mathside features need an internet connection.</span>';
      Object.assign(banner.style, {
        position: 'fixed', left: '50%', bottom: '18px', transform: 'translateX(-50%)',
        zIndex: '100000', maxWidth: 'calc(100% - 28px)', padding: '11px 16px',
        borderRadius: '14px', background: '#2f241d', color: '#fff',
        boxShadow: '0 14px 34px rgba(47,36,29,.24)',
        font: '600 14px/1.35 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        display: 'none', textAlign: 'center'
      });
      document.body.appendChild(banner);
    }

    if (!document.getElementById('pwaUpdateDialog')) {
      const dialog = document.createElement('dialog');
      dialog.id = 'pwaUpdateDialog';
      dialog.setAttribute('aria-labelledby', 'pwaUpdateTitle');
      dialog.innerHTML = `
        <div class="pwa-card">
          <div class="pwa-card-icon" aria-hidden="true">↻</div>
          <h2 id="pwaUpdateTitle">Mathside update available</h2>
          <p>Get the latest improvements. Your account, grades and saved work will remain unchanged.</p>
          <p id="pwaUpdateStatus" role="status" aria-live="polite"></p>
          <div class="pwa-card-actions">
            <button id="pwaUpdateLaterBtn" type="button" class="pwa-btn pwa-btn-light">Later</button>
            <button id="pwaUpdateNowBtn" type="button" class="pwa-btn pwa-btn-orange">Update now</button>
          </div>
        </div>`;
      dialog.className = 'pwa-dialog';
      document.body.appendChild(dialog);
      dialog.querySelector('#pwaUpdateLaterBtn').addEventListener('click', postponeUpdate);
      dialog.querySelector('#pwaUpdateNowBtn').addEventListener('click', applyUpdate);
      dialog.addEventListener('cancel', event => {
        event.preventDefault();
        if (!applyingUpdate) postponeUpdate();
      });
    }

    if (!document.getElementById('pwaUpdateReminder')) {
      const reminder = document.createElement('button');
      reminder.id = 'pwaUpdateReminder';
      reminder.type = 'button';
      reminder.className = 'pwa-btn pwa-btn-orange';
      reminder.hidden = true;
      reminder.textContent = '↻ Update available';
      reminder.addEventListener('click', () => showUpdatePrompt(true));
      document.body.appendChild(reminder);
    }

    if (!document.getElementById('pwaIosInstallDialog')) {
      const dialog = document.createElement('dialog');
      dialog.id = 'pwaIosInstallDialog';
      dialog.className = 'pwa-dialog pwa-install-dialog';
      dialog.setAttribute('aria-labelledby', 'pwaIosInstallTitle');
      dialog.innerHTML = `
        <div class="pwa-card pwa-ios-card">
          <div class="pwa-card-icon pwa-share-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M12 15V3m0 0L8 7m4-4 4 4M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"
                stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="pwa-card-eyebrow">INSTALL MATHSIDE ON IPHONE</div>
          <h2 id="pwaIosInstallTitle">Add Mathside like an app</h2>
          <p id="pwaIosInstallIntro" class="pwa-ios-intro">
            Apple requires Home Screen web apps to be added from Safari's Share menu.
          </p>

          <div class="pwa-ios-step-list">
            <div class="pwa-ios-step">
              <span class="pwa-ios-step-number">1</span>
              <div><strong>Tap Share</strong><span>Tap the square-with-arrow Share button in Safari.</span></div>
            </div>
            <div class="pwa-ios-step">
              <span class="pwa-ios-step-number">2</span>
              <div><strong>Add to Home Screen</strong><span>Scroll the Share menu and choose <em>Add to Home Screen</em>.</span></div>
            </div>
            <div class="pwa-ios-step">
              <span class="pwa-ios-step-number">3</span>
              <div><strong>Open as Web App</strong><span>If shown, keep <em>Open as Web App</em> enabled, then tap <em>Add</em>.</span></div>
            </div>
          </div>

          <div class="pwa-ios-result">
            <span class="pwa-ios-result-icon">✓</span>
            <span>Mathside will appear on your Home Screen and open without Safari's address bar.</span>
          </div>

          <div class="pwa-card-actions">
            <button id="pwaIosBackBtn" type="button" class="pwa-btn pwa-btn-light">Back</button>
            <button id="pwaIosCopyLinkBtn" type="button" class="pwa-btn pwa-btn-light" hidden>Copy link</button>
            <button id="pwaIosInstallCloseBtn" type="button" class="pwa-btn pwa-btn-orange">Got it</button>
          </div>
        </div>`;
      document.body.appendChild(dialog);

      const copyBtn = dialog.querySelector('#pwaIosCopyLinkBtn');
      const intro = dialog.querySelector('#pwaIosInstallIntro');
      if (!isIos() || !isSafari()) {
        intro.innerHTML = '<strong>Open this Mathside page in Safari on your iPhone or iPad.</strong> Then follow the three steps below.';
        copyBtn.hidden = false;
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(location.href);
            copyBtn.textContent = 'Link copied';
            setTimeout(() => { copyBtn.textContent = 'Copy link'; }, 1800);
          } catch (_) {
            await window.MathsideDialog.copyLink('Copy this Mathside link, then open it in Safari.', location.href);
          }
        });
      }

      dialog.querySelector('#pwaIosInstallCloseBtn').addEventListener('click', () => dialog.close());
      dialog.querySelector('#pwaIosBackBtn').addEventListener('click', () => { dialog.close(); document.getElementById('pwaInstallHelpDialog')?.showModal(); });
    }

    if (!document.getElementById('pwaAndroidInstallDialog')) {
      const dialog = document.createElement('dialog');
      dialog.id = 'pwaAndroidInstallDialog';
      dialog.className = 'pwa-dialog pwa-install-dialog';
      dialog.setAttribute('aria-labelledby', 'pwaAndroidInstallTitle');
      const samsung = isSamsungBrowser();
      dialog.innerHTML = `
        <div class="pwa-card pwa-ios-card">
          <div class="pwa-card-icon" aria-hidden="true">⇩</div>
          <div class="pwa-card-eyebrow">INSTALL MATHSIDE ON ANDROID</div>
          <h2 id="pwaAndroidInstallTitle">Download Mathside for Android</h2>
          <p class="pwa-ios-intro">Download the official Android app, then open the downloaded APK on your phone. Your device may ask you to allow installation from this source.</p>
          <a class="pwa-btn pwa-btn-orange pwa-apk-download" href="./downloads/Mathside.apk" download="Mathside.apk">Download Mathside APK <span aria-hidden="true">↓</span></a>
          <p class="pwa-apk-meta">Version 1.0.0 · 1.1 MB · Android only</p>
          <details class="pwa-browser-options">
            <summary>Install through your browser instead</summary>
          <div class="pwa-ios-step-list">
            <div class="pwa-ios-step"><span class="pwa-ios-step-number">1</span><div><strong>Open the browser menu</strong><span>${samsung ? 'Tap the browser menu button.' : 'Tap the three-dot menu ⋮ in your browser.'}</span></div></div>
            <div class="pwa-ios-step"><span class="pwa-ios-step-number">2</span><div><strong>${samsung ? 'Add page to Home screen' : 'Choose Install app'}</strong><span>${samsung ? 'Choose Add page to, then Home screen.' : 'Choose Install app or Add to Home screen.'}</span></div></div>
            <div class="pwa-ios-step"><span class="pwa-ios-step-number">3</span><div><strong>Confirm</strong><span>Tap Install or Add. Mathside will appear with your other apps.</span></div></div>
          </div>
          <div class="pwa-ios-result"><span class="pwa-ios-result-icon">✓</span><span>After installation, open Mathside from your Home screen for the app-style experience.</span></div>
          <div class="pwa-card-actions">
            <button id="pwaAndroidInstallNowBtn" type="button" class="pwa-btn pwa-btn-orange">Install web app</button>
          </div>
          </details>
          <div class="pwa-card-actions"><button id="pwaAndroidBackBtn" type="button" class="pwa-btn pwa-btn-light">Back</button><button id="pwaAndroidGuideCloseBtn" type="button" class="pwa-btn pwa-btn-light">Close</button></div>
        </div>`;
      document.body.appendChild(dialog);
      dialog.querySelector('#pwaAndroidGuideCloseBtn').addEventListener('click', () => dialog.close());
      dialog.querySelector('#pwaAndroidBackBtn').addEventListener('click', () => { dialog.close(); document.getElementById('pwaInstallHelpDialog')?.showModal(); });
      dialog.querySelector('#pwaAndroidInstallNowBtn').addEventListener('click', async () => {
        if (deferredInstallPrompt) {
          dialog.close();
          deferredInstallPrompt.prompt();
          try { await deferredInstallPrompt.userChoice; } catch (_) {}
          deferredInstallPrompt = null;
          return;
        }
        const btn = dialog.querySelector('#pwaAndroidInstallNowBtn');
        btn.textContent = samsung ? 'Use browser menu' : 'Use ⋮ browser menu';
      });
    }

    if (!document.getElementById('pwaInstallHelpDialog')) {
      const dialog = document.createElement('dialog');
      dialog.id = 'pwaInstallHelpDialog';
      dialog.className = 'pwa-dialog';
      dialog.setAttribute('aria-labelledby', 'pwaInstallHelpTitle');
      const device = isAndroid() ? 'android' : isIos() ? 'ios' : 'desktop';
      dialog.classList.add('pwa-platform-dialog', 'pwa-install-dialog');
      dialog.innerHTML = `
        <div class="pwa-card pwa-platform-card">
          <div class="pwa-platform-grip" aria-hidden="true"></div>
          <button id="pwaInstallHelpCloseBtn" class="pwa-platform-close" type="button" aria-label="Close installation options">×</button>
          <div class="pwa-platform-heading">
            <img src="./icons/icon-192.png" alt="" width="46" height="46">
            <h2 id="pwaInstallHelpTitle">Get Mathside</h2>
            <p>Choose your device</p>
          </div>
          <div class="pwa-device-choices pwa-platform-grid">
            <section class="pwa-platform-option ${device === 'android' ? 'pwa-platform-current' : ''}" aria-label="Android">
              <div class="pwa-platform-art pwa-android-art">${device === 'android' ? '<span class="pwa-platform-match">This device</span>' : ''}<svg viewBox="0 0 160 104" aria-hidden="true" focusable="false"><ellipse cx="80" cy="99" rx="48" ry="4" fill="#315b3826"/><circle cx="80" cy="50" r="40" fill="#bce9c9"/><rect x="56" y="3" width="48" height="95" rx="11" fill="#263b2d"/><rect x="60" y="8" width="40" height="85" rx="7" fill="#fffdf5"/><rect x="74" y="11" width="12" height="3" rx="1.5" fill="#293d2d"/><rect x="64" y="23" width="32" height="17" rx="4" fill="#ff9f52"/><path d="M69 30h20M69 35h12" stroke="#fff" stroke-width="2" stroke-linecap="round"/><rect x="64" y="45" width="32" height="24" rx="4" fill="#f4ead9"/><path d="M70 52h20M70 58h14M70 64h10" stroke="#dfb393" stroke-width="2" stroke-linecap="round"/><rect x="64" y="75" width="32" height="13" rx="4" fill="#e0eddf"/><path d="M69 82l3 3 5-6" fill="none" stroke="#2e8050" stroke-width="2" stroke-linecap="round"/><g transform="translate(108 73)"><circle r="19" fill="#319d62" stroke="#fff" stroke-width="3"/><path d="M-10 1a10 10 0 0 1 20 0v7h-20z" fill="#fff"/><path d="M-6-6l-4-5M6-6l4-5" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="-4" cy="-2" r="1.2" fill="#319d62"/><circle cx="4" cy="-2" r="1.2" fill="#319d62"/></g></svg></div>
              <div class="pwa-platform-content">
                <h3>Android</h3><p>Phones &amp; tablets</p>
                <a class="pwa-platform-action pwa-platform-primary" href="./downloads/Mathside.apk" download="Mathside.apk">Download APK <span aria-hidden="true">↓</span></a>
                <p class="pwa-platform-meta">v1.0.0 · 1.1 MB</p>
                <button id="pwaChooseAndroidBtn" type="button" class="pwa-platform-link">Installation help &amp; web app</button>
              </div>
            </section>
            <section class="pwa-platform-option ${device === 'ios' ? 'pwa-platform-current' : ''}" aria-label="iOS and iPadOS">
              <div class="pwa-platform-art pwa-ios-art">${device === 'ios' ? '<span class="pwa-platform-match">This device</span>' : ''}<svg viewBox="0 0 160 104" aria-hidden="true" focusable="false"><ellipse cx="80" cy="99" rx="52" ry="4" fill="#54466c22"/><circle cx="80" cy="51" r="40" fill="#e6def6"/><rect x="27" y="15" width="75" height="83" rx="9" fill="#7e8192"/><rect x="31" y="19" width="67" height="75" rx="6" fill="#fffcf5"/><rect x="36" y="26" width="55" height="18" rx="4" fill="#ffab66"/><path d="M41 33h22M41 38h15" stroke="white" stroke-width="2" stroke-linecap="round"/><rect x="36" y="50" width="23" height="24" rx="4" fill="#f4e6d3"/><rect x="64" y="50" width="27" height="24" rx="4" fill="#f4e6d3"/><rect x="36" y="79" width="55" height="10" rx="3" fill="#f3e5d1"/><rect x="78" y="3" width="48" height="95" rx="11" fill="#34323c"/><rect x="82" y="8" width="40" height="85" rx="7" fill="#fffdf5"/><rect x="94" y="11" width="16" height="4" rx="2" fill="#34323c"/><rect x="87" y="24" width="30" height="17" rx="4" fill="#ff9f52"/><path d="M92 31h18M92 35h12" stroke="white" stroke-width="2" stroke-linecap="round"/><rect x="87" y="47" width="30" height="38" rx="5" fill="#eee7f9"/><path d="M98 60h-5v17h18V60h-5M102 65V53m-5 5 5-5 5 5" fill="none" stroke="#6d5d9f" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
              <div class="pwa-platform-content">
                <h3>iOS / iPadOS</h3><p>iPhone &amp; iPad</p>
                <button id="pwaChooseIosBtn" type="button" class="pwa-platform-action pwa-platform-dark">How to install <span aria-hidden="true">→</span></button>
                <p class="pwa-platform-meta">Install through Safari</p>
              </div>
            </section>
          </div>
          <button id="pwaChooseBrowserBtn" class="pwa-platform-computer ${device === 'desktop' ? 'pwa-platform-computer-current' : ''}" type="button">
            <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" width="30" height="30"><rect x="3" y="5" width="26" height="18" rx="3" stroke="currentColor" stroke-width="2"/><path d="M11 28h10m-5-5v5M7 19h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
            <span><strong>Install on your computer</strong><small>Use your browser’s install feature</small></span>
            <span aria-hidden="true" class="pwa-platform-arrow">›</span>
          </button>
          <p id="pwaDesktopInstallHint" role="status" hidden>If no install prompt appears, choose Install app or Add to Home screen from your browser menu.</p>
          <p class="pwa-platform-footer">Official Mathside download · Android APK is for Android only.</p><div class="ms-policy-install ms-privacy"><p>Install only on a device you are allowed to use. Optional device permissions can be changed in settings.</p><nav class="ms-policy-links"><a href="./privacy.html#privacy" target="_blank" rel="noopener">Privacy policy</a><a href="./privacy.html#terms" target="_blank" rel="noopener">Terms &amp; conditions</a></nav></div>
        </div>`;
      document.body.appendChild(dialog);
      dialog.querySelector('#pwaInstallHelpCloseBtn').addEventListener('click', () => dialog.close());
      for (const [id, target] of [['pwaChooseAndroidBtn','pwaAndroidInstallDialog'],['pwaChooseIosBtn','pwaIosInstallDialog']]) {
        dialog.querySelector('#'+id).addEventListener('click', () => {
          dialog.close();
          document.getElementById(target)?.showModal();
        });
      }
      dialog.querySelector('#pwaChooseBrowserBtn').addEventListener('click', async () => {
        if (deferredInstallPrompt) {
          dialog.close();
          deferredInstallPrompt.prompt();
          try { await deferredInstallPrompt.userChoice; } catch (_) {}
          deferredInstallPrompt = null;
        } else {
          dialog.querySelector('#pwaDesktopInstallHint').hidden = false;
        }
      });
    }

    if (!document.getElementById('pwaRuntimeStyles')) {
      const style = document.createElement('style');
      style.id = 'pwaRuntimeStyles';
      style.textContent = `
        .pwa-dialog{border:0;padding:0;border-radius:22px;background:transparent;max-width:none}
        .pwa-dialog::backdrop{background:rgba(30,22,17,.5);backdrop-filter:blur(3px)}
        .pwa-card{width:min(440px,calc(100vw - 36px));padding:26px;border-radius:22px;background:#fff;color:#2f241d;box-shadow:0 24px 70px rgba(47,36,29,.24);font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}
        .pwa-card-icon{width:52px;height:52px;border-radius:16px;background:#fff1e8;color:#ff6500;display:grid;place-items:center;font-size:26px;margin-bottom:14px}
        .pwa-card-eyebrow{font-size:12px;font-weight:800;letter-spacing:.14em;color:#ff6500;margin-bottom:6px}
        .pwa-card h2{margin:0 0 8px;font-size:25px;line-height:1.1}
        .pwa-card p{margin:0;color:#6e6259;line-height:1.55}
        .pwa-card-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:22px;flex-wrap:wrap}
        .pwa-btn{border-radius:12px;padding:10px 16px;font-weight:800;cursor:pointer;font:inherit}
        .pwa-btn-light{border:1px solid #ead8cb;background:#fff;color:#2f241d}
        .pwa-btn-orange{border:0;background:#ff6500;color:#fff;padding-inline:18px}
        .pwa-apk-download{box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:48px;text-decoration:none!important;color:#fff!important;text-align:center;font-weight:800}
        .pwa-card .pwa-apk-meta{margin:8px 0 18px;text-align:center;font-size:12px}
        .pwa-browser-options{border-top:1px solid #ead8cb;padding-top:14px}
        .pwa-browser-options summary{font-weight:700;font-size:14px;cursor:pointer;color:#905024}
        .pwa-device-choices{display:grid;gap:10px;margin:18px 0}
        #pwaDesktopInstallHint{font-size:13px}
        .pwa-dialog{max-height:calc(100dvh - 24px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));overflow:auto}
        .pwa-card{box-sizing:border-box}

        @font-face{font-family:PwaFredoka;src:url('./assets/portal/fredoka-600.woff2') format('woff2');font-weight:600;font-display:swap}
        .pwa-install-dialog[open]{animation:pwa-install-in 240ms cubic-bezier(.2,.75,.25,1) both}
        @keyframes pwa-install-in{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}
        .pwa-install-dialog .pwa-card h2,.pwa-platform-option h3{font-family:PwaFredoka,system-ui,sans-serif;font-weight:600}
        .pwa-platform-dialog{border-radius:26px;box-shadow:0 24px 70px #35241644}
        .pwa-platform-card{position:relative;width:min(600px,calc(100vw - 36px));padding:25px;background:#fcf7ee;border:1px solid #ecdcc9;border-radius:26px}
        .pwa-platform-heading{text-align:center;margin:0 0 18px;display:grid;justify-items:center;gap:5px}
        .pwa-platform-heading img{border-radius:13px;box-shadow:0 4px 13px #a16b2d22}
        .pwa-platform-heading h2{font-size:32px;margin:0;letter-spacing:-.02em}
        .pwa-platform-heading p{font-size:14px;color:#6c5b4d}
        .pwa-platform-close{position:absolute;top:12px;right:12px;width:42px;height:42px;border:1px solid #e5d8c7;border-radius:50%;background:#fffdf8;color:#5b4735;font-size:26px;line-height:1;cursor:pointer;display:grid;place-items:center}
        .pwa-platform-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0 0 14px}
        .pwa-platform-option{min-width:0;overflow:hidden;border:1px solid #e6d9c7;border-radius:18px;background:#fff;box-shadow:0 3px 9px #502f1610;transition:transform .2s,box-shadow .2s;display:flex;flex-direction:column}
        .pwa-platform-option:hover{transform:translateY(-2px);box-shadow:0 7px 18px #502f1620}
        .pwa-platform-current{border:2px solid #f17213}
        .pwa-platform-art{position:relative;display:grid;place-items:center;height:130px;overflow:hidden}
        .pwa-platform-art svg{width:min(160px,100%);height:112px;display:block}
        .pwa-android-art{background:linear-gradient(145deg,#e6f5e7,#f6fbef)}
        .pwa-ios-art{background:linear-gradient(145deg,#f1eaf9,#f9f6ff)}
        .pwa-platform-match{position:absolute;top:7px;left:7px;z-index:1;padding:3px 7px;background:#fff5e4;color:#9b4000;border-radius:8px;font-size:10px;font-weight:800;border:1px solid #f5cc9f}
        .pwa-platform-content{display:flex;flex-direction:column;align-items:center;text-align:center;padding:14px 12px 12px;flex:1}
        .pwa-platform-option h3{font-size:23px;line-height:1.1;margin:0 0 4px;color:#352419}
        .pwa-platform-content>p{font-size:12px;color:#786b61;line-height:1.3;margin:0 0 12px}
        .pwa-platform-action{display:flex!important;justify-content:center;align-items:center;gap:7px;box-sizing:border-box;width:100%;min-height:44px;padding:10px 8px;border:0;border-radius:11px;font:800 13px/1.25 system-ui,sans-serif;text-decoration:none!important;text-align:center;cursor:pointer;transition:filter .15s,transform .15s}
        .pwa-platform-primary{background:#c94a00;color:#fff!important}
        .pwa-platform-dark{background:#34251c;color:#fff!important}
        .pwa-platform-action:hover{filter:brightness(1.08)}.pwa-platform-action:active{transform:scale(.98)}
        .pwa-platform-content>p.pwa-platform-meta{margin:8px 0 5px;font-size:11px;color:#796a5d}
        .pwa-platform-link{appearance:none;border:0;background:transparent;padding:7px 0;color:#915022;text-decoration:underline;text-underline-offset:2px;font:600 11px/1.3 system-ui,sans-serif;cursor:pointer;min-height:44px}
        .pwa-platform-computer{display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:12px 14px;background:#f0e6d7;border:1px solid #e3d1ba;border-radius:13px;text-align:left;color:#5c4431;cursor:pointer}
        .pwa-platform-computer-current{border-color:#ec9d5d;background:#fff0db}
        .pwa-platform-computer>span:nth-child(2){display:grid;gap:3px;flex:1}
        .pwa-platform-computer strong{font-size:14px;color:#302218}.pwa-platform-computer small{font-size:12px;color:#6e5b4b}
        .pwa-platform-arrow{font-size:26px}.pwa-platform-footer{text-align:center;font-size:11px!important;color:#78685a!important;margin:13px 0 0!important}
        #pwaDesktopInstallHint:not([hidden]){margin:10px 0 0;padding:10px;border-radius:10px;background:#fff1de}
        .pwa-install-dialog :is(button,a,summary):focus-visible{outline:3px solid #c65a0a;outline-offset:2px}
        .pwa-platform-grip{display:none}
        @media(max-width:600px){
          .pwa-platform-dialog[open]{animation:pwa-platform-sheet-in 280ms cubic-bezier(.2,.75,.25,1) both}
          @keyframes pwa-platform-sheet-in{from{opacity:0;transform:translateY(45px)}to{opacity:1;transform:translateY(0)}}
          .pwa-platform-dialog{position:fixed;inset:auto 0 0;margin:0 auto;width:100%;max-width:100%;max-height:calc(100dvh - env(safe-area-inset-top,0px) - 12px);border-radius:25px 25px 0 0}
          .pwa-platform-card{width:100%;border-radius:25px 25px 0 0;padding:15px 13px calc(16px + env(safe-area-inset-bottom,0px))}
          .pwa-platform-grip{display:block;margin:0 auto 10px;width:34px;height:4px;background:#d9c8b3;border-radius:4px}
          .pwa-platform-heading{margin-bottom:14px;gap:4px}.pwa-platform-heading h2{font-size:28px}.pwa-platform-heading img{width:40px;height:40px}
          .pwa-platform-art{height:106px}.pwa-platform-art svg{height:91px}
          .pwa-platform-grid{gap:8px}.pwa-platform-content{padding:11px 7px 8px}.pwa-platform-option h3{font-size:20px}
          .pwa-platform-action{font-size:12px;gap:4px;padding:10px 5px}.pwa-platform-computer{gap:9px;padding:10px}
        }
        @media(max-width:340px){.pwa-platform-option h3{font-size:18px}.pwa-platform-action{font-size:11px}.pwa-platform-content>p{font-size:11px}}
        @media(prefers-reduced-motion:reduce){.pwa-install-dialog[open],.pwa-platform-dialog[open]{animation:none}.pwa-platform-option,.pwa-platform-action{transition:none}}
        #pwaUpdateStatus:not(:empty){margin-top:14px;padding:10px 12px;border-radius:10px;background:#fff5e8;color:#70431f;font-size:13px}
        #pwaUpdateReminder{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:calc(84px + env(safe-area-inset-bottom));z-index:150;box-shadow:0 5px 18px #44230e30;font-size:13px}
        #pwaUpdateReminder[hidden]{display:none!important}
        #pwaUpdateDialog .pwa-btn:disabled{opacity:.65;cursor:wait}
        .pwa-share-icon svg{width:25px;height:25px}
        .pwa-ios-intro{margin-bottom:16px!important}
        .pwa-ios-step-list{display:grid;gap:10px;margin-top:16px}
        .pwa-ios-step{display:grid;grid-template-columns:34px 1fr;gap:11px;align-items:start;padding:12px;border:1px solid #f1dfd2;background:#fffaf6;border-radius:14px}
        .pwa-ios-step-number{width:30px;height:30px;border-radius:10px;background:#ff6500;color:#fff;display:grid;place-items:center;font-weight:900}
        .pwa-ios-step strong{display:block;font-size:14px;color:#2f241d;margin-bottom:2px}
        .pwa-ios-step div span{display:block;font-size:13px;line-height:1.42;color:#6e6259}
        .pwa-ios-result{display:flex;gap:9px;align-items:flex-start;margin-top:14px;padding:11px 12px;border-radius:13px;background:#f3fbf4;color:#36563d;font-size:12px;line-height:1.4}
        .pwa-ios-result-icon{width:20px;height:20px;flex:0 0 20px;border-radius:50%;display:grid;place-items:center;background:#dff3e3;color:#28743a;font-weight:900}
        @media(max-width:520px){
          .pwa-ios-card{padding:20px!important}
          .pwa-ios-card h2{font-size:22px}
          .pwa-ios-step{padding:10px}
        }
        #pwaInstallBtn{white-space:nowrap}
        /* Step 5.7: stable two-row install layout.
           Desktop/tablet: Start + Sign in on row 1, Install centered on row 2.
           Mobile: all three buttons stack full width. No label is allowed to wrap. */
        #pwaInstallBtn{white-space:nowrap!important}
        #publicSite .hero-buttons > .btn{
          min-height:50px!important;
          height:50px!important;
          padding:13px 18px!important;
          font-size:16px!important;
          line-height:1!important;
          white-space:nowrap!important;
          overflow:visible!important;
        }
        .pwa-install-button{
          position:relative!important;
          border:1px solid #4a3326!important;
          color:#fff!important;
          background:#30251d!important;
          box-shadow:0 8px 20px rgba(48,37,29,.16)!important;
          display:inline-flex!important;align-items:center!important;justify-content:center!important;
          transition:transform .18s ease,box-shadow .18s ease,background .18s ease!important;
        }
        .pwa-install-button > span{margin:0!important;font-size:inherit!important;line-height:1!important;font-weight:800!important;white-space:nowrap!important}
        .pwa-install-button .pwa-download-icon{
          position:absolute;right:16px;top:50%;transform:translateY(-50%);
          width:17px;height:17px;display:block;color:#ff8a3d;
        }
        .pwa-install-button:hover{transform:translateY(-2px);background:#3b2d24!important;box-shadow:0 10px 22px rgba(48,37,29,.22)!important}
        .pwa-install-button:focus-visible{outline:3px solid rgba(255,101,0,.25)!important;outline-offset:3px}

        @media(min-width:521px){
          #publicSite .hero-buttons{
            display:grid!important;
            grid-template-columns:repeat(2,210px)!important;
            width:max-content!important;
            max-width:432px!important;
            gap:10px 12px!important;
            align-items:stretch!important;
          }
          #publicSite .hero-buttons > .btn{width:210px!important}
          #publicSite .hero-buttons > #pwaInstallBtn{
            grid-column:1 / -1!important;
            justify-self:center!important;
          }
        }
        @media(max-width:1100px) and (min-width:521px){
          #publicSite .hero-buttons > .btn{font-size:14px!important}
        }
        @media(max-width:520px){
          #publicSite .hero-buttons{
            display:grid!important;
            grid-template-columns:1fr!important;
            width:100%!important;
            max-width:100%!important;
            gap:10px!important;
          }
          #publicSite .hero-buttons > .btn{
            width:100%!important;
            height:50px!important;
            min-height:50px!important;
            font-size:13px!important;
            padding:12px 16px!important;
          }
          .hero-buttons #pwaInstallBtn .pwa-download-icon{width:16px;height:16px;right:16px}
        }
      `;
      document.head.appendChild(style);
    }

    ensureInstallButton();
  }

  function ensureInstallButton() {
    if (isStandalone()) {
      document.getElementById('pwaInstallBtn')?.remove();
      return;
    }

    const actions = document.querySelector('#publicSite .hero-buttons');
    if (!actions || document.getElementById('pwaInstallBtn')) return;

    const button = document.createElement('button');
    button.id = 'pwaInstallBtn';
    button.type = 'button';
    button.className = 'btn btn-large pwa-install-button';
    button.innerHTML = `
      <span>Install Mathside</span>
      <svg class="pwa-download-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3v11m0 0 4-4m-4 4-4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;

    button.addEventListener('click', async () => {
      const help = document.getElementById('pwaInstallHelpDialog');
      if (help && typeof help.showModal === 'function') help.showModal();
    });

    actions.appendChild(button);
  }

  function updateConnectivityUi() {
    ensurePwaUi();
    const banner = document.getElementById('pwaOfflineBanner');
    if (banner) banner.style.display = navigator.onLine ? 'none' : 'block';
  }

  // Only interrupt explicitly read-only landing screens. In particular, the
  // notebook, grading, activity editor and task submission views are excluded
  // even when no field currently has focus.
  function visible(element) {
    return !!element && !element.hidden && element.getClientRects().length > 0
      && getComputedStyle(element).visibility !== 'hidden';
  }

  function safeToUpdate() {
    if (document.visibilityState !== 'visible' || !navigator.onLine) return false;
    if (typeof loadingDepth !== 'undefined' && loadingDepth > 0) return false;
    const ownDialog = document.getElementById('pwaUpdateDialog');
    if ([...document.querySelectorAll('dialog[open], [aria-modal="true"]')]
      .some(el => el !== ownDialog && visible(el))) return false;
    if ([...document.querySelectorAll('[data-mathside-busy="1"], [aria-busy="true"], #appLoading')]
      .some(el => !ownDialog?.contains(el) && visible(el))) return false;
    const focused = document.activeElement;
    if (!ownDialog?.contains(focused) && focused?.matches('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return false;

    if (visible(document.getElementById('teacherApp'))) {
      return visible(document.querySelector('#view-dashboard.active'));
    }
    if (visible(document.getElementById('studentApp'))) {
      if (window.MathsideNotebook?.hasPendingUpdateWork?.()) return false;
      return !!document.querySelector('#nbNav [data-nb-go="overview"][aria-current="page"]');
    }
    return visible(document.getElementById('publicSite'));
  }

  function hasUpdate() {
    return reloadRequired || !!(registrationRef?.waiting && navigator.serviceWorker.controller);
  }

  function setUpdateStatus(message = '', busy = false) {
    const dialog = document.getElementById('pwaUpdateDialog');
    if (!dialog) return;
    dialog.querySelector('#pwaUpdateStatus').textContent = message;
    const now = dialog.querySelector('#pwaUpdateNowBtn');
    now.disabled = busy;
    now.textContent = busy ? 'Updating…' : 'Update now';
    now.setAttribute('aria-busy', String(busy));
    dialog.querySelector('#pwaUpdateLaterBtn').disabled = busy;
  }

  function postponeUpdate() {
    if (applyingUpdate) return;
    snoozeUntil = Date.now() + REMIND_INTERVAL;
    document.getElementById('pwaUpdateDialog')?.close();
    refreshUpdateUi();
  }

  function showUpdatePrompt(manual = false) {
    if (!hasUpdate() || applyingUpdate || !safeToUpdate()) return;
    if (!manual && (Date.now() < snoozeUntil || Date.now() - lastInteraction < 1800)) return;
    const dialog = document.getElementById('pwaUpdateDialog');
    if (!dialog || dialog.open || typeof dialog.showModal !== 'function') return;
    setUpdateStatus();
    try {
      dialog.showModal();
      document.getElementById('pwaUpdateReminder').hidden = true;
    } catch (_) { /* Another dialog may have opened; retry on a safe screen. */ }
  }

  function refreshUpdateUi() {
    const dialog = document.getElementById('pwaUpdateDialog');
    const reminder = document.getElementById('pwaUpdateReminder');
    const safe = safeToUpdate();
    if ((!safe || !hasUpdate()) && dialog?.open && !applyingUpdate) dialog.close();
    if (reminder) reminder.hidden = !hasUpdate() || !safe || applyingUpdate || !!dialog?.open;
    if (safe && hasUpdate() && !dialog?.open) showUpdatePrompt();
  }

  function stopApplying(message) {
    clearTimeout(updateDeadline);
    updateDeadline = null;
    applyingUpdate = false;
    setUpdateStatus(message);
    refreshUpdateUi();
  }

  function reloadWhenApproved() {
    if (reloadingForUpdate) return;
    if (!safeToUpdate()) {
      reloadRequired = true;
      stopApplying('Update ready. Return to the Home or Dashboard screen to finish.');
      return;
    }
    clearTimeout(updateDeadline);
    reloadingForUpdate = true;
    location.reload();
  }

  function applyUpdate() {
    if (applyingUpdate || !hasUpdate() || !safeToUpdate()) {
      refreshUpdateUi();
      return;
    }
    applyingUpdate = true;
    setUpdateStatus('Getting the new version ready. Please wait…', true);
    if (reloadRequired && !registrationRef?.waiting) {
      reloadWhenApproved();
      return;
    }
    const worker = registrationRef?.waiting;
    if (!worker) {
      stopApplying('The update is not ready yet. Please try again.');
      return;
    }
    // A timeout is for recovery, NEVER a reason to reload unsaved work.
    updateDeadline = setTimeout(() => {
      if (applyingUpdate) stopApplying('The update is taking longer than expected. Please try again.');
    }, 20000);
    try {
      worker.postMessage({ type: 'MATHSIDE_APPLY_UPDATE' });
    } catch (_) {
      stopApplying('Could not start the update. Please try again.');
    }
  }

  function watchRegistration(registration) {
    registrationRef = registration;
    const watch = worker => {
      if (!worker) return;
      worker.addEventListener('statechange', refreshUpdateUi);
    };
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
    refreshUpdateUi();
  }

  function checkForUpdate(force = false) {
    if (!registrationRef || !navigator.onLine || document.visibilityState !== 'visible') return;
    if (checkInFlight || (!force && Date.now() - lastCheck < CHECK_INTERVAL)) return;
    lastCheck = Date.now();
    checkInFlight = registrationRef.update().catch(() => {}).finally(() => {
      checkInFlight = null;
      refreshUpdateUi();
    });
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    ensurePwaUi();
    ensureInstallButton();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    document.getElementById('pwaInstallBtn')?.remove();
  });

  window.addEventListener('online', () => {
    updateConnectivityUi();
    checkForUpdate(true);
    refreshUpdateUi();
  });
  window.addEventListener('offline', () => {
    updateConnectivityUi();
    if (applyingUpdate) stopApplying('You are offline. Reconnect and try again.');
    refreshUpdateUi();
  });

  navigator.serviceWorker.addEventListener('message', event => {
    if (event.data?.type === 'MATHSIDE_UPDATE_BLOCKED' && applyingUpdate) {
      stopApplying('Close Mathside in your other browser tabs or app windows, then try again.');
    }
    if (event.data?.type === 'MATHSIDE_UPDATE_FAILED' && applyingUpdate) {
      stopApplying('Could not activate the update. Please try again.');
    }
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const controller = navigator.serviceWorker.controller;
    const wasControlled = !!lastController;
    lastController = controller;
    if (!controller || !wasControlled) return; // first installation
    reloadRequired = true;
    // Never reload another already-open tab just because the worker changed.
    if (applyingUpdate) reloadWhenApproved();
    else refreshUpdateUi();
  });

  window.addEventListener('load', async () => {
    ensurePwaUi();
    updateConnectivityUi();

    try {
      const registration = await navigator.serviceWorker.register('./service-worker.js', {
        scope: './', updateViaCache: 'none'
      });
      watchRegistration(registration);
      checkForUpdate(true);
      ['pointerdown', 'keydown', 'input'].forEach(type =>
        document.addEventListener(type, () => { lastInteraction = Date.now(); }, {capture:true, passive:true}));
      window.addEventListener('focus', () => { checkForUpdate(); refreshUpdateUi(); });
      document.addEventListener('visibilitychange', () => { checkForUpdate(); refreshUpdateUi(); });
      setInterval(() => {
        if (document.visibilityState === 'visible') {
          refreshUpdateUi();
          checkForUpdate();
        }
      }, 1500);
    } catch (error) {
      console.error('Mathside service worker registration failed:', error);
    }
  });
})();
