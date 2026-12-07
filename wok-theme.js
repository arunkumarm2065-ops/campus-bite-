/* ==========================================================================
   CampusBite — The Wok Interactive Experience (wok-theme.js)
   Matches "THE WOK" restaurant experience when "The Wok" theme is active
   (body.theme-wok):
     0. Fiery "THE WOK" splash logo intro on sign-in / activation
     1. Crimson hero with oversized 9-o'clock spotlight rotating dinner table
     2. Interactive "SET YOUR OWN TABLE" (round table + live dish picker +
        icon category bar + "YOUR TABLE" crimson-header ticket)
     3. Dark "CLEAN FLAVOURS. FIERCE FIRE." showcase + wavy SVG jelly ribbon
     4. "DINING AT THE WOK" expanding vertical station strips
     5. Inline 3D "OPEN THE BOOK" (closed crimson cover -> open two-page spread)
     6. "WILDLY DELICIOUS." tilted mood cards + "TODAY'S SPECIAL" crimson card

   Completely dormant when Classic or Liquid Glass standalone is active.
   ========================================================================== */
(function () {
  'use strict';
  if (window.CBWokTheme) return;

  function $(id) { return document.getElementById(id); }
  function G(name) { try { return (0, eval)('typeof ' + name + '!=="undefined"?' + name + ':undefined'); } catch (e) { return undefined; } }
  function arr(name) { var v = G(name); return Array.isArray(v) ? v : []; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) {
    var s = String(u || '').trim();
    if (!s) return '';
    if (/^(https?:|data:image\/|blob:)/i.test(s)) return s;
    return '';
  }
  function rs(n) { return '₹' + (Math.round(Number(n || 0) * 100) / 100); }
  function priceOf(f) { try { return typeof effPrice === 'function' ? effPrice(f) : Number(f.price || 0); } catch (e) { return Number(f.price || 0); } }
  function onSale(f) { try { return typeof saleOn === 'function' && saleOn(f); } catch (e) { return false; } }
  function canteenOpen() { try { return typeof isCanteenOpenNow === 'function' ? isCanteenOpenNow() : true; } catch (e) { return true; } }
  function notExpired(f) { try { return !(typeof isFoodExpired === 'function' && isFoodExpired(f)); } catch (e) { return true; } }
  function reduceMotion() {
    return (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      document.documentElement.classList.contains('cb-off');
  }
  function isWokActive() {
    return document.body.classList.contains('theme-wok');
  }
  function isSignedIn() {
    var lv = $('loginView');
    return lv && lv.classList.contains('hidden');
  }

  var DEFAULT_PLATE_COLORS = [
    'linear-gradient(135deg, #fff7ed 0%, #fed7aa 100%)',
    'linear-gradient(135deg, #fef2f2 0%, #fecaca 100%)',
    'linear-gradient(135deg, #fefce8 0%, #fef08a 100%)',
    'linear-gradient(135deg, #ecfdf5 0%, #bbf7d0 100%)'
  ];
  var SPOTLIGHT_RINGS = ['#22c55e', '#ef4444', '#06b6d4', '#f59e0b', '#ec4899', '#8b5cf6'];

  var state = {
    mounted: false,
    introShownKey: '',
    heroIdx: 0,
    tableAngle: 0,
    heroIds: null,
    cartSig: null,
    fireSig: null,
    stripsSig: null,
    moodSig: null,
    specialSig: null,
    bookSig: null,
    setCat: 'All',
    stripCat: 'Meals',
    bookOpen: false,
    bookCat: 'All',
    specialIdx: 0,
    autoTimer: 0,
    specialTimer: 0,
    ribbonRaf: 0,
    ribbonPhase: 0,
    ribbonBoost: 0,
    dragging: false,
    dragMoved: false,
    dragStartAngle: 0,
    dragBaseAngle: 0,
    lastCartCount: 0
  };

  function getLiveDishes(limit) {
    var list = arr('menu').filter(function (f) { return f && f.active !== false && f.name && notExpired(f); });
    var inStock = list.filter(function (f) { return Number(f.qty || 0) > 0; });
    var pool = inStock.length ? inStock : list;
    return pool.slice(0, limit || 8);
  }

  function getAllLiveMenu() {
    return arr('menu').filter(function (f) { return f && f.active !== false && f.name && notExpired(f); });
  }

  function getLiveCart() {
    return arr('cart').filter(function (c) { return c && c.name && Number(c.qty || 0) > 0; });
  }

  function splitHeadline(name) {
    var words = String(name || 'Chef Special').trim().split(/\s+/);
    if (words.length <= 1) return { top: words[0] || 'FRESH', bottom: 'SPECIAL' };
    var cut = Math.ceil(words.length / 2);
    return {
      top: words.slice(0, cut).join(' '),
      bottom: words.slice(cut).join(' ')
    };
  }

  function plateInnerHtml(food, idx, sizePx) {
    var img = safeUrl(food.image);
    if (img) {
      return '<img src="' + esc(img) + '" alt="' + esc(food.name) + '" loading="lazy" class="wok-plate-img">';
    }
    var bg = DEFAULT_PLATE_COLORS[idx % DEFAULT_PLATE_COLORS.length];
    return '<div class="wok-plate-emoji" style="background:' + bg + ';font-size:' + Math.round((sizePx || 86) * 0.48) + 'px">' + esc(food.emoji || '🍽️') + '</div>';
  }

  /* ========================================================================
     0. Fiery "THE WOK" Splash Intro (After Sign-In / Theme Activation)
     ======================================================================== */
  function playWokIntroSplash(force) {
    if (!isWokActive() || !isSignedIn() || reduceMotion()) return;
    var key = 'shown:' + (typeof currentUser !== 'undefined' && currentUser ? (currentUser.uid || currentUser.username || 'u') : 'u');
    if (!force && state.introShownKey === key) return;
    state.introShownKey = key;

    var existing = $('wokIntroSplash');
    if (existing) existing.remove();

    var splash = document.createElement('div');
    splash.id = 'wokIntroSplash';
    splash.className = 'wok-intro-splash';
    splash.setAttribute('aria-hidden', 'true');
    splash.innerHTML =
      '<div class="wok-intro-glow"></div>' +
      '<div class="wok-intro-center">' +
        '<div class="wok-intro-logo-wrap">' +
          '<svg class="cb-c-logo-svg" viewBox="0 0 132 132" xmlns="http://www.w3.org/2000/svg" style="width:94px;height:94px;filter:drop-shadow(0 0 24px rgba(249,115,22,.8));margin-bottom:4px">' +
            '<defs>' +
              '<linearGradient id="cbCWGrad" x1="20%" y1="15%" x2="82%" y2="88%"><stop offset="0%" stop-color="#fde047"/><stop offset="52%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#ff6b00"/></linearGradient>' +
              '<linearGradient id="cbCWLeaf" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#4ade80"/><stop offset="100%" stop-color="#15803d"/></linearGradient>' +
            '</defs>' +
            '<g transform="translate(2 2)">' +
              '<g class="cb-logo-leaves"><path d="M70,29.5 C59.5,29 55,21.5 57.5,16 C64.5,16.5 69.5,21.5 70,29.5 Z" fill="url(#cbCWLeaf)"/><path d="M73.5,29.5 C74,17.5 82,10.5 91.5,9.5 C92.5,20.5 84.5,29 73.5,29.5 Z" fill="url(#cbCWLeaf)"/></g>' +
              '<path fill="url(#cbCWGrad)" d="M104.52,47.37 A40,40 0 0,0 33.91,63.5 L38.5,63.5 Q41.5,63.5 41.5,66.5 L41.5,77.5 Q41.5,80.5 38.5,80.5 L33.91,80.5 A40,40 0 0,0 104.52,96.63 A8.75,8.75 0 0,0 90.73,85.85 A22.5,22.5 0 1,1 90.73,58.15 A8.75,8.75 0 0,0 104.52,47.37 Z"/>' +
              '<g fill="url(#cbCWGrad)"><rect x="21.5" y="50" width="12.5" height="12.5" rx="2.8"/><rect x="13" y="65" width="10" height="10" rx="2.2"/><rect x="27.5" y="66.5" width="11" height="11" rx="2.5"/><rect x="19.5" y="80" width="11" height="11" rx="2.5"/></g>' +
              '<g fill="url(#cbCWGrad)"><rect x="62.7" y="70" width="3.6" height="18" rx="1.8"/><path d="M59.2,64.5 H69.8 V67.2 C69.8,70.2 67.5,72 64.5,72 C61.5,72 59.2,70.2 59.2,67.2 Z"/><rect x="59.2" y="56.5" width="2.4" height="10" rx="1.2"/><rect x="63.3" y="56.5" width="2.4" height="10" rx="1.2"/><rect x="67.4" y="56.5" width="2.4" height="10" rx="1.2"/></g>' +
              '<g fill="url(#cbCWGrad)"><rect x="78.7" y="70" width="3.6" height="18" rx="1.8"/><ellipse cx="80.5" cy="63.2" rx="6.2" ry="8.4"/></g>' +
            '</g>' +
          '</svg>' +
          '<div class="wok-intro-wordmark"><span>CAMPUS</span><strong>BITE</strong></div>' +
        '</div>' +
        '<p class="wok-intro-sub">KEEP CAMPUSBITE · CANTEEN PORTAL</p>' +
      '</div>';

    document.body.appendChild(splash);
    var closeSplash = function () {
      if (!splash.isConnected || splash.dataset.out) return;
      splash.dataset.out = '1';
      splash.classList.add('is-leaving');
      setTimeout(function () { if (splash.isConnected) splash.remove(); }, 460);
    };
    splash.addEventListener('click', closeSplash);
    setTimeout(closeSplash, 1650);
  }

  /* ========================================================================
     1. Build & Mount All Interactive Wok Sections Inside #studentView
     ======================================================================== */
  function ensureDom() {
    var sv = $('studentView');
    if (!sv || $('wokHeroStage')) return;

    var origHero = sv.querySelector('section');
    var serviceCard = sv.children[1];

    // 1A. Hero Rotating Table Stage (9-o'clock spotlight + oversized right wheel)
    var hero = document.createElement('section');
    hero.id = 'wokHeroStage';
    hero.className = 'wok-only wok-hero';
    hero.innerHTML =
      '<div class="wok-hero-grid">' +
        '<div class="wok-hero-copy">' +
          '<div class="wok-eyebrow-row">' +
            '<span class="wok-eyebrow">CAMPUS BITE · LIVE KITCHEN</span>' +
            '<span id="wokOpenPill" class="wok-open-pill"><span class="wok-open-dot"></span><span id="wokOpenText">OPEN NOW</span></span>' +
          '</div>' +
          '<div class="wok-counter-row">' +
            '<span id="wokHeroNum" class="wok-hero-num">01 / 08</span>' +
            '<span class="wok-counter-line"></span>' +
            '<span id="wokHeroCat" class="wok-hero-cat">CHEF PICK</span>' +
          '</div>' +
          '<h2 id="wokHeroTitle" class="wok-hero-title"><span>SOUTH INDIAN</span><span class="wok-gold">MEALS</span></h2>' +
          '<p id="wokHeroDesc" class="wok-hero-desc">Freshly cooked on campus. Ready in 5 min at the express lane.</p>' +
          '<div class="wok-hero-actions">' +
            '<span id="wokHeroPrice" class="wok-hero-price">₹80</span>' +
            '<button type="button" id="wokHeroAddBtn" class="wok-btn-gold">Add to Table <span>+</span></button>' +
            '<button type="button" id="wokHeroSpiceBtn" class="wok-btn-white">Toss Spices ✨</button>' +
          '</div>' +
          '<div class="wok-nav-row">' +
            '<button type="button" id="wokPrevDish" class="wok-arrow-btn" aria-label="Previous dish">←</button>' +
            '<div id="wokHeroDots" class="wok-dots" aria-hidden="true"></div>' +
            '<button type="button" id="wokNextDish" class="wok-arrow-btn" aria-label="Next dish">→</button>' +
            '<button type="button" id="wokOpenBookBtn" class="wok-book-pill">📖 Open The Book</button>' +
          '</div>' +
          '<p class="wok-drag-hint">SPIN THE TABLE · TAP ANY PLATE TO SPOTLIGHT</p>' +
        '</div>' +
        '<div class="wok-table-wrap">' +
          '<div class="wok-table-glow"></div>' +
          '<div id="wokHeroTable" class="wok-linen-table" role="region" aria-label="Interactive rotating dish table">' +
            '<svg class="wok-ring-svg" viewBox="0 0 400 400" aria-hidden="true">' +
              '<defs><path id="wokCircleTxt" d="M200,200 m-112,0 a112,112 0 1,1 224,0 a112,112 0 1,1 -224,0"/></defs>' +
              '<text class="wok-ring-svg-txt"><textPath href="#wokCircleTxt" startOffset="0%">FRESH · FIERCE FIRE · CAMPUSBITE · EXPRESS PICKUP · LIVE WOK ·</textPath></text>' +
            '</svg>' +
            '<div id="wokSpotlightAura" class="wok-spotlight-aura" aria-hidden="true"></div>' +
            '<span class="wok-hero-float-spice s1" aria-hidden="true">🌶️</span>' +
            '<span class="wok-hero-float-spice s2" aria-hidden="true">🌿</span>' +
            '<span class="wok-hero-float-spice s3" aria-hidden="true">🧄</span>' +
            '<div id="wokHeroWheel" class="wok-hero-wheel"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="wok-ticker" aria-hidden="true">' +
        '<div id="wokTickerTrack" class="wok-ticker-track"></div>' +
      '</div>';

    if (origHero && origHero.parentNode === sv) {
      origHero.classList.add('cb-classic-hero');
      sv.insertBefore(hero, origHero.nextSibling);
    } else {
      sv.insertBefore(hero, sv.firstChild);
    }

    // 1B. Set Your Own Table (3-col: Round Table + Live Dish Picker + Ticket)
    var tableSec = document.createElement('section');
    tableSec.id = 'wokTableSection';
    tableSec.className = 'wok-only wok-set-table';
    tableSec.innerHTML =
      '<div class="wok-set-header">' +
        '<div>' +
          '<span class="wok-kicker">BUILD YOUR FEAST</span>' +
          '<h3 class="wok-sec-title">SET YOUR OWN <span>TABLE</span></h3>' +
        '</div>' +
        '<p class="wok-sec-sub">Pick dishes from the list and watch them land on your table live.</p>' +
      '</div>' +
      '<div class="wok-set-grid-3">' +
        '<div class="wok-board-col">' +
          '<div id="wokBoardSurface" class="wok-board-surface">' +
            '<div class="wok-board-cloth"></div>' +
            '<div id="wokBoardPlates" class="wok-board-plates"></div>' +
          '</div>' +
        '</div>' +
        '<div class="wok-picker-col">' +
          '<div id="wokSetList" class="wok-set-list"></div>' +
        '</div>' +
        '<div class="wok-ticket-col">' +
          '<div class="wok-ticket">' +
            '<div class="wok-ticket-head">' +
              '<div>' +
                '<span id="wokTicketCount" class="wok-ticket-kicker">— 0 ITEMS</span>' +
                '<h4 class="wok-ticket-title">YOUR TABLE</h4>' +
              '</div>' +
              '<button type="button" id="wokClearTableBtn" class="wok-ticket-clear">CLEAR</button>' +
            '</div>' +
            '<div id="wokTicketBody" class="wok-ticket-body"></div>' +
            '<div class="wok-ticket-foot">' +
              '<div class="wok-ticket-total-row">' +
                '<span>TOTAL</span>' +
                '<b id="wokTicketTotal">₹0</b>' +
              '</div>' +
              '<button type="button" id="wokCheckoutBtn" class="wok-ticket-cta">' +
                '<span>ORDER AT CHECKOUT</span>' +
                '<span class="wok-cta-arrow">→</span>' +
              '</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="wokSetCatBar" class="wok-set-catbar"></div>';

    // 1C. Dark Fierce Fire Showcase + Wavy Jelly Ribbon + Dining Strips + Inline 3D Book + Mood/Special
    var fireSec = document.createElement('section');
    fireSec.id = 'wokFireSection';
    fireSec.className = 'wok-only wok-fire-sec';
    fireSec.innerHTML =
      '<div class="wok-fire-glow" aria-hidden="true"></div>' +
      '<div class="wok-fire-head">' +
        '<span class="wok-fire-kicker">🔥 WOK HEI SPECIALTIES</span>' +
        '<h3 class="wok-fire-title">CLEAN FLAVOURS.<br><span>FIERCE FIRE.</span><br>HONEST INGREDIENTS.</h3>' +
      '</div>' +
      '<div id="wokFireCards" class="wok-fire-cards"></div>';

    var moodSec = document.createElement('section');
    moodSec.id = 'wokShowcaseSection';
    moodSec.className = 'wok-only wok-showcase';
    moodSec.innerHTML =
      '<div id="wokJellyRibbon" class="wok-jelly-wrap" aria-hidden="true">' +
        '<svg viewBox="0 0 1200 104" preserveAspectRatio="none" class="wok-jelly-svg">' +
          '<defs><path id="wokRibbonPath" d="M -40 52 Q 260 18 560 52 T 1240 52"></path></defs>' +
          '<path id="wokRibbonBg" d="M -40 52 Q 260 18 560 52 T 1240 52" fill="none" stroke="#980c28" stroke-width="56" stroke-linecap="round"></path>' +
          '<text class="wok-ribbon-text"><textPath id="wokRibbonTextPath" href="#wokRibbonPath" startOffset="0%"></textPath></text>' +
        '</svg>' +
      '</div>' +
      '<div class="wok-strips-head">' +
        '<span class="wok-kicker">FOOD &amp; DRINKS</span>' +
        '<h3 class="wok-sec-title">DINING AT <span>CAMPUS BITE</span></h3>' +
        '<p class="wok-sec-sub">Hover or tap a vertical station to expand dishes live.</p>' +
      '</div>' +
      '<div id="wokDiningStrips" class="wok-strips"></div>' +

      /* Inline "OPEN THE BOOK" Closed Cover -> 3D Unfolding Menu Spread */
      '<div id="wokBookSection" class="wok-book-inline-wrap">' +
        '<div class="wok-book-bg-chars" aria-hidden="true">菜單</div>' +
        '<div class="wok-strips-head">' +
          '<span class="wok-kicker">TAP COVER TO UNLOCK MENU</span>' +
          '<h3 class="wok-sec-title">OPEN <span>THE BOOK</span></h3>' +
        '</div>' +
        '<div id="wokBookClosedWrap" class="wok-book-closed-stage">' +
          '<button type="button" id="wokBookCoverBtn" class="wok-book-cover" aria-label="Open the menu book">' +
            '<svg class="cb-c-logo-svg wok-cover-flame" viewBox="0 0 132 132" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="width:54px;height:54px;margin:0 auto;filter:drop-shadow(0 4px 12px rgba(0,0,0,.35))">' +
              '<defs>' +
                '<linearGradient id="cbCBGrad" x1="20%" y1="15%" x2="82%" y2="88%"><stop offset="0%" stop-color="#fde047"/><stop offset="52%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#ff6b00"/></linearGradient>' +
                '<linearGradient id="cbCBLeaf" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#4ade80"/><stop offset="100%" stop-color="#15803d"/></linearGradient>' +
              '</defs>' +
              '<g transform="translate(2 2)">' +
                '<g class="cb-logo-leaves"><path d="M70,29.5 C59.5,29 55,21.5 57.5,16 C64.5,16.5 69.5,21.5 70,29.5 Z" fill="url(#cbCBLeaf)"/><path d="M73.5,29.5 C74,17.5 82,10.5 91.5,9.5 C92.5,20.5 84.5,29 73.5,29.5 Z" fill="url(#cbCBLeaf)"/></g>' +
                '<path class="cb-logo-arc" fill="url(#cbCBGrad)" d="M104.52,47.37 A40,40 0 0,0 33.91,63.5 L38.5,63.5 Q41.5,63.5 41.5,66.5 L41.5,77.5 Q41.5,80.5 38.5,80.5 L33.91,80.5 A40,40 0 0,0 104.52,96.63 A8.75,8.75 0 0,0 90.73,85.85 A22.5,22.5 0 1,1 90.73,58.15 A8.75,8.75 0 0,0 104.52,47.37 Z"/>' +
                '<g class="cb-logo-pixels" fill="url(#cbCBGrad)"><rect x="21.5" y="50" width="12.5" height="12.5" rx="2.8"/><rect x="13" y="65" width="10" height="10" rx="2.2"/><rect x="27.5" y="66.5" width="11" height="11" rx="2.5"/><rect x="19.5" y="80" width="11" height="11" rx="2.5"/></g>' +
                '<g class="cb-logo-fork" fill="url(#cbCBGrad)"><rect x="62.7" y="70" width="3.6" height="18" rx="1.8"/><path d="M59.2,64.5 H69.8 V67.2 C69.8,70.2 67.5,72 64.5,72 C61.5,72 59.2,70.2 59.2,67.2 Z"/><rect x="59.2" y="56.5" width="2.4" height="10" rx="1.2"/><rect x="63.3" y="56.5" width="2.4" height="10" rx="1.2"/><rect x="67.4" y="56.5" width="2.4" height="10" rx="1.2"/></g>' +
                '<g class="cb-logo-spoon" fill="url(#cbCBGrad)"><rect x="78.7" y="70" width="3.6" height="18" rx="1.8"/><ellipse cx="80.5" cy="63.2" rx="6.2" ry="8.4"/></g>' +
              '</g>' +
            '</svg>' +
            '<span class="wok-cover-brand">CAMPUS BITE</span>' +
            '<span class="wok-cover-main">The Menu</span>' +
            '<span class="wok-cover-sub">LIVE EDITION • TAP TO OPEN</span>' +
          '</button>' +
        '</div>' +
        '<div id="wokBookOpenWrap" class="wok-book-open-stage hidden">' +
          '<div id="wokBookSpread" class="wok-book-spread">' +
            '<div class="wok-book-page wok-book-left">' +
              '<div id="wokBookPhoto" class="wok-book-photo"></div>' +
              '<span id="wokBookChapterLabel" class="wok-book-chap">CHAPTER 01</span>' +
              '<h4 id="wokBookLeftTitle" class="wok-book-left-title">ALL DISHES</h4>' +
              '<p id="wokBookLeftDesc" class="wok-book-left-desc">Freshly cooked on campus. Tap + on any dish to add straight to your table.</p>' +
            '</div>' +
            '<div class="wok-book-spine" aria-hidden="true"></div>' +
            '<div class="wok-book-page wok-book-right">' +
              '<div class="wok-book-right-head"><span id="wokBookRightSub">TODAY\'S SELECTION</span><span id="wokBookPageNum">01</span></div>' +
              '<div id="wokBookList" class="wok-book-list"></div>' +
            '</div>' +
          '</div>' +
          '<div class="wok-book-controls">' +
            '<div id="wokBookChapters" class="wok-book-chips"></div>' +
            '<button type="button" id="wokBookFoldBtn" class="wok-book-fold">Close Book ×</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      /* Bottom "WILDLY DELICIOUS." Mood Fan + "TODAY'S SPECIAL" Card */
      '<div id="wokMoodSection" class="wok-mood-wrap">' +
        '<div class="wok-mood-head">' +
          '<span class="wok-kicker">CRAVINGS &amp; COOLERS</span>' +
          '<h3 class="wok-sec-title">WILDLY <span>DELICIOUS.</span></h3>' +
        '</div>' +
        '<div id="wokMoodCards" class="wok-mood-fan"></div>' +
        '<div id="wokTodaySpecial" class="wok-today-special"></div>' +
      '</div>';

    var insertAfter = serviceCard && serviceCard.nextSibling ? serviceCard.nextSibling : sv.children[1];
    sv.insertBefore(tableSec, insertAfter);
    sv.insertBefore(fireSec, tableSec.nextSibling);
    sv.insertBefore(moodSec, fireSec.nextSibling);

    wireEvents();
    state.mounted = true;
  }

  /* ========================================================================
     2. Rotating Hero Table (9-o'Clock Spotlight)
     ======================================================================== */
  function renderHeroTable(force) {
    var dishes = getLiveDishes(8);
    var wheel = $('wokHeroWheel');
    if (!wheel) return;

    var open = canteenOpen();
    var openPill = $('wokOpenPill');
    var openText = $('wokOpenText');
    if (openPill) openPill.classList.toggle('is-closed', !open);
    if (openText) openText.textContent = open ? 'OPEN NOW · EXPRESS PICKUP' : 'CANTEEN CLOSED';

    if (!dishes.length) {
      state.heroIds = '';
      wheel.innerHTML = '';
      var dots0 = $('wokHeroDots'); if (dots0) dots0.innerHTML = '';
      var num0 = $('wokHeroNum'); if (num0) num0.textContent = '00 / 00';
      var cat0 = $('wokHeroCat'); if (cat0) cat0.textContent = 'MENU';
      var title0 = $('wokHeroTitle'); if (title0) title0.innerHTML = '<span>Menu</span><span class="wok-gold">Coming Soon</span>';
      var desc0 = $('wokHeroDesc'); if (desc0) desc0.textContent = 'No food items added yet. Check back soon!';
      var price0 = $('wokHeroPrice'); if (price0) price0.textContent = '';
      var add0 = $('wokHeroAddBtn'); if (add0) { add0.disabled = true; add0.textContent = 'No Items Yet'; }
      return;
    }

    var sig = dishes.map(function (d) { return d.id + ':' + d.qty + ':' + priceOf(d); }).join('|');
    if (force || sig !== state.heroIds) {
      state.heroIds = sig;
      if (state.heroIdx >= dishes.length) state.heroIdx = 0;
      state.tableAngle = -state.heroIdx * (360 / dishes.length);

      var step = 360 / dishes.length;
      wheel.innerHTML = dishes.map(function (d, i) {
        var ang = i * step;
        var ringCol = SPOTLIGHT_RINGS[i % SPOTLIGHT_RINGS.length];
        return '<button type="button" class="wok-hero-plate" data-hero-idx="' + i + '" style="--plate-ang:' + ang + 'deg;--ring-col:' + ringCol + '" aria-label="' + esc(d.name) + '">' +
          '<span class="wok-hero-plate-inner">' + plateInnerHtml(d, i, 96) + '</span>' +
        '</button>';
      }).join('');

      var dots = $('wokHeroDots');
      if (dots) {
        dots.innerHTML = dishes.map(function (_, i) {
          return '<button type="button" class="wok-dot" data-dot-idx="' + i + '" aria-label="Dish ' + (i + 1) + '"></button>';
        }).join('');
      }

      var ticker = $('wokTickerTrack');
      if (ticker) {
        var phrases = dishes.slice(0, 6).map(function (d) {
          return esc(String(d.name).toUpperCase()) + ' · ' + rs(priceOf(d));
        });
        phrases.unshift('CAMPUS BITE LIVE KITCHEN', 'EXPRESS COUNTER PICKUP');
        var chunk = phrases.map(function (t) { return '<span>• ' + t + '</span>'; }).join('');
        ticker.innerHTML = chunk + chunk;
      }
    }

    updateHeroActive(dishes);
  }

  function updateHeroActive(dishes) {
    dishes = dishes || getLiveDishes(8);
    if (!dishes.length) return;
    var n = dishes.length;
    state.heroIdx = ((state.heroIdx % n) + n) % n;
    var d = dishes[state.heroIdx];
    var step = 360 / n;
    var wheel = $('wokHeroWheel');
    if (wheel) {
      wheel.style.setProperty('--table-rot', state.tableAngle + 'deg');
      Array.prototype.forEach.call(wheel.querySelectorAll('.wok-hero-plate'), function (p, i) {
        p.classList.toggle('is-active', i === state.heroIdx);
        var inner = p.querySelector('.wok-hero-plate-inner');
        if (inner) inner.style.transform = 'rotate(' + (-state.tableAngle - i * step) + 'deg)';
      });
    }
    var aura = $('wokSpotlightAura');
    if (aura) {
      var ringCol = SPOTLIGHT_RINGS[state.heroIdx % SPOTLIGHT_RINGS.length];
      aura.style.setProperty('--ring-col', ringCol);
    }
    var ringSvg = document.querySelector('#wokHeroTable .wok-ring-svg');
    if (ringSvg) ringSvg.style.transform = 'rotate(' + (state.tableAngle * 0.45) + 'deg)';

    var num = $('wokHeroNum');
    if (num) num.textContent = String(state.heroIdx + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0');
    var cat = $('wokHeroCat');
    if (cat) cat.textContent = String(d.cat || 'SPECIAL').toUpperCase() + (onSale(d) ? ' • 🔥 DEAL' : d.isCombo ? ' • 🍱 COMBO' : d.preOrderOnly ? ' • 🎉 PRE-ORDER' : '');

    var title = $('wokHeroTitle');
    if (title) {
      var parts = splitHeadline(d.name);
      title.innerHTML = '<span>' + esc(parts.top) + '</span><span class="wok-gold">' + esc(parts.bottom) + '</span>';
    }
    var desc = $('wokHeroDesc');
    if (desc) {
      var q = Number(d.qty || 0);
      desc.textContent = (d.shopName || (typeof canteenKey === 'function' ? canteenKey(d) : 'abcltd')) + ' · Ready in ' + (d.time || '5 min') + ' · ' + (q > 0 ? q + ' left in stock' : 'Sold out');
    }
    var price = $('wokHeroPrice');
    if (price) {
      var ep = priceOf(d);
      price.innerHTML = onSale(d)
        ? rs(ep) + ' <small class="wok-old-price">' + rs(d.price) + '</small>'
        : rs(ep);
    }
    var addBtn = $('wokHeroAddBtn');
    if (addBtn) {
      addBtn.disabled = Number(d.qty || 0) <= 0;
      addBtn.innerHTML = Number(d.qty || 0) <= 0 ? 'Sold Out' : 'Add to Table <span>+</span>';
    }
    var dots = $('wokHeroDots');
    if (dots) {
      Array.prototype.forEach.call(dots.querySelectorAll('.wok-dot'), function (dot, i) {
        dot.classList.toggle('is-active', i === state.heroIdx);
      });
    }
  }

  function spinHeroTo(nextIdx) {
    var dishes = getLiveDishes(8);
    if (!dishes.length) return;
    var n = dishes.length;
    var targetIdx = ((nextIdx % n) + n) % n;
    var step = 360 / n;
    var desired = -targetIdx * step;
    while (desired - state.tableAngle > 180) desired -= 360;
    while (desired - state.tableAngle < -180) desired += 360;
    state.heroIdx = targetIdx;
    state.tableAngle = desired;
    updateHeroActive(dishes);
  }

  function burstSpicesOnActiveDish() {
    var activePlate = document.querySelector('#wokHeroWheel .wok-hero-plate.is-active');
    if (!activePlate) return;
    activePlate.classList.remove('is-pop');
    void activePlate.offsetWidth;
    activePlate.classList.add('is-pop');

    if (reduceMotion()) return;
    var rect = activePlate.getBoundingClientRect();
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var spices = ['🌶️', '🧄', '🌿', '🍋', '⭐', '✨', '🥟', '🥢'];
    for (var i = 0; i < 10; i++) {
      var sp = document.createElement('span');
      sp.className = 'wok-spice-burst';
      sp.textContent = spices[i % spices.length];
      var ang = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.3;
      var dist = 62 + Math.random() * 52;
      sp.style.left = cx + 'px';
      sp.style.top = cy + 'px';
      sp.style.setProperty('--sx', Math.cos(ang) * dist + 'px');
      sp.style.setProperty('--sy', Math.sin(ang) * dist + 'px');
      sp.style.setProperty('--sr', Math.round((Math.random() - 0.5) * 260) + 'deg');
      document.body.appendChild(sp);
      setTimeout(function (el) { return function () { el.remove(); }; }(sp), 760);
    }
  }

  /* ========================================================================
     3. Set Your Own Table (3-Column Table + Dish Picker + Ticket + Cat Bar)
     ======================================================================== */
  function renderSetPickerAndCats() {
    var listEl = $('wokSetList');
    var barEl = $('wokSetCatBar');
    var all = getAllLiveMenu();
    var cats = [
      { id: 'All', label: 'All Dishes', icon: '🍽️' },
      { id: 'Meals', label: 'Meals', icon: '🍛' },
      { id: 'Snacks', label: 'Snacks', icon: '🥟' },
      { id: 'Beverages', label: 'Drinks', icon: '🥤' },
      { id: 'Combos', label: 'Combos', icon: '🍱' },
      { id: 'Pre-Order', label: 'Pre-Order', icon: '🎉' }
    ];

    if (barEl) {
      barEl.innerHTML = cats.map(function (c) {
        return '<button type="button" class="wok-set-catbtn ' + (state.setCat === c.id ? 'is-active' : '') + '" data-set-cat="' + esc(c.id) + '">' +
          '<span>' + c.icon + '</span><small>' + esc(c.label) + '</small>' +
        '</button>';
      }).join('');
    }

    if (listEl) {
      var items = all.filter(function (x) {
        if (state.setCat === 'All') return true;
        if (state.setCat === 'Combos') return x.isCombo || x.cat === 'Combos';
        if (state.setCat === 'Pre-Order') return !!x.preOrderOnly;
        return x.cat === state.setCat;
      }).slice(0, 12);

      var cartRows = getLiveCart();
      listEl.innerHTML = items.length ? items.map(function (d, idx) {
        var cMatch = cartRows.find(function (ci) { return String(ci.id) === String(d.id); });
        var q = cMatch ? Number(cMatch.qty || 0) : 0;
        var out = Number(d.qty || 0) <= 0;
        return '<div class="wok-set-item ' + (q > 0 ? 'is-on-table' : '') + '">' +
          '<div class="wok-set-thumb">' + plateInnerHtml(d, idx, 46) + '</div>' +
          '<div class="wok-set-meta"><b>' + esc(d.name) + '</b><span>' + rs(priceOf(d)) + (d.preOrderOnly ? ' · 🎉 Pre-Order' : '') + '</span></div>' +
          (out
            ? '<span class="wok-set-sold">Sold Out</span>'
            : (q > 0
              ? '<div class="wok-set-step"><button type="button" data-picker-act="dec" data-id="' + esc(d.id) + '">−</button><b>' + q + '</b><button type="button" data-picker-act="inc" data-id="' + esc(d.id) + '">+</button></div>'
              : '<button type="button" class="wok-set-add" data-picker-act="inc" data-id="' + esc(d.id) + '">+ Table</button>')) +
        '</div>';
      }).join('') : '<p class="text-xs text-slate-500 text-center py-8">No dishes in this category.</p>';
    }
  }

  function renderTableBuilder(forcePicker) {
    var platesEl = $('wokBoardPlates');
    var ticketBody = $('wokTicketBody');
    var ticketCount = $('wokTicketCount');
    var ticketTotal = $('wokTicketTotal');
    var checkoutBtn = $('wokCheckoutBtn');
    if (!platesEl || !ticketBody) return;

    var items = getLiveCart();
    var totalQty = items.reduce(function (s, i) { return s + Number(i.qty || 0); }, 0);
    var sub = items.reduce(function (s, i) { return s + priceOf(i) * Number(i.qty || 0); }, 0);
    var sig = items.map(function (i) { return (i.cartKey || i.id) + ':' + i.qty + ':' + priceOf(i); }).join('|');

    if (ticketCount) ticketCount.textContent = '— ' + totalQty + (totalQty === 1 ? ' ITEM' : ' ITEMS');
    if (ticketTotal) ticketTotal.textContent = rs(sub);
    if (checkoutBtn) checkoutBtn.disabled = items.length === 0;

    if (forcePicker || sig !== state.cartSig) {
      var grew = totalQty > state.lastCartCount;
      state.lastCartCount = totalQty;
      state.cartSig = sig;
      renderSetPickerAndCats();

      if (!items.length) {
        platesEl.innerHTML = '<div class="wok-board-empty"><span>🍽️</span><p>Your table is waiting.<br>Tap <b>+ Table</b> on any dish!</p></div>';
        ticketBody.innerHTML = '<p class="wok-ticket-empty">No dishes on your table yet.</p>';
        return;
      }

      var show = items.slice(0, 7);
      var count = show.length;
      platesEl.innerHTML = show.map(function (item, idx) {
        var ang = count === 1 ? -90 : (-90 + (360 / count) * idx);
        var rad = count === 1 ? 0 : (count <= 3 ? 28 : 34);
        var x = 50 + Math.cos((ang * Math.PI) / 180) * rad;
        var y = 50 + Math.sin((ang * Math.PI) / 180) * rad;
        return '<div class="wok-board-plate ' + (grew && idx === show.length - 1 ? 'wok-plate-drop' : '') + '" style="left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%" title="' + esc(item.name) + '">' +
          plateInnerHtml(item, idx, 72) +
          (Number(item.qty) > 1 ? '<span class="wok-plate-qty">×' + Number(item.qty) + '</span>' : '') +
        '</div>';
      }).join('');

      ticketBody.innerHTML = items.map(function (item) {
        var key = String(item.cartKey || item.id);
        var lineTotal = priceOf(item) * Number(item.qty || 0);
        return '<div class="wok-ticket-row">' +
          '<div class="wok-ticket-name"><b>' + Number(item.qty) + ' ×</b> <span>' + esc(item.name) + '</span></div>' +
          '<div class="wok-ticket-right">' +
            '<b>' + rs(lineTotal) + '</b>' +
            '<button type="button" class="wok-mini-btn" data-t-act="dec" data-id="' + esc(key) + '" aria-label="Remove one ' + esc(item.name) + '">−</button>' +
            '<button type="button" class="wok-mini-btn" data-t-act="inc" data-id="' + esc(key) + '" aria-label="Add one ' + esc(item.name) + '">+</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }
  }

  /* ========================================================================
     4. Dark Fire Cards + Jelly Ribbon + Expanding Strips + Inline 3D Book + Mood
     ======================================================================== */
  function renderFireSection() {
    var host = $('wokFireCards');
    if (!host) return;
    var top = getLiveDishes(4);
    var sig = top.map(function (d) { return [d.id, d.name, priceOf(d), d.qty, d.image].join(':'); }).join('|');
    if (sig === state.fireSig && host.children.length) return;
    state.fireSig = sig;
    host.innerHTML = top.map(function (d, i) {
      var img = safeUrl(d.image);
      return '<article class="wok-fire-card">' +
        '<div class="wok-fire-thumb">' +
          (img ? '<img src="' + esc(img) + '" alt="' + esc(d.name) + '" loading="lazy">' : '<span class="wok-fire-emoji">' + esc(d.emoji || '🍜') + '</span>') +
          '<span class="wok-fire-badge">0' + (i + 1) + '</span>' +
        '</div>' +
        '<div class="wok-fire-info">' +
          '<h4>' + esc(d.name) + '</h4>' +
          '<p>' + esc(d.shopName || (typeof canteenKey === 'function' ? canteenKey(d) : 'abcltd')) + ' · ' + esc(d.time || '5 min') + '</p>' +
          '<div class="wok-fire-foot">' +
            '<b>' + rs(priceOf(d)) + '</b>' +
            '<button type="button" class="wok-fire-add" data-fire-add="' + esc(d.id) + '" ' + (Number(d.qty || 0) <= 0 ? 'disabled' : '') + '>+ Table</button>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function renderDiningStrips() {
    var stripsEl = $('wokDiningStrips');
    var ribbonText = $('wokRibbonTextPath');
    if (!stripsEl) return;

    var all = getAllLiveMenu();
    var sig = state.stripCat + '::' + all.map(function (x) { return [x.id, x.cat, x.isCombo, x.preOrderOnly, x.name].join(':'); }).join('|');
    if (sig === state.stripsSig && stripsEl.children.length) return;
    state.stripsSig = sig;
    var defs = [
      { cat: 'Meals', title: 'Hearty Meals', sub: 'Wok rice, bowls & plates', fallback: '🍛', bg: 'linear-gradient(160deg,#6b0f1a,#b91c1c)' },
      { cat: 'Snacks', title: 'Crispy Snacks', sub: 'Samosas, bites & rolls', fallback: '🥟', bg: 'linear-gradient(160deg,#7c2d12,#d97706)' },
      { cat: 'Beverages', title: 'Coolers & Chai', sub: 'Cold coffee, chai & drinks', fallback: '☕', bg: 'linear-gradient(160deg,#1e293b,#0f766e)' },
      { cat: 'Combos', title: 'Value Combos', sub: 'Bundled meals & savings', fallback: '🍱', bg: 'linear-gradient(160deg,#78350f,#b45309)' },
      { cat: 'Pre-Order', title: 'Celebrations', sub: 'Special event & custom cakes', fallback: '🎉', bg: 'linear-gradient(160deg,#581c87,#9333ea)' }
    ];

    stripsEl.innerHTML = defs.map(function (st) {
      var items = st.cat === 'Combos' ? all.filter(function (x) { return x.isCombo || x.cat === 'Combos'; })
        : st.cat === 'Pre-Order' ? all.filter(function (x) { return !!x.preOrderOnly; })
        : all.filter(function (x) { return x.cat === st.cat; });
      var sample = items.find(function (x) { return safeUrl(x.image); }) || items[0] || {};
      var img = safeUrl(sample.image);
      var open = state.stripCat === st.cat;
      return '<div class="wok-strip ' + (open ? 'is-open' : '') + '" data-strip-cat="' + esc(st.cat) + '" style="background:' + st.bg + '">' +
        (img ? '<img src="' + esc(img) + '" alt="' + esc(st.title) + '" loading="lazy" class="wok-strip-bg">' : '<span class="wok-strip-emoji" aria-hidden="true">' + esc(sample.emoji || st.fallback) + '</span>') +
        '<div class="wok-strip-shade"></div>' +
        '<span class="wok-strip-vlabel">' + esc(st.cat.toUpperCase()) + '</span>' +
        '<div class="wok-strip-info">' +
          '<span class="wok-strip-tag">' + items.length + ' DISHES</span>' +
          '<h4>' + esc(st.title) + '</h4>' +
          '<p>' + esc(st.sub) + '</p>' +
          '<button type="button" class="wok-strip-go" data-strip-go="' + esc(st.cat) + '">Explore ' + esc(st.cat) + ' →</button>' +
        '</div>' +
      '</div>';
    }).join('');

    if (ribbonText) {
      var names = all.slice(0, 6).map(function (x) { return String(x.name || '').toUpperCase(); });
      if (!names.length) names = ['CAMPUSBITE', 'HOT SNACKS', 'FRESH MEALS', 'COLD COFFEE'];
      var str = '  ✦  ' + names.join('  ◆  ') + '  ✦  ' + names.join('  ◆  ') + '  ✦  ';
      ribbonText.textContent = str;
    }
  }

  function renderInlineMenuBook(flip) {
    var closedEl = $('wokBookClosedWrap');
    var openEl = $('wokBookOpenWrap');
    var spread = $('wokBookSpread');
    var listEl = $('wokBookList');
    var chipsEl = $('wokBookChapters');
    if (!closedEl || !openEl) return;

    closedEl.classList.toggle('hidden', state.bookOpen);
    openEl.classList.toggle('hidden', !state.bookOpen);
    if (!state.bookOpen || !spread || !listEl || !chipsEl) return;

    if (flip && !reduceMotion()) {
      spread.classList.remove('is-turning');
      void spread.offsetWidth;
      spread.classList.add('is-turning');
    }

    var chapters = ['All', 'Meals', 'Snacks', 'Beverages', 'Combos', 'Pre-Order', 'Clearance'];
    var all = getAllLiveMenu();
    var items = state.bookCat === 'All' ? all
      : state.bookCat === 'Clearance' ? all.filter(onSale)
      : state.bookCat === 'Combos' ? all.filter(function (x) { return x.isCombo || x.cat === 'Combos'; })
      : state.bookCat === 'Pre-Order' ? all.filter(function (x) { return !!x.preOrderOnly; })
      : all.filter(function (x) { return x.cat === state.bookCat; });

    var sample = items.find(function (x) { return safeUrl(x.image); }) || items[0] || {};
    var photoEl = $('wokBookPhoto');
    if (photoEl) {
      var img = safeUrl(sample.image);
      photoEl.innerHTML = img
        ? '<img src="' + esc(img) + '" alt="' + esc(state.bookCat) + '">'
        : '<div class="wok-book-emoji">' + esc(sample.emoji || '🔥') + '</div>';
    }
    var chapIdx = Math.max(0, chapters.indexOf(state.bookCat)) + 1;
    if ($('wokBookChapterLabel')) $('wokBookChapterLabel').textContent = 'CHAPTER 0' + chapIdx;
    if ($('wokBookLeftTitle')) $('wokBookLeftTitle').textContent = state.bookCat === 'All' ? 'CAMPUS BITE' : state.bookCat.toUpperCase();
    if ($('wokBookPageNum')) $('wokBookPageNum').textContent = '0' + chapIdx;

    listEl.innerHTML = items.length ? items.slice(0, 8).map(function (d) {
      var soldOut = Number(d.qty || 0) <= 0;
      return '<div class="wok-book-item">' +
        '<div class="wok-book-item-top">' +
          '<span class="wok-book-dot" aria-hidden="true"></span>' +
          '<b class="wok-book-name">' + esc(d.name) + '</b>' +
          '<span class="wok-book-leaders"></span>' +
          '<b class="wok-book-price">' + rs(priceOf(d)) + '</b>' +
          '<button type="button" class="wok-book-add" data-book-add="' + esc(d.id) + '" ' + (soldOut ? 'disabled' : '') + '>' + (soldOut ? '×' : '+') + '</button>' +
        '</div>' +
        '<p class="wok-book-meta">' + esc(d.shopName || (typeof canteenKey === 'function' ? canteenKey(d) : 'abcltd')) + ' · ' + esc(d.time || '5 min') + (soldOut ? ' · Out of stock' : '') + '</p>' +
      '</div>';
    }).join('') : '<p class="text-sm text-slate-500 py-6 text-center">No dishes in this chapter right now.</p>';

    chipsEl.innerHTML = chapters.map(function (c) {
      return '<button type="button" class="wok-book-chip ' + (state.bookCat === c ? 'is-active' : '') + '" data-book-cat="' + esc(c) + '">' + esc(c.toUpperCase()) + '</button>';
    }).join('');
  }

  function renderMoodAndSpecial() {
    var fan = $('wokMoodCards');
    var spEl = $('wokTodaySpecial');
    var all = getAllLiveMenu();
    if (!all.length) return;

    if (fan) {
      var picks = all.filter(function (x) { return x.cat === 'Beverages' || x.cat === 'Snacks' || onSale(x); });
      if (picks.length < 4) picks = all;
      picks = picks.slice(0, 4);
      var mSig = picks.map(function (d) { return [d.id, d.name, priceOf(d), d.image].join(':'); }).join('|');
      if (mSig !== state.moodSig || !fan.children.length) {
        state.moodSig = mSig;
        var tilts = ['-6deg', '-2deg', '2deg', '6deg'];
        fan.innerHTML = picks.map(function (d, i) {
          var img = safeUrl(d.image);
          return '<button type="button" class="wok-mood-card" data-mood-add="' + esc(d.id) + '" style="--m-rot:' + tilts[i % 4] + '">' +
            '<span class="wok-mood-num">0' + (i + 1) + '</span>' +
            (img ? '<img src="' + esc(img) + '" alt="' + esc(d.name) + '" loading="lazy">' : '<span class="wok-mood-emoji">' + esc(d.emoji || '🥤') + '</span>') +
            '<span class="wok-mood-cap"><b>' + esc(d.name) + '</b><small>' + rs(priceOf(d)) + ' · Tap to add +</small></span>' +
          '</button>';
        }).join('');
      }
    }

    if (spEl) {
      var specials = all.filter(function (x) { return onSale(x) || x.isCombo || x.preOrderOnly; });
      if (!specials.length) specials = all;
      state.specialIdx = ((state.specialIdx % specials.length) + specials.length) % specials.length;
      var cur = specials[state.specialIdx];
      var sSig = cur.id + ':' + state.specialIdx + ':' + priceOf(cur);
      if (sSig === state.specialSig && spEl.children.length) return;
      state.specialSig = sSig;
      var parts = splitHeadline(cur.name);
      spEl.innerHTML =
        '<div class="wok-special-left">' +
          '<span class="wok-special-tag">' + (cur.preOrderOnly ? 'CELEBRATION SPECIAL' : cur.isCombo ? 'CHEF COMBO' : "TODAY'S SPECIAL") + '</span>' +
          '<h4><span>' + esc(parts.top) + '</span><strong>' + esc(parts.bottom) + '</strong></h4>' +
          '<p>' + esc(cur.shopName || (typeof canteenKey === 'function' ? canteenKey(cur) : 'abcltd')) + ' · Ready in ' + esc(cur.time || '5 min') + '</p>' +
          '<div class="wok-special-actions">' +
            '<span class="wok-special-price">' + rs(priceOf(cur)) + '</span>' +
            '<button type="button" class="wok-btn-gold" data-special-add="' + esc(cur.id) + '">Add Special +</button>' +
            '<button type="button" class="wok-arrow-btn" data-special-nav="-1" aria-label="Previous special">←</button>' +
            '<button type="button" class="wok-arrow-btn" data-special-nav="1" aria-label="Next special">→</button>' +
          '</div>' +
        '</div>' +
        '<div class="wok-special-right">' +
          '<div class="wok-special-plate">' + plateInnerHtml(cur, state.specialIdx, 140) + '</div>' +
        '</div>';
    }
  }

  function openMenuBook(cat) {
    state.bookOpen = true;
    if (cat) state.bookCat = cat;
    renderInlineMenuBook(true);
    var sec = $('wokBookSection');
    if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
  }

  function closeMenuBook() {
    state.bookOpen = false;
    renderInlineMenuBook(false);
  }

  /* ========================================================================
     5. Event Wiring & Live Sync
     ======================================================================== */
  function wireEvents() {
    var prev = $('wokPrevDish');
    var next = $('wokNextDish');
    var addBtn = $('wokHeroAddBtn');
    var spiceBtn = $('wokHeroSpiceBtn');
    var bookBtn = $('wokOpenBookBtn');
    var table = $('wokHeroTable');
    var clearBtn = $('wokClearTableBtn');
    var checkoutBtn = $('wokCheckoutBtn');
    var ticketBody = $('wokTicketBody');
    var setList = $('wokSetList');
    var setCatBar = $('wokSetCatBar');
    var fireCards = $('wokFireCards');
    var strips = $('wokDiningStrips');
    var ribbon = $('wokJellyRibbon');
    var bookSec = $('wokBookSection');
    var moodSec = $('wokMoodSection');

    if (prev) prev.addEventListener('click', function () { spinHeroTo(state.heroIdx - 1); resetAutoSpin(); });
    if (next) next.addEventListener('click', function () { spinHeroTo(state.heroIdx + 1); resetAutoSpin(); });
    if (addBtn) addBtn.addEventListener('click', function () {
      var dishes = getLiveDishes(8);
      var d = dishes[state.heroIdx];
      if (d && typeof add === 'function') add(d.id);
      syncAll();
    });
    if (spiceBtn) spiceBtn.addEventListener('click', function () {
      burstSpicesOnActiveDish();
      resetAutoSpin();
    });
    if (bookBtn) bookBtn.addEventListener('click', function () { openMenuBook(); });

    if (table) {
      table.addEventListener('click', function (e) {
        if (state.dragMoved) { state.dragMoved = false; return; }
        var plate = e.target.closest && e.target.closest('[data-hero-idx]');
        if (plate) {
          var idx = Number(plate.getAttribute('data-hero-idx'));
          if (idx === state.heroIdx) burstSpicesOnActiveDish();
          else spinHeroTo(idx);
          resetAutoSpin();
        }
      });

      var activePointerId = null;
      var angleFromEvent = function (ev) {
        var r = table.getBoundingClientRect();
        return Math.atan2(ev.clientY - (r.top + r.height / 2), ev.clientX - (r.left + r.width / 2)) * (180 / Math.PI);
      };
      table.addEventListener('pointerdown', function (e) {
        if (e.button && e.button > 0) return;
        state.dragging = true;
        state.dragMoved = false;
        activePointerId = e.pointerId;
        state.dragStartAngle = angleFromEvent(e);
        state.dragBaseAngle = state.tableAngle;
        clearInterval(state.autoTimer);
      });
      table.addEventListener('pointermove', function (e) {
        if (!state.dragging || activePointerId !== e.pointerId) return;
        var cur = angleFromEvent(e);
        var diff = cur - state.dragStartAngle;
        while (diff > 180) diff -= 360;
        while (diff < -180) diff += 360;
        if (!state.dragMoved && Math.abs(diff) > 4) {
          state.dragMoved = true;
          table.classList.add('is-dragging');
          try { table.setPointerCapture(e.pointerId); } catch (err) {}
        }
        if (!state.dragMoved) return;
        state.tableAngle = state.dragBaseAngle + diff;
        var wheel = $('wokHeroWheel');
        if (wheel) wheel.style.setProperty('--table-rot', state.tableAngle + 'deg');
        var dishes = getLiveDishes(8);
        var step = 360 / Math.max(1, dishes.length);
        Array.prototype.forEach.call(document.querySelectorAll('#wokHeroWheel .wok-hero-plate-inner'), function (inner, i) {
          inner.style.transform = 'rotate(' + (-state.tableAngle - i * step) + 'deg)';
        });
      });
      var stopDrag = function (e) {
        if (!state.dragging || (e && activePointerId !== e.pointerId)) return;
        var didDrag = state.dragMoved;
        state.dragging = false;
        table.classList.remove('is-dragging');
        if (activePointerId !== null) {
          try { table.releasePointerCapture(activePointerId); } catch (err) {}
        }
        activePointerId = null;
        if (didDrag) {
          var dishes = getLiveDishes(8);
          if (dishes.length) {
            var step = 360 / dishes.length;
            spinHeroTo(Math.round(-state.tableAngle / step));
          }
        }
        resetAutoSpin();
      };
      table.addEventListener('pointerup', stopDrag);
      table.addEventListener('pointercancel', stopDrag);
    }

    var dots = $('wokHeroDots');
    if (dots) dots.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-dot-idx]');
      if (b) { spinHeroTo(Number(b.getAttribute('data-dot-idx'))); resetAutoSpin(); }
    });

    if (clearBtn) clearBtn.addEventListener('click', function () {
      var items = getLiveCart().slice();
      items.forEach(function (it) {
        if (typeof change === 'function') change(it.cartKey || it.id, -Number(it.qty || 1));
      });
      syncAll();
    });

    if (checkoutBtn) checkoutBtn.addEventListener('click', function () {
      if (typeof openCart === 'function') openCart();
    });

    if (ticketBody) ticketBody.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-t-act]');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      if (btn.getAttribute('data-t-act') === 'inc' && typeof add === 'function') add(id);
      else if (btn.getAttribute('data-t-act') === 'dec' && typeof change === 'function') change(id, -1);
      syncAll();
    });

    if (setList) setList.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-picker-act]');
      if (!btn) return;
      var id = btn.getAttribute('data-id');
      if (btn.getAttribute('data-picker-act') === 'inc' && typeof add === 'function') add(id);
      else if (btn.getAttribute('data-picker-act') === 'dec' && typeof change === 'function') change(id, -1);
      syncAll();
    });

    if (setCatBar) setCatBar.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-set-cat]');
      if (!btn) return;
      state.setCat = btn.getAttribute('data-set-cat') || 'All';
      renderSetPickerAndCats();
    });

    if (fireCards) fireCards.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-fire-add]');
      if (btn && !btn.disabled && typeof add === 'function') {
        add(btn.getAttribute('data-fire-add'));
        syncAll();
      }
    });

    if (strips) {
      strips.addEventListener('pointerover', function (e) {
        if (e.pointerType !== 'mouse') return;
        var st = e.target.closest && e.target.closest('[data-strip-cat]');
        if (!st) return;
        var cat = st.getAttribute('data-strip-cat');
        if (cat && state.stripCat !== cat) {
          state.stripCat = cat;
          Array.prototype.forEach.call(strips.querySelectorAll('.wok-strip'), function (el) {
            el.classList.toggle('is-open', el.getAttribute('data-strip-cat') === cat);
          });
        }
      });
      strips.addEventListener('click', function (e) {
        var go = e.target.closest && e.target.closest('[data-strip-go]');
        if (go) {
          var targetCat = go.getAttribute('data-strip-go');
          var tabBtn = document.querySelector('#menuCategoryTabs .cat-btn[data-cat="' + targetCat + '"]');
          if (tabBtn) tabBtn.click();
          var menuEl = $('menu');
          if (menuEl) menuEl.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' });
          return;
        }
        var st = e.target.closest && e.target.closest('[data-strip-cat]');
        if (st) {
          state.stripCat = st.getAttribute('data-strip-cat');
          Array.prototype.forEach.call(strips.querySelectorAll('.wok-strip'), function (el) {
            el.classList.toggle('is-open', el.getAttribute('data-strip-cat') === state.stripCat);
          });
        }
      });
    }

    if (ribbon) {
      ribbon.addEventListener('pointermove', function () { state.ribbonBoost = 14; });
    }

    if (bookSec) bookSec.addEventListener('click', function (e) {
      if (e.target.closest('#wokBookCoverBtn')) { openMenuBook(); return; }
      if (e.target.closest('#wokBookFoldBtn')) { closeMenuBook(); return; }
      var ch = e.target.closest && e.target.closest('[data-book-cat]');
      if (ch) { state.bookCat = ch.getAttribute('data-book-cat'); renderInlineMenuBook(true); return; }
      var addItem = e.target.closest && e.target.closest('[data-book-add]');
      if (addItem && typeof add === 'function') {
        add(addItem.getAttribute('data-book-add'));
        syncAll();
      }
    });

    if (moodSec) moodSec.addEventListener('click', function (e) {
      var mBtn = e.target.closest && e.target.closest('[data-mood-add]');
      if (mBtn && typeof add === 'function') { add(mBtn.getAttribute('data-mood-add')); syncAll(); return; }
      var sBtn = e.target.closest && e.target.closest('[data-special-add]');
      if (sBtn && typeof add === 'function') { add(sBtn.getAttribute('data-special-add')); syncAll(); return; }
      var nav = e.target.closest && e.target.closest('[data-special-nav]');
      if (nav) {
        state.specialIdx += Number(nav.getAttribute('data-special-nav') || 1);
        renderMoodAndSpecial();
      }
    });
  }

  function resetAutoSpin() {
    clearInterval(state.autoTimer);
    clearInterval(state.specialTimer);
    if (!isWokActive() || reduceMotion()) return;
    state.autoTimer = setInterval(function () {
      var sv = $('studentView');
      if (!isWokActive() || document.hidden || state.dragging || !sv || sv.classList.contains('hidden')) return;
      spinHeroTo(state.heroIdx + 1);
    }, 4800);
    state.specialTimer = setInterval(function () {
      var sv = $('studentView');
      if (!isWokActive() || document.hidden || !sv || sv.classList.contains('hidden')) return;
      state.specialIdx++;
      renderMoodAndSpecial();
    }, 5200);
  }

  function startRibbonAnim() {
    cancelAnimationFrame(state.ribbonRaf);
    if (!isWokActive() || reduceMotion()) return;
    var pathEl = $('wokRibbonPath');
    var bgEl = $('wokRibbonBg');
    var txtEl = $('wokRibbonTextPath');
    var svgWrap = pathEl ? pathEl.closest('svg') : null;
    if (!pathEl || !bgEl || !txtEl) return;
    var offset = 0, lastTick = 0;
    function step(now) {
      if (!isWokActive() || document.hidden || reduceMotion()) { state.ribbonRaf = 0; return; }
      if (!lastTick || now - lastTick >= 48) {
        lastTick = now;
        var inView = true;
        if (svgWrap) {
          var rect = svgWrap.getBoundingClientRect();
          inView = rect.height > 0 && rect.bottom >= -120 && rect.top <= (window.innerHeight || 900) + 120;
        }
        if (inView) {
          state.ribbonPhase += 0.1;
          state.ribbonBoost *= 0.85;
          var amp = 18 + state.ribbonBoost + Math.sin(state.ribbonPhase) * 8;
          var y1 = 52 - amp;
          var y2 = 52 + amp;
          var d = 'M -40 52 Q 260 ' + y1.toFixed(1) + ' 560 52 T 1240 ' + y2.toFixed(1);
          pathEl.setAttribute('d', d);
          bgEl.setAttribute('d', d);
          offset = (offset - 0.36) % 50;
          txtEl.setAttribute('startOffset', offset.toFixed(2) + '%');
        }
      }
      state.ribbonRaf = requestAnimationFrame(step);
    }
    state.ribbonRaf = requestAnimationFrame(step);
  }

  function syncAll() {
    if (!isWokActive()) {
      clearInterval(state.autoTimer);
      clearInterval(state.specialTimer);
      cancelAnimationFrame(state.ribbonRaf);
      return;
    }
    ensureDom();
    renderHeroTable(false);
    renderTableBuilder(true);
    renderFireSection();
    renderDiningStrips();
    renderInlineMenuBook(false);
    renderMoodAndSpecial();
  }

  function menuDataSig() {
    var m = arr('menu');
    return m.map(function (x) {
      return [x && x.id, x && x.qty, x && x.price, x && x.salePct, x && x.name, x && x.active !== false].join(':');
    }).join('|');
  }

  function onThemeChange() {
    var active = isWokActive();
    var dark = document.body ? document.body.classList.contains('theme-dark') : false;
    var key = (active ? '1' : '0') + ':' + (dark ? 'd' : 'l') + ':' + (isSignedIn() ? 'in' : 'out');
    if (state.lastThemeKey === key && (!active || $('wokHeroStage'))) return;
    state.lastThemeKey = key;
    if (!isSignedIn()) state.introShownKey = '';
    if (active) {
      state.lastMenuSig = menuDataSig();
      syncAll();
      resetAutoSpin();
      startRibbonAnim();
      playWokIntroSplash(false);
    } else {
      state.introShownKey = '';
      clearInterval(state.autoTimer);
      clearInterval(state.specialTimer);
      cancelAnimationFrame(state.ribbonRaf);
      var sp = $('wokIntroSplash');
      if (sp) sp.remove();
    }
  }

  function boot() {
    if (isWokActive()) onThemeChange();

    window.addEventListener('cb-theme-change', onThemeChange);
    if (window.MutationObserver) {
      new MutationObserver(onThemeChange).observe(document.body, { attributes: true, attributeFilter: ['class'] });
      var lvEl = $('loginView');
      if (lvEl) new MutationObserver(function () {
        if (!isSignedIn()) state.introShownKey = '';
        else if (isWokActive()) playWokIntroSplash(true);
      }).observe(lvEl, { attributes: true, attributeFilter: ['class'] });
      var menuEl = $('menu'), syncT = 0;
      if (menuEl) new MutationObserver(function () {
        if (!isWokActive()) return;
        var sig = menuDataSig();
        if (sig === state.lastMenuSig) return;
        state.lastMenuSig = sig;
        clearTimeout(syncT);
        syncT = setTimeout(syncAll, 60);
      }).observe(menuEl, { childList: true });
      var countEl = $('cartCount');
      if (countEl) new MutationObserver(function () { if (isWokActive()) renderTableBuilder(true); }).observe(countEl, { childList: true, characterData: true, subtree: true });
    }
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && isWokActive()) { startRibbonAnim(); resetAutoSpin(); }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }

  window.CBWokTheme = {
    sync: syncAll,
    openBook: openMenuBook,
    closeBook: closeMenuBook,
    playIntro: function () { playWokIntroSplash(true); }
  };
})();
