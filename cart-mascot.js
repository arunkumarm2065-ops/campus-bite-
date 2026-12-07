/* ==========================================================================
   CampusBite Cart & Order Reaction Mascot — cart-mascot.js
   Studio-grade classic Tom in his green-ribbon safari hat (assets/tom-cart-poses.png)
   Synced across mobile (<640px right side edge) and laptop (>=640px left edge
   of #cartDrawer > aside) with living idle motion & full shopping flow reactions:
   open/peek -> add item -> pickup/coupon -> delete/empty -> purchase -> token pass -> cancel.
   Honors prefers-reduced-motion and html.cb-off.
   ========================================================================== */
(function () {
  'use strict';
  if (window.CBCartMascot) return;

  var SPRITE_URL = 'assets/tom-cart-poses.png';
  try {
    if (typeof Image === 'function') { new Image().src = SPRITE_URL; }
  } catch (e) {}

  var CSS = ''
    + '#cartDrawer{overflow:hidden}'
    + '#cartDrawer>aside{position:absolute;z-index:2}'
    + '#cartDrawer>.modal-backdrop{z-index:0}'
    /* Desktop / Tablet (>=640px): Tom peeks from the LEFT vertical edge of #cartDrawer > aside */
    + '.cb-dt-side{position:fixed;right:min(100vw,28rem);top:118px;z-index:1;display:flex;flex-direction:column;align-items:flex-end;pointer-events:none;background:transparent!important;border:0!important;box-shadow:none!important;transition:opacity .22s ease}'
    + '.cb-dt-side.cb-dt-admin-off{display:none!important}'
    + '#cartDrawer.hidden .cb-dt-side,#cartDrawer.cart-drawer-closing .cb-dt-side{opacity:0!important;pointer-events:none!important}'
    + '#cartDrawer:not(.hidden) .cb-dt-side{animation:cbDtDrawerSync .38s .08s cubic-bezier(.34,1.38,.64,1) both}'
    + '@keyframes cbDtDrawerSync{from{opacity:0;transform:translateX(44px)}to{opacity:1;transform:translateX(0)}}'
    + '.cb-dt-tom-btn{position:relative;width:132px;height:142px;margin-right:-24px;padding:0;border:0;outline:0;background:transparent!important;cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent;transition:transform .42s cubic-bezier(.34,1.38,.64,1);transform-origin:right center;filter:drop-shadow(-4px 6px 14px rgba(15,23,42,.3));will-change:transform}'
    + '.cb-dt-sprite{width:100%;height:100%;background-image:url("' + SPRITE_URL + '");background-repeat:no-repeat;background-size:300% 100%;background-position:0% 0;pointer-events:none;transform-origin:55% 85%}'
    /* Living animation loops synced to each mood */
    + '.cb-dt-side[data-mood="peek"] .cb-dt-tom-btn{transform:translateX(0px)}'
    + '.cb-dt-side[data-mood="peek"] .cb-dt-sprite{background-position:0% 0;animation:cbDtSneakIdle 2.2s ease-in-out infinite}'
    + '.cb-dt-side[data-mood="add"] .cb-dt-tom-btn{transform:translateX(-14px) translateY(-4px) scale(1.05)}'
    + '.cb-dt-side[data-mood="add"] .cb-dt-sprite{background-position:0% 0;animation:cbDtEagerBob .46s cubic-bezier(.34,1.5,.64,1) infinite alternate}'
    + '.cb-dt-side[data-mood="purchase"] .cb-dt-tom-btn{transform:translateX(-16px) translateY(-8px) scale(1.07);animation:cbDtHop .52s cubic-bezier(.34,1.5,.64,1)}'
    + '.cb-dt-side[data-mood="purchase"] .cb-dt-sprite{background-position:100% 0;animation:cbDtCheerDance .65s ease-in-out infinite alternate}'
    /* Delete / Empty / Cancel -> startled Pose 2 sliding behind drawer edge + nervous shiver */
    + '.cb-dt-side[data-mood="delete"] .cb-dt-tom-btn{transform:translateX(44px) scale(.96);animation:cbDtShake .4s ease}'
    + '.cb-dt-side[data-mood="delete"] .cb-dt-sprite{background-position:50% 0;animation:cbDtShiver .24s ease-in-out infinite alternate}'
    + '.cb-dt-side[data-mood="empty"] .cb-dt-tom-btn,.cb-dt-side[data-mood="cancel"] .cb-dt-tom-btn{transform:translateX(64px) scale(.93)}'
    + '.cb-dt-side[data-mood="cancel"] .cb-dt-tom-btn{animation:cbDtShake .46s ease}'
    + '.cb-dt-side[data-mood="empty"] .cb-dt-sprite,.cb-dt-side[data-mood="cancel"] .cb-dt-sprite{background-position:50% 0;animation:cbDtShiver .35s ease-in-out infinite alternate}'
    + '@keyframes cbDtSneakIdle{0%,100%{transform:translateY(0) rotate(0deg)}50%{transform:translateY(-4px) rotate(-2deg)}}'
    + '@keyframes cbDtEagerBob{from{transform:translateY(0) rotate(-2deg) scale(1)}to{transform:translateY(-7px) rotate(-5deg) scale(1.04)}}'
    + '@keyframes cbDtCheerDance{from{transform:translateY(0) rotate(-3deg)}to{transform:translateY(-8px) rotate(3deg)}}'
    + '@keyframes cbDtShiver{from{transform:translateX(-1px) rotate(-1deg)}to{transform:translateX(2px) rotate(1.5deg)}}'
    + '@keyframes cbDtShake{0%,100%{margin-top:0}22%{margin-top:-6px}52%{margin-top:4px}78%{margin-top:-3px}}'
    + '@keyframes cbDtHop{0%{transform:translateX(-10px) translateY(4px) scale(.98)}55%{transform:translateX(-18px) translateY(-14px) scale(1.1)}100%{transform:translateX(-16px) translateY(-8px) scale(1.07)}}'
    /* Compact floating speech pill beside Tom */
    + '.cb-dt-say{position:relative;max-width:184px;margin-right:10px;margin-bottom:4px;padding:7px 11px;border-radius:14px;background:rgba(255,255,255,.97);color:#0f172a;font-size:11.5px;font-weight:800;line-height:1.3;box-shadow:0 10px 26px rgba(15,23,42,.22);border:1px solid rgba(15,23,42,.08);text-align:right;transition:opacity .22s ease,transform .25s ease;pointer-events:none}'
    + '.cb-dt-say.is-warn{background:#fef2f2;color:#b91c1c;border-color:#fecaca}'
    + '.cb-dt-say.is-good{background:#ecfdf5;color:#047857;border-color:#a7f3d0}'
    + 'body.theme-dark .cb-dt-say{background:rgba(15,23,42,.95);color:#f8fafc;border-color:rgba(255,255,255,.16)}'
    + 'body.theme-dark .cb-dt-say.is-warn{background:#450a0a;color:#fecaca;border-color:rgba(248,113,113,.35)}'
    + 'body.theme-dark .cb-dt-say.is-good{background:#064e3b;color:#a7f3d0;border-color:rgba(52,211,153,.35)}'
    + '.cb-dt-say.is-idle{opacity:0;transform:translateY(6px) scale(.94)}'
    /* Mobile (<640px — exact match to index.html drawer max-width:100% breakpoint):
       Tom peeks cleanly from RIGHT edge IN FRONT (z-index:60) with translateX BEFORE scaleX(-1)! */
    + '@media (max-width:639px){'
      + '.cb-dt-side{right:0;top:56px;bottom:auto;z-index:60;align-items:flex-end}'
      + '#cartDrawer:not(.hidden) .cb-dt-side{animation:cbDtMobSync .34s .06s cubic-bezier(.34,1.38,.64,1) both}'
      + '@keyframes cbDtMobSync{from{opacity:0;transform:translateX(46px)}to{opacity:1;transform:translateX(0)}}'
      + '.cb-dt-tom-btn{width:74px;height:80px;margin-right:-8px;filter:drop-shadow(-3px 5px 10px rgba(15,23,42,.24))}'
      + '.cb-dt-side[data-mood="peek"] .cb-dt-tom-btn{transform:translateX(2px) scaleX(-1)}'
      + '.cb-dt-side[data-mood="add"] .cb-dt-tom-btn{transform:translateX(-8px) translateY(-3px) scaleX(-1) scale(1.05)}'
      + '.cb-dt-side[data-mood="purchase"] .cb-dt-tom-btn{transform:translateX(-10px) translateY(-6px) scaleX(-1) scale(1.07);animation:none}'
      + '.cb-dt-side[data-mood="delete"] .cb-dt-tom-btn{transform:translateX(30px) scaleX(-1) scale(.95)}'
      + '.cb-dt-side[data-mood="empty"] .cb-dt-tom-btn,.cb-dt-side[data-mood="cancel"] .cb-dt-tom-btn{transform:translateX(42px) scaleX(-1) scale(.92)}'
      + '.cb-dt-say{margin-right:8px;max-width:156px;font-size:10.5px;padding:5px 9px}'
    + '}'
    /* Floating Tom side-peek when order is cancelled or Pickup Pass pops open while Cart Drawer is closed */
    + '.cb-dt-float{position:fixed;right:0;bottom:88px;z-index:125;display:flex;flex-direction:column;align-items:flex-end;pointer-events:none;animation:cbDtSlideIn .35s cubic-bezier(.34,1.38,.64,1) both}'
    + '.cb-dt-float.is-out{animation:cbDtSlideOut .24s ease forwards}'
    + '.cb-dt-float .cb-dt-tom-btn{width:100px;height:108px;margin-right:-12px;transform:translateX(14px) scaleX(-1)}'
    + '.cb-dt-float[data-pose="cheer"] .cb-dt-tom-btn{transform:translateX(-2px) scaleX(-1)}'
    + '.cb-dt-float[data-pose="cheer"] .cb-dt-sprite{background-position:100% 0;animation:cbDtCheerDance .65s ease-in-out infinite alternate}'
    + '.cb-dt-float[data-pose="hide"] .cb-dt-sprite{background-position:50% 0;animation:cbDtShiver .28s ease-in-out infinite alternate}'
    + '@keyframes cbDtSlideIn{from{opacity:0;transform:translateX(60px)}to{opacity:1;transform:none}}'
    + '@keyframes cbDtSlideOut{to{opacity:0;transform:translateX(60px)}}'
    + '@media (prefers-reduced-motion:reduce){.cb-dt-tom-btn,.cb-dt-sprite,.cb-dt-say,#cartDrawer:not(.hidden) .cb-dt-side,.cb-dt-float{transition:none!important;animation:none!important}}'
    + 'html.cb-off .cb-dt-tom-btn,html.cb-off .cb-dt-sprite,html.cb-off .cb-dt-say,html.cb-off #cartDrawer:not(.hidden) .cb-dt-side,html.cb-off .cb-dt-float{transition:none!important;animation:none!important}';

  var LINES = {
    peek: [
      { cls: '', msg: 'Sneaking a peek at your order! 👀' },
      { cls: '', msg: 'Tiptoeing closer… looks delicious! 😋' }
    ],
    add: [
      { cls: 'is-good', msg: 'Yum pick! Saving a bite for me? 🧀' },
      { cls: 'is-good', msg: 'Coming out! Keep ’em coming! 🔥' }
    ],
    delete: [
      { cls: 'is-warn', msg: 'Hey! Why’d you remove that?! 😱' },
      { cls: 'is-warn', msg: 'Wait—hiding! Put the snack back! 😿' }
    ],
    empty: [
      { cls: 'is-warn', msg: 'All gone?! Hiding behind the cart… 🫣' }
    ],
    purchase: [
      { cls: 'is-good', msg: 'Order locked in! Enjoy your meal! 🎉' }
    ],
    cancel: [
      { cls: 'is-warn', msg: 'Order cancelled — ducking & hiding! 🙈' }
    ]
  };

  function injectCss() {
    var existing = document.getElementById('cbCartMascotCss');
    if (existing) {
      if (existing.textContent !== CSS) existing.textContent = CSS;
      return;
    }
    if (!document.head) return;
    var st = document.createElement('style');
    st.id = 'cbCartMascotCss';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function pickLine(mood) {
    var pool = LINES[mood] || LINES.peek;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  var sideEl = null, sayEl = null, tomBtn = null;
  var currentMood = 'peek';
  var revertTimer = 0, sayHideTimer = 0, lastCartCount = -1, lastSnapshot = [], floatPopupTimer = 0, suppressEmptyUntil = 0;

  function isAdminEnabled() {
    try {
      if (window.CBMaster && typeof CBMaster.isCartMascotOn === 'function') {
        return !!CBMaster.isCartMascotOn();
      }
      var raw = localStorage.getItem('campusbite_master_v1');
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed.cartMascot === 'boolean') return parsed.cartMascot;
      }
    } catch (e) {}
    return true;
  }

  function syncEnabled() {
    var enabled = isAdminEnabled();
    if (sideEl) sideEl.classList.toggle('cb-dt-admin-off', !enabled);
    if (!enabled) {
      var pop = document.getElementById('cbDoorCancelFloat');
      if (pop) pop.remove();
    }
    return enabled;
  }

  function ensureCartSideMascot() {
    injectCss();
    var oldTop = document.getElementById('cbCartTomWrap');
    if (oldTop) oldTop.remove();

    var drawer = document.getElementById('cartDrawer');
    if (!drawer) return false;

    sideEl = document.getElementById('cbCartTomSide');
    if (!sideEl) {
      sideEl = document.createElement('div');
      sideEl.id = 'cbCartTomSide';
      sideEl.className = 'cb-dt-side';
      sideEl.setAttribute('data-mood', 'peek');
      sideEl.setAttribute('aria-live', 'polite');
      sideEl.innerHTML =
        '<div id="cbCartTomSay" class="cb-dt-say">Sneaking a peek at your order! 👀</div>'
        + '<button type="button" id="cbCartTomStage" class="cb-dt-tom-btn" title="Tap Tom!" aria-label="Tom sneaking beside your cart">'
          + '<div class="cb-dt-sprite" aria-hidden="true"></div>'
        + '</button>';
      drawer.appendChild(sideEl);

      tomBtn = document.getElementById('cbCartTomStage');
      sayEl = document.getElementById('cbCartTomSay');
      if (tomBtn) {
        tomBtn.addEventListener('click', function () {
          if (!isAdminEnabled()) return;
          var count = getCartCount();
          var nextMood = count === 0 ? 'peek' : (currentMood === 'peek' ? 'add' : (currentMood === 'add' ? 'purchase' : 'peek'));
          setReaction(nextMood, nextMood === 'add' ? 'Hehe! Add another dish! 😋' : (nextMood === 'purchase' ? 'Ready to dash to the counter! 🎉' : null), 2000);
        });
      }
    } else {
      tomBtn = document.getElementById('cbCartTomStage');
      sayEl = document.getElementById('cbCartTomSay');
    }
    syncEnabled();
    return true;
  }

  function getCartList() {
    try {
      var list = (0, eval)('typeof cart!=="undefined"?cart:(window.cart||[])');
      if (Array.isArray(list)) return list;
    } catch (e) {}
    return [];
  }

  function snapshotCart() {
    return getCartList().map(function (x) {
      return {
        key: String((x && (x.cartKey || x.id)) || ''),
        name: String((x && x.name) || 'dish'),
        qty: Number((x && x.qty) || 0),
        isCombo: !!(x && x.isCombo),
        cake: !!(x && x.cakeCustom)
      };
    });
  }

  function getCartCount() {
    var list = getCartList();
    if (list.length) {
      return list.reduce(function (s, x) { return s + Number(x && x.qty || 0); }, 0);
    }
    var badge = document.getElementById('cartCount');
    return badge ? (Number(badge.textContent || 0) || 0) : 0;
  }

  function findRemovedItemName(prevSnap, nextSnap) {
    for (var i = 0; i < prevSnap.length; i++) {
      var p = prevSnap[i];
      var match = null;
      for (var j = 0; j < nextSnap.length; j++) {
        if (nextSnap[j].key === p.key) { match = nextSnap[j]; break; }
      }
      if (!match || match.qty < p.qty) return p.name;
    }
    return '';
  }

  function findAddedItem(prevSnap, nextSnap) {
    for (var i = 0; i < nextSnap.length; i++) {
      var n = nextSnap[i];
      var match = null;
      for (var j = 0; j < prevSnap.length; j++) {
        if (prevSnap[j].key === n.key) { match = prevSnap[j]; break; }
      }
      if (!match || n.qty > match.qty) return n;
    }
    return nextSnap[nextSnap.length - 1] || null;
  }

  function setReaction(mood, customMsg, holdMs) {
    ensureCartSideMascot();
    if (!syncEnabled()) return;
    currentMood = mood || 'peek';
    var info = pickLine(currentMood);
    if (sideEl) sideEl.setAttribute('data-mood', currentMood);
    if (sayEl) {
      sayEl.textContent = customMsg || info.msg;
      sayEl.className = 'cb-dt-say' + (info.cls ? ' ' + info.cls : '');
      clearTimeout(sayHideTimer);
      if (currentMood === 'peek') {
        sayHideTimer = setTimeout(function () { if (sayEl) sayEl.classList.add('is-idle'); }, 3400);
      }
    }

    clearTimeout(revertTimer);
    if (holdMs && holdMs > 0) {
      revertTimer = setTimeout(function () {
        var c = getCartCount();
        setReaction(c > 0 ? 'peek' : 'empty', c > 0 ? (c === 1 ? '1 dish ready — sneaking a peek! 👀' : c + ' dishes ready! Looking yummy 😋') : null);
      }, holdMs);
    }
  }

  function showFloatTom(pose, cls, msg, durationMs) {
    if (!isAdminEnabled()) return;
    injectCss();
    if (!document.body) return;
    var old = document.getElementById('cbDoorCancelFloat');
    if (old) old.remove();
    var pop = document.createElement('div');
    pop.id = 'cbDoorCancelFloat';
    pop.className = 'cb-dt-float';
    pop.setAttribute('data-pose', pose || 'hide');
    pop.setAttribute('role', 'status');
    pop.innerHTML =
      '<div class="cb-dt-say ' + (cls || 'is-warn') + '">' + (msg || 'Order cancelled — ducking &amp; hiding! 🙈') + '</div>'
      + '<div class="cb-dt-tom-btn"><div class="cb-dt-sprite" aria-hidden="true"></div></div>';
    document.body.appendChild(pop);
    clearTimeout(floatPopupTimer);
    floatPopupTimer = setTimeout(function () {
      if (!pop.isConnected) return;
      pop.classList.add('is-out');
      setTimeout(function () { if (pop.isConnected) pop.remove(); }, 250);
    }, durationMs || 3400);
  }

  function reactToCancel(label) {
    var drawer = document.getElementById('cartDrawer');
    var drawerOpen = drawer && !drawer.classList.contains('hidden');
    setReaction('cancel', label || 'Order cancelled — ducking & hiding! 🙈', 3200);
    if (!drawerOpen) showFloatTom('hide', 'is-warn', label || 'Order cancelled — hiding! 🙈', 3500);
  }

  function syncCartTransition(nextSnap) {
    var nextCount = nextSnap.reduce(function (s, x) { return s + x.qty; }, 0);
    if (!nextSnap.length && !nextCount) nextCount = getCartCount();
    if (Date.now() < suppressEmptyUntil && nextCount === 0) {
      lastCartCount = 0;
      lastSnapshot = nextSnap;
      return;
    }
    if (lastCartCount >= 0 && nextCount !== lastCartCount) {
      if (nextCount === 0) {
        var goneName = findRemovedItemName(lastSnapshot, nextSnap);
        setReaction('empty', goneName ? ('Removed ' + goneName + '… hiding now! 🚪😿') : null);
      } else if (nextCount < lastCartCount) {
        var dropped = findRemovedItemName(lastSnapshot, nextSnap);
        setReaction('delete', dropped ? ('Wait—don’t delete ' + dropped + '! 😱') : null, 2400);
      } else if (nextCount > lastCartCount) {
        var added = findAddedItem(lastSnapshot, nextSnap);
        var msg = added
          ? (added.isCombo ? ('🍱 ' + added.name + '! What a feast! 😋') : added.cake ? ('🎂 Custom ' + added.name + '! So sweet! ✨') : ('Ooh, ' + added.name + '! Saving a bite! 😋'))
          : null;
        setReaction('add', msg, 2200);
      }
    } else if (nextCount > 0 && currentMood === 'empty') {
      setReaction('peek');
    } else if (nextCount === 0 && currentMood === 'peek') {
      setReaction('empty');
    }
    lastCartCount = nextCount;
    lastSnapshot = nextSnap;
  }

  function wireHooks() {
    if (typeof window.openCart === 'function' && !window.openCart.__cbDoorHooked) {
      var origOpen = window.openCart;
      window.openCart = function () {
        var res = origOpen.apply(this, arguments);
        lastSnapshot = snapshotCart();
        var c = getCartCount();
        lastCartCount = c;
        if (Date.now() > suppressEmptyUntil) {
          var topDish = lastSnapshot[0] && lastSnapshot[0].name;
          setReaction(c > 0 ? 'peek' : 'empty', c > 0 && topDish ? ('Peeking at ' + topDish + (c > 1 ? ' +' + (c - 1) : '') + '! 👀') : null);
        }
        return res;
      };
      window.openCart.__cbDoorHooked = true;
    }

    if (typeof window.renderCart === 'function' && !window.renderCart.__cbDoorHooked) {
      var origRender = window.renderCart;
      window.renderCart = function () {
        var res = origRender.apply(this, arguments);
        ensureCartSideMascot();
        syncCartTransition(snapshotCart());
        return res;
      };
      window.renderCart.__cbDoorHooked = true;
    }

    if (typeof window.cancelOrderByOwner === 'function' && !window.cancelOrderByOwner.__cbDoorHooked) {
      var origCancel = window.cancelOrderByOwner;
      window.cancelOrderByOwner = async function () {
        var res = await origCancel.apply(this, arguments);
        reactToCancel('Order cancelled — hiding! 🙈');
        return res;
      };
      window.cancelOrderByOwner.__cbDoorHooked = true;
    }

    if (typeof window.refundOrder === 'function' && !window.refundOrder.__cbDoorHooked) {
      var origRefund = window.refundOrder;
      window.refundOrder = function () {
        var res = origRefund.apply(this, arguments);
        reactToCancel('Order refunded — hiding! 🚪');
        return res;
      };
      window.refundOrder.__cbDoorHooked = true;
    }
  }

  function boot() {
    ensureCartSideMascot();
    wireHooks();
    lastSnapshot = snapshotCart();
    lastCartCount = getCartCount();
    setReaction(lastCartCount > 0 ? 'peek' : 'empty');

    /* Flow sync: Purchase button, pickup radio switch, coupon apply */
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var btn = t.closest('#placeOrder');
      if (btn && !btn.disabled) {
        suppressEmptyUntil = Date.now() + 4500;
        setReaction('purchase', 'Woohoo! Order locked in — dashing! 🎉', 3400);
        return;
      }
      var couponBtn = t.closest('[data-cb="apply"], [data-cb="chip"]');
      if (couponBtn) {
        setTimeout(function () {
          if (document.querySelector('#cbDiscRow')) {
            setReaction('purchase', 'Coupon unlocked! Smart saver! 💸', 2100);
          }
        }, 60);
      }
    }, true);

    document.addEventListener('change', function (e) {
      var t = e.target;
      if (t && t.name === 'pickupType') {
        setReaction('add', t.value === 'parcel' ? 'Parcel packed tight to go! 📦' : 'Hot & fresh dine-in tray! 🍽️', 1900);
      }
    });

    /* Token modal celebration flow when checkout succeeds */
    var tm = document.getElementById('tokenModal');
    if (tm && window.MutationObserver) {
      var wasTh = tm.classList.contains('hidden');
      new MutationObserver(function () {
        var h = tm.classList.contains('hidden');
        if (wasTh && !h) {
          suppressEmptyUntil = Date.now() + 3800;
          setReaction('purchase', 'Order confirmed! Enjoy your meal! 🎉', 3000);
          showFloatTom('cheer', 'is-good', 'Pickup Pass ready! Enjoy your meal! 🥳', 3400);
        }
        wasTh = h;
      }).observe(tm, { attributes: true, attributeFilter: ['class'] });
    }

    var nList = document.getElementById('notificationList');
    if (nList && window.MutationObserver) {
      var lastAlertTxt = '';
      new MutationObserver(function () {
        var first = nList.firstElementChild ? nList.firstElementChild.textContent : '';
        if (first && first !== lastAlertTxt && /cancel/i.test(first)) {
          lastAlertTxt = first;
          reactToCancel('Order cancelled — hiding! 🙈');
        }
      }).observe(nList, { childList: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();

  window.CBCartMascot = {
    react: setReaction,
    reactCancel: reactToCancel,
    refresh: ensureCartSideMascot,
    syncEnabled: syncEnabled,
    isEnabled: isAdminEnabled
  };
})();
