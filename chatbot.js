/* ==========================================================================
   CampusBite Chatbot — chatbot.js
   A floating 💬 assistant on every page. It works out of the box (no server, free) and answers
   from your live data: menu, prices, stock, canteen timings, the student's wallet, orders and rewards.
   Admin can switch it on/off, change its icon and teach it answers (Admin > Chatbot tab).
   Optional AI: set AI_ENABLED = true after deploying the askCampusBite Cloud Function and it will
   answer everything else with Claude (the API key stays on the server, never in this file).
   Load last, after wallet.js, rewards.js and cb-functions.js.
   ========================================================================== */
(function () {
  'use strict';
  if (window.CBChat) return;

  var AI_ENABLED = false;          // true = unknown questions go to the askCampusBite Cloud Function
  var BOT_NAME = 'CampusBite Assistant';   // default name; the admin can change it in Admin > Chatbot
  var DEFAULT_FALLBACK = 'I am not sure about that one 🤔. Try asking about the <b>menu</b>, a food\'s <b>price</b>, <b>canteen timings</b>, your <b>order</b> or <b>wallet</b> — or use the <b>Help / Report</b> tab to reach the admin.';
  var CFG = { enabled: true, name: '', icon: '💬', iconType: 'emoji', greeting: '', fallback: '' };   // filled from Firestore chatbotConfig/settings
  var TRAIN = [];                                                                                     // filled from Firestore chatbotTraining
  function botName() { return CFG.name || BOT_NAME; }

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rs(n) { return '₹' + (Math.round(Number(n || 0) * 100) / 100); }
  function role() { try { return typeof currentRole === 'string' ? currentRole : ''; } catch (e) { return ''; } }
  function G(name) { try { return (0, eval)('typeof ' + name + '!=="undefined"?' + name + ':undefined'); } catch (e) { return undefined; } }
  function arr(name) { var v = G(name); return Array.isArray(v) ? v : []; }
  function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9₹ ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  function stem(w) {
    w = String(w || '');
    if (w.length > 4 && w.slice(-3) === 'ies') return w.slice(0, -3) + 'y';
    if (w.length > 4 && w.slice(-2) === 'es') return w.slice(0, -2);
    if (w.length > 3 && w.slice(-1) === 's' && w.slice(-2) !== 'ss') return w.slice(0, -1);
    return w;
  }
  function editDist(a, b) {
    var m = a.length, n = b.length, i, j, pprev = null, prevRow = [], curRow;
    if (Math.abs(m - n) > 2) return 99;
    for (j = 0; j <= n; j++) prevRow[j] = j;
    for (i = 1; i <= m; i++) {
      curRow = [i];
      for (j = 1; j <= n; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        var val = Math.min(prevRow[j] + 1, curRow[j - 1] + 1, prevRow[j - 1] + cost);
        if (i > 1 && j > 1 && pprev && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) {
          val = Math.min(val, pprev[j - 2] + 1);
        }
        curRow[j] = val;
      }
      pprev = prevRow;
      prevRow = curRow;
    }
    return prevRow[n];
  }
  function tokenHit(w, tokens) {
    var sw = stem(w);
    return tokens.some(function (t) {
      var st = stem(t);
      if (st === sw || t === w) return true;
      if (sw.length >= 5 && st.length >= 5 && (st.indexOf(sw) === 0 || sw.indexOf(st) === 0)) return true;
      var minLen = Math.min(sw.length, st.length);
      var maxD = minLen >= 7 ? 2 : (minLen >= 5 ? 1 : 0);
      return maxD > 0 && editDist(sw, st) <= maxD;
    });
  }
  function has(q, words) {
    var tokens = q ? q.split(' ') : [];
    return words.some(function (w) {
      var nw = norm(w);
      if (!nw) return false;
      if ((' ' + q + ' ').indexOf(' ' + nw + ' ') >= 0) return true;
      if (nw.indexOf(' ') >= 0) return nw.split(' ').every(function (p) { return tokenHit(p, tokens); });
      if (nw.length > 4 && q.indexOf(nw) >= 0) return true;
      return tokenHit(nw, tokens);
    });
  }

  /* ---------------- knowledge from the live page ---------------- */
  function foods() { return arr('menu').filter(function (m) { return m && m.name; }); }
  function inStock(m) { return Number(m.qty || 0) > 0; }
  function pr(m) { try { return typeof effPrice === 'function' ? effPrice(m) : Number(m.price); } catch (e) { return Number(m.price); } }   // clearance-aware price
  function onSale(m) { try { return typeof saleOn === 'function' && saleOn(m); } catch (e) { return false; } }
  function findFoods(q) {
    var tokens = q ? q.split(' ') : [];
    var scored = [];
    foods().forEach(function (m) {
      var n = norm(m.name), cat = norm(m.cat || m.category || ''), score = 0;
      if (q.indexOf(n) >= 0) score = 120 + n.length;
      else {
        n.split(' ').forEach(function (w) { if (w.length > 2 && tokenHit(w, tokens)) score += w.length * 2; });
        if (cat && cat.split(' ').some(function (c) { return c.length > 2 && tokenHit(c, tokens); })) score += 5;
      }
      if (score >= 4) scored.push({ item: m, score: score });
    });
    scored.sort(function (a, b) { return b.score - a.score || (inStock(b.item) ? 1 : 0) - (inStock(a.item) ? 1 : 0); });
    return scored.map(function (x) { return x.item; });
  }
  function findFood(q) { return findFoods(q)[0] || null; }
  function foodLine(m) {
    return esc(m.name) + ' — <b>' + rs(pr(m)) + '</b>'
      + (onSale(m) ? ' 🔥 ' + Number(m.salePct) + '% off (was ' + rs(m.price) + ')' : '')
      + (m.time ? ' • ~' + esc(m.time) + 'm' : '')
      + (inStock(m) ? '' : ' (sold out)')
      + (m.shopName && foods().some(function (x) { return x.shopName && x.shopName !== m.shopName; }) ? ' • ' + esc(m.shopName) : '');
  }
  function activeShops() {
    var seen = {}, list = [];
    foods().forEach(function (m) {
      var s = String(m.shopName || '').trim();
      if (s && !seen[s.toLowerCase()]) { seen[s.toLowerCase()] = 1; list.push(s); }
    });
    return list;
  }

  function timings() {
    try {
      var w = typeof allServiceWindows === 'function' ? allServiceWindows() : [];
      var open = typeof isCanteenOpenNow === 'function' ? isCanteenOpenNow() : null;
      var fmt = function (t) { return esc(String(t)); };
      var times = w.map(function (x) { return fmt(x.start) + ' – ' + fmt(x.end) + (x.label ? ' (' + esc(x.label) + ')' : ''); }).join('<br>');
      return (open === null ? '' : (open ? '🟢 The canteen is <b>open now</b>.' : '🔴 The canteen is <b>closed</b> right now.')) + (times ? '<br>Ordering times:<br>' + times : '');
    } catch (e) { return 'Please check the banner at the top of the menu for today\'s ordering times.'; }
  }
  function myOrders() {
    var uid = G('currentUser') && G('currentUser').uid;
    return arr('myPurchases').filter(function (o) { return o && (!uid || o.studentId === uid); }).sort(function (a, b) {
      var t = function (o) { var v = o.createdAt; var d = v && v.toDate ? v.toDate() : (v ? new Date(v) : null); return d ? d.getTime() : 0; };
      return t(b) - t(a);
    });
  }

  /* ---------------- intents ---------------- */
  var CHIPS = ['What is on the menu?', 'Clearance deals', 'Under ₹50', 'Fastest items', 'Is the canteen open?', 'Where is my order?', 'My wallet balance', 'My rewards'];

  function answer(raw, asRole) {
    var q = norm(raw), r = asRole || role(), cmd = String(raw || '').trim().toLowerCase();
    if (!q) return { html: 'Type a question and I will help!' };
    if (cmd === '/clear') return { html: 'Chat refreshed! Ask me anything about the menu, orders, timings, wallet or rewards.', clear: true };
    if (cmd === '/menu') return answer('what is on the menu', r);
    if (cmd === '/deals' || cmd === '/offers') return answer('clearance deals', r);
    if (cmd === '/open' || cmd === '/timings') return answer('is the canteen open', r);
    if (cmd === '/order' || cmd === '/orders') return answer('where is my order', r);
    if (cmd === '/wallet') return answer('my wallet balance', r);
    if (cmd === '/rewards') return answer('my rewards', r);
    if (cmd === '/shops') return answer('which shops are open', r);
    if (cmd === '/help') return answer('what can you do', r);

    var tr = trainedAnswer(raw, q, asRole);       // answers taught by the admin win over the built-in ones
    if (tr) return tr;

    /* 1. Greetings & conversational replies */
    if (has(q, ['hi', 'hello', 'hey', 'hii', 'helo', 'namaste', 'vanakkam', 'good morning', 'good afternoon', 'good evening', 'sup']) && q.split(' ').length <= 4) {
      var nm = G('currentUser') && G('currentUser').name ? ' ' + esc(String(G('currentUser').name).split(' ')[0]) : '';
      return { html: 'Hi' + nm + '! 👋 I am the ' + esc(botName()) + '. Ask me about food prices, stock, prep time, ordering hours, your orders, wallet or rewards!' };
    }
    if (has(q, ['how are you', 'how r u', 'whats up', 'what is up']))
      return { html: 'Doing great and ready to help with your food order! 😄 Try asking for today\'s <b>menu</b>, <b>deals</b> or <b>cheapest snacks</b>.' };
    if (has(q, ['thanks', 'thank you', 'thx', 'tnx', 'nandri', 'ty']))
      return { html: 'You are welcome! 😊 Enjoy your meal.' };
    if (has(q, ['ok', 'okay', 'cool', 'nice', 'great', 'awesome', 'good', 'super']) && q.split(' ').length <= 3)
      return { html: 'Awesome! Let me know if you need anything else from the canteen. 🍽️' };
    if (has(q, ['bye', 'goodbye', 'see you', 'cya']))
      return { html: 'Bye! See you at the canteen counter. 👋' };

    /* 2. Direct token search (e.g. "CB-104" or "token #12") */
    var tokMatch = String(raw || '').match(/\b(cb[-\s]?\d{2,6}|#\d{2,6})\b/i);
    if (tokMatch && r === 'student') {
      var needle = tokMatch[1].replace(/[^a-z0-9]/gi, '').toLowerCase();
      var hit = myOrders().filter(function (x) { return String(x.token || '').replace(/[^a-z0-9]/gi, '').toLowerCase().indexOf(needle) >= 0; })[0];
      if (hit) {
        return { html: 'Order <b>' + esc(hit.token) + '</b> is currently <b>' + esc(hit.status) + '</b>' + (hit.status === 'Ready' ? ' 🔔 Collect from <b>' + esc(hit.counter || 'the counter') + '</b>' : '') + ' • ' + rs(hit.total) + '.' };
      }
    }

    /* 3. Wallet, Top-up & Refunds */
    if (has(q, ['add money', 'top up', 'topup', 'recharge', 'load money', 'add balance', 'add cash', 'deposit']))
      return { html: window.CBWallet && CBWallet.allowTopUp === false
        ? 'To add money, visit the canteen counter. The admin will credit your wallet and it appears right away.'
        : 'Tap the 👛 wallet button at the top, enter an amount (or choose a quick amount) and press <b>Add</b>. You can also add funds at the canteen counter.' };
    if (has(q, ['wallet', 'balance', 'money left', 'history'])) {
      if (r !== 'student') return { html: 'Wallet balances are shown to students after they sign in.' };
      return { html: 'Your Campus Wallet balance is <b>' + rs(window.CBWallet ? CBWallet.balance : 0) + '</b>. Tap the 👛 button in the header anytime to view transactions or top up.' };
    }
    if (has(q, ['refund', 'money back', 'deducted']))
      return { html: 'Refunds for cancelled wallet orders are credited directly back to your <b>Campus Wallet</b> — check the “Refund” entry inside the 👛 wallet history.' };

    /* 4. Rewards & Milestones */
    if (has(q, ['reward', 'milestone', 'bonus', 'claim'])) {
      var ms = window.CBRewards ? CBRewards.milestones.filter(function (m) { return m.active; }) : [];
      if (!ms.length) return { html: 'There are no milestone rewards running right now. Check again soon! 🏆' };
      return { html: 'Current rewards 🏆<br>' + ms.map(function (m) {
        var line = '• <b>' + esc(m.title) + '</b>: ' + esc(CBRewards.describe(m)) + ' → +' + rs(m.bonus);
        if (r === 'student') { var p = CBRewards.progress(m); line += p.claimed ? ' ✅ claimed' : ' (' + Math.min(p.value, m.target) + '/' + m.target + (m.metric === 'spend' ? ' ₹' : '') + ')'; }
        return line;
      }).join('<br>') + (r === 'student' ? '<br>Open the 🏆 button in the top bar to claim!' : '') };
    }

    /* 5. Orders, Tracking, Token Pickup & Reviews */
    if (has(q, ['order', 'token', 'track', 'status', 'ready', 'preparing', 'collect', 'pickup', 'pick up', 'counter', 'my food']) && !has(q, ['how to order', 'place order'])) {
      if (r !== 'student') return { html: 'Students track orders & pickup tokens in the <b>📦 My Orders</b> tab. Shop Owners manage incoming orders in Kitchen.' };
      var o = myOrders();
      if (!o.length) return { html: 'You have no orders yet! Pick items from <b>🍽️ Order Food</b>, open 🛍️ Cart to checkout, and your pickup token will show up in <b>📦 My Orders</b>.' };
      var active = o.filter(function (x) { return ['Preparing', 'Ready', 'Confirmed', 'Accepted'].indexOf(x.status) >= 0; });
      var show = (active.length ? active : o.slice(0, 1)).slice(0, 3);
      return { html: (active.length ? 'Your active order' + (active.length > 1 ? 's' : '') + ':' : 'Your latest order:') + '<br>' + show.map(function (x) {
        return '• <b>' + esc(x.token) + '</b> — <b>' + esc(x.status) + '</b>' + (x.status === 'Ready' ? ' 🔔 collect from ' + esc(x.counter || 'the counter') : '') + ' • ' + rs(x.total);
      }).join('<br>') + '<br>Open <b>📦 My Orders</b> for full details and your pickup token.' };
    }
    if (has(q, ['cancel', 'cancellation']))
      return { html: 'To cancel an order, please visit the canteen counter right away before preparation finishes. Cancelled wallet orders are refunded to your Campus Wallet.' };
    if (has(q, ['review', 'rating', 'rate', 'stars', 'feedback']))
      return { html: 'Once an order is marked <b>Completed</b>, go to <b>📦 My Orders</b> and tap to rate & review your food! ⭐' };

    /* 6. Ordering Guide, Cart, Parcel/Dine-in & Coupons */
    if (has(q, ['how to order', 'place order', 'how it works', 'how does this work', 'cart', 'checkout']) || (has(q, ['buy', 'add item']) && !findFood(q)))
      return { html: 'Ordering is quick! 🛍️<br>1. Browse <b>🍽️ Order Food</b> and tap <b>Add</b>.<br>2. Open the <b>🛍️ Cart</b> icon at the top right.<br>3. Apply any coupon, choose <b>Dine-in</b> or <b>Parcel</b>, and pay with <b>Campus Wallet</b> or <b>UPI</b>.<br>4. Watch your token status in <b>📦 My Orders</b>!' };
    if (has(q, ['parcel', 'takeaway', 'take away', 'dine in', 'dine', 'packing', 'express fee', 'fee', 'charge'])) {
      var pf = Number(G('parcelFee') || 0);
      return { html: 'At checkout you can choose <b>Dine-in</b> (small express fee) or <b>Parcel</b>' + (pf > 0 ? ' (current parcel charge: <b>' + rs(pf) + '</b>)' : ' (a small packing fee may apply)') + '.' };
    }
    if (has(q, ['coupon', 'promo', 'discount code', 'voucher', 'code'])) {
      var cps = arr('coupons').filter(function (c) { return c && c.code && c.active !== false; });
      return { html: 'Enter a coupon code inside your <b>🛍️ Cart</b> before paying — active coupons also appear there as tap-to-apply chips!' + (cps.length ? '<br>Active codes: ' + cps.slice(0, 5).map(function (c) { return '<b>' + esc(c.code) + '</b>'; }).join(', ') : '') };
    }
    if (has(q, ['pay', 'payment', 'upi', 'cash', 'gpay', 'phonepe', 'card', 'net banking']))
      return { html: 'You can pay using your <b>Campus Wallet</b> (instant) or <b>UPI / Net Banking</b> at checkout.' };

    /* 7. Canteen Timings & Shops */
    if (has(q, ['shop', 'shops', 'stall', 'stalls', 'canteen list', 'which canteen', 'vendor', 'vendors', 'kitchen'])) {
      var sh = activeShops();
      return { html: sh.length ? 'Active canteens/shops right now: <b>' + sh.map(esc).join('</b>, <b>') + '</b>. Ask me about any item or shop!' : 'All menu items are served from ' + esc((typeof getDefaultFoodShop === 'function' ? getDefaultFoodShop().name : 'abcltd')) + '.' };
    }
    if (has(q, ['open', 'close', 'closed', 'timing', 'timings', 'time', 'hours', 'when', 'break', 'schedule']) && !findFood(q))
      return { html: timings() };

    /* 8. Clearance, Price Ranges, Speed, Sold Out & Favorites */
    if (has(q, ['clearance', 'sale', 'deal', 'deals', 'discounted', 'offer', 'offers']) && !has(q, ['milestone'])) {
      var cl = foods().filter(function (m) { return inStock(m) && onSale(m); });
      if (!cl.length) return { html: 'There are no clearance deals right now. Check back soon! 🔥' };
      return { html: 'Clearance deals 🔥<br>' + cl.slice(0, 8).map(function (m) { return '• ' + foodLine(m); }).join('<br>') };
    }
    if (has(q, ['fast', 'quick', 'quickest', 'less time', 'hurry', 'prep time', 'how long', 'wait'])) {
      var specificFood = findFood(q);
      if (specificFood && specificFood.time) {
        return { html: '<b>' + esc(specificFood.name) + '</b> usually takes about <b>' + esc(specificFood.time) + ' mins</b> to prepare (' + (inStock(specificFood) ? 'in stock' : 'currently sold out') + '). ⏱️' };
      }
      var timed = foods().filter(function (m) { return inStock(m) && Number(m.time) > 0; }).sort(function (a, b) { return Number(a.time) - Number(b.time); });
      if (!timed.length) return { html: 'Most freshly prepared items take around <b>5–15 minutes</b>. Check each menu card for exact prep times!' };
      return { html: 'Fastest in-stock items ⏱️<br>' + timed.slice(0, 5).map(function (m) { return '• ' + foodLine(m); }).join('<br>') };
    }
    if (has(q, ['sold out', 'out of stock', 'unavailable', 'finished', 'ran out', 'not available'])) {
      var out = foods().filter(function (m) { return !inStock(m); });
      if (!out.length) return { html: 'Great news — everything on the menu is currently <b>in stock</b>! 🎉' };
      return { html: 'Currently sold out (' + out.length + '):<br>' + out.slice(0, 10).map(function (m) { return '• ' + esc(m.name); }).join('<br>') };
    }
    if (has(q, ['favorite', 'favorites', 'favourite', 'favourites', 'liked', 'saved'])) {
      var fv = G('favs');
      var favList = fv && typeof fv.has === 'function' ? foods().filter(function (m) { return fv.has(m.id); }) : [];
      if (!favList.length) return { html: 'Tap the ❤️ heart on any dish card to save your favorites! Once saved, I can list them for you here.' };
      return { html: 'Your ❤️ favorites:<br>' + favList.slice(0, 8).map(function (m) { return '• ' + foodLine(m); }).join('<br>') };
    }
    var nums = raw.match(/\d{2,4}/g);
    if (has(q, ['cheapest', 'lowest', 'budget', 'cheap', 'under', 'below', 'less than', 'within', 'between', 'expensive', 'costliest'])) {
      var desc = has(q, ['expensive', 'costliest']);
      var list = foods().filter(inStock).sort(function (a, b) { return desc ? (pr(b) - pr(a)) : (pr(a) - pr(b)); });
      var lo = nums && nums.length >= 2 ? Math.min(Number(nums[0]), Number(nums[1])) : 0;
      var hi = nums ? Number(nums[nums.length - 1]) : 0;
      if (nums && nums.length >= 2) list = list.filter(function (m) { return pr(m) >= lo && pr(m) <= Math.max(Number(nums[0]), Number(nums[1])); });
      else if (hi && !desc) list = list.filter(function (m) { return pr(m) <= hi; });
      if (!list.length) return { html: hi ? 'I could not find in-stock items in that price range.' : 'Nothing is in stock right now.' };
      var title = nums && nums.length >= 2 ? 'In stock between ' + rs(lo) + ' and ' + rs(Math.max(Number(nums[0]), Number(nums[1]))) + ':'
        : (hi && !desc ? 'In stock under ' + rs(hi) + ':' : (desc ? 'Premium items:' : 'Cheapest items right now:'));
      return { html: title + '<br>' + list.slice(0, 6).map(function (m) { return '• ' + foodLine(m); }).join('<br>') };
    }
    if (has(q, ['recommend', 'suggest', 'popular', 'best', 'what should i eat', 'hungry', 'craving'])) {
      var picks = foods().filter(inStock);
      if (!picks.length) return { html: 'Everything is sold out at the moment. Please check again later.' };
      picks = picks.slice().sort(function (a, b) { return (onSale(b) ? 1 : 0) - (onSale(a) ? 1 : 0) || (Math.random() - 0.5); }).slice(0, 3);
      return { html: 'Tasty picks for you right now 😋<br>' + picks.map(function (m) { return '• ' + foodLine(m); }).join('<br>') };
    }

    /* 9. Specific Foods & Categories */
    var matchedFoods = findFoods(q);
    if (matchedFoods.length && !has(q, ['all items', 'everything', 'full menu'])) {
      if (matchedFoods.length === 1 || norm(matchedFoods[0].name) === q || q.indexOf(norm(matchedFoods[0].name)) >= 0) {
        var f = matchedFoods[0];
        return { html: '<b>' + esc(f.name) + '</b> costs <b>' + rs(pr(f)) + '</b>' + (onSale(f) ? ' 🔥 (clearance, was ' + rs(f.price) + ')' : '') + (inStock(f) ? ' and is <b>in stock</b>' + (Number(f.qty) <= 10 ? ' (only ' + Number(f.qty) + ' left!)' : '') : ' (currently <b>sold out</b>)') + (f.time ? ' • ~' + esc(f.time) + ' mins' : '') + (f.shopName ? '<br>Canteen: ' + esc(f.shopName) : '') };
      }
      return { html: 'Matching items (' + matchedFoods.length + '):<br>' + matchedFoods.slice(0, 8).map(function (m) { return '• ' + foodLine(m); }).join('<br>') };
    }

    if (has(q, ['menu', 'food', 'eat', 'available', 'items', 'snacks', 'meals', 'drinks', 'beverages', 'desserts', 'lunch', 'breakfast', 'what do you have', 'what do you sell'])) {
      var av = foods().filter(inStock);
      if (!av.length) return { html: 'The menu is empty or sold out right now. Please check again later.' };
      return { html: 'Available now (' + av.length + ' items):<br>' + av.slice(0, 12).map(function (m) { return '• ' + foodLine(m); }).join('<br>') + (av.length > 12 ? '<br>…and ' + (av.length - 12) + ' more on the <b>🍽️ Order Food</b> page.' : '') };
    }

    /* 10. Profile, Theme, Account & Support */
    if (has(q, ['theme', 'dark mode', 'light mode', 'wok', 'classic theme', 'look', 'color']))
      return { html: 'You can switch between <b>Classic</b>, <b>Campus Bite</b>, and <b>Liquid Glass</b> themes (plus Light/Dark mode where enabled) in your Profile settings! 🎨' };
    if (has(q, ['profile', 'account', 'my name', 'details']))
      return { html: 'Tap your profile chip in the top header to view your account details and theme preferences.' };
    if (has(q, ['password', 'login', 'sign in', 'locked', 'forgot']))
      return { html: 'If you need a password or account reset, please contact the canteen administrator. Never share your password with anyone — including me! 🔒' };
    if (has(q, ['help', 'problem', 'complaint', 'report', 'issue', 'contact', 'support', 'wrong', 'missing']))
      return { html: 'Open the <b>Help / Report</b> tab in the top bar to send an issue directly to the admin. Include your order token number for faster help!' };
    if (has(q, ['who are you', 'your name', 'what can you do', 'capabilities', 'features', 'commands', 'campusbite']))
      return { html: 'I am the <b>' + esc(botName()) + '</b> 🤖!<br>Ask me about:<br>• Food prices, stock, prep time & deals<br>• Items under a budget (e.g. <i>"under 50"</i>)<br>• Canteen open timings & active shops<br>• Your order token/status, wallet balance, coupons & rewards' };
    return null;
  }

  function aiContext() {
    var parts = [];
    var f = foods().slice(0, 60).map(function (m) { return m.name + ' ' + rs(pr(m)) + (onSale(m) ? ' CLEARANCE ' + Number(m.salePct) + '% off' : '') + (inStock(m) ? ' in stock' : ' sold out') + (m.shopName ? ' (' + m.shopName + ')' : ''); });
    if (f.length) parts.push('MENU: ' + f.join('; '));
    try { parts.push('TIMINGS: ' + timings().replace(/<br>/g, ' ').replace(/<[^>]+>/g, '')); } catch (e) {}
    if (role() === 'student') {
      if (window.CBWallet && CBWallet.loaded) parts.push('STUDENT WALLET BALANCE: ' + rs(CBWallet.balance));
      var o = myOrders().slice(0, 3).map(function (x) { return x.token + ' ' + x.status + ' ' + rs(x.total); });
      if (o.length) parts.push('STUDENT RECENT ORDERS: ' + o.join('; '));
    }
    parts.push('PAYMENTS: Campus Wallet or UPI. Dine-in has a small express fee; parcel may have a charge. Cancellations are handled at the counter; wallet orders are refunded to the wallet. Problems: Help / Report tab.');
    return parts.join('\n');
  }

  /* ---------------- admin-trained answers (Admin ▸ 🤖 Chatbot) ---------------- */
  function audienceOk(t, r) { return !t.audience || t.audience === 'all' || t.audience === r; }
  function menuList() {
    var av = foods().filter(inStock);
    if (!av.length) return 'Nothing is in stock right now.';
    return av.slice(0, 10).map(function (m) { return '• ' + foodLine(m); }).join('<br>') + (av.length > 10 ? '<br>…and ' + (av.length - 10) + ' more.' : '');
  }
  /* Admin text is escaped first; only these tags are added back: **bold**, new lines, {wallet} {timings} {menu} {name} */
  function fillReply(text) {
    var r = role();
    return esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>')
      .replace(/\{wallet\}/gi, function () { return r === 'student' && window.CBWallet ? rs(CBWallet.balance) : 'shown in your wallet'; })
      .replace(/\{timings\}/gi, function () { return timings(); })
      .replace(/\{menu\}/gi, function () { return menuList(); })
      .replace(/\{name\}/gi, function () { return esc(botName()); });
  }
  function trainedAnswer(raw, q, asRole) {
    var r = asRole || role(), cmd = String(raw || '').trim().toLowerCase(), tokens = q.split(' '), best = null, bestScore = 0;
    TRAIN.forEach(function (t) {
      if (!t || t.active === false || !t.reply || !audienceOk(t, r)) return;
      (t.triggers || []).forEach(function (trig) {
        var s = 0, one = String(trig || '').trim();
        if (!one) return;
        if (one.charAt(0) === '/') { if (cmd === one.toLowerCase()) s = 1000; }          // /command: exact
        else {
          var tn = norm(one); if (!tn) return;
          var words = tn.split(' ');
          if (q === tn) s = 500 + tn.length;                                              // the whole message
          else if (words.length === 1) { if (tokenHit(tn, tokens)) s = 120 + tn.length; } // one keyword
          else if ((' ' + q + ' ').indexOf(' ' + tn + ' ') >= 0) s = 200 + tn.length;     // phrase inside message
          else if (words.every(function (w) { return tokenHit(w, tokens); })) s = 60 + tn.length; // all words, any order
        }
        if (s > bestScore) { best = t; bestScore = s; }
      });
    });
    return best ? { html: fillReply(best.reply), trained: best.id } : null;
  }

  /* ---------------- settings from Firestore (cached so there is no flash) ---------------- */
  var LS = 'cb_chatbot_cfg';
  function mergeCfg(d) {
    if (!d || typeof d !== 'object') return;
    if (typeof d.enabled === 'boolean') CFG.enabled = d.enabled;
    if (typeof d.name === 'string') CFG.name = d.name.slice(0, 40);
    if (typeof d.greeting === 'string') CFG.greeting = d.greeting.slice(0, 300);
    if (typeof d.fallback === 'string') CFG.fallback = d.fallback.slice(0, 400);
    if (d.iconType === 'image' && typeof d.icon === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(d.icon)) { CFG.iconType = 'image'; CFG.icon = d.icon; }
    else if (typeof d.icon === 'string' && d.icon.trim()) { CFG.iconType = 'emoji'; CFG.icon = d.icon.trim().slice(0, 16); }
  }
  try { mergeCfg(JSON.parse(localStorage.getItem(LS) || 'null')); } catch (e) {}
  function db() { return window.firebase && firebase.apps && firebase.apps.length ? firebase.firestore() : null; }
  function me() { return window.firebase && firebase.apps && firebase.apps.length ? firebase.auth().currentUser : null; }

  var unsubs = [], liveFor = '';
  function stopLive() { unsubs.forEach(function (f) { try { f(); } catch (e) {} }); unsubs = []; liveFor = ''; TRAIN = []; }
  function startLive() {
    var u = me(), d = db(), key = (u && d) ? u.uid : '';
    if (key === liveFor) return;
    stopLive(); if (!key) return; liveFor = key;
    unsubs.push(d.collection('chatbotConfig').doc('settings').onSnapshot(function (s) {
      if (s.exists) { mergeCfg(s.data()); try { localStorage.setItem(LS, JSON.stringify(CFG)); } catch (e) {} }
      applyCfg();
    }, function (e) { console.error('Chatbot settings listener failed:', e); }));
    unsubs.push(d.collection('chatbotTraining').onSnapshot(function (s) {
      TRAIN = s.docs.map(function (x) { var o = x.data(); o.id = x.id; return o; });
      chips();
    }, function (e) { console.error('Chatbot training listener failed:', e); }));
  }

  /* questions the bot could not answer → Admin ▸ Chatbot ▸ "Teach" list (no user identity is stored) */
  var logged = {};
  function logUnanswered(raw) {
    try {
      var d = db(); if (!d || !me()) return;
      var text = norm(raw).slice(0, 120); if (text.length < 3 || logged[text]) return; logged[text] = 1;
      d.collection('chatbotUnanswered').doc(text.replace(/ /g, '-').slice(0, 100)).set({
        text: text, count: firebase.firestore.FieldValue.increment(1), lastAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true }).catch(function () {});
    } catch (e) {}
  }

  /* ---------------- widget ---------------- */
  var launcher, panel, log, input, hist = [], busy = false, lastRole = '';
  function iconHtml() { return CFG.iconType === 'image' ? '<img alt="" src="' + CFG.icon + '">' : esc(CFG.icon || '💬'); }
  function isOpen() { return !!panel && panel.classList.contains('open'); }
  function isCartOpen() {
    var cd = $('cartDrawer');
    return !!(cd && !cd.classList.contains('hidden') && !cd.classList.contains('cart-drawer-closing'));
  }
  function reachedBottom() {
    var docH = Math.max(document.documentElement.scrollHeight || 0, document.body ? document.body.scrollHeight : 0);
    var viewH = window.innerHeight || document.documentElement.clientHeight || 0;
    var scrollTop = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
    if (docH <= viewH + 40) return true;
    return (scrollTop + viewH) >= (docH - 90);
  }
  function greetingHtml() {
    return CFG.greeting
      ? esc(CFG.greeting).replace(/\{name\}/gi, esc(botName())).replace(/\n/g, '<br>')
      : 'Hi! 👋 I am the ' + esc(botName()) + '. What would you like to know?';
  }
  function fallbackHtml() { return CFG.fallback ? esc(CFG.fallback).replace(/\n/g, '<br>') : DEFAULT_FALLBACK; }

  function css() {
    if ($('cbChatCss')) return;
    var st = document.createElement('style'); st.id = 'cbChatCss';
    st.textContent = '#cbChatBtn{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9990;width:56px;height:56px;padding:0;overflow:hidden;line-height:1;border-radius:9999px;border:0;background:#f97316;color:#fff;font-size:26px;box-shadow:0 10px 30px rgba(249,115,22,.45);cursor:pointer;transition:transform .22s ease,opacity .22s ease}'
      + '#cbChatBtn.cbc-hidden{opacity:0;transform:translateY(14px) scale(.82);pointer-events:none}'
      + '#cbChatBtn:hover{transform:scale(1.07)}#cbChatBtn:focus-visible{outline:3px solid #0f172a;outline-offset:3px}'
      + '#cbChatBtn img,#cbChatAv img{width:100%;height:100%;object-fit:cover;display:block}'
      + '#cbChatAv{width:34px;height:34px;border-radius:50%;background:rgba(255,255,255,.12);display:grid;place-items:center;font-size:20px;overflow:hidden;flex:none}'
      + '#cbChat{position:fixed;right:16px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:9991;width:min(380px,calc(100vw - 32px));height:min(540px,calc(100vh - 104px));height:min(540px,calc(100dvh - 104px));background:#fff;color:#0f172a;border:1px solid #e2e8f0;border-radius:20px;box-shadow:0 24px 60px rgba(15,23,42,.25);display:none;flex-direction:column;overflow:hidden;font-family:system-ui,Arial,sans-serif}'
      + '#cbChat.open{display:flex;animation:cbChatIn .25s cubic-bezier(.22,1,.36,1)}@keyframes cbChatIn{from{opacity:0;transform:translateY(14px) scale(.97)}}'
      + '#cbChat header{background:#0f172a;color:#fff;padding:12px 14px;display:flex;align-items:center;gap:10px}#cbChat header b{font-size:14px}#cbChat header small{display:block;font-size:11px;color:#94a3b8}'
      + '#cbChat header button{margin-left:auto;background:rgba(255,255,255,.12);color:#fff;border:0;border-radius:10px;width:32px;height:32px;font-size:18px;cursor:pointer}'
      + '#cbChatLog{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px;background:#f8fafc;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}'
      + '.cbc-m{max-width:86%;padding:9px 12px;border-radius:16px;font-size:14px;line-height:1.4;word-wrap:break-word}.cbc-b{background:#fff;border:1px solid #e2e8f0;align-self:flex-start;border-bottom-left-radius:4px}.cbc-u{background:#f97316;color:#fff;align-self:flex-end;border-bottom-right-radius:4px}'
      + '.cbc-chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px;border-top:1px solid #e2e8f0;background:#fff;max-height:92px;overflow-y:auto}.cbc-chips button{border:1px solid #fed7aa;background:#fff7ed;color:#c2410c;font-weight:700;font-size:12px;padding:6px 10px;border-radius:9999px;cursor:pointer}'
      + '#cbChat form{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #e2e8f0;background:#fff}#cbChat input{flex:1;border:1px solid #cbd5e1;border-radius:12px;padding:9px 12px;font-size:14px;min-width:0;color:#0f172a;background:#fff}#cbChat form button{border:0;background:#0f172a;color:#fff;font-weight:800;border-radius:12px;padding:0 14px;cursor:pointer}'
      + '.cbc-dots span{display:inline-block;width:6px;height:6px;margin:0 2px;border-radius:50%;background:#94a3b8;animation:cbcD 1s infinite}.cbc-dots span:nth-child(2){animation-delay:.15s}.cbc-dots span:nth-child(3){animation-delay:.3s}@keyframes cbcD{50%{transform:translateY(-4px);opacity:.5}}'
      + '@media (max-width:639px){#cbChatBtn{right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));width:52px;height:52px}#cbChat{left:10px;right:10px;width:auto;bottom:calc(72px + env(safe-area-inset-bottom,0px));height:min(520px,calc(100vh - 86px));height:min(520px,calc(100dvh - 86px));border-radius:18px}#cbChat input{font-size:16px}}'
      + '@media (max-height:460px){#cbChat{bottom:calc(66px + env(safe-area-inset-bottom,0px));height:calc(100vh - 76px);height:calc(100dvh - 76px)}.cbc-chips{max-height:54px;padding:6px 10px}}'
      + '@media (prefers-reduced-motion:reduce){#cbChat.open,.cbc-dots span{animation:none}}';
    document.head.appendChild(st);
  }
  function mount() {
    if ($('cbChatBtn')) return;
    css();
    launcher = document.createElement('button');
    launcher.id = 'cbChatBtn'; launcher.type = 'button'; launcher.setAttribute('aria-expanded', 'false'); launcher.style.display = 'none';
    panel = document.createElement('div');
    panel.id = 'cbChat'; panel.setAttribute('role', 'dialog');
    panel.innerHTML = '<header><span id="cbChatAv"></span><div><b id="cbChatName"></b><small>Ask about food, orders &amp; wallet</small></div><button type="button" id="cbChatX" aria-label="Close chat">×</button></header>'
      + '<div id="cbChatLog" aria-live="polite"></div><div class="cbc-chips" id="cbChatChips"></div>'
      + '<form id="cbChatForm" autocomplete="off"><input id="cbChatIn" maxlength="300" placeholder="Type your question…" aria-label="Your message"><button type="submit">Send</button></form>';
    document.body.appendChild(launcher); document.body.appendChild(panel);
    log = $('cbChatLog'); input = $('cbChatIn');
    launcher.addEventListener('click', toggle);
    $('cbChatX').addEventListener('click', toggle);
    document.addEventListener('click', function (e) {
      if (!isOpen()) return;
      if (panel.contains(e.target) || launcher.contains(e.target)) return;
      toggle();
    }, true);
    $('cbChatForm').addEventListener('submit', function (e) { e.preventDefault(); send(input.value); input.value = ''; });
    $('cbChatChips').addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button'); if (b) send(b.textContent); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen()) toggle(); });
    add('bot', greetingHtml()).id = 'cbGreet';
    applyCfg(); chips();
  }
  function isStudentSignedIn() {
    var lv = $('loginView');
    var signedIn = !lv || lv.classList.contains('hidden');
    return signedIn && role() === 'student';
  }
  /* shows / hides the bot and repaints icon, name and greeting from the admin's settings */
  function updateLauncherVisibility() {
    if (!launcher) return;
    var enabled = CFG.enabled && isStudentSignedIn();
    var cartOpen = isCartOpen();
    if ((!enabled || cartOpen) && isOpen()) toggle();
    launcher.style.display = (enabled && !cartOpen) ? '' : 'none';
    var visible = enabled && !cartOpen && (reachedBottom() || isOpen());
    launcher.classList.toggle('cbc-hidden', !visible);
    launcher.setAttribute('aria-hidden', String(!visible));
    launcher.tabIndex = visible ? 0 : -1;
  }
  function applyCfg() {
    if (!launcher) return;
    updateLauncherVisibility();
    paintLauncher();
    var av = $('cbChatAv'); if (av) av.innerHTML = iconHtml();
    var nm = $('cbChatName'); if (nm) nm.textContent = botName();
    panel.setAttribute('aria-label', botName());
    var g = $('cbGreet'); if (g) g.innerHTML = greetingHtml();
  }
  function paintLauncher() {
    if (!launcher) return;
    launcher.innerHTML = isOpen() ? '×' : iconHtml();
    launcher.setAttribute('aria-label', isOpen() ? 'Close chat assistant' : 'Open ' + botName());
  }
  function chips() {
    var el = $('cbChatChips'); if (!el) return;
    var r = role(), list = r === 'student' ? CHIPS.slice() : ['What is on the menu?', 'Cheapest item', 'Is the canteen open?', 'How do I pay?', 'Need help'];
    TRAIN.forEach(function (t) {                                   // admin-made quick buttons
      var label = t && t.active !== false && t.chip && audienceOk(t, r) && (t.triggers || [])[0];
      if (label && list.indexOf(label) < 0) list.push(label);
    });
    el.innerHTML = list.map(function (c) { return '<button type="button">' + esc(c) + '</button>'; }).join('');
  }
  function toggle() {
    var open = !isOpen();
    panel.classList.toggle('open', open); launcher.setAttribute('aria-expanded', String(open)); paintLauncher();
    if (open) { chips(); setTimeout(function () { input.focus(); }, 50); }
    else updateLauncherVisibility();
  }
  function add(who, html) {
    var d = document.createElement('div'); d.className = 'cbc-m ' + (who === 'bot' ? 'cbc-b' : 'cbc-u');
    if (who === 'bot') d.innerHTML = html; else d.textContent = html;
    log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
  }
  function send(text) {
    text = String(text || '').trim(); if (!text || busy) return;
    add('user', text); hist.push({ role: 'user', text: text });
    var local = null;
    try { local = answer(text); } catch (e) { console.error('Chatbot error', e); }
    if (local) {
      if (local.clear) { log.innerHTML = ''; hist = []; add('bot', greetingHtml()).id = 'cbGreet'; return; }
      add('bot', local.html); hist.push({ role: 'assistant', text: local.html.replace(/<[^>]+>/g, ' ') }); return;
    }
    if (AI_ENABLED && window.CBFn && role()) {
      busy = true; var wait = add('bot', '<span class="cbc-dots"><span></span><span></span><span></span></span>');
      CBFn.call('askCampusBite', { message: text, history: hist.slice(-7, -1), context: aiContext() })
        .then(function (r) { wait.innerHTML = esc(r.reply).replace(/\n/g, '<br>'); hist.push({ role: 'assistant', text: r.reply }); })
        .catch(function (e) { wait.innerHTML = esc(e.message || 'Sorry, I could not answer that.'); })
        .then(function () { busy = false; log.scrollTop = log.scrollHeight; });
      return;
    }
    logUnanswered(text);
    add('bot', fallbackHtml());
  }

  function sync() {
    startLive();
    var r = role();
    if (r !== lastRole) { lastRole = r; chips(); }
    applyCfg();
  }
  function boot() {
    mount();
    window.addEventListener('scroll', updateLauncherVisibility, { passive: true });
    window.addEventListener('resize', updateLauncherVisibility, { passive: true });
    var cd = $('cartDrawer');
    if (cd && window.MutationObserver) {
      new MutationObserver(updateLauncherVisibility).observe(cd, { attributes: true, attributeFilter: ['class'] });
    }
    var menuEl = $('menu');
    if (menuEl && window.MutationObserver) {
      new MutationObserver(updateLauncherVisibility).observe(menuEl, { childList: true });
    }
    if (window.MutationObserver) {
      var viewObs = new MutationObserver(updateLauncherVisibility);
      document.querySelectorAll('#studentView,#studentOrdersView,#kitchenView,#ownerView,#adminView,#reportView').forEach(function (v) {
        viewObs.observe(v, { attributes: true, attributeFilter: ['class'] });
      });
      var loginObs = new MutationObserver(function () { setTimeout(sync, 40); });
      ['loginView', 'logoutBtn'].forEach(function (id) {
        var el = $(id); if (el) loginObs.observe(el, { attributes: true, attributeFilter: ['class'] });
      });
    }
    if (window.firebase && firebase.apps && firebase.apps.length) firebase.auth().onAuthStateChanged(function () { setTimeout(sync, 250); });
    setInterval(function () { if (!document.hidden) sync(); }, 8000); sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
  window.CBChat = {
    open: function () { mount(); if (isStudentSignedIn() && !isCartOpen() && !isOpen()) toggle(); },
    answer: answer,
    fallbackHtml: fallbackHtml,
    get config() { return CFG; }
  };
})();
