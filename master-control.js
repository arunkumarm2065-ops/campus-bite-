/* ==========================================================================
   CampusBite Master Control — master-control.js
   Adds, without touching your Firebase code:
     • Admin ▸ "Master Control" tab: one place to control everything
         – pause / resume ALL ordering
         – open / close each canteen
         – coupons (create, limit, expire, per-canteen, on/off)
         – announcement banner for every user
         – low-stock alert level (used by the mascots)
         – animations on/off for everyone, mascots on/off, live numbers
     • Student cart: coupon box + discount line
   Settings are stored in Firestore document  campusbite/config  (your existing
   rules already allow signed-in users to read/write the campusbite collection).
   When Firebase is not signed in they fall back to this browser (localStorage).

   Load it after animations.js and BEFORE mascot.js:
       <script src="master-control.js"></script>
   ========================================================================== */
(function () {
  'use strict';
  if (window.CBMaster) return;

  var LS = 'campusbite_master_config';
  var DEFAULTS = {
    ordering: { enabled: true, message: '' },
    couponsEnabled: true,
    coupons: [],
    closedShops: {},
    announcement: {
      enabled: false,
      text: '',
      messages: { student: '', owner: '', admin: '' },
      charMode: 'same',
      charMessages: { train: '', plane: '', broom: '' },
      imgMode: 'none',
      image: '',
      charImages: { train: '', plane: '', broom: '' },
      roles: { student: true, owner: true, admin: true },
      level: 'info',
      style: 'both'
    },
    popup: { enabled: false, title: '', text: '', messages: { student: '', owner: '', admin: '' }, image: '', updatedAt: 0 },
    lowStock: 10,
    animations: true,
    cartMascot: true,
    themeToggleStyle: 'clouds',
    liquidGlass: { policy: 'user', preset: 'crystal', appTheme: 'user' },
    rewardGame: { enabled: true, bonus: 15, target: 8, duration: 15, cooldownHours: 24 }
  };
  var cfg = clone(DEFAULTS);
  var applied = '';            // coupon code currently applied in this student's cart
  var couponNote = '';         // message under the coupon box
  var couponNoteBad = false;
  var panelOpen = false;

  /* ---------------- helpers ---------------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rs(n) { return '₹' + (Math.round(Number(n) * 100) / 100); }
  function role() { try { return typeof currentRole === 'string' ? currentRole : ''; } catch (e) { return ''; } }
  function G(name, fallback) { try { return (0, eval)('typeof ' + name + '!=="undefined"?' + name + ':undefined'); } catch (e) { return undefined; } }
  function arr(name) { var v = G(name); return Array.isArray(v) ? v : []; }
  function toast(msg) { try { if (typeof showToast === 'function') return showToast(msg); } catch (e) {} alert(msg); }
  function shops() {
    try { if (typeof getFoodShops === 'function') return getFoodShops(); } catch (e) {}
    return [{ id: 'abcltd', name: 'abcltd' }];
  }
  function shopName(id) {
    var s = shops().filter(function (x) { return x.id === id; })[0];
    return s ? s.name : id;
  }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  function safeDataImg(s) {
    return typeof s === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s) ? s : '';
  }

  function merge(remote) {
    if (!remote || typeof remote !== 'object') return;
    var c = clone(DEFAULTS);
    if (remote.ordering) c.ordering = { enabled: remote.ordering.enabled !== false, message: String(remote.ordering.message || '') };
    if (typeof remote.couponsEnabled === 'boolean') c.couponsEnabled = remote.couponsEnabled;
    if (Array.isArray(remote.coupons)) c.coupons = remote.coupons;
    if (remote.closedShops && typeof remote.closedShops === 'object') c.closedShops = remote.closedShops;
    if (remote.announcement) {
      var sourceAnn = remote.announcement, sourceMessages = sourceAnn.messages;
      var oldText = String(sourceAnn.text || '');
      var messages = sourceMessages && typeof sourceMessages === 'object'
        ? {
          student: typeof sourceMessages.student === 'string' ? sourceMessages.student : oldText,
          owner: typeof sourceMessages.owner === 'string' ? sourceMessages.owner : oldText,
          admin: typeof sourceMessages.admin === 'string' ? sourceMessages.admin : oldText
        }
        : { student: oldText, owner: oldText, admin: oldText };
      var scm = sourceAnn.charMessages && typeof sourceAnn.charMessages === 'object' ? sourceAnn.charMessages : {};
      var sci = sourceAnn.charImages && typeof sourceAnn.charImages === 'object' ? sourceAnn.charImages : {};
      c.announcement = {
        enabled: !!sourceAnn.enabled,
        text: messages.student,
        messages: messages,
        charMode: sourceAnn.charMode === 'different' ? 'different' : 'same',
        charMessages: {
          train: typeof scm.train === 'string' ? scm.train.slice(0, 140) : '',
          plane: typeof scm.plane === 'string' ? scm.plane.slice(0, 140) : '',
          broom: typeof scm.broom === 'string' ? scm.broom.slice(0, 140) : ''
        },
        imgMode: ['none', 'same', 'different'].indexOf(sourceAnn.imgMode) >= 0 ? sourceAnn.imgMode : 'none',
        image: safeDataImg(sourceAnn.image),
        charImages: {
          train: safeDataImg(sci.train),
          plane: safeDataImg(sci.plane),
          broom: safeDataImg(sci.broom)
        },
        roles: sourceAnn.roles && typeof sourceAnn.roles === 'object'
          ? { student: sourceAnn.roles.student !== false, owner: sourceAnn.roles.owner !== false, admin: sourceAnn.roles.admin !== false }
          : { student: true, owner: true, admin: true },
        level: sourceAnn.level || 'info',
        style: ['both', 'train', 'plane', 'broom', 'text'].indexOf(sourceAnn.style) >= 0 ? sourceAnn.style : 'both'
      };
    }
    if (remote.popup && typeof remote.popup === 'object') {
      var sp = remote.popup, spm = sp.messages;
      var oldPopText = String(sp.text || '');
      var popMsgs = spm && typeof spm === 'object'
        ? {
          student: typeof spm.student === 'string' ? spm.student : oldPopText,
          owner: typeof spm.owner === 'string' ? spm.owner : oldPopText,
          admin: typeof spm.admin === 'string' ? spm.admin : oldPopText
        }
        : { student: oldPopText, owner: oldPopText, admin: oldPopText };
      var popImg = safeDataImg(sp.image);
      c.popup = {
        enabled: !!sp.enabled,
        title: String(sp.title || '').slice(0, 80),
        text: popMsgs.student,
        messages: popMsgs,
        image: popImg,
        updatedAt: Number(sp.updatedAt || 0)
      };
    }
    if (Number(remote.lowStock) > 0) c.lowStock = Number(remote.lowStock);
    if (typeof remote.animations === 'boolean') c.animations = remote.animations;
    if (typeof remote.cartMascot === 'boolean') c.cartMascot = remote.cartMascot;
    if (remote.themeToggleStyle === 'bb8' || remote.themeToggleStyle === 'clouds') c.themeToggleStyle = remote.themeToggleStyle;
    if (remote.liquidGlass && typeof remote.liquidGlass === 'object') {
      var lg = remote.liquidGlass;
      var validPresets = ['crystal', 'aurora', 'sunset', 'midnight', 'rose', 'ocean', 'neon', 'frosted'];
      c.liquidGlass = {
        policy: (lg.policy === 'on' || lg.policy === 'off') ? lg.policy : 'user',
        preset: validPresets.indexOf(lg.preset) >= 0 ? lg.preset : 'crystal',
        appTheme: ['classic', 'wok', 'glass'].indexOf(lg.appTheme) >= 0 ? lg.appTheme : 'user'
      };
    }
    if (remote.rewardGame && typeof remote.rewardGame === 'object') {
      var rg = remote.rewardGame;
      c.rewardGame = {
        enabled: rg.enabled !== false,
        bonus: Math.min(500, Math.max(1, Math.round(Number(rg.bonus) || 15))),
        target: Math.min(30, Math.max(3, Math.round(Number(rg.target) || 8))),
        duration: Math.min(30, Math.max(10, Math.round(Number(rg.duration) || 15))),
        cooldownHours: Math.min(168, Math.max(1, Math.round(Number(rg.cooldownHours) || 24)))
      };
    }
    cfg = c;
  }
  try { merge(JSON.parse(localStorage.getItem(LS) || 'null')); } catch (e) {}

  /* ---------------- Firestore (optional, additive) ---------------- */
  var unsub = null, fsOK = false;
  function fdb() { try { return window.firebase && firebase.apps && firebase.apps.length ? firebase.firestore() : null; } catch (e) { return null; } }
  function cref() { var d = fdb(); return d ? d.collection('campusbite').doc('config') : null; }
  function listen() {
    var r = cref(); if (!r || unsub) return;
    unsub = r.onSnapshot(function (s) {
      fsOK = true;
      if (s.exists) { merge(s.data()); try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (e) {} }
      changed();
    }, function (e) { fsOK = false; console.warn('Master Control: cloud settings unavailable, using this browser.', e && e.code); });
  }
  function startWhenSignedIn() {
    try {
      if (!window.firebase || !firebase.auth) return;
      firebase.auth().onAuthStateChanged(function (u) {
        if (u) listen();
        else { if (unsub) { unsub(); unsub = null; } fsOK = false; }
      });
    } catch (e) {}
  }
  function persist(label) {
    try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (e) {}
    var r = cref(), signed = false;
    try { signed = !!(window.firebase && firebase.auth().currentUser); } catch (e) {}
    changed();
    if (r && signed) {
      return r.set(clone(cfg)).then(function () { say('Saved for all users ✓' + (label ? ' — ' + label : ''), false); })
        .catch(function (e) { console.error(e); say('Could not save to Firestore (saved in this browser only). Check rules.', true); });
    }
    say('Saved in this browser (sign in with Firebase to share with everyone)', false);
    return Promise.resolve();
  }
  var sayTimer = 0;
  function say(msg, bad) {
    var el = $('cbmStatus'); if (!el) return;
    el.textContent = msg; el.className = 'text-sm font-bold ' + (bad ? 'text-red-600' : 'text-emerald-600');
    clearTimeout(sayTimer); sayTimer = setTimeout(function () { el.textContent = ''; }, 5000);
  }

  /* ---------------- coupons: validate / apply ---------------- */
  function defaultShopId() {
    var s = shops();
    return (s[0] && s[0].id) || 'abcltd';
  }
  function cartShop() { var c = arr('cart'); return c.length ? (c[0].shopId || defaultShopId()) : ''; }
  function findCoupon(code) {
    code = String(code || '').trim().toUpperCase();
    return cfg.coupons.filter(function (c) { return String(c.code).toUpperCase() === code; })[0] || null;
  }
  function validate(code, sub, shopId) {
    var c = findCoupon(code);
    if (!cfg.couponsEnabled) return { ok: false, msg: 'Coupons are switched off right now.' };
    if (!c) return { ok: false, msg: 'That coupon code is not valid.' };
    if (c.active === false) return { ok: false, msg: c.code + ' is not active.' };
    if (c.expires && c.expires < today()) return { ok: false, msg: c.code + ' has expired.' };
    if (Number(c.limit) > 0 && Number(c.used || 0) >= Number(c.limit)) return { ok: false, msg: c.code + ' has been fully redeemed.' };
    if (c.shopId && shopId && c.shopId !== shopId) return { ok: false, msg: c.code + ' works only at ' + shopName(c.shopId) + '.' };
    if (Number(c.min) > 0 && sub < Number(c.min)) return { ok: false, msg: 'Add ' + rs(Number(c.min) - sub) + ' more to use ' + c.code + ' (minimum ' + rs(c.min) + ').' };
    var d = c.type === 'flat' ? Number(c.value) : Math.floor(sub * Number(c.value) / 100);
    if (c.type !== 'flat' && Number(c.max) > 0) d = Math.min(d, Number(c.max));
    d = Math.max(0, Math.min(d, sub));
    if (!d) return { ok: false, msg: c.code + ' gives no discount on this order.' };
    return { ok: true, discount: d, coupon: c };
  }
  function discountFor(sub) {
    if (!applied) return 0;
    var v = validate(applied, sub, cartShop());
    if (!v.ok) { couponNote = v.msg; couponNoteBad = true; applied = ''; return 0; }
    return v.discount;
  }
  function consume(sub) {
    if (!applied) return { discount: 0, code: '' };
    var v = validate(applied, sub, cartShop());
    if (!v.ok) { var m = v.msg; applied = ''; renderBox(); throw new Error(m + ' Please review your cart and try again.'); }
    return { discount: v.discount, code: v.coupon.code };
  }
  function afterOrder(code) {
    applied = ''; couponNote = ''; couponNoteBad = false;
    if (code) bumpUse(code);
    try {
      if (window.CBCartMascot && typeof CBCartMascot.syncEnabled === 'function') {
        CBCartMascot.syncEnabled();
      }
    } catch (e) {}
    try {
      if (window.CBRewards && typeof CBRewards.refresh === 'function') {
        CBRewards.refresh();
      }
    } catch (e) {}
    renderBox();
  }
  function bumpUse(code) {
    var c = findCoupon(code); if (c) c.used = Number(c.used || 0) + 1;      // local view
    var d = fdb(), r = cref(); if (!d || !r) { try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (e) {} return; }
    d.runTransaction(function (t) {
      return t.get(r).then(function (s) {
        var list = (s.exists && Array.isArray(s.data().coupons)) ? s.data().coupons : cfg.coupons;
        list = list.map(function (x) { return String(x.code).toUpperCase() === String(code).toUpperCase() ? Object.assign({}, x, { used: Number(x.used || 0) + 1 }) : x; });
        t.set(r, { coupons: list }, { merge: true });
      });
    }).catch(function (e) { console.warn('Could not record coupon use', e && e.code); });
  }

  /* ---------------- ordering guard ---------------- */
  function guard(shopId) {
    if (cfg.ordering && cfg.ordering.enabled === false) return cfg.ordering.message || 'Ordering is paused by the canteen admin. Please try again soon.';
    if (shopId && cfg.closedShops && cfg.closedShops[shopId]) return shopName(shopId) + ' is closed by the admin right now.';
    return '';
  }

  /* ---------------- student cart: coupon box ---------------- */
  function renderBox(sub, disc) {
    var area = $('checkoutArea'); if (!area) return;
    var rows = area.querySelector('.space-y-2'); if (!rows) return;
    var box = $('cbCouponBox');
    var eligible = cfg.couponsEnabled ? cfg.coupons.filter(function (c) {
      return c.active !== false && (!c.expires || c.expires >= today()) && !(Number(c.limit) > 0 && Number(c.used || 0) >= Number(c.limit)) && (!c.shopId || !cartShop() || c.shopId === cartShop());
    }) : [];
    if (!eligible.length && !applied) { if (box) box.remove(); var r0 = $('cbDiscRow'); if (r0) r0.remove(); return; }
    if (!box) {
      box = document.createElement('div'); box.id = 'cbCouponBox'; box.className = 'mb-4';
      area.insertBefore(box, rows);
      box.addEventListener('click', function (e) {
        var t = e.target.closest ? e.target.closest('[data-cb]') : null; if (!t) return;
        var a = t.getAttribute('data-cb');
        if (a === 'remove') { applied = ''; couponNote = ''; refreshCart(); return; }
        if (a === 'apply') apply($('cbCouponInput').value);
        if (a === 'chip') apply(t.getAttribute('data-code'));
      });
      box.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'cbCouponInput') { e.preventDefault(); apply(e.target.value); } });
    }
    if (sub == null) sub = arr('cart').reduce(function (a, b) { return a + b.price * b.qty; }, 0);
    var typed = ($('cbCouponInput') || {}).value || '';
    var chips = eligible.map(function (c) {
      var off = c.type === 'flat' ? rs(c.value) + ' off' : c.value + '% off';
      return '<button type="button" data-cb="chip" data-code="' + esc(c.code) + '" class="px-2.5 py-1 rounded-lg border border-dashed border-orange-400 bg-orange-50 text-orange-700 text-xs font-black">' + esc(c.code) + ' • ' + off + '</button>';
    }).join(' ');
    box.innerHTML = applied
      ? '<div class="flex items-center justify-between rounded-xl border-2 border-emerald-500 bg-emerald-50 px-3 py-2"><div><b class="text-emerald-700">🎟️ ' + esc(applied) + ' applied</b><p class="text-xs text-emerald-700">You save ' + rs(disc || 0) + '</p></div><button type="button" data-cb="remove" class="text-xs font-black text-red-600 px-2 py-1">Remove</button></div>'
      : '<p class="text-xs font-bold text-slate-500 mb-2">🎟️ Have a coupon?</p><div class="flex gap-2"><input id="cbCouponInput" value="' + esc(typed) + '" maxlength="20" autocomplete="off" autocapitalize="characters" placeholder="Enter code" class="flex-1 border rounded-xl px-3 py-2 uppercase text-sm"><button type="button" data-cb="apply" class="px-4 py-2 rounded-xl bg-slate-900 text-white font-black text-sm">Apply</button></div>'
        + '<div class="flex flex-wrap gap-2 mt-2">' + chips + '</div>'
        + (couponNote ? '<p class="text-xs font-bold mt-2 ' + (couponNoteBad ? 'text-red-600' : 'text-emerald-600') + '">' + esc(couponNote) + '</p>' : '');
    // discount line in the totals
    var row = $('cbDiscRow');
    if (disc > 0) {
      if (!row) { row = document.createElement('div'); row.id = 'cbDiscRow'; row.className = 'flex justify-between text-emerald-600 font-bold'; rows.insertBefore(row, rows.children[2] || null); }
      row.innerHTML = '<span>Coupon ' + esc(applied) + '</span><b>−' + rs(disc) + '</b>';
    } else if (row) row.remove();
  }
  function apply(code) {
    code = String(code || '').trim().toUpperCase();
    if (!code) { couponNote = 'Type a coupon code first.'; couponNoteBad = true; renderBox(); return; }
    var sub = arr('cart').reduce(function (a, b) { return a + b.price * b.qty; }, 0);
    var v = validate(code, sub, cartShop());
    if (!v.ok) { couponNote = v.msg; couponNoteBad = true; renderBox(); return; }
    applied = v.coupon.code; couponNote = 'Coupon applied — you save ' + rs(v.discount) + '!'; couponNoteBad = false;
    refreshCart();
    try { if (window.CampusBiteMotion && CampusBiteMotion.confetti) CampusBiteMotion.confetti(); } catch (e) {}
  }
  function refreshCart() { try { if (typeof renderCart === 'function') renderCart(); } catch (e) { console.error(e); } }

  /* ---------------- announcement banner + global switches ---------------- */
  var BANNER_CSS = '#cbAnnounce{position:relative;overflow:hidden;display:flex;flex-wrap:nowrap;box-sizing:border-box;align-items:center;gap:10px;padding:0 0 0 12px;height:46px;font-weight:800;font-size:14px;border-bottom:1px solid rgba(15,23,42,.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.65),0 4px 14px rgba(15,23,42,.05)}'
    + '#cbAnnounce::after{content:"";position:absolute;left:0;right:0;bottom:3px;height:2px;background:repeating-linear-gradient(90deg,rgba(15,23,42,.14) 0 8px,transparent 8px 16px);pointer-events:none}'
    + '#cbAnnounce .cba-tag{flex:0 0 auto;position:relative;z-index:2;padding:4px 11px;border-radius:9999px;background:var(--cba-badge,linear-gradient(135deg,#2563eb,#0ea5e9));font-size:11px;letter-spacing:.07em;text-transform:uppercase;box-shadow:0 3px 10px rgba(15,23,42,.18)}'
    + '#cbAnnounce .cba-tag span{color:#fff;font-weight:900;text-shadow:0 1px 1px rgba(0,0,0,.2)}'
    + '#cbAnnounce .cba-view{flex:1 1 0;min-width:0;overflow:hidden;white-space:nowrap;-webkit-mask-image:linear-gradient(90deg,transparent,#000 22px,#000 calc(100% - 22px),transparent);mask-image:linear-gradient(90deg,transparent,#000 22px,#000 calc(100% - 22px),transparent)}'
    + '#cbAnnounce .cba-track{display:inline-flex;align-items:center;white-space:nowrap;will-change:transform;animation:cbaScroll var(--cba-dur,24s) linear infinite}'
    + '#cbAnnounce:hover .cba-track,#cbAnnounce:active .cba-track,#cbAnnounce:focus-within .cba-track{animation-play-state:paused}'
    + '#cbAnnounce .cba-item{display:inline-flex;align-items:center;gap:8px;padding-right:72px}'
    + '#cbAnnounce .cba-item.cba-veh{gap:0;padding-right:130px}'
    + '#cbAnnounce .cba-img{width:25px;height:25px;object-fit:cover;border-radius:6px;flex:0 0 auto;border:1.5px solid rgba(255,255,255,.9);box-shadow:0 1px 4px rgba(0,0,0,.22);background:#fff;cursor:pointer}'
    + '#cbAnnounce .cba-car1 .cba-img{width:21px;height:21px;border-radius:5px}'
    + '#cbAnnounce .cba-train,#cbAnnounce .cba-plane,#cbAnnounce .cba-broom{display:inline-block;flex:0 0 auto;overflow:visible;filter:drop-shadow(0 3px 5px rgba(15,23,42,.22))}'
    + '#cbAnnounce .cba-train{height:36px;width:74px}'
    + '#cbAnnounce .cba-plane{height:32px;width:62px;animation:cbaBob 2s ease-in-out infinite}'
    + '#cbAnnounce .cba-broom{height:36px;width:76px;animation:cbaFly 1.9s ease-in-out infinite}'
    + '#cbAnnounce .cba-scarf{transform-box:fill-box;transform-origin:left center;animation:cbaScarf .55s ease-in-out infinite alternate}'
    + '#cbAnnounce .cba-spark{transform-box:fill-box;transform-origin:center;animation:cbaSpark 1.1s ease-in-out infinite alternate}'
    + '#cbAnnounce .cba-spark2{animation-delay:.35s}#cbAnnounce .cba-spark3{animation-delay:.7s}'
    + '#cbAnnounce .cba-wheel{transform-box:fill-box;transform-origin:center;animation:cbaWheel .75s linear infinite}'
    + '#cbAnnounce .cba-prop{transform-box:fill-box;transform-origin:center;animation:cbaProp .16s linear infinite}'
    + '#cbAnnounce .cba-smoke{animation:cbaSmoke 1.5s ease-out infinite;transform-box:fill-box;transform-origin:center}'
    + '#cbAnnounce .cba-smoke2{animation-delay:.5s}'
    + '#cbAnnounce .cba-smoke3{animation-delay:1s}'
    + '#cbAnnounce .cba-hitch{display:inline-block;flex:0 0 auto;width:7px;height:3px;border-radius:2px;background:linear-gradient(180deg,#64748b,#334155);margin-top:8px;box-shadow:0 1px 2px rgba(0,0,0,.25)}'
    + '#cbAnnounce .cba-car{position:relative;display:inline-flex;align-items:center;flex:0 0 auto;height:28px;margin-top:1px;border-radius:8px;box-shadow:inset 0 2px 0 rgba(255,255,255,.5),inset 0 -3px 0 rgba(0,0,0,.12),0 3px 8px rgba(15,23,42,.18)}'
    + '#cbAnnounce .cba-car::before,#cbAnnounce .cba-car::after{content:"";position:absolute;bottom:-6px;width:9px;height:9px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#e2e8f0 0 28%,#334155 32% 72%,#0f172a 76%);border:1.5px solid #cbd5e1;box-shadow:0 1px 2px rgba(0,0,0,.35)}'
    + '#cbAnnounce .cba-car::before{left:10px}#cbAnnounce .cba-car::after{right:10px}'
    + '#cbAnnounce .cba-car0{width:54px;justify-content:space-evenly;padding:0 5px;border:1.5px solid #0284c7;background:linear-gradient(180deg,#38bdf8 0%,#0284c7 68%,#0369a1 100%)}'
    + '#cbAnnounce .cba-car0::marker{display:none}'
    + '#cbAnnounce .cba-car0 i{width:10px;height:10px;border-radius:3px;background:linear-gradient(180deg,#fef08a,#facc15);border:1px solid rgba(255,255,255,.7);box-shadow:inset 0 1px 1px rgba(255,255,255,.8),0 0 5px rgba(250,204,21,.55)}'
    + '#cbAnnounce .cba-car1{padding:0 14px;gap:7px;border:1.5px solid #f59e0b;background:linear-gradient(180deg,#ffffff 0%,#fef3c7 100%);color:#0f172a;font-weight:900}'
    + '#cbAnnounce .cba-lamp{display:inline-block;flex:0 0 auto;width:8px;height:8px;margin:2px 0 0 5px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fca5a5,#ef4444 65%,#991b1b);box-shadow:0 0 0 2px rgba(255,255,255,.95),0 0 10px #ef4444;animation:cbaLamp 1s ease-in-out infinite alternate}'
    + '#cbAnnounce .cba-rope{display:inline-block;flex:0 0 auto;width:36px;height:2px;background:repeating-linear-gradient(90deg,#f59e0b 0 6px,#fff 6px 10px);border-radius:2px;opacity:.9;margin-left:-3px;box-shadow:0 1px 2px rgba(0,0,0,.15)}'
    + '#cbAnnounce .cba-flag{display:inline-flex;align-items:center;gap:7px;flex:0 0 auto;padding:4px 28px 4px 12px;background:var(--cba-flag,linear-gradient(135deg,#f97316 0%,#ef4444 55%,#ec4899 100%));clip-path:polygon(0 0,100% 0,calc(100% - 12px) 50%,100% 100%,0 100%);border-left:3px solid #fde047;transform-origin:left center;filter:drop-shadow(0 3px 6px rgba(15,23,42,.22));animation:cbaWave 1.3s ease-in-out infinite}'
    + '#cbAnnounce .cba-flag b,#cbAnnounce .cba-mflag b{color:#fff;font-weight:900;text-shadow:0 1px 2px rgba(0,0,0,.28)}'
    + '#cbAnnounce .cba-mrope{display:inline-block;flex:0 0 auto;width:30px;height:2px;background:linear-gradient(90deg,#fde047,#f59e0b,#c084fc);border-radius:2px;box-shadow:0 0 6px rgba(250,204,21,.75);margin-left:-3px}'
    + '#cbAnnounce .cba-mflag{display:inline-flex;align-items:center;gap:7px;flex:0 0 auto;padding:4px 26px 4px 12px;background:linear-gradient(135deg,#7f1d1d 0%,#991b1b 45%,#581c87 100%);clip-path:polygon(0 0,100% 0,calc(100% - 11px) 50%,100% 100%,0 100%);border-left:3px solid #fde047;transform-origin:left center;filter:drop-shadow(0 3px 6px rgba(88,28,135,.3));animation:cbaWave 1.3s ease-in-out infinite}'
    + '@keyframes cbaBob{0%,100%{transform:translateY(-2.5px) rotate(-1.5deg)}50%{transform:translateY(2.5px) rotate(1.5deg)}}'
    + '@keyframes cbaFly{0%,100%{transform:translateY(-3px) rotate(-2deg)}50%{transform:translateY(2.5px) rotate(2deg)}}'
    + '@keyframes cbaScarf{from{transform:rotate(-5deg) scaleX(.95)}to{transform:rotate(6deg) scaleX(1.06)}}'
    + '@keyframes cbaSpark{from{opacity:.45;transform:scale(.7)}to{opacity:1;transform:scale(1.22)}}'
    + '@keyframes cbaWave{0%,100%{transform:skewY(-1.8deg)}50%{transform:skewY(1.8deg)}}'
    + '@keyframes cbaWheel{to{transform:rotate(-360deg)}}'
    + '@keyframes cbaProp{0%,100%{transform:scaleY(1)}50%{transform:scaleY(.22)}}'
    + '@keyframes cbaLamp{from{opacity:.7;transform:scale(.92)}to{opacity:1;transform:scale(1.12)}}'
    + '@keyframes cbaSmoke{from{transform:translate(0,0) scale(.55);opacity:.8}to{transform:translate(-10px,-11px) scale(1.45);opacity:0}}'
    + '@keyframes cbaScroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}'
    + '@media (max-width:639px){#cbAnnounce{height:40px;padding-left:8px;gap:6px;font-size:12.5px}#cbAnnounce .cba-tag{padding:3px 8px;font-size:10px}#cbAnnounce .cba-train,#cbAnnounce .cba-broom{height:30px;width:62px}#cbAnnounce .cba-plane{height:27px;width:52px}#cbAnnounce .cba-car{height:24px}#cbAnnounce .cba-car0{width:46px}#cbAnnounce .cba-car1{padding:0 10px}#cbAnnounce .cba-item{padding-right:52px}#cbAnnounce .cba-item.cba-veh{padding-right:92px}}'
    + '@media (prefers-reduced-motion:reduce){#cbAnnounce .cba-track,#cbAnnounce .cba-flag,#cbAnnounce .cba-mflag,#cbAnnounce .cba-plane,#cbAnnounce .cba-broom,#cbAnnounce .cba-scarf,#cbAnnounce .cba-spark,#cbAnnounce .cba-smoke,#cbAnnounce .cba-wheel,#cbAnnounce .cba-prop,#cbAnnounce .cba-lamp{animation:none}#cbAnnounce .cba-view{overflow-x:auto;-webkit-mask-image:none;mask-image:none}#cbAnnounce .cba-dup{display:none}}'
    + 'html.cb-off #cbAnnounce .cba-track,html.cb-off #cbAnnounce .cba-flag,html.cb-off #cbAnnounce .cba-mflag,html.cb-off #cbAnnounce .cba-plane,html.cb-off #cbAnnounce .cba-broom,html.cb-off #cbAnnounce .cba-scarf,html.cb-off #cbAnnounce .cba-spark,html.cb-off #cbAnnounce .cba-smoke,html.cb-off #cbAnnounce .cba-wheel,html.cb-off #cbAnnounce .cba-prop,html.cb-off #cbAnnounce .cba-lamp{animation:none}html.cb-off #cbAnnounce .cba-view{overflow-x:auto;-webkit-mask-image:none;mask-image:none}html.cb-off #cbAnnounce .cba-dup{display:none}';
  /* Train: vivid 3D-shaded locomotive + glowing windows carriage + golden banner carriage.
     Airplane: colorful 3D-shaded plane with spinning prop + waving gradient banner towed behind. */
  var TRAIN_SVG = '<svg class="cba-train" viewBox="0 0 74 36" aria-hidden="true">'
    + '<defs>'
    + '<linearGradient id="cbaLoco" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fb7185"/><stop offset="45%" stop-color="#e11d48"/><stop offset="100%" stop-color="#9f1239"/></linearGradient>'
    + '<linearGradient id="cbaCab" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#d97706"/></linearGradient>'
    + '<linearGradient id="cbaBeam" x1="1" y1=".5" x2="0" y2=".5"><stop offset="0%" stop-color="#fde047" stop-opacity=".8"/><stop offset="100%" stop-color="#fde047" stop-opacity="0"/></linearGradient>'
    + '</defs>'
    + '<circle class="cba-smoke" cx="17" cy="4" r="2.8" fill="#ffffff" opacity=".85"/>'
    + '<circle class="cba-smoke cba-smoke2" cx="20" cy="3" r="3.2" fill="#e2e8f0" opacity=".7"/>'
    + '<circle class="cba-smoke cba-smoke3" cx="15" cy="5" r="2.2" fill="#cbd5e1" opacity=".6"/>'
    + '<polygon points="0,20 12,17 12,24 0,27" fill="url(#cbaBeam)"/>'
    + '<rect x="13" y="6" width="10" height="3" rx="1.2" fill="#334155"/><rect x="15" y="8" width="6" height="7" fill="#475569"/>'
    + '<rect x="10" y="13" width="38" height="14" rx="5" fill="url(#cbaLoco)"/>'
    + '<rect x="10" y="18" width="38" height="3" fill="#fde047"/>'
    + '<circle cx="31" cy="12" r="3.8" fill="#f59e0b"/>'
    + '<rect x="46" y="7" width="20" height="20" rx="3" fill="url(#cbaCab)"/>'
    + '<rect x="44" y="5" width="24" height="3" rx="1.5" fill="#9f1239"/>'
    + '<rect x="51" y="11" width="10" height="7" rx="1.5" fill="#bae6fd" stroke="#fff" stroke-width="1"/>'
    + '<circle cx="10" cy="20" r="2.3" fill="#fef08a"/>'
    + '<path d="M5 27 L12 20 V27Z" fill="#334155"/>'
    + '<rect x="9" y="26" width="59" height="3" rx="1.5" fill="#1e293b"/>'
    + '<g class="cba-wheel"><circle cx="18" cy="30" r="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.5"/><circle cx="18" cy="30" r="1.4" fill="#fbbf24"/></g>'
    + '<g class="cba-wheel"><circle cx="30" cy="30" r="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.5"/><circle cx="30" cy="30" r="1.4" fill="#fbbf24"/></g>'
    + '<g class="cba-wheel"><circle cx="43" cy="30" r="4" fill="#0f172a" stroke="#e2e8f0" stroke-width="1.5"/><circle cx="43" cy="30" r="1.4" fill="#fbbf24"/></g>'
    + '<g class="cba-wheel"><circle cx="57" cy="30" r="4.5" fill="#0f172a" stroke="#fbbf24" stroke-width="1.6"/><circle cx="57" cy="30" r="1.6" fill="#fff"/></g>'
    + '</svg>';
  var PLANE_SVG = '<svg class="cba-plane" viewBox="0 0 62 32" aria-hidden="true">'
    + '<defs>'
    + '<linearGradient id="cbaHull" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#e0f2fe"/><stop offset="100%" stop-color="#0284c7"/></linearGradient>'
    + '<linearGradient id="cbaWing" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fb923c"/><stop offset="100%" stop-color="#ea580c"/></linearGradient>'
    + '</defs>'
    + '<path d="M23 12 L34 2 H39 L33 12Z" fill="url(#cbaWing)"/>'
    + '<path d="M47 12 L57 4 H60 L54 12Z" fill="#e11d48"/>'
    + '<path d="M8 16 C8 12 13 11 22 11 L52 12 C56 12 58 14 58 16 C58 18 55 20 50 20 L18 20 C12 20 8 18.5 8 16Z" fill="url(#cbaHull)" stroke="#0369a1" stroke-width=".8"/>'
    + '<path d="M12 14 C15 12.2 19 12 22 12 L22 15.5 L12 15.5Z" fill="#38bdf8"/>'
    + '<path d="M23 20 L34 30 H39 L33 20Z" fill="url(#cbaWing)"/>'
    + '<path d="M47 20 L56 27 H59 L53 20Z" fill="#e11d48"/>'
    + '<rect x="5" y="14" width="4" height="4" rx="1.5" fill="#f59e0b"/>'
    + '<ellipse class="cba-prop" cx="4" cy="16" rx="1.8" ry="8.5" fill="#cbd5e1" opacity=".85"/>'
    + '<circle cx="27" cy="15.5" r="1.4" fill="#0f172a"/><circle cx="32" cy="15.5" r="1.4" fill="#0f172a"/><circle cx="37" cy="15.5" r="1.4" fill="#0f172a"/>'
    + '</svg>';
  var BROOM_SVG = '<svg class="cba-broom" viewBox="0 0 76 38" aria-hidden="true">'
    + '<defs>'
    + '<linearGradient id="cbaWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#b45309"/><stop offset="100%" stop-color="#451a03"/></linearGradient>'
    + '<linearGradient id="cbaStraw" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fde047"/><stop offset="55%" stop-color="#eab308"/><stop offset="100%" stop-color="#a16207"/></linearGradient>'
    + '</defs>'
    + '<path class="cba-spark" d="M8,13 L9.3,10 L10.6,13 L13.5,14.2 L10.6,15.4 L9.3,18.4 L8,15.4 L5,14.2 Z" fill="#fef08a"/>'
    + '<circle class="cba-spark cba-spark2" cx="67" cy="14" r="1.9" fill="#fde047"/>'
    + '<circle class="cba-spark cba-spark3" cx="72" cy="24" r="1.5" fill="#fef08a"/>'
    + '<circle class="cba-spark cba-spark2" cx="62" cy="28" r="1.4" fill="#c084fc"/>'
    + '<path d="M4,24 L53,20 L53,23 L5,26 Z" fill="url(#cbaWood)" stroke="#291202" stroke-width=".6"/>'
    + '<rect x="50" y="19" width="3" height="5" rx="1" fill="#facc15"/>'
    + '<path d="M53,19 L72,14 L69,20 L74,23 L69,26 L72,28 L53,23 Z" fill="url(#cbaStraw)" stroke="#854d0e" stroke-width=".7" stroke-linejoin="round"/>'
    + '<path d="M55,21 L68,18 M55,22 L69,23" stroke="#a16207" stroke-width=".8" stroke-linecap="round"/>'
    + '<g class="cba-scarf">'
    + '<path d="M31,15 C38,14 45,12 50,15 L48,18 C43,16 37,18 31,18 Z" fill="#dc2626" stroke="#7f1d1d" stroke-width=".5"/>'
    + '<path d="M38,14 L40,17 M44,14 L46,16.5" stroke="#facc15" stroke-width="1.6"/>'
    + '</g>'
    + '<path d="M27,15 C34,16 45,19 52,21 L44,24 L25,22 Z" fill="#0f172a"/>'
    + '<path d="M23,14 L29,14 L32,22 L27,26 L21,25 Z" fill="#1e293b"/>'
    + '<ellipse cx="26" cy="27" rx="2.6" ry="1.5" fill="#0f172a"/>'
    + '<path d="M22,16 L16,18 L10,14" fill="none" stroke="#fed7aa" stroke-width="2" stroke-linecap="round"/>'
    + '<path d="M16,18 L10,14" stroke="#78350f" stroke-width="1.4" stroke-linecap="round"/>'
    + '<circle cx="25" cy="10.5" r="5" fill="#fed7aa" stroke="#7c2d12" stroke-width=".5"/>'
    + '<path d="M20,9 C20,4 28,3 31,7 C32,10 30,13 28,12 C28,8 23,7 20,9 Z" fill="#0f172a"/>'
    + '<path d="M22,7 L23.5,8.5 L22.2,9.4" fill="none" stroke="#dc2626" stroke-width=".9" stroke-linecap="round"/>'
    + '<circle cx="22.3" cy="10.8" r="2" fill="#bae6fd" fill-opacity=".45" stroke="#0f172a" stroke-width="1"/>'
    + '<circle cx="26.5" cy="10.8" r="1.9" fill="#bae6fd" fill-opacity=".45" stroke="#0f172a" stroke-width="1"/>'
    + '<line x1="24.2" y1="10.8" x2="24.6" y2="10.8" stroke="#0f172a" stroke-width=".9"/>'
    + '</svg>';
  function sigHash(s) {
    var h = 0, i;
    s = String(s || '');
    for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return h + ':' + s.length;
  }
  function imgHtml(src, caption) {
    return src ? '<img class="cba-img" data-cba-msg="' + esc(caption || '') + '" src="' + src + '" alt="Announcement image">' : '';
  }
  function vehicles(style, texts, imgs) {
    var trainTxt = texts.train ? esc(texts.train) : '';
    var planeTxt = texts.plane ? esc(texts.plane) : '';
    var broomTxt = texts.broom ? esc(texts.broom) : '';
    var plainTxt = texts.plain ? esc(texts.plain) : '';
    var train = (trainTxt || imgs.train) ? '<span class="cba-item cba-veh">' + TRAIN_SVG + '<span class="cba-hitch"></span><span class="cba-car cba-car0"><i></i><i></i><i></i></span><span class="cba-hitch"></span><span class="cba-car cba-car1">' + imgHtml(imgs.train, texts.train) + (trainTxt ? '<span>' + trainTxt + '</span>' : '') + '</span><span class="cba-lamp"></span></span>' : '';
    var plane = (planeTxt || imgs.plane) ? '<span class="cba-item cba-veh">' + PLANE_SVG + '<span class="cba-rope"></span><span class="cba-flag">' + imgHtml(imgs.plane, texts.plane) + (planeTxt ? '<b>' + planeTxt + '</b>' : '') + '</span></span>' : '';
    var broom = (broomTxt || imgs.broom) ? '<span class="cba-item cba-veh">' + BROOM_SVG + '<span class="cba-mrope"></span><span class="cba-mflag">' + imgHtml(imgs.broom, texts.broom) + (broomTxt ? '<b>✨ ' + broomTxt + '</b>' : '') + '</span></span>' : '';
    if (style === 'train') return train;
    if (style === 'plane') return plane;
    if (style === 'broom') return broom;
    if (style === 'text') return '<span class="cba-item">' + imgHtml(imgs.plain, texts.plain) + '<span>' + plainTxt + '</span></span>';
    return train + plane + broom;                            // 'both': train, airplane, then Harry Potter on broomstick
  }
  function banner() {
    var el = $('cbAnnounce');
    var paused = cfg.ordering && cfg.ordering.enabled === false;
    var a = cfg.announcement || {}, userRole = role();
    var roleMessages = a.messages || {};
    var roleText = typeof roleMessages[userRole] === 'string' ? roleMessages[userRole] : (userRole === 'student' ? a.text : '');
    var style = (a.style === 'train' || a.style === 'plane' || a.style === 'broom' || a.style === 'text') ? a.style : 'both';
    var charMode = a.charMode === 'different' ? 'different' : 'same';
    var imgMode = (a.imgMode === 'same' || a.imgMode === 'different') ? a.imgMode : 'none';
    var cm = a.charMessages || {};
    var ci = a.charImages || {};
    var sharedImg = imgMode === 'same' ? safeDataImg(a.image) : '';
    var resolveImg = function (ch) {
      if (paused || imgMode === 'none') return '';
      if (imgMode === 'same') return sharedImg;
      return safeDataImg(ci[ch]);
    };
    var rawTexts, imgs;
    if (paused) {
      var pauseStr = '⏸️ ' + (cfg.ordering.message || 'Ordering is paused by the admin.');
      rawTexts = { train: pauseStr, plane: pauseStr, broom: pauseStr, plain: pauseStr };
      imgs = { train: '', plane: '', broom: '', plain: '' };
    } else if (charMode === 'different') {
      var rolesAllowed = a.roles && typeof a.roles === 'object' ? a.roles : null;
      var roleOk = userRole ? (!rolesAllowed || rolesAllowed[userRole] !== false) : false;
      if (!roleOk) { rawTexts = { train: '', plane: '', broom: '', plain: '' }; imgs = {}; }
      else {
        var fmt = function (s) { return s ? '📢 ' + s : ''; };
        var tStr = cm.train || roleText, pStr = cm.plane || roleText, bStr = cm.broom || roleText;
        var joined = [cm.train, cm.plane, cm.broom].filter(Boolean).join(' • ') || roleText;
        rawTexts = { train: fmt(tStr), plane: fmt(pStr), broom: fmt(bStr), plain: fmt(joined) };
        imgs = { train: resolveImg('train'), plane: resolveImg('plane'), broom: resolveImg('broom'), plain: sharedImg || resolveImg('train') || resolveImg('plane') || resolveImg('broom') };
      }
    } else {
      var hasAnyImg = !!(sharedImg || resolveImg('train') || resolveImg('plane') || resolveImg('broom'));
      var allowSame = !!roleText || (!!userRole && hasAnyImg && (typeof roleMessages[userRole] !== 'string' || (!roleMessages.student && !roleMessages.owner && !roleMessages.admin)));
      var baseStr = allowSame && roleText ? '📢 ' + roleText : '';
      rawTexts = { train: baseStr, plane: baseStr, broom: baseStr, plain: baseStr };
      imgs = allowSame ? { train: resolveImg('train'), plane: resolveImg('plane'), broom: resolveImg('broom'), plain: sharedImg } : {};
    }
    var itemHtml = '';
    var hasAnnContent = !!(rawTexts.train || rawTexts.plane || rawTexts.broom || rawTexts.plain || imgs.train || imgs.plane || imgs.broom || imgs.plain);
    var showAnn = !!(a.enabled && hasAnnContent);
    var show = paused || showAnn;
    if (show) itemHtml = vehicles(style, rawTexts, imgs);
    if (!show || !itemHtml) { if (el) el.remove(); return; }
    if (!$('cbAnnounceCss')) { var st = document.createElement('style'); st.id = 'cbAnnounceCss'; st.textContent = BANNER_CSS; document.head.appendChild(st); }
    var h = document.querySelector('header'); if (!h) return;
    if (!el) {
      el = document.createElement('div'); el.id = 'cbAnnounce'; el.setAttribute('role', 'status');
      el.addEventListener('click', function (e) {
        var im = e.target && e.target.closest ? e.target.closest('.cba-img') : null;
        if (!im) return;
        showPopupModal({ title: 'Announcement', image: im.getAttribute('src') || '' }, im.getAttribute('data-cba-msg') || '');
      });
    }
    if (el.parentElement !== h.parentNode) h.parentNode.insertBefore(el, h.nextSibling);
    var lvl = paused ? 'bad' : a.level;
    var themes = {
      info: { bg: 'linear-gradient(90deg,#e0f2fe 0%,#eff6ff 50%,#e0e7ff 100%)', fg: '#1e3a8a', badge: 'linear-gradient(135deg,#2563eb,#0284c7)', flag: 'linear-gradient(135deg,#2563eb 0%,#0ea5e9 55%,#06b6d4 100%)' },
      warn: { bg: 'linear-gradient(90deg,#fef3c7 0%,#fffbeb 50%,#ffedd5 100%)', fg: '#9a3412', badge: 'linear-gradient(135deg,#f59e0b,#ea580c)', flag: 'linear-gradient(135deg,#f59e0b 0%,#f97316 55%,#ea580c 100%)' },
      bad:  { bg: 'linear-gradient(90deg,#ffe4e6 0%,#fef2f2 50%,#ffedd5 100%)', fg: '#9f1239', badge: 'linear-gradient(135deg,#e11d48,#dc2626)', flag: 'linear-gradient(135deg,#e11d48 0%,#ef4444 55%,#f97316 100%)' }
    };
    var pal = themes[lvl] || themes.info;
    var sig = lvl + '|' + style + '|' + sigHash(rawTexts.train + '|' + rawTexts.plane + '|' + rawTexts.broom + '|' + rawTexts.plain) + '|' + sigHash(imgs.train) + '|' + sigHash(imgs.plane) + '|' + sigHash(imgs.broom);
    if (el.getAttribute('data-sig') !== sig) {           // only rebuild when something changed, so the scroll never restarts
      el.setAttribute('data-sig', sig);
      el.style.background = pal.bg; el.style.color = pal.fg;
      el.style.setProperty('--cba-badge', pal.badge);
      el.style.setProperty('--cba-flag', pal.flag);
      var tag = paused ? 'Paused' : (lvl === 'bad' ? 'Urgent' : lvl === 'warn' ? 'Notice' : 'News');
      el.innerHTML = '<span class="cba-tag"><span>' + tag + '</span></span><div class="cba-view"><div class="cba-track">' + itemHtml + '<span class="cba-dup" aria-hidden="true">' + itemHtml + '</span></div></div>';
      var track = el.querySelector('.cba-track');
      // keep a comfortable reading speed (~55px/s) whatever the text length or screen width
      var half = track.scrollWidth / 2 || 600;
      track.style.setProperty('--cba-dur', Math.max(12, Math.round((half + (el.clientWidth || 360)) / 55)) + 's');
      var aria = [rawTexts.train, rawTexts.plane, rawTexts.broom].filter(Boolean).join(' • ') || rawTexts.plain || 'Announcement';
      el.setAttribute('aria-label', aria);
    }
    if (!paused && showAnn) {
      var speechParts = style === 'train' ? [rawTexts.train]
        : style === 'plane' ? [rawTexts.plane]
        : style === 'broom' ? [rawTexts.broom]
        : [rawTexts.train, rawTexts.plane, rawTexts.broom];
      var uniq = [], seen = {};
      speechParts.forEach(function (t) {
        var clean = String(t || '').replace(/^📢\s*/, '').trim();
        if (clean && !seen[clean]) { seen[clean] = 1; uniq.push(clean); }
      });
      tellMascot(uniq.join(' • '));
    }
  }
  /* Ask the mascot to read the announcement once per browser session (re-reads only when the text changes). */
  function tellMascot(text) {
    if (!text || !role()) return;                        // only once someone is signed in
    var sig = 0, i; for (i = 0; i < text.length; i++) sig = (sig * 31 + text.charCodeAt(i)) | 0;
    sig = 'a' + sig;
    try { if (sessionStorage.getItem('cb_ann_said') === sig) return; } catch (e) {}
    var tries = 0;
    (function go() {
      if (window.CampusBiteMascot && typeof CampusBiteMascot.announce === 'function') {
        CampusBiteMascot.announce(text, function () { try { sessionStorage.setItem('cb_ann_said', sig); } catch (e) {} });
      } else if (tries++ < 20) { setTimeout(go, 500); }
    })();
  }
  /* ---------------- Post-Login Popup Banner / Poster ---------------- */
  var POPUP_SEEN_KEY = 'cb_popup_seen';
  var popupTimer = 0;
  function getPopupImg(p) {
    return safeDataImg(p && p.image);
  }
  function closeLoginPopup() {
    var m = $('cbLoginPopup');
    if (m) m.remove();
  }
  var POPUP_CSS = '#cbLoginPopup{position:fixed;inset:0;z-index:120;background:rgba(15,23,42,.58);backdrop-filter:blur(6px);display:grid;place-items:center;padding:52px 20px 24px;overflow-y:auto}'
    + '#cbLoginPopup .cbp-frame{position:relative;width:100%;max-width:460px;animation:cbpIn .22s ease-out both}'
    + '#cbLoginPopup .cbp-frame.cbp-imgwrap{width:fit-content;max-width:min(88vw,560px)}'
    + '#cbLoginPopup .cbp-x{position:absolute;top:0;right:-46px;width:36px;height:36px;border-radius:9999px;border:0;outline:0;background:rgba(255,255,255,.94);color:#0f172a;font-size:20px;line-height:1;font-weight:700;cursor:pointer;display:grid;place-items:center;box-shadow:0 6px 20px rgba(2,6,23,.28);transition:transform .15s,background .15s;z-index:3}'
    + '#cbLoginPopup .cbp-x:hover{background:#ffffff;transform:scale(1.06)}'
    + '#cbLoginPopup .cbp-card{border:0;outline:0;border-radius:24px;overflow:hidden;background:#ffffff;color:#0f172a;box-shadow:0 28px 70px rgba(2,6,23,.42)}'
    + '#cbLoginPopup .cbp-card.cbp-imgonly{background:transparent}'
    + '#cbLoginPopup .cbp-imgonly img{display:block;width:auto;max-width:100%;max-height:82vh;object-fit:contain;border:0;border-radius:24px}'
    + '#cbLoginPopup .cbp-left{padding:26px 26px 22px;display:flex;flex-direction:column;gap:16px}'
    + '#cbLoginPopup .cbp-title{margin:0;font-size:21px;line-height:1.25;font-weight:900;color:#0f172a}'
    + '#cbLoginPopup .cbp-copy{margin:0;font-size:14px;line-height:1.58;color:#334155;white-space:pre-line}'
    + '#cbLoginPopup .cbp-btn{width:100%;border:0;outline:0;border-radius:12px;padding:12px 18px;font-size:14px;font-weight:800;color:#ffffff;cursor:pointer;background:linear-gradient(135deg,#f97316 0%,#ea580c 100%);box-shadow:0 8px 20px rgba(234,88,12,.3);transition:filter .15s,transform .15s}'
    + '#cbLoginPopup .cbp-btn:hover{filter:brightness(1.06);transform:translateY(-1px)}'
    + 'html.dark #cbLoginPopup .cbp-card:not(.cbp-imgonly){background:#1e293b;color:#f8fafc}'
    + 'html.dark #cbLoginPopup .cbp-title{color:#f8fafc}'
    + 'html.dark #cbLoginPopup .cbp-copy{color:#cbd5e1}'
    + '@keyframes cbpIn{from{opacity:0;transform:scale(.96) translateY(8px)}to{opacity:1;transform:scale(1) translateY(0)}}'
    + '@media (max-width:720px){#cbLoginPopup .cbp-x{top:-44px;right:0}#cbLoginPopup .cbp-frame.cbp-imgwrap{max-width:92vw}}';
  function showPopupModal(p, msgText) {
    closeLoginPopup();
    var img = getPopupImg(p);
    var title = String(p.title || '').trim();
    if (!img && !title && !msgText) return;
    if (!$('cbLoginPopupCss')) {
      var st = document.createElement('style');
      st.id = 'cbLoginPopupCss';
      st.textContent = POPUP_CSS;
      document.head.appendChild(st);
    }
    var wrap = document.createElement('div');
    wrap.id = 'cbLoginPopup';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', title || 'Popup poster');
    var cardHtml = img
      ? '<div class="cbp-card cbp-imgonly"><img src="' + img + '" alt="Popup poster"></div>'
      : '<div class="cbp-card"><div class="cbp-left">'
        + (title ? '<h3 class="cbp-title">' + esc(title) + '</h3>' : '')
        + (msgText ? '<p class="cbp-copy">' + esc(msgText) + '</p>' : '')
        + '<button type="button" id="cbLoginPopupOk" class="cbp-btn">Got it</button></div></div>';
    wrap.innerHTML =
      '<div class="cbp-frame' + (img ? ' cbp-imgwrap' : '') + '">'
      + '<button type="button" id="cbLoginPopupX" aria-label="Close popup" class="cbp-x">×</button>'
      + cardHtml
      + '</div>';
    document.body.appendChild(wrap);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) closeLoginPopup(); });
    var xb = $('cbLoginPopupX'), okb = $('cbLoginPopupOk');
    if (xb) xb.addEventListener('click', closeLoginPopup);
    if (okb) okb.addEventListener('click', closeLoginPopup);
  }
  function maybeShowPopup(forcePreview) {
    var lv = $('loginView');
    if (!forcePreview && (!lv || !lv.classList.contains('hidden'))) {
      closeLoginPopup();
      return;
    }
    var p = cfg.popup || {};
    if (!forcePreview && !p.enabled) {
      closeLoginPopup();
      return;
    }
    var userRole = role() || 'student';
    var pm = p.messages || {};
    var msgText = typeof pm[userRole] === 'string' && pm[userRole] ? pm[userRole] : (pm.student || p.text || '');
    var img = getPopupImg(p);
    if (!img && !p.title && !msgText) {
      if (forcePreview) toast('Upload a poster image first.');
      return;
    }
    if (forcePreview) { showPopupModal(p, msgText); return; }
    var sig = userRole + '|' + (p.updatedAt || 0) + '|' + String(p.title || '') + '|' + String(msgText || '').slice(0, 40) + '|' + img.length;
    try { if (sessionStorage.getItem(POPUP_SEEN_KEY) === sig) return; } catch (e) {}
    try { sessionStorage.setItem(POPUP_SEEN_KEY, sig); } catch (e) {}
    clearTimeout(popupTimer);
    popupTimer = setTimeout(function () {
      if (lv && lv.classList.contains('hidden') && (cfg.popup && cfg.popup.enabled)) showPopupModal(cfg.popup, msgText);
    }, 420);
  }

  var lastAnim = true;
  function applyGlobals() {
    banner();
    maybeShowPopup(false);
    try {
      if (window.CampusBiteMotion && cfg.animations !== lastAnim) {
        CampusBiteMotion.setEnabled(cfg.animations !== false);
        lastAnim = cfg.animations !== false;
      }
    } catch (e) {}
    try {
      if (window.CBTheme && typeof CBTheme.setToggleStyle === 'function') {
        CBTheme.setToggleStyle(cfg.themeToggleStyle === 'bb8' ? 'bb8' : 'clouds');
      }
      if (window.CBTheme && typeof CBTheme.refresh === 'function') {
        CBTheme.refresh();
      }
    } catch (e) {}
    try {
      if (window.CBCartMascot && typeof CBCartMascot.syncEnabled === 'function') {
        CBCartMascot.syncEnabled();
      }
    } catch (e) {}
    try {
      if (window.CBRewards && typeof CBRewards.refresh === 'function') {
        CBRewards.refresh();
      }
    } catch (e) {}
    renderBox();
  }
  function changed() {
    applyGlobals();
    if (panelOpen) { renderPanel(); }
    renderOwnerPopup();
    refreshCart();
  }

  /* ---------------- guard "add to cart" ---------------- */
  if (typeof window.add === 'function') {
    var _add = window.add;
    window.add = function (id) {
      var f = arr('menu').filter(function (m) { return String(m.id) === String(id); })[0];
      var msg = guard(f && (f.shopId || defaultShopId()));
      if (msg) { toast(msg); return false; }
      return _add.apply(this, arguments);
    };
  }

  /* ---------------- ADMIN: Master Control panel ---------------- */
  function sw(key, on, label) {
    return '<button type="button" role="switch" aria-checked="' + on + '" aria-label="' + esc(label) + '" data-sw="' + esc(key) + '" style="position:relative;width:52px;height:30px;border-radius:9999px;border:0;cursor:pointer;flex:none;transition:background .2s;background:' + (on ? '#10b981' : '#cbd5e1') + '"><span style="position:absolute;left:4px;top:4px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .2s;transform:translateX(' + (on ? 22 : 0) + 'px)"></span></button>';
  }
  function card(title, sub, body) {
    return '<div class="bg-white rounded-2xl border p-4 md:p-5 min-w-0 max-w-full"><div class="mb-3"><h3 class="text-lg font-black">' + title + '</h3>' + (sub ? '<p class="text-sm text-slate-500">' + sub + '</p>' : '') + '</div>' + body + '</div>';
  }
  function row(label, desc, ctl) {
    return '<div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 py-3 border-b last:border-0"><div class="min-w-0 flex-1"><b>' + label + '</b>' + (desc ? '<p class="text-xs text-slate-500">' + desc + '</p>' : '') + '</div><div class="shrink-0 max-w-full">' + ctl + '</div></div>';
  }
  function stat(label, val, cls) { return '<div class="rounded-2xl border p-3 bg-white"><p class="text-xs text-slate-500">' + label + '</p><b class="text-2xl ' + (cls || '') + '">' + val + '</b></div>'; }

  /* ---------------- Shared Popup Poster Editor (Admin Master Control & Shop Owner Portal) ---------------- */
  var popupDraftImg = null; // null = mirror cfg.popup.image; '' = removed; 'data:...' = uploaded draft
  var annDraftSameImg = null;
  var annDraftCharImgs = { train: null, plane: null, broom: null };
  function activeDraftImg() { return popupDraftImg !== null ? popupDraftImg : getPopupImg(cfg.popup || {}); }
  function activeAnnSameImg() { return annDraftSameImg !== null ? annDraftSameImg : safeDataImg((cfg.announcement || {}).image); }
  function activeAnnCharImg(ch) {
    var ci = (cfg.announcement && cfg.announcement.charImages) || {};
    return annDraftCharImgs[ch] !== null ? annDraftCharImgs[ch] : safeDataImg(ci[ch]);
  }
  function compressPoster(file, done, maxBytes) {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) { alert('Please upload a PNG, JPG, WEBP or GIF image.'); return; }
    var limit = maxBytes || 180000;
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      var tries = limit < 80000
        ? [[240, 0.82], [180, 0.72], [140, 0.6], [100, 0.5]]
        : [[840, 0.84], [720, 0.72], [580, 0.62], [460, 0.54]], out = null;
      for (var i = 0; i < tries.length && !out; i++) {
        var maxDim = tries[i][0], scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        var c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        var data = c.toDataURL('image/webp', tries[i][1]);
        if (!/^data:image\/webp/.test(data) || data.length > limit) {
          var jpg = c.toDataURL('image/jpeg', tries[i][1]);
          if (jpg.length < data.length || !/^data:image\/webp/.test(data)) data = jpg;
        }
        if (data.length <= limit && /^data:image\/(png|jpeg|webp|gif);base64,/.test(data)) out = data;
      }
      if (!out) { alert('Image is too large. Please try a smaller image.'); return; }
      done(out);
    };
    img.onerror = function () { URL.revokeObjectURL(url); alert('Could not read that image file.'); };
    img.src = url;
  }
  function popupCardHtml(prefix) {
    var p = cfg.popup || {}, img = activeDraftImg();
    return card('🖼️ Popup poster', 'Shows poster right after login. Controlled by Admin &amp; Shop Owner.',
      row('Enable popup poster', 'Turn the post-login poster popup on or off.', sw('popup', !!p.enabled, 'Enable popup poster'))
      + '<div class="grid gap-2 mt-3">'
      + '<div class="p-3 rounded-xl bg-slate-50 space-y-2">'
      + '<div class="flex flex-wrap items-center gap-2">'
      + '<button type="button" data-pop="' + prefix + ':pick" class="px-3 py-2 rounded-xl bg-white border font-bold text-xs">📷 Upload Poster</button>'
      + (img ? '<button type="button" data-pop="' + prefix + ':clearImg" class="px-3 py-2 rounded-xl bg-red-50 text-red-600 font-bold text-xs">🗑️ Remove Poster</button>' : '')
      + '<input id="' + prefix + 'PopFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden">'
      + '<span class="text-[11px] text-slate-400">Poster image only (auto-resized).</span>'
      + '</div>'
      + (img ? '<img src="' + img + '" alt="Popup poster preview" class="w-full max-h-48 object-contain rounded-2xl">' : '<p class="text-xs text-slate-400">No poster uploaded.</p>')
      + '</div>'
      + '<div class="flex flex-wrap gap-2 mt-1">'
      + '<button type="button" data-pop="' + prefix + ':save" class="px-4 py-2 rounded-xl bg-slate-900 text-white font-black text-sm">Save poster</button>'
      + '<button type="button" data-pop="' + prefix + ':preview" class="px-4 py-2 rounded-xl bg-orange-50 text-orange-700 font-bold text-sm">👁️ Preview</button>'
      + '</div></div>');
  }
  function handlePopupClick(prefix, e) {
    var btn = e.target.closest ? e.target.closest('[data-pop]') : null;
    if (!btn) return false;
    var act = btn.getAttribute('data-pop');
    if (act === prefix + ':pick') { var fi = $(prefix + 'PopFile'); if (fi) fi.click(); return true; }
    if (act === prefix + ':clearImg') {
      popupDraftImg = null;
      cfg.popup = {
        enabled: false,
        title: '',
        text: '',
        messages: { student: '', owner: '', admin: '' },
        image: '',
        updatedAt: Date.now()
      };
      closeLoginPopup();
      persist('popup poster removed');
      var stClear = $(prefix + 'PopStatus');
      if (stClear) { stClear.textContent = 'Poster removed ✓'; setTimeout(function () { if (stClear) stClear.textContent = ''; }, 3000); }
      return true;
    }
    if (act === prefix + ':preview') {
      var previewImg = activeDraftImg();
      if (!previewImg) { toast('Upload a poster image first.'); return true; }
      showPopupModal({ image: previewImg }, '');
      return true;
    }
    if (act === prefix + ':save') {
      var img = activeDraftImg();
      if (!img) {
        alert('Upload a poster image before saving.');
        return true;
      }
      cfg.popup = {
        enabled: true,
        title: '',
        text: '',
        messages: { student: '', owner: '', admin: '' },
        image: img,
        updatedAt: Date.now()
      };
      popupDraftImg = null;
      persist('popup poster saved');
      var stEl = $(prefix + 'PopStatus');
      if (stEl) { stEl.textContent = 'Popup poster saved!'; setTimeout(function () { if (stEl) stEl.textContent = ''; }, 3000); }
      return true;
    }
    return false;
  }
  function handlePopupChange(prefix, e) {
    if (e.target && e.target.id === prefix + 'PopFile') {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) compressPoster(f, function (dataUrl) {
        popupDraftImg = dataUrl;
        if (panelOpen) renderPanel();
        renderOwnerPopup();
      });
      return true;
    }
    return false;
  }
  function renderOwnerPopup() {
    var box = $('cbOwnerPopupCard');
    if (!box) return;
    box.innerHTML = popupCardHtml('own') + '<p id="ownPopStatus" class="text-xs font-bold text-emerald-600 mt-1" role="status"></p>';
  }
  function mountOwnerPopup() {
    var ov = $('ownerView'), ownerMenu = $('ownerMenu');
    if (!ov || !ownerMenu || $('cbOwnerPopupCard')) return;
    var box = document.createElement('div');
    box.id = 'cbOwnerPopupCard';
    box.className = 'mb-5';
    var menuCard = ownerMenu.parentNode;
    ov.insertBefore(box, menuCard);
    box.addEventListener('click', function (e) {
      var swEl = e.target.closest ? e.target.closest('[data-sw="popup"]') : null;
      if (swEl) { cfg.popup.enabled = !cfg.popup.enabled; persist('popup ' + (cfg.popup.enabled ? 'on' : 'off')); return; }
      handlePopupClick('own', e);
    });
    box.addEventListener('change', function (e) { handlePopupChange('own', e); });
    renderOwnerPopup();
  }

  function renderStats() {
    var el = $('cbmStats'); if (!el) return;
    var menu = arr('menu'), th = cfg.lowStock;
    var low = menu.filter(function (x) { return (x.qty || 0) > 0 && (x.qty || 0) <= th; }).length;
    var out = menu.filter(function (x) { return !((x.qty || 0) > 0); }).length;
    var open = arr('reports').filter(function (r) { return r.status !== 'Closed' && r.status !== 'Resolved'; }).length;
    el.innerHTML = stat('Canteens', shops().length) + stat('Menu items', menu.length) + stat('Low stock (≤' + th + ')', low, 'text-amber-600') + stat('Sold out', out, 'text-red-600')
      + stat('Active orders', arr('orders').length) + stat('Students', arr('students').length) + stat('Owners', arr('owners').length) + stat('Open tickets', open, open ? 'text-red-600' : '');
  }
  function renderPanel() {
    var host = $('cbmBody'); if (!host) return;
    renderStats();
    var ordOn = cfg.ordering.enabled !== false;
    var mascotBtn = $('cbMascotSwitch');
    var mascotOn = mascotBtn ? mascotBtn.getAttribute('aria-checked') === 'true' : true;
    var controls = card('⚙️ Global controls', 'These apply to every student and shop owner instantly.',
      row('Accept orders', ordOn ? 'Students can order normally.' : 'PAUSED — nobody can add to cart or place orders.', sw('ordering', ordOn, 'Accept orders'))
      + (ordOn ? '' : '<div class="py-3"><input id="cbmPauseMsg" value="' + esc(cfg.ordering.message) + '" placeholder="Message shown to students (optional)" class="w-full border rounded-xl px-3 py-2 text-sm"></div>')
      + row('Coupons', 'Students can use coupon codes at checkout.', sw('coupons', cfg.couponsEnabled, 'Coupons'))
      + row('Animations', 'Interactive animations for everyone (students on reduced-motion stay off).', sw('animations', cfg.animations !== false, 'Animations'))
      + row('Fun mascots', 'Mascot characters with live updates.', sw('mascots', mascotOn, 'Mascots'))
      + row('Cart Tom mascot', 'Show or hide safari Tom peeking on the side of the cart.', sw('cartMascot', cfg.cartMascot !== false, 'Cart Tom mascot'))
      + row('🎮 Reward Mini-Game', 'Let students play Snack Catch inside 🏆 Rewards to win a bonus.', sw('rewardGame', !(cfg.rewardGame && cfg.rewardGame.enabled === false), 'Reward Mini-Game'))
      + row('Light / dark switch UI', 'Admin only: choose which animated switch everyone sees in the header.', '<select id="cbmToggleStyle" aria-label="Light and dark switch UI" class="border rounded-xl px-3 py-1.5 text-sm font-bold bg-white max-w-full"><option value="clouds"' + (cfg.themeToggleStyle !== 'bb8' ? ' selected' : '') + '>☁️ Clouds &amp; Stars</option><option value="bb8"' + (cfg.themeToggleStyle === 'bb8' ? ' selected' : '') + '>🤖 BB-8 Droid</option></select>')
      + row('🫧 Liquid Glass (WebGL)', 'Let users pick in Profile ▸ Theme, or force Liquid Glass ON / OFF globally.', '<select id="cbmGlassPolicy" aria-label="Liquid Glass policy" class="border rounded-xl px-3 py-1.5 text-sm font-bold bg-white max-w-full"><option value="user"' + ((cfg.liquidGlass && cfg.liquidGlass.policy || 'user') === 'user' ? ' selected' : '') + '>👤 Users choose</option><option value="on"' + (cfg.liquidGlass && cfg.liquidGlass.policy === 'on' ? ' selected' : '') + '>🫧 Force ON for all</option><option value="off"' + (cfg.liquidGlass && cfg.liquidGlass.policy === 'off' ? ' selected' : '') + '>🚫 Force OFF for all</option></select>')
      + row('Liquid Glass preset', 'Default or forced preset (8 real-time shader presets).', '<select id="cbmGlassPreset" aria-label="Liquid Glass preset" class="border rounded-xl px-3 py-1.5 text-sm font-bold bg-white max-w-full">'
        + [['crystal', '💎 Crystal Clear'], ['aurora', '🌌 Aurora Prism'], ['sunset', '🌅 Amber Silk'], ['midnight', '🌙 Obsidian Smoke'], ['rose', '🌸 Rose Quartz'], ['ocean', '🌊 Deep Ocean'], ['neon', '🌈 Prism Chrome'], ['frosted', '❄️ Arctic Frost']].map(function (it) {
          return '<option value="' + it[0] + '"' + (((cfg.liquidGlass && cfg.liquidGlass.preset) || 'crystal') === it[0] ? ' selected' : '') + '>' + it[1] + '</option>';
        }).join('') + '</select>')
      + row('Global App Theme', 'Let everyone pick Classic / Campus Bite / Liquid Glass, or lock one theme for all.', '<select id="cbmAppTheme" aria-label="Global App Theme" class="border rounded-xl px-3 py-1.5 text-sm font-bold bg-white max-w-full"><option value="user"' + (((cfg.liquidGlass && cfg.liquidGlass.appTheme) || 'user') === 'user' ? ' selected' : '') + '>👤 Users choose</option><option value="classic"' + (cfg.liquidGlass && cfg.liquidGlass.appTheme === 'classic' ? ' selected' : '') + '>🎨 Classic</option><option value="wok"' + (cfg.liquidGlass && cfg.liquidGlass.appTheme === 'wok' ? ' selected' : '') + '>🔥 Campus Bite</option><option value="glass"' + (cfg.liquidGlass && cfg.liquidGlass.appTheme === 'glass' ? ' selected' : '') + '>🫧 Liquid Glass</option></select>')
      + row('Low-stock alert level', 'Mascots warn owners &amp; admin at or below this quantity.', '<input id="cbmLow" type="number" min="1" max="500" value="' + cfg.lowStock + '" class="w-20 border rounded-xl px-2 py-1.5 text-center font-bold">'));

    var shopRows = shops().map(function (s) {
      var items = arr('menu').filter(function (m) { return (m.shopId || defaultShopId()) === s.id; });
      var low = items.filter(function (x) { return (x.qty || 0) > 0 && (x.qty || 0) <= cfg.lowStock; }).length;
      var closed = !!cfg.closedShops[s.id];
      return row('🏪 ' + esc(s.name), items.length + ' items' + (low ? ' • <span class="text-amber-600 font-bold">' + low + ' low stock</span>' : '') + ' • ' + (closed ? '<span class="text-red-600 font-bold">CLOSED by admin</span>' : 'Open'), sw('shop:' + s.id, !closed, 'Open ' + s.name));
    }).join('');
    var canteens = card('🏪 Canteens', 'Close a canteen to stop new orders from it (existing orders continue).', shopRows || '<p class="text-sm text-slate-500">No canteens yet.</p>');

    var a = cfg.announcement, annMessages = a.messages || {};
    var cm = a.charMessages || {};
    var rAllow = a.roles || { student: true, owner: true, admin: true };
    var charModeVal = ($('cbmAnnCharMode') ? $('cbmAnnCharMode').value : (a.charMode || 'same')) === 'different' ? 'different' : 'same';
    var imgModeVal = ($('cbmAnnImgMode') ? $('cbmAnnImgMode').value : (a.imgMode || 'none'));
    if (['none', 'same', 'different'].indexOf(imgModeVal) < 0) imgModeVal = 'none';
    var annImgSlot = function (slotKey, label, imgSrc) {
      return '<div class="flex items-center justify-between gap-2 p-2 rounded-xl border bg-white">'
        + '<div class="flex items-center gap-2 min-w-0">'
        + (imgSrc ? '<img src="' + imgSrc + '" alt="" class="w-9 h-9 rounded-lg object-cover border shrink-0">' : '<div class="w-9 h-9 rounded-lg bg-slate-100 border grid place-items-center text-xs shrink-0">🖼️</div>')
        + '<span class="text-xs font-bold text-slate-600 truncate">' + label + '</span>'
        + '</div>'
        + '<div class="flex items-center gap-1.5 shrink-0">'
        + '<button type="button" data-ann-pick="' + slotKey + '" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-xs">' + (imgSrc ? 'Change' : 'Upload') + '</button>'
        + (imgSrc ? '<button type="button" data-ann-clear="' + slotKey + '" class="px-2 py-1.5 rounded-lg bg-red-50 text-red-600 font-bold text-xs">✕</button>' : '')
        + '<input id="cbmAnnImgFile_' + slotKey + '" type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden">'
        + '</div></div>';
    };
    var sharedAnnImg = activeAnnSameImg();
    var annImgSection = imgModeVal === 'same'
      ? annImgSlot('same', 'Shared banner image (all characters)', sharedAnnImg)
      : imgModeVal === 'different'
        ? '<div class="grid gap-1.5">'
          + annImgSlot('train', '🚂 Train image', activeAnnCharImg('train'))
          + annImgSlot('plane', '✈️ Airplane image', activeAnnCharImg('plane'))
          + annImgSlot('broom', '🧹 Harry Potter image', activeAnnCharImg('broom'))
          + '</div>'
        : '';
    var ann = card('📢 Announcement banner', 'Choose same message or separate messages &amp; images per character.',
      row('Show banner', '', sw('announce', !!a.enabled, 'Show banner'))
      + '<div class="grid gap-2 mt-3 min-w-0">'
      + '<div class="grid sm:grid-cols-2 gap-2 min-w-0">'
      + '<label class="block text-xs font-bold text-slate-500 min-w-0">Character message mode<select id="cbmAnnCharMode" class="mt-1 w-full min-w-0 border rounded-xl px-3 py-2 text-sm bg-white"><option value="same"' + (charModeVal === 'same' ? ' selected' : '') + '>Same message for all characters</option><option value="different"' + (charModeVal === 'different' ? ' selected' : '') + '>Different message per character</option></select></label>'
      + '<label class="block text-xs font-bold text-slate-500 min-w-0">Banner image<select id="cbmAnnImgMode" class="mt-1 w-full min-w-0 border rounded-xl px-3 py-2 text-sm bg-white"><option value="none"' + (imgModeVal === 'none' ? ' selected' : '') + '>No image</option><option value="same"' + (imgModeVal === 'same' ? ' selected' : '') + '>Same image for all characters</option><option value="different"' + (imgModeVal === 'different' ? ' selected' : '') + '>Different image per character</option></select></label>'
      + '</div>'
      + '<div class="grid gap-2 min-w-0 ' + (charModeVal === 'different' ? 'hidden' : '') + '" id="cbmAnnSameBox">'
      + '<label class="block text-xs font-bold text-slate-500">Students<input id="cbmAnnStudent" value="' + esc(typeof annMessages.student === 'string' ? annMessages.student : a.text) + '" maxlength="140" placeholder="Message shown to students" class="mt-1 w-full border rounded-xl px-3 py-2 text-sm"></label>'
      + '<label class="block text-xs font-bold text-slate-500">Owners<input id="cbmAnnOwner" value="' + esc(annMessages.owner || '') + '" maxlength="140" placeholder="Message shown to owners" class="mt-1 w-full border rounded-xl px-3 py-2 text-sm"></label>'
      + '<label class="block text-xs font-bold text-slate-500">Admins<input id="cbmAnnAdmin" value="' + esc(annMessages.admin || '') + '" maxlength="140" placeholder="Message shown to admins" class="mt-1 w-full border rounded-xl px-3 py-2 text-sm"></label>'
      + '</div>'
      + '<div class="grid gap-2 p-3 rounded-xl border bg-slate-50 ' + (charModeVal === 'different' ? '' : 'hidden') + '" id="cbmAnnDiffBox">'
      + '<label class="block text-xs font-bold text-slate-600">🚂 Train message<input id="cbmAnnTrain" value="' + esc(cm.train || '') + '" maxlength="140" placeholder="Message pulled by the train" class="mt-1 w-full border rounded-xl px-3 py-2 text-sm bg-white"></label>'
      + '<label class="block text-xs font-bold text-slate-600">✈️ Airplane message<input id="cbmAnnPlane" value="' + esc(cm.plane || '') + '" maxlength="140" placeholder="Message flown by the airplane" class="mt-1 w-full border rounded-xl px-3 py-2 text-sm bg-white"></label>'
      + '<label class="block text-xs font-bold text-slate-600">🧹 Harry Potter message<input id="cbmAnnBroom" value="' + esc(cm.broom || '') + '" maxlength="140" placeholder="Magic message carried by Harry Potter" class="mt-1 w-full border rounded-xl px-3 py-2 text-sm bg-white"></label>'
      + '<div class="flex flex-wrap items-center gap-3 pt-1 text-xs font-bold text-slate-600">'
      + '<span>Show to:</span>'
      + '<label class="inline-flex items-center gap-1 cursor-pointer"><input id="cbmAnnRoleStudent" type="checkbox"' + (rAllow.student !== false ? ' checked' : '') + '> Students</label>'
      + '<label class="inline-flex items-center gap-1 cursor-pointer"><input id="cbmAnnRoleOwner" type="checkbox"' + (rAllow.owner !== false ? ' checked' : '') + '> Owners</label>'
      + '<label class="inline-flex items-center gap-1 cursor-pointer"><input id="cbmAnnRoleAdmin" type="checkbox"' + (rAllow.admin !== false ? ' checked' : '') + '> Admins</label>'
      + '</div></div>'
      + (annImgSection ? '<div class="p-2.5 rounded-xl border bg-slate-50 space-y-2">' + annImgSection + '</div>' : '')
      + '<div class="flex flex-wrap gap-2"><select id="cbmAnnStyle" aria-label="Banner style" class="border rounded-xl px-3 py-2 text-sm max-w-full min-w-0 flex-1 sm:flex-none"><option value="both"' + ((a.style || 'both') === 'both' ? ' selected' : '') + '>🚂✈️🧹 Train, Plane &amp; Harry Potter</option><option value="train"' + (a.style === 'train' ? ' selected' : '') + '>🚂 Train</option><option value="plane"' + (a.style === 'plane' ? ' selected' : '') + '>✈️ Airplane</option><option value="broom"' + (a.style === 'broom' ? ' selected' : '') + '>🧹 Harry Potter Broom</option><option value="text"' + (a.style === 'text' ? ' selected' : '') + '>Plain text</option></select><select id="cbmAnnLevel" class="border rounded-xl px-3 py-2 text-sm max-w-full min-w-0"><option value="info"' + (a.level === 'info' ? ' selected' : '') + '>ℹ️ Info</option><option value="warn"' + (a.level === 'warn' ? ' selected' : '') + '>⚠️ Warning</option><option value="bad"' + (a.level === 'bad' ? ' selected' : '') + '>🚨 Urgent</option></select>'
      + '<button type="button" data-act="saveAnn" class="px-4 py-2 rounded-xl bg-slate-900 text-white font-black text-sm">Save banner</button></div></div>');

    var shopOpts = '<option value="">All canteens</option>' + shops().map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join('');
    var cRows = cfg.coupons.map(function (c, i) {
      var off = c.type === 'flat' ? rs(c.value) + ' off' : c.value + '% off' + (c.max ? ' (max ' + rs(c.max) + ')' : '');
      var meta = [off, c.min ? 'min ' + rs(c.min) : '', c.shopId ? shopName(c.shopId) : 'All canteens', c.expires ? 'till ' + c.expires : 'no expiry', 'used ' + (c.used || 0) + (c.limit ? '/' + c.limit : '')].filter(Boolean).join(' • ');
      return '<div class="flex items-center justify-between gap-3 border rounded-xl p-3"><div><b class="tracking-wide">🎟️ ' + esc(c.code) + '</b><p class="text-xs text-slate-500">' + esc(meta) + '</p></div><div class="flex items-center gap-2">' + sw('coupon:' + i, c.active !== false, 'Coupon ' + c.code + ' active') + '<button type="button" data-act="delCoupon" data-i="' + i + '" class="px-3 py-2 rounded-lg bg-red-50 text-red-600 font-bold text-sm">Delete</button></div></div>';
    }).join('');
    var form = '<div class="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3 min-w-0">'
      + '<input id="cpCode" maxlength="20" placeholder="CODE e.g. SAVE10" class="w-full min-w-0 border rounded-xl px-3 py-2 text-sm uppercase col-span-2 md:col-span-1">'
      + '<select id="cpType" class="w-full min-w-0 border rounded-xl px-3 py-2 text-sm"><option value="percent">% off</option><option value="flat">₹ off</option></select>'
      + '<input id="cpValue" type="number" min="1" placeholder="Value" class="w-full min-w-0 border rounded-xl px-3 py-2 text-sm">'
      + '<input id="cpMin" type="number" min="0" placeholder="Min order ₹" title="Minimum cart value (0 = none)" class="w-full min-w-0 border rounded-xl px-3 py-2 text-sm">'
      + '<input id="cpMax" type="number" min="0" placeholder="Max ₹ off" title="Maximum discount for % coupons (0 = no cap)" class="w-full min-w-0 border rounded-xl px-3 py-2 text-sm">'
      + '<select id="cpShop" class="w-full min-w-0 border rounded-xl px-3 py-2 text-sm">' + shopOpts + '</select>'
      + '<input id="cpExp" type="date" min="' + today() + '" class="w-full min-w-0 border rounded-xl px-3 py-2 text-sm">'
      + '<input id="cpLimit" type="number" min="0" placeholder="Uses" title="Total times it can be used (0 = unlimited)" class="w-full min-w-0 border rounded-xl px-3 py-2 text-sm">'
      + '</div><button type="button" data-act="addCoupon" class="w-full md:w-auto px-5 py-2.5 rounded-xl bg-orange-500 text-white font-black text-sm">+ Create coupon</button>';
    var coupons = card('🎟️ Coupons', 'Create discount codes students can apply in their cart.', form + '<div class="space-y-2 mt-4">' + (cRows || '<p class="text-sm text-slate-500">No coupons yet. Create one above.</p>') + '</div>');

    // keep typed text when re-rendering
    var keep = {}, keepChk = {};
    ['cpCode', 'cpType', 'cpValue', 'cpMin', 'cpMax', 'cpShop', 'cpExp', 'cpLimit', 'cbmAnnStudent', 'cbmAnnOwner', 'cbmAnnAdmin', 'cbmAnnTrain', 'cbmAnnPlane', 'cbmAnnBroom', 'cbmAnnCharMode', 'cbmAnnImgMode', 'cbmAnnStyle', 'cbmAnnLevel', 'cbmPauseMsg'].forEach(function (id) { var e = $(id); if (e) keep[id] = e.value; });
    ['cbmAnnRoleStudent', 'cbmAnnRoleOwner', 'cbmAnnRoleAdmin'].forEach(function (id) { var e = $(id); if (e) keepChk[id] = e.checked; });
    host.innerHTML = '<div class="grid lg:grid-cols-2 gap-4">' + controls + canteens + '</div><div class="grid lg:grid-cols-2 gap-4 mt-4">' + coupons + ann + '</div><div class="mt-4">' + popupCardHtml('adm') + '</div>';
    Object.keys(keep).forEach(function (id) { var e = $(id); if (e) e.value = keep[id]; });
    Object.keys(keepChk).forEach(function (id) { var e = $(id); if (e) e.checked = keepChk[id]; });
  }

  function onPanelClick(e) {
    if (handlePopupClick('adm', e)) return;
    var pickAnn = e.target.closest ? e.target.closest('[data-ann-pick]') : null;
    if (pickAnn) {
      var fi = $('cbmAnnImgFile_' + pickAnn.getAttribute('data-ann-pick'));
      if (fi) fi.click();
      return;
    }
    var clearAnn = e.target.closest ? e.target.closest('[data-ann-clear]') : null;
    if (clearAnn) {
      var sk = clearAnn.getAttribute('data-ann-clear');
      if (sk === 'same') {
        annDraftSameImg = '';
        if (cfg.announcement) cfg.announcement.image = '';
      } else if (sk === 'train' || sk === 'plane' || sk === 'broom') {
        annDraftCharImgs[sk] = '';
        if (cfg.announcement && cfg.announcement.charImages) cfg.announcement.charImages[sk] = '';
      }
      persist('banner image removed');
      return;
    }
    var s = e.target.closest ? e.target.closest('[data-sw]') : null;
    if (s) {
      var k = s.getAttribute('data-sw');
      if (k === 'ordering') { cfg.ordering.enabled = !(cfg.ordering.enabled !== false); persist(cfg.ordering.enabled ? 'ordering resumed' : 'ordering paused'); }
      else if (k === 'coupons') { cfg.couponsEnabled = !cfg.couponsEnabled; persist('coupons ' + (cfg.couponsEnabled ? 'on' : 'off')); }
      else if (k === 'animations') { cfg.animations = !(cfg.animations !== false); persist('animations ' + (cfg.animations ? 'on' : 'off')); }
      else if (k === 'cartMascot') { cfg.cartMascot = !(cfg.cartMascot !== false); persist('cart Tom ' + (cfg.cartMascot ? 'on' : 'off')); }
      else if (k === 'rewardGame') {
        if (!cfg.rewardGame) cfg.rewardGame = clone(DEFAULTS.rewardGame);
        cfg.rewardGame.enabled = !(cfg.rewardGame.enabled !== false);
        persist('reward mini-game ' + (cfg.rewardGame.enabled ? 'on' : 'off'));
      }
      else if (k === 'announce') { cfg.announcement.enabled = !cfg.announcement.enabled; persist('banner ' + (cfg.announcement.enabled ? 'on' : 'off')); }
      else if (k === 'popup') { cfg.popup.enabled = !cfg.popup.enabled; persist('popup ' + (cfg.popup.enabled ? 'on' : 'off')); }
      else if (k === 'mascots') { var b = $('cbMascotSwitch'); if (b) { b.click(); setTimeout(renderPanel, 400); } else { toast('Open this tab after the mascot card has loaded.'); } }
      else if (k.indexOf('shop:') === 0) { var id = k.slice(5); if (cfg.closedShops[id]) delete cfg.closedShops[id]; else cfg.closedShops[id] = true; persist(shopName(id) + (cfg.closedShops[id] ? ' closed' : ' opened')); }
      else if (k.indexOf('coupon:') === 0) { var c = cfg.coupons[+k.slice(7)]; if (c) { c.active = c.active === false; persist('coupon ' + c.code); } }
      return;
    }
    var a = e.target.closest ? e.target.closest('[data-act]') : null; if (!a) return;
    var act = a.getAttribute('data-act');
    if (act === 'delCoupon') { var i = +a.getAttribute('data-i'); var cc = cfg.coupons[i]; if (cc && confirm('Delete coupon ' + cc.code + '?')) { cfg.coupons.splice(i, 1); persist('coupon deleted'); } }
    if (act === 'saveAnn') {
      var messages = {
        student: $('cbmAnnStudent') ? $('cbmAnnStudent').value.trim().slice(0, 140) : '',
        owner: $('cbmAnnOwner') ? $('cbmAnnOwner').value.trim().slice(0, 140) : '',
        admin: $('cbmAnnAdmin') ? $('cbmAnnAdmin').value.trim().slice(0, 140) : ''
      };
      var charMode = $('cbmAnnCharMode') && $('cbmAnnCharMode').value === 'different' ? 'different' : 'same';
      var imgMode = $('cbmAnnImgMode') ? $('cbmAnnImgMode').value : 'none';
      if (['none', 'same', 'different'].indexOf(imgMode) < 0) imgMode = 'none';
      var charMessages = {
        train: $('cbmAnnTrain') ? $('cbmAnnTrain').value.trim().slice(0, 140) : '',
        plane: $('cbmAnnPlane') ? $('cbmAnnPlane').value.trim().slice(0, 140) : '',
        broom: $('cbmAnnBroom') ? $('cbmAnnBroom').value.trim().slice(0, 140) : ''
      };
      var sameImg = imgMode === 'same' ? activeAnnSameImg() : '';
      var charImgs = imgMode === 'different'
        ? { train: activeAnnCharImg('train'), plane: activeAnnCharImg('plane'), broom: activeAnnCharImg('broom') }
        : { train: '', plane: '', broom: '' };
      var hasRoleTxt = Object.keys(messages).some(function (r) { return !!messages[r]; });
      var hasCharTxt = !!(charMessages.train || charMessages.plane || charMessages.broom);
      var hasImg = !!(sameImg || charImgs.train || charImgs.plane || charImgs.broom);
      cfg.announcement.messages = messages;
      cfg.announcement.text = messages.student;
      cfg.announcement.charMode = charMode;
      cfg.announcement.charMessages = charMessages;
      cfg.announcement.imgMode = imgMode;
      cfg.announcement.image = sameImg;
      cfg.announcement.charImages = charImgs;
      cfg.announcement.roles = {
        student: $('cbmAnnRoleStudent') ? $('cbmAnnRoleStudent').checked : true,
        owner: $('cbmAnnRoleOwner') ? $('cbmAnnRoleOwner').checked : true,
        admin: $('cbmAnnRoleAdmin') ? $('cbmAnnRoleAdmin').checked : true
      };
      cfg.announcement.level = $('cbmAnnLevel').value;
      cfg.announcement.style = $('cbmAnnStyle') ? $('cbmAnnStyle').value : 'both';
      cfg.announcement.enabled = charMode === 'different' ? (hasCharTxt || hasRoleTxt || hasImg) : (hasRoleTxt || hasImg);
      annDraftSameImg = null;
      annDraftCharImgs = { train: null, plane: null, broom: null };
      persist('banner updated');
    }
    if (act === 'addCoupon') addCoupon();
  }
  function addCoupon() {
    var code = $('cpCode').value.trim().toUpperCase(), type = $('cpType').value, value = Number($('cpValue').value);
    if (!/^[A-Z0-9]{3,20}$/.test(code)) { alert('Coupon code: 3–20 letters or numbers, no spaces.'); return; }
    if (findCoupon(code)) { alert('A coupon with this code already exists.'); return; }
    if (!(value > 0) || (type === 'percent' && value > 100)) { alert(type === 'percent' ? 'Enter a percentage between 1 and 100.' : 'Enter the rupee amount to take off.'); return; }
    cfg.coupons.push({
      code: code, type: type, value: value, min: Math.max(0, Number($('cpMin').value) || 0), max: type === 'percent' ? Math.max(0, Number($('cpMax').value) || 0) : 0,
      shopId: $('cpShop').value || '', expires: $('cpExp').value || '', limit: Math.max(0, Math.floor(Number($('cpLimit').value) || 0)), used: 0, active: true, createdAt: today()
    });
    ['cpCode', 'cpValue', 'cpMin', 'cpMax', 'cpExp', 'cpLimit'].forEach(function (id) { $(id).value = ''; });
    persist('coupon ' + code + ' created');
  }
  function onPanelChange(e) {
    if (handlePopupChange('adm', e)) return;
    var tid = e.target && e.target.id ? e.target.id : '';
    if (tid.indexOf('cbmAnnImgFile_') === 0) {
      var sk = tid.slice('cbmAnnImgFile_'.length);
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) compressPoster(f, function (dataUrl) {
        if (sk === 'same') annDraftSameImg = dataUrl;
        else if (sk === 'train' || sk === 'plane' || sk === 'broom') annDraftCharImgs[sk] = dataUrl;
        renderPanel();
      }, 45000);
      return;
    }
    if (tid === 'cbmAnnCharMode' || tid === 'cbmAnnImgMode') { renderPanel(); return; }
    if (tid === 'cbmLow') { var n = Math.max(1, Math.min(500, Math.floor(Number(e.target.value) || 10))); cfg.lowStock = n; persist('low-stock level ' + n); }
    if (tid === 'cbmPauseMsg') { cfg.ordering.message = e.target.value.trim().slice(0, 140); persist('pause message'); }
    if (tid === 'cbmToggleStyle' && role() === 'admin') {
      cfg.themeToggleStyle = e.target.value === 'bb8' ? 'bb8' : 'clouds';
      persist('switch UI: ' + (cfg.themeToggleStyle === 'bb8' ? 'BB-8 Droid' : 'Clouds & Stars'));
    }
    if (tid === 'cbmGlassPolicy' && role() === 'admin') {
      cfg.liquidGlass = cfg.liquidGlass || { policy: 'user', preset: 'crystal', appTheme: 'user' };
      cfg.liquidGlass.policy = (e.target.value === 'on' || e.target.value === 'off') ? e.target.value : 'user';
      persist('Liquid Glass: ' + cfg.liquidGlass.policy);
    }
    if (tid === 'cbmGlassPreset' && role() === 'admin') {
      cfg.liquidGlass = cfg.liquidGlass || { policy: 'user', preset: 'crystal', appTheme: 'user' };
      cfg.liquidGlass.preset = e.target.value || 'crystal';
      persist('Liquid Glass preset: ' + cfg.liquidGlass.preset);
    }
    if (tid === 'cbmAppTheme' && role() === 'admin') {
      cfg.liquidGlass = cfg.liquidGlass || { policy: 'user', preset: 'crystal', appTheme: 'user' };
      cfg.liquidGlass.appTheme = ['classic', 'wok', 'glass'].indexOf(e.target.value) >= 0 ? e.target.value : 'user';
      persist('Global theme: ' + cfg.liquidGlass.appTheme);
    }
  }

  var BTN = 'adminMasterBtn', SEC = 'adminMasterSection';
  function mountAdmin() {
    var menuBtn = $('adminMenuBtn'), menuSec = $('adminMenuSection');
    if (!menuBtn || !menuSec || $(BTN)) return;
    var b = document.createElement('button');
    b.id = BTN; b.className = 'admin-section-btn px-4 py-2 rounded-xl bg-orange-500 text-white font-bold text-sm'; b.textContent = '👑 Master Control';
    menuBtn.parentNode.insertBefore(b, menuBtn.parentNode.firstChild);
    var s = document.createElement('section');
    s.id = SEC; s.className = 'hidden'; s.style.display = 'none';
    s.innerHTML = '<div class="flex flex-wrap items-center justify-between gap-2 mb-4"><div><h3 class="text-2xl font-black">👑 Master Control</h3><p class="text-sm text-slate-500">Control the whole canteen app from one place.</p></div><p id="cbmStatus" class="text-sm font-bold" role="status"></p></div>'
      + '<div id="cbmStats" class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4"></div><div id="cbmBody"></div>';
    menuSec.parentNode.insertBefore(s, menuSec);
    s.addEventListener('click', onPanelClick);
    s.addEventListener('change', onPanelChange);
    b.addEventListener('click', openPanel);

    if (typeof window.openAdminSection === 'function') {
      var orig = window.openAdminSection;
      window.openAdminSection = function (section) {
        if (section === 'master') return openPanel();
        closePanel();
        return orig.apply(this, arguments);
      };
    }
    setInterval(function () { if (panelOpen && document.visibilityState === 'visible') renderStats(); }, 4000);
  }
  function openPanel() {
    if (role() !== 'admin') return false;
    var ids = ['adminMenuSection', 'adminHistorySection', 'adminOwnersSection', 'adminStudentsSection', 'adminAdminsSection', 'adminServiceSection', 'adminReportsSection'];
    ids.forEach(function (id) { var el = $(id); if (el) { el.classList.add('hidden'); el.style.display = 'none'; } });
    var s = $(SEC); s.classList.remove('hidden'); s.style.display = 'block';
    document.querySelectorAll('.admin-section-btn').forEach(function (x) { x.classList.remove('bg-slate-900', 'text-white', 'bg-orange-500'); x.classList.add('bg-white', 'border'); });
    var b = $(BTN); b.classList.remove('bg-white', 'border'); b.classList.add('bg-slate-900', 'text-white');
    panelOpen = true; renderPanel();
    try { if (typeof replayAnimation === 'function') replayAnimation(s, 'admin-section-enter'); } catch (e) {}
    return true;
  }
  function closePanel() {
    if (!panelOpen) return;
    panelOpen = false;
    var s = $(SEC); if (s) { s.classList.add('hidden'); s.style.display = 'none'; }
    var b = $(BTN); if (b) { b.classList.remove('bg-slate-900', 'text-white'); b.classList.add('bg-orange-500', 'text-white'); }
  }

  /* ---------------- boot ---------------- */
  function boot() {
    mountAdmin(); mountOwnerPopup(); startWhenSignedIn(); applyGlobals();
    var lv = $('loginView');
    if (lv && window.MutationObserver) {
      new MutationObserver(function () {
        if (!lv.classList.contains('hidden')) {
          try { sessionStorage.removeItem(POPUP_SEEN_KEY); } catch (e) {}
          closeLoginPopup();
        }
        setTimeout(function () { banner(); maybeShowPopup(false); }, 300);
      }).observe(lv, { attributes: true, attributeFilter: ['class'] });
    }
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeLoginPopup(); });
    // when the shared cart/menu re-renders the checkout area is the same node, so nothing else is needed
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();

  function setRewardGame(patch) {
    var base = clone(cfg.rewardGame || DEFAULTS.rewardGame);
    if (patch && typeof patch === 'object') {
      if (typeof patch.enabled === 'boolean') base.enabled = patch.enabled;
      if (patch.bonus != null) base.bonus = Math.min(500, Math.max(1, Math.round(Number(patch.bonus) || 15)));
      if (patch.target != null) base.target = Math.min(30, Math.max(3, Math.round(Number(patch.target) || 8)));
      if (patch.duration != null) base.duration = Math.min(30, Math.max(10, Math.round(Number(patch.duration) || 15)));
      if (patch.cooldownHours != null) base.cooldownHours = Math.min(168, Math.max(1, Math.round(Number(patch.cooldownHours) || 24)));
    }
    cfg.rewardGame = base;
    return persist('reward mini-game ' + (base.enabled ? 'on' : 'off'));
  }
  function grantGameRewardCoupon(bonusAmount) {
    var b = Math.min(500, Math.max(1, Math.round(Number(bonusAmount) || (cfg.rewardGame && cfg.rewardGame.bonus) || 15)));
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', suffix = '';
    for (var i = 0; i < 4; i++) suffix += chars.charAt(Math.floor(Math.random() * chars.length));
    var code = 'BITE' + suffix;
    var exp = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    var tdy = today();
    cfg.coupons = (cfg.coupons || []).filter(function (c) {
      if (!c || !c.gameReward) return true;
      if (Number(c.used || 0) >= Number(c.limit || 1)) return false;
      if (c.expires && c.expires < tdy) return false;
      return true;
    }).slice(-30);
    cfg.coupons.push({
      code: code,
      type: 'flat',
      value: b,
      min: Math.max(20, b + 5),
      max: 0,
      limit: 1,
      used: 0,
      shopId: '',
      expires: exp,
      active: true,
      gameReward: true
    });
    if (cfg.couponsEnabled !== false) {
      applied = code;
      couponNote = '🎮 Mini-game coupon ' + code + ' (-' + rs(b) + ') applied!';
      couponNoteBad = false;
    }
    persist('mini-game coupon ' + code);
    refreshCart();
    return { code: code, bonus: b, minOrder: Math.max(20, b + 5), expires: exp };
  }

  window.CBMaster = {
    get config() { return cfg; },
    lowStock: function () { return cfg.lowStock; },
    isCartMascotOn: function () { return cfg.cartMascot !== false; },
    isRewardGameOn: function () { return !(cfg.rewardGame && cfg.rewardGame.enabled === false); },
    getRewardGame: function () { return clone(cfg.rewardGame || DEFAULTS.rewardGame); },
    setRewardGame: setRewardGame,
    grantGameRewardCoupon: grantGameRewardCoupon,
    getToggleStyle: function () { return cfg.themeToggleStyle === 'bb8' ? 'bb8' : 'clouds'; },
    getGlassPolicy: function () { return clone(cfg.liquidGlass || { policy: 'user', preset: 'crystal', appTheme: 'user' }); },
    guard: guard, discountFor: discountFor, consume: consume, afterOrder: afterOrder,
    renderCouponBox: renderBox, orderingAllowed: function (shopId) { return !guard(shopId); }
  };
})();
