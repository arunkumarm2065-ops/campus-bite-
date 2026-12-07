/* ==========================================================================
   CampusBite Push & Live Notifications — push-notifications.js
   General live drop-down alerts + OS/Mobile System Push Notifications via
   Service Worker + clean Notification Center cards.
   ========================================================================== */
(function () {
  'use strict';
  if (window.CBPush) return;

  var ICON_SVG = 'assets/campusbite-c-icon.png';
  var swReg = null;
  var baselineReady = false;
  var seenIds = new Set();
  var soundOn = true;
  var NOTIF_KEY = 'cb_notif_enabled';
  var notificationsOn = true;
  try {
    soundOn = localStorage.getItem('cb_notif_sound') !== 'off';
    notificationsOn = localStorage.getItem(NOTIF_KEY) !== 'off';
  } catch (e) {}

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function hasPushSupport() {
    return typeof window !== 'undefined' && 'Notification' in window;
  }

  function permState() {
    if (!hasPushSupport()) return 'unsupported';
    return Notification.permission || 'default';
  }

  function stageMeta(n) {
    var title = String(n && n.title || '').toLowerCase();
    var body = String(n && (n.body || n.message) || '').toLowerCase();
    var text = title + ' ' + body;
    if (/cancel|refund|expired/.test(text)) {
      return { emoji: '❌', badge: 'Cancelled', pct: 100, color: '#ef4444', bg: 'bg-red-100 text-red-700', border: 'border-l-red-500', chime: 'warn' };
    }
    if (/expir/.test(text)) {
      return { emoji: '⚠️', badge: 'Alert', pct: 60, color: '#f59e0b', bg: 'bg-amber-100 text-amber-800', border: 'border-l-amber-500', chime: 'warn' };
    }
    if (/ready/.test(text)) {
      return { emoji: '🛎️', badge: 'Ready for Pickup', pct: 85, color: '#10b981', bg: 'bg-emerald-100 text-emerald-700', border: 'border-l-emerald-500', chime: 'ready' };
    }
    if (/complete|resolved/.test(text)) {
      return { emoji: '✅', badge: 'Completed', pct: 100, color: '#2563eb', bg: 'bg-blue-100 text-blue-700', border: 'border-l-blue-500', chime: 'soft' };
    }
    if (/pre-order|🎉/.test(text)) {
      return { emoji: '🎉', badge: 'Pre-Order', pct: 35, color: '#9333ea', bg: 'bg-purple-100 text-purple-800', border: 'border-l-purple-500', chime: 'soft' };
    }
    if (/new order|received/.test(text)) {
      return { emoji: '🔔', badge: 'New Order', pct: 30, color: '#f97316', bg: 'bg-orange-100 text-orange-800', border: 'border-l-orange-500', chime: 'ready' };
    }
    if (/confirm|preparing|accept/.test(text)) {
      return { emoji: '👨‍🍳', badge: 'Preparing', pct: 50, color: '#f97316', bg: 'bg-orange-100 text-orange-800', border: 'border-l-orange-500', chime: 'soft' };
    }
    return { emoji: '📢', badge: 'Update', pct: 0, color: '#f97316', bg: 'bg-slate-100 text-slate-700', border: 'border-l-orange-500', chime: 'soft' };
  }

  function playChime(kind) {
    if (!notificationsOn || !soundOn) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = playChime._ctx || (playChime._ctx = new AC());
      if (ctx.state === 'suspended') ctx.resume();
      var now = ctx.currentTime;
      var notes = kind === 'ready' ? [587.33, 880, 1174.66] : kind === 'warn' ? [440, 349.23] : [659.25, 880];
      notes.forEach(function (freq, i) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.0001, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.08 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.24);
      });
    } catch (e) {}
  }

  function registerSW() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      swReg = reg;
    }).catch(function () {});

    navigator.serviceWorker.addEventListener('message', function (ev) {
      var data = ev && ev.data;
      if (data && data.type === 'cb-notif-click' && data.notificationId && typeof window.openNotificationOrder === 'function') {
        window.openNotificationOrder(data.notificationId);
      }
    });
  }

  async function requestPermission() {
    if (!hasPushSupport()) {
      alert('System notifications are not supported in this browser.');
      return 'unsupported';
    }
    try {
      var res = await Notification.requestPermission();
      updatePanelControls();
      removeOptInBar();
      if (res === 'granted') {
        notificationsOn = true;
        try { localStorage.setItem(NOTIF_KEY, 'on'); } catch (e) {}
        sendTestAlert(true);
      } else if (res === 'denied') {
        alert('Notifications are blocked in your browser settings. Allow notifications for this site to receive outside alerts.');
      }
      return res;
    } catch (e) {
      return permState();
    }
  }

  function showOSNotification(n, meta) {
    if (!notificationsOn || permState() !== 'granted') return;
    var title = (meta.emoji ? meta.emoji + ' ' : '') + (n.title || 'CampusBite Update');
    var body = String(n.body || n.message || 'Tap to check your order status.');
    var opts = {
      body: body,
      icon: ICON_SVG,
      badge: ICON_SVG,
      tag: 'cb-' + String(n.id || Date.now()),
      renotify: true,
      vibrate: [120, 60, 120],
      requireInteraction: meta.chime === 'ready',
      data: {
        notificationId: String(n.id || ''),
        orderId: String(n.orderId || ''),
        token: String(n.token || '')
      }
    };
    if (swReg && typeof swReg.showNotification === 'function') {
      swReg.showNotification(title, opts).catch(function () {
        tryFallbackNotification(title, opts, n);
      });
    } else {
      tryFallbackNotification(title, opts, n);
    }
  }

  function tryFallbackNotification(title, opts, n) {
    try {
      var notif = new Notification(title, opts);
      notif.onclick = function () {
        try { window.focus(); } catch (e) {}
        if (n && n.id && typeof window.openNotificationOrder === 'function') {
          window.openNotificationOrder(n.id);
        }
        notif.close();
      };
    } catch (e) {}
  }

  function showInAppBanner(n, meta) {
    if (!document.body) return;
    var host = document.getElementById('cbPushBannerHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'cbPushBannerHost';
      host.className = 'cb-push-host';
      host.setAttribute('aria-live', 'polite');
      document.body.appendChild(host);
    }
    while (host.children.length >= 2) host.firstElementChild.remove();

    var card = document.createElement('div');
    card.className = 'cb-push-banner';
    card.setAttribute('role', 'status');
    card.innerHTML =
      '<div class="cb-push-card">' +
        '<div class="cb-push-row">' +
          '<span class="cb-push-icon" style="background:' + meta.color + '20;color:' + meta.color + '">' + meta.emoji + '</span>' +
          '<div class="cb-push-body">' +
            '<div class="cb-push-top">' +
              '<b>' + esc(n.title || 'CampusBite') + '</b>' +
              (n.token ? '<span class="cb-push-token">' + esc(n.token) + '</span>' : '<span class="cb-push-pill">' + esc(meta.badge) + '</span>') +
            '</div>' +
            '<p>' + esc(n.body || n.message || '') + '</p>' +
          '</div>' +
          '<button type="button" class="cb-push-close" aria-label="Dismiss notification">×</button>' +
        '</div>' +
      '</div>';

    card.addEventListener('click', function (e) {
      if (e.target.closest('.cb-push-close')) {
        dismissBanner(card);
        return;
      }
      dismissBanner(card);
      if (n && n.id && typeof window.openNotificationOrder === 'function') {
        window.openNotificationOrder(n.id);
      }
    });

    host.appendChild(card);
    setTimeout(function () { dismissBanner(card); }, meta.chime === 'ready' ? 6800 : 4800);
  }

  function dismissBanner(card) {
    if (!card || !card.isConnected || card.dataset.leaving) return;
    card.dataset.leaving = '1';
    card.classList.add('is-leaving');
    setTimeout(function () { if (card.isConnected) card.remove(); }, 240);
  }

  function triggerAlert(n) {
    if (!n || !notificationsOn) return;
    var meta = stageMeta(n);
    playChime(meta.chime);
    try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate([80, 40, 80]); } catch (e) {}
    showInAppBanner(n, meta);
    showOSNotification(n, meta);
  }

  function clearActiveBanners() {
    var host = document.getElementById('cbPushBannerHost');
    if (host) host.innerHTML = '';
  }

  function setEnabled(next) {
    notificationsOn = !!next;
    try { localStorage.setItem(NOTIF_KEY, notificationsOn ? 'on' : 'off'); } catch (e) {}
    if (!notificationsOn) clearActiveBanners();
    else if (hasPushSupport() && permState() === 'default') requestPermission();
    updatePanelControls();
    return notificationsOn;
  }

  function visibleForCurrentUser() {
    var list = typeof notifications !== 'undefined' && Array.isArray(notifications) ? notifications : [];
    var role = typeof currentRole !== 'undefined' ? currentRole : '';
    var user = typeof currentUser !== 'undefined' ? currentUser : {};
    if (!role) return [];
    return list.filter(function (n) {
      return role === 'admin' || (n.recipientId
        ? n.recipientId === user.uid
        : (!n.targetUsername || n.targetUsername === user.username));
    });
  }

  function checkForNewNotifications() {
    if (typeof currentRole === 'undefined' || !currentRole) {
      baselineReady = false;
      seenIds.clear();
      removeOptInBar();
      return;
    }
    var visible = visibleForCurrentUser();
    if (!baselineReady) {
      visible.forEach(function (n) { if (n && n.id) seenIds.add(String(n.id)); });
      baselineReady = true;
      return;
    }
    var fresh = [];
    visible.forEach(function (n) {
      var id = String(n && n.id || '');
      if (!id || seenIds.has(id)) return;
      seenIds.add(id);
      if (!n.read) fresh.push(n);
    });
    if (fresh.length) {
      // Trigger for the newest unread item cleanly (avoid spamming on bulk load)
      triggerAlert(fresh[0]);
    }
  }

  function renderRichNotificationList() {
    var listEl = document.getElementById('notificationList');
    if (!listEl) return;
    var visible = visibleForCurrentUser();
    if (!visible.length) {
      listEl.innerHTML = '<div class="p-8 text-center text-slate-400 text-sm">No notifications yet. Order updates will pop here live!</div>';
      return;
    }
    listEl.innerHTML = visible.map(function (n) {
      var meta = stageMeta(n);
      var idLiteral = typeof window.inlineArg === 'function' ? window.inlineArg(n.id) : JSON.stringify(n.id);
      return '<button type="button" onclick="openNotificationOrder(' + idLiteral + ')" class="notification-row w-full text-left p-3.5 border-b hover:bg-slate-50 transition ' + (n.read ? 'bg-white' : 'bg-orange-50/75') + '">' +
        '<span class="flex items-start gap-3">' +
          '<span class="w-9 h-9 rounded-full grid place-items-center text-base shrink-0 ' + meta.bg + '">' + meta.emoji + '</span>' +
          '<span class="min-w-0 flex-1">' +
            '<span class="flex items-center justify-between gap-2">' +
              '<b class="text-sm text-slate-900 truncate">' + esc(n.title || 'Notification') + '</b>' +
              (!n.read ? '<span class="w-2 h-2 rounded-full bg-orange-500 shrink-0" aria-label="Unread"></span>' : '') +
            '</span>' +
            '<span class="block text-xs text-slate-600 mt-0.5 leading-relaxed">' + esc(n.body || n.message || '') + '</span>' +
            '<span class="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-400 mt-1.5">' +
              '<span>' + esc(meta.badge) + (n.token ? ' • ' + esc(n.token) : '') + '</span>' +
              '<span>' + esc(n.time || '') + '</span>' +
            '</span>' +
          '</span>' +
        '</span>' +
      '</button>';
    }).join('');
  }

  function updatePanelControls() {
    var panel = document.getElementById('notificationPanel');
    if (!panel) return;
    var header = panel.firstElementChild;
    if (header && !document.getElementById('cbPushControls')) {
      var bar = document.createElement('div');
      bar.id = 'cbPushControls';
      bar.className = 'px-4 py-2 bg-slate-50 border-b flex items-center justify-between gap-2 text-[11px]';
      bar.innerHTML =
        '<div class="flex items-center gap-1.5">' +
          '<button id="cbPushPermBtn" type="button" class="px-2.5 py-1 rounded-full font-extrabold transition"></button>' +
          '<button id="cbPushSoundBtn" type="button" class="px-2 py-1 rounded-full border border-slate-200 bg-white font-bold text-slate-700" title="Toggle notification sound"></button>' +
        '</div>' +
        '<button id="cbPushTestBtn" type="button" class="px-2.5 py-1 rounded-full bg-white border border-orange-200 text-orange-700 font-bold hover:bg-orange-50">Test Alert</button>';
      header.insertAdjacentElement('afterend', bar);

      var permBtnInit = bar.querySelector ? bar.querySelector('#cbPushPermBtn') : document.getElementById('cbPushPermBtn');
      var soundBtnInit = bar.querySelector ? bar.querySelector('#cbPushSoundBtn') : document.getElementById('cbPushSoundBtn');
      var testBtnInit = bar.querySelector ? bar.querySelector('#cbPushTestBtn') : document.getElementById('cbPushTestBtn');
      if (permBtnInit) {
        permBtnInit.addEventListener('click', function () {
          setEnabled(!notificationsOn);
        });
      }
      if (soundBtnInit) {
        soundBtnInit.addEventListener('click', function () {
          soundOn = !soundOn;
          try { localStorage.setItem('cb_notif_sound', soundOn ? 'on' : 'off'); } catch (e) {}
          updatePanelControls();
          if (notificationsOn && soundOn) playChime('soft');
        });
      }
      if (testBtnInit) {
        testBtnInit.addEventListener('click', function () {
          if (!notificationsOn) setEnabled(true);
          if (permState() === 'default') { requestPermission(); return; }
          sendTestAlert(false);
        });
      }
    }

    var permBtn = document.getElementById('cbPushPermBtn');
    if (permBtn) {
      var p = permState();
      if (!notificationsOn) {
        permBtn.textContent = '🔕 Notifications: OFF';
        permBtn.className = 'px-2.5 py-1 rounded-full font-extrabold bg-slate-200 text-slate-700';
      } else if (p === 'granted') {
        permBtn.textContent = '🔔 Notifications: ON';
        permBtn.className = 'px-2.5 py-1 rounded-full font-extrabold bg-emerald-100 text-emerald-800';
      } else if (p === 'denied') {
        permBtn.textContent = '🔔 In-App: ON (Push Blocked)';
        permBtn.className = 'px-2.5 py-1 rounded-full font-extrabold bg-amber-100 text-amber-800';
      } else {
        permBtn.textContent = '🔔 Notifications: ON';
        permBtn.className = 'px-2.5 py-1 rounded-full font-extrabold bg-emerald-100 text-emerald-800';
      }
    }
    var sndBtn = document.getElementById('cbPushSoundBtn');
    if (sndBtn) sndBtn.textContent = soundOn ? '🔊 Sound' : '🔇 Muted';
  }

  function removeOptInBar() {
    var b = document.getElementById('cbPushOptInPrompt');
    if (b) b.remove();
  }

  function maybeShowOptInBar() {
    if (!hasPushSupport() || permState() !== 'default' || !document.body) return;
    if (typeof currentRole === 'undefined' || !currentRole) return;
    if (sessionStorage.getItem('cb_push_optin_dismissed') === '1') return;
    if (document.getElementById('cbPushOptInPrompt')) return;

    var bar = document.createElement('div');
    bar.id = 'cbPushOptInPrompt';
    bar.className = 'cb-push-optin';
    bar.innerHTML =
      '<span>🔔 Enable push notifications on your phone &amp; laptop</span>' +
      '<div class="flex items-center gap-1.5">' +
        '<button type="button" id="cbPushOptInAllow" class="px-2.5 py-1 rounded-lg bg-orange-500 text-white font-black text-xs">Enable</button>' +
        '<button type="button" id="cbPushOptInSkip" class="px-2 py-1 rounded-lg bg-white/10 text-slate-300 font-bold text-xs">Later</button>' +
      '</div>';
    document.body.appendChild(bar);

    var allowBtn = document.getElementById('cbPushOptInAllow');
    if (allowBtn) allowBtn.addEventListener('click', function () {
      requestPermission();
    });
    var skipBtn = document.getElementById('cbPushOptInSkip');
    if (skipBtn) skipBtn.addEventListener('click', function () {
      try { sessionStorage.setItem('cb_push_optin_dismissed', '1'); } catch (e) {}
      removeOptInBar();
    });
  }

  function sendTestAlert(isWelcome) {
    triggerAlert({
      id: 'test-' + Date.now(),
      title: isWelcome ? 'Notifications Enabled' : 'New Notification',
      body: isWelcome ? 'You will receive live CampusBite alerts on this device.' : 'Order #CB-104 is ready at Counter 2',
      token: isWelcome ? '' : '#CB-104',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    });
  }

  function wrapRenderNotifications() {
    if (typeof window.renderNotifications !== 'function' || window.renderNotifications.__cbPushWrapped) return;
    var orig = window.renderNotifications;
    var wrapped = function () {
      orig.apply(this, arguments);
      updatePanelControls();
      renderRichNotificationList();
      checkForNewNotifications();
    };
    wrapped.__cbPushWrapped = true;
    window.renderNotifications = wrapped;
  }

  function boot() {
    registerSW();
    wrapRenderNotifications();
    updatePanelControls();
    if (typeof window.renderNotifications === 'function') renderRichNotificationList();

    var nBtn = document.getElementById('notificationBtn');
    if (nBtn && !nBtn.dataset.cbPushWired) {
      nBtn.dataset.cbPushWired = '1';
      nBtn.addEventListener('click', function () {
        updatePanelControls();
        renderRichNotificationList();
      });
    }

    var lv = document.getElementById('loginView');
    if (lv && typeof MutationObserver !== 'undefined') {
      new MutationObserver(function () {
        if (!lv.classList.contains('hidden')) {
          baselineReady = false;
          seenIds.clear();
          removeOptInBar();
        }
      }).observe(lv, { attributes: true, attributeFilter: ['class'] });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  window.CBPush = {
    isSupported: hasPushSupport,
    isEnabled: function () { return notificationsOn; },
    setEnabled: setEnabled,
    isSoundOn: function () { return soundOn; },
    toggleSound: function () {
      soundOn = !soundOn;
      try { localStorage.setItem('cb_notif_sound', soundOn ? 'on' : 'off'); } catch (e) {}
      updatePanelControls();
      return soundOn;
    },
    requestPermission: requestPermission,
    triggerAlert: triggerAlert,
    sendTestAlert: sendTestAlert,
    stageMeta: stageMeta,
    permState: permState
  };
})();
