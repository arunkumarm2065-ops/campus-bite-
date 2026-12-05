/* ==========================================================================
   CampusBite — The Wok Interactive Experience (wok-theme.js)
   Powers the live interactive sections when "The Wok" theme is chosen in
   Settings (body.theme-wok):
     1. Rotating round dinner table hero (drag/arrows/tap + flying spices)
     2. Live "Set Your Own Table" plate builder + "YOUR TABLE" ticket (synced with cart)
     3. Interactive wavy SVG jelly ribbon + expanding dining category strips
     4. Interactive 3D page-turning Menu Book modal (powered by live menu)

   Completely dormant when Classic theme is active so the old style stays 100% intact.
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
  function reduceMotion() {
    return (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      document.documentElement.classList.contains('cb-off');
  }
  function isWokActive() {
    return document.body.classList.contains('theme-wok');
  }

  var DEFAULT_PLATE_COLORS = [
    'linear-gradient(135deg, #fff7ed 0%, #fed7aa 100%)',
    'linear-gradient(135deg, #fef2f2 0%, #fecaca 100%)',
    'linear-gradient(135deg, #fefce8 0%, #fef08a 100%)',
    'linear-gradient(135deg, #ecfdf5 0%, #bbf7d0 100%)'
  ];

  var state = {
    mounted: false,
    heroIdx: 0,
    tableAngle: 0,
    heroIds: null,
    cartSig: null,
    stripCat: 'Meals',
    bookCat: 'All',
    autoTimer: 0,
    ribbonRaf: 0,
    ribbonPhase: 0,
    ribbonBoost: 0,
    dragging: false,
    dragMoved: false,
    dragStartAngle: 0,
    dragBaseAngle: 0,
    lastCartCount: 0
  };

  function getLiveDishes() {
    var list = arr('menu').filter(function (f) { return f && f.active !== false && f.name; });
    var inStock = list.filter(function (f) { return Number(f.qty || 0) > 0; });
    var pool = inStock.length ? inStock : list;
    return pool.slice(0, 8);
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
     1. Build & Mount Wok Sections Inside #studentView
     ======================================================================== */
  function ensureDom() {
    var sv = $('studentView');
    if (!sv || $('wokHeroStage')) return;

    var origHero = sv.querySelector('section');
    var serviceCard = sv.children[1];

    // 1A. Hero Rotating Table Stage
    var hero = document.createElement('section');
    hero.id = 'wokHeroStage';
    hero.className = 'wok-only wok-hero';
    hero.innerHTML =
      '<div class="wok-hero-grid">' +
        '<div class="wok-hero-copy">' +
          '<div class="wok-eyebrow-row">' +
            '<span class="wok-eyebrow">CAMPUSBITE · LIVE KITCHEN</span>' +
            '<span id="wokOpenPill" class="wok-open-pill"><span class="wok-open-dot"></span><span id="wokOpenText">OPEN NOW</span></span>' +
          '</div>' +
          '<div class="wok-counter-row">' +
            '<span id="wokHeroNum" class="wok-hero-num">01 / 08</span>' +
            '<span class="wok-counter-line"></span>' +
            '<span id="wokHeroCat" class="wok-hero-cat">CHEF PICK</span>' +
          '</div>' +
          '<h2 id="wokHeroTitle" class="wok-hero-title"><span>SOUTH INDIAN</span><span class="wok-gold">MEALS</span></h2>' +
          '<p id="wokHeroDesc" class="wok-hero-desc">Freshly prepared on campus. Ready in 8 min at the express lane.</p>' +
          '<div class="wok-hero-actions">' +
            '<span id="wokHeroPrice" class="wok-hero-price">₹80</span>' +
            '<button type="button" id="wokHeroAddBtn" class="wok-btn-gold">Add to Table <span>+</span></button>' +
            '<button type="button" id="wokHeroSpiceBtn" class="wok-btn-white">View Dish ✨</button>' +
          '</div>' +
          '<div class="wok-nav-row">' +
            '<button type="button" id="wokPrevDish" class="wok-arrow-btn" aria-label="Previous dish">←</button>' +
            '<div id="wokHeroDots" class="wok-dots" aria-hidden="true"></div>' +
            '<button type="button" id="wokNextDish" class="wok-arrow-btn" aria-label="Next dish">→</button>' +
            '<button type="button" id="wokOpenBookBtn" class="wok-book-pill">📖 Menu Book</button>' +
          '</div>' +
          '<p class="wok-drag-hint">DRAG THE TABLE · TAP ANY DISH TO SPIN</p>' +
        '</div>' +
        '<div class="wok-table-wrap">' +
          '<div class="wok-table-glow"></div>' +
          '<div id="wokHeroTable" class="wok-linen-table" role="region" aria-label="Interactive rotating dish table">' +
            '<div class="wok-table-ring-text" aria-hidden="true">FRESH · HOT · EXPRESS PICKUP · CAMPUSBITE ·</div>' +
            '<div id="wokSpotlightAura" class="wok-spotlight-aura" aria-hidden="true"></div>' +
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

    // 1B. Set Your Own Table + Live Ticket
    var tableSec = document.createElement('section');
    tableSec.id = 'wokTableSection';
    tableSec.className = 'wok-only wok-set-table';
    tableSec.innerHTML =
      '<div class="wok-set-header">' +
        '<div>' +
          '<span class="wok-kicker">INTERACTIVE PRE-ORDER</span>' +
          '<h3 class="wok-sec-title">SET YOUR OWN <span>TABLE</span></h3>' +
        '</div>' +
        '<p class="wok-sec-sub">Add dishes anywhere and watch your table fill up live.</p>' +
      '</div>' +
      '<div class="wok-set-grid">' +
        '<div class="wok-board-col">' +
          '<div id="wokBoardSurface" class="wok-board-surface">' +
            '<div class="wok-board-cloth"></div>' +
            '<div id="wokBoardPlates" class="wok-board-plates"></div>' +
          '</div>' +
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
      '</div>';

    // 1C. Wavy SVG Jelly Ribbon + Expanding Dining Strips
    var moodSec = document.createElement('section');
    moodSec.id = 'wokShowcaseSection';
    moodSec.className = 'wok-only wok-showcase';
    moodSec.innerHTML =
      '<div id="wokJellyRibbon" class="wok-jelly-wrap" aria-hidden="true">' +
        '<svg viewBox="0 0 1200 104" preserveAspectRatio="none" class="wok-jelly-svg">' +
          '<defs><path id="wokRibbonPath" d="M -40 52 Q 260 18 560 52 T 1240 52"></path></defs>' +
          '<path id="wokRibbonBg" d="M -40 52 Q 260 18 560 52 T 1240 52" fill="none" stroke="#650719" stroke-width="56" stroke-linecap="round"></path>' +
          '<text class="wok-ribbon-text"><textPath id="wokRibbonTextPath" href="#wokRibbonPath" startOffset="0%"></textPath></text>' +
        '</svg>' +
      '</div>' +
      '<div class="wok-strips-head">' +
        '<span class="wok-kicker">FOOD &amp; DRINKS</span>' +
        '<h3 class="wok-sec-title">DINING AT <span>CAMPUSBITE</span></h3>' +
        '<p class="wok-sec-sub">Hover or tap a station to explore dishes live.</p>' +
      '</div>' +
      '<div id="wokDiningStrips" class="wok-strips"></div>';

    var insertAfter = serviceCard && serviceCard.nextSibling ? serviceCard.nextSibling : sv.children[1];
    sv.insertBefore(tableSec, insertAfter);
    sv.insertBefore(moodSec, tableSec.nextSibling);

    // 1D. Menu Book Modal
    if (!$('wokMenuBookModal')) {
      var bookModal = document.createElement('div');
      bookModal.id = 'wokMenuBookModal';
      bookModal.className = 'hidden fixed inset-0 z-[75] modal-backdrop grid place-items-center p-4';
      bookModal.setAttribute('role', 'dialog');
      bookModal.setAttribute('aria-modal', 'true');
      bookModal.setAttribute('aria-label', 'The Wok Menu Book');
      bookModal.innerHTML =
        '<div class="wok-book-shell">' +
          '<div class="wok-book-topbar">' +
            '<div><span class="wok-kicker">THE MENU</span><h3 class="wok-sec-title !text-2xl !m-0">OPEN THE <span>BOOK</span></h3></div>' +
            '<button type="button" id="wokBookClose" class="wok-book-close" aria-label="Close menu book">×</button>' +
          '</div>' +
          '<div id="wokBookSpread" class="wok-book-spread">' +
            '<div class="wok-book-page wok-book-left">' +
              '<div id="wokBookPhoto" class="wok-book-photo"></div>' +
              '<span id="wokBookChapterLabel" class="wok-book-chap">CHAPTER</span>' +
              '<h4 id="wokBookLeftTitle" class="wok-book-left-title">ALL DISHES</h4>' +
              '<p id="wokBookLeftDesc" class="wok-book-left-desc">Freshly cooked on campus. Tap + on any dish to add straight to your table.</p>' +
            '</div>' +
            '<div class="wok-book-spine" aria-hidden="true"></div>' +
            '<div class="wok-book-page wok-book-right">' +
              '<div class="wok-book-right-head"><span id="wokBookRightSub">TODAY\'S SELECTION</span><span id="wokBookPageNum">01</span></div>' +
              '<div id="wokBookList" class="wok-book-list"></div>' +
            '</div>' +
          '</div>' +
          '<div id="wokBookChapters" class="wok-book-chips"></div>' +
        '</div>';
      document.body.appendChild(bookModal);
    }

    wireEvents();
    state.mounted = true;
  }

  /* ========================================================================
     2. Rotating Hero Table Logic
     ======================================================================== */
  function renderHeroTable(force) {
    var dishes = getLiveDishes();
    var wheel = $('wokHeroWheel');
    if (!wheel) return;

    var open = canteenOpen();
    var openPill = $('wokOpenPill');
    var openText = $('wokOpenText');
    if (openPill) openPill.classList.toggle('is-closed', !open);
    if (openText) openText.textContent = open ? 'OPEN NOW · EXPRESS PICKUP' : 'CANTEEN CLOSED';

    if (!dishes.length) {
      wheel.innerHTML = '';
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
        return '<button type="button" class="wok-hero-plate" data-hero-idx="' + i + '" style="--plate-ang:' + ang + 'deg" aria-label="' + esc(d.name) + '">' +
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
        phrases.unshift('LIVE CANTEEN MENU', 'EXPRESS COUNTER PICKUP');
        var chunk = phrases.map(function (t) { return '<span>✦ ' + t + '</span>'; }).join('');
        ticker.innerHTML = chunk + chunk;
      }
    }

    updateHeroActive(dishes);
  }

  function updateHeroActive(dishes) {
    dishes = dishes || getLiveDishes();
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

    var num = $('wokHeroNum');
    if (num) num.textContent = String(state.heroIdx + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0');
    var cat = $('wokHeroCat');
    if (cat) cat.textContent = String(d.cat || 'SPECIAL').toUpperCase() + (onSale(d) ? ' • 🔥 DEAL' : '');

    var title = $('wokHeroTitle');
    if (title) {
      var parts = splitHeadline(d.name);
      title.innerHTML = '<span>' + esc(parts.top) + '</span><span class="wok-gold">' + esc(parts.bottom) + '</span>';
    }
    var desc = $('wokHeroDesc');
    if (desc) {
      var q = Number(d.qty || 0);
      desc.textContent = (d.shopName || 'Main Canteen') + ' · Ready in ' + (d.time || '5 min') + ' · ' + (q > 0 ? q + ' left in stock' : 'Sold out');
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
    var dishes = getLiveDishes();
    if (!dishes.length) return;
    var n = dishes.length;
    var targetIdx = ((nextIdx % n) + n) % n;
    var step = 360 / n;
    var desired = -targetIdx * step;
    // Shortest angular path so dragging/clicking feels natural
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
     3. Set Your Own Table + Live "YOUR TABLE" Ticket (Synced with cart)
     ======================================================================== */
  function renderTableBuilder() {
    var platesEl = $('wokBoardPlates');
    var ticketBody = $('wokTicketBody');
    var ticketCount = $('wokTicketCount');
    var ticketTotal = $('wokTicketTotal');
    var checkoutBtn = $('wokCheckoutBtn');
    if (!platesEl || !ticketBody) return;

    var items = getLiveCart();
    var totalQty = items.reduce(function (s, i) { return s + Number(i.qty || 0); }, 0);
    var sub = items.reduce(function (s, i) { return s + priceOf(i) * Number(i.qty || 0); }, 0);
    var sig = items.map(function (i) { return i.id + ':' + i.qty + ':' + priceOf(i); }).join('|');

    if (ticketCount) ticketCount.textContent = '— ' + totalQty + (totalQty === 1 ? ' ITEM' : ' ITEMS');
    if (ticketTotal) ticketTotal.textContent = rs(sub);
    if (checkoutBtn) checkoutBtn.disabled = items.length === 0;

    if (sig !== state.cartSig) {
      var grew = totalQty > state.lastCartCount;
      state.lastCartCount = totalQty;
      state.cartSig = sig;

      if (!items.length) {
        platesEl.innerHTML = '<div class="wok-board-empty"><span>🍽️</span><p>Your table is waiting.<br>Tap <b>Add to Table</b> on any dish!</p></div>';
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
        var lineTotal = priceOf(item) * Number(item.qty || 0);
        return '<div class="wok-ticket-row">' +
          '<div class="wok-ticket-name"><b>' + Number(item.qty) + ' ×</b> <span>' + esc(item.name) + '</span></div>' +
          '<div class="wok-ticket-right">' +
            '<b>' + rs(lineTotal) + '</b>' +
            '<button type="button" class="wok-mini-btn" data-t-act="dec" data-id="' + esc(item.id) + '" aria-label="Remove one ' + esc(item.name) + '">−</button>' +
            '<button type="button" class="wok-mini-btn" data-t-act="inc" data-id="' + esc(item.id) + '" aria-label="Add one ' + esc(item.name) + '">+</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }
  }

  /* ========================================================================
     4. Expanding Dining Strips + Wavy Jelly Ribbon
     ======================================================================== */
  function renderDiningStrips() {
    var stripsEl = $('wokDiningStrips');
    var ribbonText = $('wokRibbonTextPath');
    if (!stripsEl) return;

    var all = arr('menu').filter(function (f) { return f && f.active !== false; });
    var defs = [
      { cat: 'Meals', title: 'Hearty Meals', sub: 'Wok rice, bowls & plates', fallback: '🍛', bg: 'linear-gradient(160deg,#6b0f1a,#b91c1c)' },
      { cat: 'Snacks', title: 'Crispy Snacks', sub: 'Samosas, sandwiches & bites', fallback: '🥟', bg: 'linear-gradient(160deg,#7c2d12,#d97706)' },
      { cat: 'Beverages', title: 'Cold & Hot Bar', sub: 'Cold coffee, chai & coolers', fallback: '☕', bg: 'linear-gradient(160deg,#1e293b,#0f766e)' },
      { cat: 'Clearance', title: 'Flash Deals', sub: 'Limited-time campus drops', fallback: '🔥', bg: 'linear-gradient(160deg,#881337,#e11d48)' },
      { cat: 'All', title: 'Full Menu', sub: 'Browse every campus dish', fallback: '🍽️', bg: 'linear-gradient(160deg,#29140e,#78350f)' }
    ];

    stripsEl.innerHTML = defs.map(function (st) {
      var items = st.cat === 'All' ? all
        : st.cat === 'Clearance' ? all.filter(onSale)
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

  /* ========================================================================
     5. Interactive 3D Menu Book Modal
     ======================================================================== */
  function openMenuBook(cat) {
    var modal = $('wokMenuBookModal');
    if (!modal) return;
    if (cat) state.bookCat = cat;
    renderMenuBook(false);
    modal.classList.remove('hidden');
  }

  function closeMenuBook() {
    var modal = $('wokMenuBookModal');
    if (modal) modal.classList.add('hidden');
  }

  function renderMenuBook(flip) {
    var spread = $('wokBookSpread');
    var listEl = $('wokBookList');
    var chipsEl = $('wokBookChapters');
    if (!spread || !listEl || !chipsEl) return;

    if (flip && !reduceMotion()) {
      spread.classList.remove('is-turning');
      void spread.offsetWidth;
      spread.classList.add('is-turning');
    }

    var chapters = ['All', 'Meals', 'Snacks', 'Beverages', 'Clearance'];
    var all = arr('menu').filter(function (f) { return f && f.active !== false; });
    var items = state.bookCat === 'All' ? all
      : state.bookCat === 'Clearance' ? all.filter(onSale)
      : all.filter(function (x) { return x.cat === state.bookCat; });

    var sample = items.find(function (x) { return safeUrl(x.image); }) || items[0] || {};
    var photoEl = $('wokBookPhoto');
    if (photoEl) {
      var img = safeUrl(sample.image);
      photoEl.innerHTML = img
        ? '<img src="' + esc(img) + '" alt="' + esc(state.bookCat) + '">'
        : '<div class="wok-book-emoji">' + esc(sample.emoji || '🍽️') + '</div>';
    }
    var chapIdx = Math.max(0, chapters.indexOf(state.bookCat)) + 1;
    if ($('wokBookChapterLabel')) $('wokBookChapterLabel').textContent = 'CHAPTER 0' + chapIdx;
    if ($('wokBookLeftTitle')) $('wokBookLeftTitle').textContent = state.bookCat === 'All' ? 'FULL CANTEEN MENU' : state.bookCat.toUpperCase();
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
        '<p class="wok-book-meta">' + esc(d.shopName || 'Main Canteen') + ' · ' + esc(d.time || '5 min') + (soldOut ? ' · Out of stock' : '') + '</p>' +
      '</div>';
    }).join('') : '<p class="text-sm text-slate-500 py-6 text-center">No dishes in this chapter right now.</p>';

    chipsEl.innerHTML = chapters.map(function (c) {
      return '<button type="button" class="wok-book-chip ' + (state.bookCat === c ? 'is-active' : '') + '" data-book-cat="' + esc(c) + '">' + esc(c.toUpperCase()) + '</button>';
    }).join('');
  }

  /* ========================================================================
     6. Interactions & Live Sync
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
    var strips = $('wokDiningStrips');
    var ribbon = $('wokJellyRibbon');
    var bookModal = $('wokMenuBookModal');

    if (prev) prev.addEventListener('click', function () { spinHeroTo(state.heroIdx - 1); resetAutoSpin(); });
    if (next) next.addEventListener('click', function () { spinHeroTo(state.heroIdx + 1); resetAutoSpin(); });
    if (addBtn) addBtn.addEventListener('click', function () {
      var dishes = getLiveDishes();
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
        var dishes = getLiveDishes();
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
          var dishes = getLiveDishes();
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
        if (typeof change === 'function') change(it.id, -Number(it.qty || 1));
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
          if (menuEl) menuEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

    if (bookModal) {
      bookModal.addEventListener('click', function (e) {
        if (e.target === bookModal || e.target.closest('#wokBookClose')) { closeMenuBook(); return; }
        var ch = e.target.closest && e.target.closest('[data-book-cat]');
        if (ch) { state.bookCat = ch.getAttribute('data-book-cat'); renderMenuBook(true); return; }
        var addItem = e.target.closest && e.target.closest('[data-book-add]');
        if (addItem && typeof add === 'function') {
          add(addItem.getAttribute('data-book-add'));
          syncAll();
        }
      });
    }
  }

  function resetAutoSpin() {
    clearInterval(state.autoTimer);
    if (!isWokActive() || reduceMotion()) return;
    state.autoTimer = setInterval(function () {
      var sv = $('studentView');
      if (!isWokActive() || document.hidden || state.dragging || !sv || sv.classList.contains('hidden')) return;
      spinHeroTo(state.heroIdx + 1);
    }, 5200);
  }

  function startRibbonAnim() {
    cancelAnimationFrame(state.ribbonRaf);
    if (!isWokActive() || reduceMotion()) return;
    var pathEl = $('wokRibbonPath');
    var bgEl = $('wokRibbonBg');
    var txtEl = $('wokRibbonTextPath');
    if (!pathEl || !bgEl || !txtEl) return;
    var offset = 0;
    function step() {
      if (!isWokActive() || document.hidden || reduceMotion()) { state.ribbonRaf = 0; return; }
      state.ribbonPhase += 0.035;
      state.ribbonBoost *= 0.92;
      var amp = 18 + state.ribbonBoost + Math.sin(state.ribbonPhase) * 8;
      var y1 = 52 - amp;
      var y2 = 52 + amp;
      var d = 'M -40 52 Q 260 ' + y1.toFixed(1) + ' 560 52 T 1240 ' + y2.toFixed(1);
      pathEl.setAttribute('d', d);
      bgEl.setAttribute('d', d);
      offset = (offset - 0.14) % 50;
      txtEl.setAttribute('startOffset', offset.toFixed(2) + '%');
      state.ribbonRaf = requestAnimationFrame(step);
    }
    state.ribbonRaf = requestAnimationFrame(step);
  }

  function syncAll() {
    if (!isWokActive()) {
      clearInterval(state.autoTimer);
      cancelAnimationFrame(state.ribbonRaf);
      return;
    }
    ensureDom();
    renderHeroTable(false);
    renderTableBuilder();
    renderDiningStrips();
  }

  function onThemeChange() {
    if (isWokActive()) {
      syncAll();
      resetAutoSpin();
      startRibbonAnim();
    } else {
      clearInterval(state.autoTimer);
      cancelAnimationFrame(state.ribbonRaf);
      closeMenuBook();
    }
  }

  function boot() {
    if (isWokActive()) onThemeChange();

    window.addEventListener('cb-theme-change', onThemeChange);
    if (window.MutationObserver) {
      new MutationObserver(onThemeChange).observe(document.body, { attributes: true, attributeFilter: ['class'] });
      var menuEl = $('menu');
      if (menuEl) new MutationObserver(function () { if (isWokActive()) syncAll(); }).observe(menuEl, { childList: true });
      var countEl = $('cartCount');
      if (countEl) new MutationObserver(function () { if (isWokActive()) renderTableBuilder(); }).observe(countEl, { childList: true, characterData: true, subtree: true });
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

  window.CBWokTheme = { sync: syncAll, openBook: openMenuBook, closeBook: closeMenuBook };
})();
