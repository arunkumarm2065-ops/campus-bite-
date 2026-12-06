/* ==========================================================================
   CampusBite Milestone Rewards — rewards.js
   ADMIN   ▸ 🏆 Rewards tab: create / edit / switch off / delete milestones and watch the claims.
   STUDENT ▸ 🏆 button in the header: progress bars and a Claim button. The bonus goes into the
             Campus Wallet (ledger type "reward").
   Firestore:  rewardMilestones/{id}  { title, metric: 'orders'|'spend', target, bonus, period: 'month'|'lifetime', active }
               rewardClaims/{uid_milestoneId_period}  (written only by the claimReward Cloud Function)
   Load after wallet.js and cb-functions.js.
   ========================================================================== */
(function () {
  'use strict';
  if (window.CBRewards) return;

  function $(id) { return document.getElementById(id); }
  function role() { try { return typeof currentRole === 'string' ? currentRole : ''; } catch (e) { return ''; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rs(n) { return '₹' + (Math.round(Number(n || 0) * 100) / 100); }
  function toast(m) { try { if (typeof showToast === 'function') return showToast(m); } catch (e) {} alert(m); }
  function db() { return window.firebase && firebase.apps && firebase.apps.length ? firebase.firestore() : null; }
  function me() { return window.firebase && firebase.apps && firebase.apps.length ? firebase.auth().currentUser : null; }
  function ms(v) { var d = v && v.toDate ? v.toDate() : (v ? new Date(v) : null); return d && !isNaN(d.getTime()) ? d.getTime() : 0; }
  function when(v) { var t = ms(v); return t ? new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : ''; }
  function errText(e) { return e && e.code === 'permission-denied' ? 'Firestore blocked this. Publish the updated firestore.rules and try again.' : ((e && e.message) || 'Something went wrong.'); }

  /* India calendar month, same rule as the Cloud Function */
  function monthKey(t) { var d = new Date((t == null ? Date.now() : t) + 330 * 60000); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'); }
  function describe(m) {
    var base = m.metric === 'spend' ? 'Spend ' + rs(m.target) : 'Complete ' + m.target + (Number(m.target) === 1 ? ' order' : ' orders');
    return base + (m.period === 'month' ? ' in a month' : ' (one-time)');
  }

  /* ---------- live data ---------- */
  var S = { milestones: [], claims: [], orders: [], ready: false };
  var unsubs = [], liveFor = '';
  function stop() { unsubs.forEach(function (f) { try { f(); } catch (e) {} }); unsubs = []; liveFor = ''; S = { milestones: [], claims: [], orders: [], ready: false }; }
  function start() {
    var r = role(), u = me(), d = db(), key = (r && u && d && (r === 'student' || r === 'admin')) ? r + ':' + u.uid : '';
    if (key === liveFor) return;
    stop();
    if (!key) { S.ready = true; refresh(); return; }
    liveFor = key;
    var bad = function (w) { return function (e) { console.error('Rewards listener (' + w + ') failed:', e); }; };
    unsubs.push(d.collection('rewardMilestones').onSnapshot(function (s) {
      S.milestones = s.docs.map(function (x) { var o = x.data(); o.id = x.id; return o; }).sort(function (a, b) { return Number(a.target) - Number(b.target); });
      S.ready = true; refresh();
    }, bad('milestones')));
    if (r === 'student') {
      unsubs.push(d.collection('rewardClaims').where('studentId', '==', u.uid).onSnapshot(function (s) { S.claims = s.docs.map(function (x) { var o = x.data(); o.id = x.id; return o; }); refresh(); }, bad('claims')));
      unsubs.push(d.collection('orders').where('studentId', '==', u.uid).onSnapshot(function (s) { S.orders = s.docs.map(function (x) { return x.data(); }); refresh(); }, bad('orders')));
    } else {
      unsubs.push(d.collection('rewardClaims').orderBy('claimedAt', 'desc').limit(100).onSnapshot(function (s) { S.claims = s.docs.map(function (x) { var o = x.data(); o.id = x.id; return o; }); refresh(); }, bad('claims')));
    }
  }

  /* ---------- student progress ---------- */
  function progress(m) {
    var key = m.period === 'month' ? monthKey() : 'all', n = 0, spend = 0;
    S.orders.forEach(function (o) {
      if (o.status !== 'Completed') return;
      if (key !== 'all' && monthKey(ms(o.createdAt)) !== key) return;
      n += 1; spend += Number(o.total || 0);
    });
    var uid = me() && me().uid, claimed = S.claims.some(function (c) { return c.id === uid + '_' + m.id + '_' + key; });
    return { value: m.metric === 'spend' ? spend : n, claimed: claimed };
  }
  /* ======================== REWARD MINI-GAME ("Snack Catch") ======================== */
  var DEFAULT_GAME = { enabled: true, bonus: 15, target: 8, duration: 15, cooldownHours: 24 };
  var GOOD_SNACKS = ['🍔', '🍕', '🍟', '🥟', '☕', '🌮', '🧁'];
  var G = {
    running: false, score: 0, timeLeft: 15, items: [], nextId: 1,
    raf: 0, lastTs: 0, spawnAcc: 0, won: false, roundDone: false,
    claiming: false, practice: false, stageClickBound: false, lastPop: ''
  };

  function clampInt(val, min, max, fallback) {
    var n = Math.round(Number(val));
    return isFinite(n) && n >= min ? Math.min(max, n) : fallback;
  }
  function readStoredMasterGame() {
    try {
      var raw = JSON.parse(localStorage.getItem('campusbite_master_v1') || 'null');
      return (raw && raw.rewardGame && typeof raw.rewardGame === 'object') ? raw.rewardGame : null;
    } catch (e) { return null; }
  }
  function gameCfg() {
    var src = (window.CBMaster && typeof CBMaster.getRewardGame === 'function')
      ? CBMaster.getRewardGame()
      : readStoredMasterGame();
    src = src && typeof src === 'object' ? src : {};
    return {
      enabled: src.enabled !== false,
      bonus: clampInt(src.bonus, 1, 500, DEFAULT_GAME.bonus),
      target: clampInt(src.target, 3, 30, DEFAULT_GAME.target),
      duration: clampInt(src.duration, 10, 30, DEFAULT_GAME.duration),
      cooldownHours: clampInt(src.cooldownHours, 1, 168, DEFAULT_GAME.cooldownHours)
    };
  }
  function isGameEnabled() { return gameCfg().enabled !== false; }
  function saveGamePatch(patch) {
    if (window.CBMaster && typeof CBMaster.setRewardGame === 'function') {
      return CBMaster.setRewardGame(patch);
    }
    try {
      var raw = JSON.parse(localStorage.getItem('campusbite_master_v1') || '{}') || {};
      raw.rewardGame = Object.assign({}, gameCfg(), patch);
      localStorage.setItem('campusbite_master_v1', JSON.stringify(raw));
    } catch (e) {}
    refresh();
    return Promise.resolve();
  }
  function playerKey() {
    var u = me();
    if (u && u.uid) return u.uid;
    try {
      if (typeof currentUser !== 'undefined' && currentUser) {
        return currentUser.uid || currentUser.username || 'guest';
      }
    } catch (e) {}
    return 'guest';
  }
  function claimStoreKey() { return 'cb_rw_game_' + playerKey(); }
  function bestStoreKey() { return 'cb_rw_game_best_' + playerKey(); }
  function getBestScore() {
    try { return Math.max(0, Number(localStorage.getItem(bestStoreKey()) || 0)); } catch (e) { return 0; }
  }
  function saveBestScore(sc) {
    try { if (sc > getBestScore()) localStorage.setItem(bestStoreKey(), String(sc)); } catch (e) {}
  }
  function getGameClaimRecord() {
    var rec = null;
    try { rec = JSON.parse(localStorage.getItem(claimStoreKey()) || 'null'); } catch (e) {}
    var latestFs = 0;
    S.claims.forEach(function (c) {
      if (c && c.milestoneId === 'minigame') {
        var t = ms(c.claimedAt);
        if (t > latestFs) latestFs = t;
      }
    });
    if (latestFs && (!rec || latestFs > Number(rec.at || 0))) {
      rec = { at: latestFs, mode: 'wallet', bonus: gameCfg().bonus, code: '' };
    }
    return rec && rec.at ? rec : null;
  }
  function saveGameClaimRecord(rec) {
    try { localStorage.setItem(claimStoreKey(), JSON.stringify(rec)); } catch (e) {}
  }
  function msUntilNextReward() {
    var rec = getGameClaimRecord();
    if (!rec || !rec.at) return 0;
    var wait = gameCfg().cooldownHours * 3600000;
    return Math.max(0, Number(rec.at) + wait - Date.now());
  }
  function formatCooldown(leftMs) {
    var mins = Math.max(1, Math.ceil(leftMs / 60000));
    var h = Math.floor(mins / 60), m = mins % 60;
    return h > 0 ? (h + 'h ' + (m ? m + 'm' : '')) : (m + 'm');
  }
  function reducedMotion() {
    try {
      return document.documentElement.classList.contains('cb-off') ||
        (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) { return false; }
  }

  function stopGame(resetRound) {
    if (G.raf) { cancelAnimationFrame(G.raf); G.raf = 0; }
    G.running = false;
    G.items = [];
    if (resetRound) {
      G.score = 0; G.won = false; G.roundDone = false; G.claiming = false;
    }
    var field = $('rwGameField');
    if (field) {
      field.querySelectorAll('[data-gitem]').forEach(function (el) { el.remove(); });
    }
  }

  function updateGameHud() {
    var c = gameCfg();
    var scEl = $('rwGameScore'), tmEl = $('rwGameTime'), goalEl = $('rwGameGoalBadge'), claimBtn = $('rwGameClaimNow');
    if (scEl) {
      scEl.textContent = G.score + ' / ' + c.target;
      scEl.className = 'font-black tabular-nums ' + (G.score >= c.target ? 'text-emerald-600' : '');
    }
    if (tmEl) tmEl.textContent = Math.max(0, Math.ceil(G.timeLeft)) + 's';
    if (goalEl) {
      if (G.practice) {
        goalEl.textContent = 'Practice run • Best: ' + Math.max(G.score, getBestScore());
      } else if (G.score >= c.target) {
        goalEl.textContent = '🎉 Goal reached! Claim +' + rs(c.bonus);
      } else {
        goalEl.textContent = 'Need ' + Math.max(0, c.target - G.score) + ' more';
      }
    }
    if (claimBtn) {
      var canClaimEarly = !G.practice && !G.claiming && G.score >= c.target && msUntilNextReward() === 0;
      claimBtn.classList.toggle('hidden', !canClaimEarly);
    }
  }

  function showPop(x, y, text, isBad) {
    var field = $('rwGameField'); if (!field) return;
    var p = document.createElement('span');
    p.className = 'rw-game-pop ' + (isBad ? 'is-bad' : 'is-good');
    p.textContent = text;
    p.style.left = Math.max(12, Math.min((field.clientWidth || 300) - 42, x)) + 'px';
    p.style.top = Math.max(8, y) + 'px';
    field.appendChild(p);
    setTimeout(function () { if (p.parentNode) p.remove(); }, 520);
  }

  function spawnSnack() {
    var field = $('rwGameField'); if (!field) return;
    var w = Math.max(220, field.clientWidth || 300);
    var allowBad = G.nextId > 2;
    var roll = Math.random();
    var kind = 'good', pts = 1, emoji = GOOD_SNACKS[Math.floor(Math.random() * GOOD_SNACKS.length)];
    if (allowBad && roll < 0.17) {
      kind = 'bad'; pts = -1; emoji = roll < 0.09 ? '💣' : '🪨';
    } else if (roll > 0.88) {
      kind = 'bonus'; pts = 2; emoji = '👑';
    }
    var id = G.nextId++;
    var x = 14 + Math.random() * Math.max(40, w - 66);
    var baseSpeed = reducedMotion() ? 64 : 108;
    var vy = baseSpeed + Math.random() * (reducedMotion() ? 22 : 52);
    var el = document.createElement('button');
    el.type = 'button';
    el.setAttribute('data-gitem', String(id));
    el.className = 'rw-game-item rw-kind-' + kind;
    el.setAttribute('aria-label', kind === 'bad' ? 'Avoid bomb' : ('Catch ' + emoji));
    el.textContent = emoji;
    el.style.transform = 'translate3d(' + Math.round(x) + 'px,-40px,0)';
    field.appendChild(el);
    G.items.push({ id: id, x: x, y: -40, vy: vy, kind: kind, pts: pts, el: el });
  }

  function catchItem(id) {
    if (!G.running) return;
    var idx = -1;
    for (var i = 0; i < G.items.length; i++) {
      if (G.items[i].id === id) { idx = i; break; }
    }
    if (idx < 0) return;
    var it = G.items.splice(idx, 1)[0];
    if (it.el && it.el.parentNode) it.el.remove();
    G.score = Math.max(0, G.score + it.pts);
    saveBestScore(G.score);
    showPop(it.x, Math.max(12, it.y), it.pts > 0 ? '+' + it.pts : String(it.pts), it.pts < 0);
    if (it.pts < 0) {
      var field = $('rwGameField');
      if (field) {
        field.classList.add('rw-shake');
        setTimeout(function () { if (field) field.classList.remove('rw-shake'); }, 260);
      }
    }
    updateGameHud();
  }

  function finishGame() {
    var c = gameCfg();
    stopGame(false);
    G.roundDone = true;
    G.won = G.score >= c.target;
    saveBestScore(G.score);
    renderGameCard();
  }

  function tickGame(ts) {
    if (!G.running) return;
    if (!isGameEnabled() || !modal || modal.classList.contains('hidden')) {
      stopGame(false);
      renderGameCard();
      return;
    }
    var dt = G.lastTs ? Math.min(0.08, Math.max(0.004, (ts - G.lastTs) / 1000)) : 0.016;
    G.lastTs = ts;
    G.timeLeft = Math.max(0, G.timeLeft - dt);
    G.spawnAcc += dt;
    if (G.spawnAcc >= 0.44) {
      G.spawnAcc = 0;
      spawnSnack();
    }
    var field = $('rwGameField');
    var maxH = (field && field.clientHeight) ? field.clientHeight : 210;
    for (var i = G.items.length - 1; i >= 0; i--) {
      var it = G.items[i];
      it.y += it.vy * dt;
      if (it.y > maxH + 14) {
        if (it.el && it.el.parentNode) it.el.remove();
        G.items.splice(i, 1);
      } else {
        it.el.style.transform = 'translate3d(' + Math.round(it.x) + 'px,' + Math.round(it.y) + 'px,0)';
      }
    }
    updateGameHud();
    if (G.timeLeft <= 0) {
      finishGame();
      return;
    }
    G.raf = requestAnimationFrame(tickGame);
  }

  function bindStageEvents() {
    var field = $('rwGameField');
    if (!field || field.getAttribute('data-bound') === '1') return;
    field.setAttribute('data-bound', '1');
    var handleHit = function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-gitem]') : null;
      if (!btn) return;
      e.preventDefault();
      catchItem(Number(btn.getAttribute('data-gitem')));
    };
    field.addEventListener('pointerdown', handleHit);
    field.addEventListener('click', handleHit);
  }

  function startGame() {
    if (!isGameEnabled()) { renderGameCard(); return; }
    var c = gameCfg();
    stopGame(true);
    G.running = true;
    G.timeLeft = c.duration;
    G.lastTs = 0;
    G.spawnAcc = 0.45;
    G.practice = msUntilNextReward() > 0;
    renderGameCard();
    bindStageEvents();
    spawnSnack();
    G.raf = requestAnimationFrame(tickGame);
  }

  function issueFallbackCoupon(c) {
    var granted = (window.CBMaster && typeof CBMaster.grantGameRewardCoupon === 'function')
      ? CBMaster.grantGameRewardCoupon(c.bonus)
      : { code: '', bonus: c.bonus };
    saveGameClaimRecord({ at: Date.now(), mode: 'coupon', bonus: granted.bonus || c.bonus, code: granted.code || '' });
    G.claiming = false; G.roundDone = true; G.won = true;
    renderGameCard();
    if (granted.code) {
      toast('🎉 You won ' + rs(granted.bonus) + '! Coupon ' + granted.code + ' applied to your cart!');
    } else {
      toast('🎉 Mini-Game reward unlocked (' + rs(c.bonus) + ')!');
    }
  }

  function claimGameReward() {
    var c = gameCfg();
    if (!isGameEnabled() || G.claiming || msUntilNextReward() > 0 || G.score < c.target) return;
    stopGame(false);
    G.claiming = true; G.won = true; G.roundDone = true;
    renderGameCard();
    if (me() && window.CBFn && typeof CBFn.call === 'function') {
      CBFn.call('claimGameReward', { score: G.score }).then(function (r) {
        var bonus = (r && r.bonus) || c.bonus;
        saveGameClaimRecord({ at: Date.now(), mode: 'wallet', bonus: bonus, code: '' });
        G.claiming = false;
        renderGameCard();
        toast('🎉 ' + rs(bonus) + ' added to your wallet!');
        refresh();
      }).catch(function (e) {
        var code = (e && e.code) ? String(e.code) : '';
        var msgTxt = (e && e.message) ? String(e.message) : '';
        if (code === 'functions/already-exists') {
          saveGameClaimRecord({ at: Date.now(), mode: 'wallet', bonus: c.bonus, code: '' });
          G.claiming = false;
          renderGameCard();
          toast(msgTxt);
          refresh();
          return;
        }
        if (code === 'functions/not-found' || code === 'functions/unavailable' || code === 'functions/internal' || /not deployed|network|offline|reach|connection/i.test(msgTxt)) {
          issueFallbackCoupon(c);
          refresh();
          return;
        }
        G.claiming = false;
        renderGameCard();
        alert(msgTxt || 'Could not claim mini-game reward.');
      });
      return;
    }
    issueFallbackCoupon(c);
    refresh();
  }

  function renderGameCard() {
    var card = $('rwGameCard'); if (!card) return;
    var c = gameCfg();
    if (!c.enabled) {
      stopGame(true);
      card.classList.add('hidden');
      card.innerHTML = '';
      return;
    }
    card.classList.remove('hidden');
    var coolMs = msUntilNextReward();
    var rec = coolMs > 0 ? getGameClaimRecord() : null;
    var best = getBestScore();
    var statusBanner = '';
    if (rec && coolMs > 0) {
      statusBanner = '<div class="rw-game-banner rw-banner-claimed">'
        + '<span>✅ ' + (rec.mode === 'coupon' && rec.code
          ? ('Reward won! Coupon <b>' + esc(rec.code) + '</b> (-' + rs(rec.bonus) + ') ready at checkout.')
          : ('Reward claimed (' + rs(rec.bonus) + ' to wallet)!')) + '</span>'
        + '<span class="text-[11px] opacity-80">Next reward in ' + esc(formatCooldown(coolMs)) + '</span>'
        + '</div>';
    } else if (G.roundDone && !G.running) {
      if (G.won && !G.practice) {
        statusBanner = '<div class="rw-game-banner rw-banner-win">'
          + '<span>🎉 Awesome! You scored <b>' + G.score + '</b> (Target ' + c.target + ')</span>'
          + '<button type="button" data-rw-act="claim" ' + (G.claiming ? 'disabled' : '') + ' class="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-black text-xs shadow">'
          + (G.claiming ? 'Claiming…' : ('Claim +' + rs(c.bonus) + ' 🎁')) + '</button></div>';
      } else {
        statusBanner = '<div class="rw-game-banner rw-banner-try">'
          + '<span>Score: <b>' + G.score + '</b> / ' + c.target + (G.practice ? ' (Practice mode)' : ' — almost there! Tap snacks, avoid 💣') + '</span>'
          + '</div>';
      }
    }

    card.innerHTML = '<div class="rw-game-card border rounded-2xl p-4">'
      + '<div class="flex flex-wrap items-center justify-between gap-2 mb-2">'
      + '<div><p class="font-black text-sm flex items-center gap-1.5">🎮 Snack Catch Mini-Game</p>'
      + '<p class="text-xs text-slate-500">Tap snacks (+1/+2), dodge 💣 (-1). Score <b>' + c.target + '+</b> in ' + c.duration + 's to win <b>+' + rs(c.bonus) + '</b>!</p></div>'
      + '<span class="shrink-0 px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 text-xs font-black">🎁 +' + rs(c.bonus) + '</span>'
      + '</div>'
      + '<div class="rw-game-hud flex flex-wrap items-center justify-between gap-2 text-xs px-3 py-2 rounded-xl mb-2">'
      + '<span>Score: <b id="rwGameScore" class="font-black tabular-nums ' + (G.score >= c.target ? 'text-emerald-600' : '') + '">' + G.score + ' / ' + c.target + '</b></span>'
      + '<span id="rwGameGoalBadge" class="font-bold text-slate-500">' + (best ? ('Best: ' + best) : ('Goal: ' + c.target + ' pts')) + '</span>'
      + '<span>Time: <b id="rwGameTime" class="font-black tabular-nums">' + Math.max(0, Math.ceil(G.running ? G.timeLeft : c.duration)) + 's</b></span>'
      + '</div>'
      + statusBanner
      + '<div id="rwGameField" class="rw-game-stage relative overflow-hidden rounded-xl border select-none">'
      + (G.running ? '' : '<div class="rw-game-overlay absolute inset-0 grid place-items-center text-center p-4">'
        + '<div><div class="text-2xl mb-1">🍔 👑 🍕</div>'
        + '<p class="text-xs font-bold mb-2">' + (coolMs > 0 ? 'Play for fun while cooldown resets!' : ('Reach ' + c.target + ' points to unlock +' + rs(c.bonus))) + '</p>'
        + '<button type="button" data-rw-act="start" class="px-4 py-2 rounded-xl bg-orange-500 text-white font-black text-xs shadow hover:brightness-105 active:scale-95 transition">'
        + (G.roundDone ? 'Play Again 🔄' : (coolMs > 0 ? 'Play Practice ▶' : 'Start Mini-Game ▶')) + '</button></div></div>')
      + '</div>'
      + '<div class="mt-2 flex items-center justify-between gap-2">'
      + '<button type="button" id="rwGameClaimNow" data-rw-act="claim" class="' + (G.running && !G.practice && !G.claiming && G.score >= c.target && coolMs === 0 ? '' : 'hidden ') + 'px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-black text-xs">Goal reached! Claim +' + rs(c.bonus) + ' 🎉</button>'
      + (G.running ? '<button type="button" data-rw-act="stop" class="ml-auto px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 font-bold text-xs">Reset</button>' : '<span class="text-[11px] text-slate-400 ml-auto">' + (best ? ('High score: ' + best) : 'Tap fast on falling food!') + '</span>')
      + '</div>'
      + '</div>';
    if (G.running) bindStageEvents();
    updateGameHud();
  }

  function claimable() {
    var mCount = S.milestones.filter(function (m) { if (!m.active) return false; var p = progress(m); return !p.claimed && p.value >= Number(m.target); }).length;
    var gCount = (isGameEnabled() && msUntilNextReward() === 0) ? 1 : 0;
    return mCount + gCount;
  }

  /* ======================== STUDENT UI ======================== */
  var chip, modal;
  function mountChip() {
    if ($('rewardsBtn')) { chip = $('rewardsBtn'); return; }
    var slideTrack = $('cbHeaderSlideTrack');
    var anchor = $('walletBtn') || $('cartBtn');
    if (!slideTrack && (!anchor || !anchor.parentNode)) return;
    chip = document.createElement('button');
    chip.id = 'rewardsBtn'; chip.type = 'button'; chip.className = 'hidden relative px-3 py-2 rounded-xl bg-amber-50 text-amber-700 font-black text-sm whitespace-nowrap';
    chip.setAttribute('aria-label', 'Open my rewards');
    chip.innerHTML = '🏆 <span class="hidden sm:inline">Rewards</span><span id="rewardsDot" class="hidden absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px] font-black grid place-items-center">0</span>';
    chip.addEventListener('click', openModal);
    if (slideTrack) slideTrack.appendChild(chip);
    else anchor.parentNode.insertBefore(chip, anchor);
  }
  function mountModal() {
    if ($('rewardsModal')) { modal = $('rewardsModal'); return; }
    modal = document.createElement('div');
    modal.id = 'rewardsModal'; modal.className = 'hidden fixed inset-0 z-[85] modal-backdrop grid place-items-center p-4';
    modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-labelledby', 'rewardsTitle');
    modal.innerHTML = '<section class="modal-shell bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl max-h-[92vh] overflow-y-auto">'
      + '<div class="flex items-center justify-between mb-1"><h2 id="rewardsTitle" class="text-xl font-black">🏆 My Rewards</h2><button type="button" id="rewardsClose" class="w-9 h-9 rounded-xl bg-slate-100" aria-label="Close">×</button></div>'
      + '<p class="text-sm text-slate-500 mb-4">Order from the canteen or play the mini-game to unlock bonus rewards.</p>'
      + '<div id="rwGameCard" class="hidden mb-4"></div>'
      + '<div id="rewardsList" class="space-y-3"></div></section>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (e) {
      if (e.target === modal || e.target.id === 'rewardsClose') return closeModal();
      var gAct = e.target.closest && e.target.closest('[data-rw-act]');
      if (gAct) {
        var act = gAct.getAttribute('data-rw-act');
        if (act === 'start') return startGame();
        if (act === 'claim') return claimGameReward();
        if (act === 'stop') { stopGame(true); renderGameCard(); return; }
      }
      var b = e.target.closest && e.target.closest('[data-claim]'); if (b) claim(b);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) closeModal(); });
  }
  function openModal() { if (role() !== 'student') return; mountModal(); renderModal(); modal.classList.remove('hidden'); }
  function closeModal() { stopGame(false); if (modal) modal.classList.add('hidden'); }

  function claim(btn) {
    btn.disabled = true; btn.textContent = 'Claiming…';
    CBFn.call('claimReward', { milestoneId: btn.getAttribute('data-claim') }).then(function (r) {
      toast('🎉 ' + rs(r.bonus) + ' added to your wallet!');
    }).catch(function (e) { alert(e.message); btn.disabled = false; btn.textContent = 'Claim'; });
  }

  function renderModal() {
    if (!G.running || !isGameEnabled()) renderGameCard();
    var box = $('rewardsList'); if (!box) return;
    var list = S.milestones.filter(function (m) { return m.active; });
    if (!S.ready) { box.innerHTML = '<p class="text-sm text-slate-400 text-center py-4">Loading…</p>'; return; }
    if (!list.length) { box.innerHTML = '<p class="text-sm text-slate-400 text-center py-4">No milestone rewards are running right now.</p>'; return; }
    box.innerHTML = list.map(function (m) {
      var p = progress(m), target = Number(m.target), pct = Math.min(100, Math.round(p.value / target * 100)), done = p.value >= target;
      var left = m.metric === 'spend' ? rs(Math.max(0, target - p.value)) + ' more to go' : Math.max(0, target - p.value) + ' more order' + (target - p.value === 1 ? '' : 's') + ' to go';
      var action = p.claimed ? '<span class="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 font-bold text-sm">Claimed ✓</span>'
        : done ? '<button type="button" data-claim="' + esc(m.id) + '" class="px-4 py-2 rounded-xl bg-orange-500 text-white font-black text-sm">Claim</button>'
        : '<span class="text-xs font-bold text-slate-400">' + left + '</span>';
      return '<div class="border rounded-2xl p-4"><div class="flex items-start justify-between gap-3"><div class="min-w-0"><p class="font-black">' + esc(m.title) + '</p><p class="text-xs text-slate-500">' + esc(describe(m)) + '</p></div>'
        + '<span class="shrink-0 px-2 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-black">+' + rs(m.bonus) + '</span></div>'
        + '<div class="mt-3 h-2 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><div class="h-full rounded-full bg-orange-500" style="width:' + pct + '%"></div></div>'
        + '<div class="mt-3 flex items-center justify-between gap-3"><span class="text-xs text-slate-500">' + (m.metric === 'spend' ? rs(Math.min(p.value, target)) + ' / ' + rs(target) : Math.min(p.value, target) + ' / ' + target) + '</span>' + action + '</div></div>';
    }).join('');
  }

  /* ======================== ADMIN UI ======================== */
  var BTN = 'adminRewardsBtn', SEC = 'adminRewardsSection', editing = '';
  function mountAdmin() {
    if ($(BTN)) return;
    var hist = $('adminHistoryBtn'), histSec = $('adminHistorySection'); if (!hist || !histSec) return;
    var b = document.createElement('button');
    b.id = BTN; b.type = 'button'; b.className = 'admin-section-btn px-4 py-2 rounded-xl bg-white border font-bold text-sm'; b.textContent = '🏆 Rewards';
    hist.parentNode.appendChild(b);
    var s = document.createElement('section'); s.id = SEC; s.className = 'hidden mt-5'; s.style.display = 'none';
    s.innerHTML = '<div class="bg-white rounded-2xl border p-4 md:p-5">'
      + '<div id="rwGameAdmin" class="border rounded-2xl p-4 mb-5 bg-amber-50/60"></div>'
      + '<div class="mb-4"><h3 class="text-xl font-black">Milestone Rewards</h3><p class="text-sm text-slate-500">You decide the goals and the bonus. Students claim them from the 🏆 button and the money goes to their Campus Wallet.</p></div>'
      + '<form id="rwForm" class="grid grid-cols-1 sm:grid-cols-6 gap-3 border rounded-2xl p-4 mb-5 bg-slate-50" autocomplete="off">'
      + '<label class="sm:col-span-3 text-xs font-bold text-slate-500">Reward name<input id="rwTitle" maxlength="60" required placeholder="e.g. Lunch Regular" class="mt-1 w-full border rounded-xl px-3 py-2 text-sm font-normal text-slate-900 bg-white"></label>'
      + '<label class="sm:col-span-3 text-xs font-bold text-slate-500">Goal is based on<select id="rwMetric" class="mt-1 w-full border rounded-xl px-3 py-2 text-sm font-bold text-slate-900 bg-white"><option value="orders">Number of completed orders</option><option value="spend">Money spent (₹)</option></select></label>'
      + '<label class="sm:col-span-2 text-xs font-bold text-slate-500">Target<input id="rwTarget" type="number" min="1" step="1" required placeholder="10" class="mt-1 w-full border rounded-xl px-3 py-2 text-sm font-normal text-slate-900 bg-white"></label>'
      + '<label class="sm:col-span-2 text-xs font-bold text-slate-500">Bonus (₹ to wallet)<input id="rwBonus" type="number" min="1" max="1000" step="1" required placeholder="25" class="mt-1 w-full border rounded-xl px-3 py-2 text-sm font-normal text-slate-900 bg-white"></label>'
      + '<label class="sm:col-span-2 text-xs font-bold text-slate-500">How often<select id="rwPeriod" class="mt-1 w-full border rounded-xl px-3 py-2 text-sm font-bold text-slate-900 bg-white"><option value="month">Every month (resets on the 1st)</option><option value="lifetime">One time only</option></select></label>'
      + '<div class="sm:col-span-6 flex flex-wrap items-center gap-2"><button type="submit" id="rwSave" class="px-4 py-2 rounded-xl bg-slate-900 text-white font-black text-sm">Add milestone</button>'
      + '<button type="button" id="rwCancel" class="hidden px-4 py-2 rounded-xl bg-slate-200 font-bold text-sm">Cancel edit</button><span id="rwMsg" class="text-xs font-bold" role="status"></span></div></form>'
      + '<h4 class="font-black mb-2">Milestones</h4><div id="rwList" class="space-y-2 mb-6"></div>'
      + '<h4 class="font-black mb-2">Recent claims</h4><div class="overflow-x-auto"><table class="w-full text-sm min-w-[520px]"><thead><tr class="border-b text-left text-slate-500"><th class="py-3">When</th><th>Student</th><th>Reward</th><th>Period</th><th>Bonus</th></tr></thead><tbody id="rwClaims"></tbody></table></div>'
      + '<p id="rwNoClaims" class="hidden text-center text-slate-400 py-4">No rewards claimed yet.</p></div>';
    histSec.parentNode.insertBefore(s, histSec);
    b.addEventListener('click', openAdmin);
    $('rwForm').addEventListener('submit', function (e) { e.preventDefault(); saveMilestone(); });
    $('rwCancel').addEventListener('click', resetForm);
    s.addEventListener('click', function (e) {
      var gt = e.target.closest && e.target.closest('[data-rw-game]');
      if (gt) {
        var gact = gt.getAttribute('data-rw-game'), cur = gameCfg();
        if (gact === 'toggle') {
          saveGamePatch({ enabled: !cur.enabled }).then(function () {
            renderAdmin();
            var gm = $('rwGameAdminMsg'); if (gm) gm.textContent = (!cur.enabled ? 'Mini-Game Enabled ✓' : 'Mini-Game Disabled');
          });
        } else if (gact === 'save') {
          var target = clampInt($('rwGameTarget') && $('rwGameTarget').value, 3, 30, cur.target);
          var bonus = clampInt($('rwGameBonus') && $('rwGameBonus').value, 1, 500, cur.bonus);
          var duration = clampInt($('rwGameDuration') && $('rwGameDuration').value, 10, 30, cur.duration);
          var cooldownHours = clampInt($('rwGameCooldown') && $('rwGameCooldown').value, 1, 168, cur.cooldownHours);
          saveGamePatch({ target: target, bonus: bonus, duration: duration, cooldownHours: cooldownHours }).then(function () {
            renderAdmin();
            var gm = $('rwGameAdminMsg'); if (gm) gm.textContent = 'Game rules saved ✓';
          });
        }
        return;
      }
      var t = e.target.closest && e.target.closest('[data-rw]'); if (!t) return;
      var id = t.getAttribute('data-id'), act = t.getAttribute('data-rw'), m = S.milestones.filter(function (x) { return x.id === id; })[0]; if (!m) return;
      if (act === 'toggle') db().collection('rewardMilestones').doc(id).update({ active: !m.active }).catch(function (er) { alert(errText(er)); });
      if (act === 'edit') loadForm(m);
      if (act === 'delete' && confirm('Delete "' + m.title + '"? Rewards students already claimed stay in their wallets.')) db().collection('rewardMilestones').doc(id).delete().catch(function (er) { alert(errText(er)); });
    });
    document.addEventListener('click', function (e) { var o = e.target.closest && e.target.closest('.admin-section-btn'); if (o && o.id !== BTN) hideAdmin(); });
    if (typeof window.openAdminSection === 'function') { var orig = window.openAdminSection; window.openAdminSection = function () { hideAdmin(); return orig.apply(this, arguments); }; }
  }
  function hideAdmin() { var s = $(SEC); if (s) { s.classList.add('hidden'); s.style.display = 'none'; } }
  function openAdmin() {
    if (role() !== 'admin') return;
    Array.prototype.forEach.call($('adminView').children, function (el) { if (el.tagName === 'SECTION' && el.id !== SEC) { el.classList.add('hidden'); el.style.display = 'none'; } });
    document.querySelectorAll('.admin-section-btn').forEach(function (x) { x.classList.remove('bg-slate-900', 'text-white'); x.classList.add('bg-white', 'border'); });
    var b = $(BTN); b.classList.remove('bg-white', 'border'); b.classList.add('bg-slate-900', 'text-white');
    var s = $(SEC); s.classList.remove('hidden'); s.style.display = 'block';
    start(); renderAdmin();
  }
  function msg(t, bad) { var el = $('rwMsg'); if (!el) return; el.textContent = t; el.className = 'text-xs font-bold ' + (bad ? 'text-red-600' : 'text-emerald-600'); }
  function resetForm() {
    editing = ''; $('rwForm').reset(); $('rwSave').textContent = 'Add milestone'; $('rwCancel').classList.add('hidden');
  }
  function loadForm(m) {
    editing = m.id; $('rwTitle').value = m.title; $('rwMetric').value = m.metric; $('rwTarget').value = m.target; $('rwBonus').value = m.bonus; $('rwPeriod').value = m.period;
    $('rwSave').textContent = 'Save changes'; $('rwCancel').classList.remove('hidden'); $('rwTitle').focus();
  }
  function saveMilestone() {
    var d = db(); if (!d || role() !== 'admin') return;
    var data = {
      title: $('rwTitle').value.trim(), metric: $('rwMetric').value, target: Math.floor(Number($('rwTarget').value)),
      bonus: Math.floor(Number($('rwBonus').value)), period: $('rwPeriod').value
    };
    if (!data.title || !(data.target >= 1) || !(data.bonus >= 1) || data.bonus > 1000) return msg('Enter a name, a target of at least 1 and a bonus between ₹1 and ₹1000.', true);
    var ref = editing ? d.collection('rewardMilestones').doc(editing) : d.collection('rewardMilestones').doc();
    var stamp = firebase.firestore.FieldValue.serverTimestamp();
    if (!editing) { data.active = true; data.createdAt = stamp; }
    data.updatedAt = stamp;
    $('rwSave').disabled = true;
    ref.set(data, { merge: true }).then(function () { msg(editing ? 'Saved ✓' : 'Milestone added ✓'); resetForm(); })
      .catch(function (e) { msg(errText(e), true); }).then(function () { var b = $('rwSave'); if (b) b.disabled = false; });
  }
  function renderAdminGame() {
    var box = $('rwGameAdmin'); if (!box) return;
    if (document.activeElement && box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    var c = gameCfg();
    box.innerHTML = '<div class="flex flex-wrap items-center justify-between gap-3 mb-3">'
      + '<div><h4 class="font-black text-base flex items-center gap-2">🎮 Reward Mini-Game (Snack Catch) '
      + '<span class="px-2 py-0.5 rounded-full text-xs font-black ' + (c.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600') + '">' + (c.enabled ? 'Enabled' : 'Disabled') + '</span></h4>'
      + '<p class="text-xs text-slate-500">Students catch falling snacks inside 🏆 Rewards to win a reward bonus.</p></div>'
      + '<button type="button" data-rw-game="toggle" class="px-3.5 py-2 rounded-xl font-black text-xs ' + (c.enabled ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-emerald-600 text-white') + '">'
      + (c.enabled ? 'Disable Mini-Game' : 'Enable Mini-Game') + '</button></div>'
      + '<div class="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">'
      + '<label class="text-xs font-bold text-slate-600">Target score<input id="rwGameTarget" type="number" min="3" max="30" value="' + c.target + '" class="mt-1 w-full border rounded-xl px-2.5 py-1.5 text-sm bg-white text-slate-900"></label>'
      + '<label class="text-xs font-bold text-slate-600">Bonus (₹)<input id="rwGameBonus" type="number" min="1" max="500" value="' + c.bonus + '" class="mt-1 w-full border rounded-xl px-2.5 py-1.5 text-sm bg-white text-slate-900"></label>'
      + '<label class="text-xs font-bold text-slate-600">Time (sec)<input id="rwGameDuration" type="number" min="10" max="30" value="' + c.duration + '" class="mt-1 w-full border rounded-xl px-2.5 py-1.5 text-sm bg-white text-slate-900"></label>'
      + '<label class="text-xs font-bold text-slate-600">Cooldown (hrs)<input id="rwGameCooldown" type="number" min="1" max="168" value="' + c.cooldownHours + '" class="mt-1 w-full border rounded-xl px-2.5 py-1.5 text-sm bg-white text-slate-900"></label>'
      + '<div class="col-span-2 sm:col-span-1 flex items-center gap-2"><button type="button" data-rw-game="save" class="w-full px-3 py-2 rounded-xl bg-slate-900 text-white font-black text-xs">Save</button></div>'
      + '</div><p id="rwGameAdminMsg" class="text-xs font-bold text-emerald-700 mt-2" role="status"></p>';
  }
  function renderAdmin() {
    var s = $(SEC); if (!s || s.classList.contains('hidden') || role() !== 'admin') return;
    renderAdminGame();
    var counts = {}; S.claims.forEach(function (c) { counts[c.milestoneId] = (counts[c.milestoneId] || 0) + 1; });
    $('rwList').innerHTML = S.milestones.length ? S.milestones.map(function (m) {
      return '<div class="flex flex-wrap items-center justify-between gap-3 border rounded-xl p-3 ' + (m.active ? '' : 'opacity-60') + '"><div class="min-w-0"><b>' + esc(m.title) + '</b>'
        + '<p class="text-xs text-slate-500">' + esc(describe(m)) + ' → <b class="text-slate-900">+' + rs(m.bonus) + '</b> • ' + (counts[m.id] || 0) + ' claimed</p></div>'
        + '<div class="flex items-center gap-2"><button type="button" data-rw="toggle" data-id="' + esc(m.id) + '" class="px-3 py-1.5 rounded-lg font-bold text-sm ' + (m.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600') + '">' + (m.active ? 'Active' : 'Paused') + '</button>'
        + '<button type="button" data-rw="edit" data-id="' + esc(m.id) + '" class="px-3 py-1.5 rounded-lg bg-slate-100 font-bold text-sm">Edit</button>'
        + '<button type="button" data-rw="delete" data-id="' + esc(m.id) + '" class="px-3 py-1.5 rounded-lg bg-red-50 text-red-600 font-bold text-sm">Delete</button></div></div>';
    }).join('') : '<p class="text-sm text-slate-400">No milestones yet. Add your first one above.</p>';
    $('rwNoClaims').classList.toggle('hidden', S.claims.length > 0);
    $('rwClaims').innerHTML = S.claims.map(function (c) {
      return '<tr class="history-row border-b last:border-0"><td class="py-3 text-xs text-slate-500 whitespace-nowrap">' + esc(when(c.claimedAt)) + '</td><td class="font-bold">' + esc(c.studentName || 'Student') + '</td><td>' + esc(c.title) + '</td><td>' + (c.period === 'all' ? 'One-time' : esc(c.period)) + '</td><td class="font-black text-emerald-600">+' + rs(c.amount) + '</td></tr>';
    }).join('');
  }

  /* ---------- wiring ---------- */
  function refresh() {
    var isStudent = role() === 'student'; mountChip();
    if (chip) {
      chip.classList.toggle('hidden', !isStudent);
      var n = isStudent ? claimable() : 0, dot = $('rewardsDot'); if (dot) { dot.textContent = n; dot.classList.toggle('hidden', !n); }
    }
    if (modal && !modal.classList.contains('hidden')) renderModal();
    if (role() === 'admin') renderAdmin();
    if (!isStudent) closeModal();
  }
  function sync() { mountChip(); mountAdmin(); start(); refresh(); }
  function boot() {
    mountChip(); mountAdmin();
    ['loginView', 'logoutBtn'].forEach(function (id) { var el = $(id); if (el && window.MutationObserver) new MutationObserver(function () { setTimeout(sync, 60); }).observe(el, { attributes: true, attributeFilter: ['class'] }); });
    if (window.firebase && firebase.apps && firebase.apps.length) firebase.auth().onAuthStateChanged(function () { setTimeout(sync, 250); });
    setInterval(function () { if (!document.hidden) sync(); }, 8000); sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();

  window.CBRewards = {
    open: openModal,
    refresh: refresh,
    isGameEnabled: isGameEnabled,
    get milestones() { return S.milestones; },
    progress: progress,
    describe: describe
  };
})();
