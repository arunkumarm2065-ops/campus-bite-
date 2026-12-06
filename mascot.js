/* ==========================================================================
   CampusBite Mascots — mascot.js   (v2)
   A crew of funny 3D cartoon characters (pure CSS 3D, no images/libraries):
     🥟 Sammy the Samosa   🐱 Whiskers the Cat   🐶 Buddy the Dog   🐕 Spotty the Dalmatian
   • A DIFFERENT character appears every time (shuffled, never the same twice in a row).
   • They pop up rarely, stay brief, and pause while users are busy.
   • REAL-TIME: they watch the live menu + orders and announce changes the moment
     they happen (stock dropping, low stock, sold out, restock, new item, price change,
     new orders, order Ready/Completed/Cancelled, cart updates). Between events they
     share live facts ("3 orders cooking", "Only 6 Masala Sandwich left").
   • Click / tap a character: flip + joke. Eyes follow your pointer.

   Install: in index.html, right after animations.js:   <script src="mascot.js"></script>
   Console: CampusBiteMascot.show('run'|'peek'|'spin'[, 'cat'|'dog'|'dalmatian'|'samosa'])
            CampusBiteMascot.setEnabled(false)   (remembered)
   Honors prefers-reduced-motion and html.cb-off.
   ========================================================================== */
(function () {
  'use strict';
  var KEY = 'campusbite_mascot_off';
  var MIN_GAP = 45000, MAX_GAP = 90000, FIRST_DELAY = 12000, LOGIN_FIRST_DELAY = 6000, POLL = 1500;
  var MAX_SESSION = 12, LIVE_GAP = 20000, QUIET_MS = 3000, ACTIVITY_DELAY = 6000;
  var READ_BASE = 3800, READ_PER_CHAR = 70, READ_MAX = 14000;   // reading time: base + per character
  var holding = false, holdTimer = 0;                             // pointer on the mascot = stay until released
  var ADMIN_KEY = 'campusbite_mascot_admin';

  /* ---------------- characters ---------------- */
  var CHARS = {
    samosa: { name: 'Sammy', emoji: '🥟', type: 'tri', color: '#f59e0b', shade: '#b45309', sound: '',
      jokes: ["I'm 100% samosa, 0% calories! 🤥", "Warning: I'm too hot to handle 🔥", "I'm not fried, I'm just crispy 😎", "Order me! I'm triangle-tastic!", "Bro, who ate my chutney?!"] },
    cat: { name: 'Whiskers', emoji: '🐱', type: 'round', color: '#fb923c', shade: '#c2410c', ear: 'point', sound: 'Meow! ',
      jokes: ["I knocked the menu off the table. Again.", "Is that tuna on the menu? No? Disappointing.", "I'm not lazy, I'm in power-saving mode 😴", "Feed me first, then ask questions.", "Purrfect timing for a snack!"] },
    dog: { name: 'Buddy', emoji: '🐶', type: 'round', color: '#d6a36b', shade: '#926130', ear: 'floppy', earColor: '#8b5a2b', sound: 'Woof! ',
      jokes: ["I can smell the samosas from here! 👃", "Throw me a snack, not a stick!", "Who's a good student? YOU are!", "Tail wagging at max speed 🐕", "I only bark for good food. Woof!"] },
    dalmatian: { name: 'Spotty', emoji: '🐕', type: 'round', color: '#f8fafc', shade: '#cbd5e1', ear: 'floppy', earColor: '#1f2937', spots: true, sound: 'Arf! ',
      jokes: ["I have 99 spots but no table booked!", "Count my spots, then order lunch!", "Chai break? I'm in! ☕", "I'm not fat, I'm fluffy and well-fed.", "Sit. Stay. Order. Good human!"] }
  };
  var ORDER = Object.keys(CHARS), lastChar = '';
  var LOGIN_LINES = [
    'Choose Student, Shop Owner, or Admin before signing in.',
    'Use the Campus ID or email and password assigned to you.',
    'Make sure the selected portal matches your account.',
    'Forgot your password? Use the reset link on this page.',
    'A samosa says: choose your role first, snack next!',
    'I never share passwords. Not even with the chutney!',
    'I came for a samosa and got promoted to login helper. 🥟',
    'Pick your portal, captain. The snack ship is ready! 🚀',
    'If signing in were a snack, I would order extra crispy.',
    'I can guard the chutney, but your password is your job!',
    'Portal picked? Great! My samosa senses are tingling.',
    'Your account is the VIP. I am just here for the snacks. 😄'
  ];

  var userOff = false, adminOn = true, randomVisits = 0, lastLive = 0, lastInput = 0;
  try {
    userOff = localStorage.getItem(KEY) === '1';
    adminOn = localStorage.getItem(ADMIN_KEY) !== '0';
  } catch (e) {}
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var timer = null, liveTimer = null, activityTimer = null, busy = false, root, wrap, body, bubble, pupils = [], cur = 'samosa';
  var activeAnim = null, pupilRaf = 0, lastPtrX = 0, lastPtrY = 0;
  var showSource = 'random';
  var queue = [], annDone = {};   // annDone: callbacks fired when an announcement line is actually spoken

  /* ---------------- styles ---------------- */
  var css = '\
.cbm{position:fixed;left:0;top:0;width:112px;height:136px;z-index:9998;pointer-events:none;perspective:680px;will-change:transform;contain:layout style;backface-visibility:hidden;display:none}\
.cbm.on{display:block}\
.cbm-hit{position:absolute;inset:0;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}\
.cbm-wrap{position:absolute;inset:0;transform-style:preserve-3d}\
.cbm-body{position:absolute;inset:0;transform-style:preserve-3d;transform-origin:50% 60%}\
.cbm-hold{position:absolute;left:50%;top:50%;transform-style:preserve-3d;pointer-events:auto;cursor:pointer}\
.cbm-hold.tri{width:92px;height:114px;margin:-57px 0 0 -46px}\
.cbm-hold.round{width:90px;height:118px;margin:-59px 0 0 -45px}\
.cbm-head3d{position:absolute;left:50%;top:0;transform-style:preserve-3d}\
.tri .cbm-head3d{width:90px;height:98px;margin-left:-45px}\
.round .cbm-head3d{width:78px;height:72px;margin-left:-39px;top:6px}\
.cbm-layer{position:absolute;inset:0;background:var(--s);backface-visibility:visible}\
.tri .cbm-layer{clip-path:polygon(50% 0,100% 100%,0 100%);border-radius:10px}\
.round .cbm-layer{border-radius:50% 50% 45% 45%}\
.cbm-layer.is-front{background:radial-gradient(circle at 32% 26%,rgba(255,255,255,.45),transparent 54%),radial-gradient(circle at 74% 84%,rgba(0,0,0,.22),transparent 58%),var(--c)}\
.cbm-layer.is-back{background:radial-gradient(circle at 65% 30%,rgba(255,255,255,.2),transparent 54%),var(--s)}\
.cbm-torso{position:absolute;left:50%;top:64px;width:60px;height:42px;margin-left:-30px;transform-style:preserve-3d}\
.tri .cbm-torso{display:none}\
.cbm-tlayer{position:absolute;inset:0;background:var(--s);border-radius:46% 46% 44% 44%}\
.cbm-tlayer.is-front{background:radial-gradient(circle at 34% 25%,rgba(255,255,255,.38),transparent 52%),radial-gradient(circle at 72% 88%,rgba(0,0,0,.2),transparent 55%),var(--c)}\
.cbm-belly{position:absolute;left:50%;top:9px;width:32px;height:26px;margin-left:-16px;border-radius:50%;background:radial-gradient(circle at 38% 30%,#fffbeb,#fde68a);transform:translateZ(10px)}\
.cbm-foot{position:absolute;bottom:-6px;width:21px;height:11px;border-radius:50%;background:radial-gradient(circle at 35% 30%,var(--pc,#fff),var(--c) 85%);border:1.5px solid rgba(0,0,0,.2)}\
.cbm-foot.l{left:6px;transform:translateZ(8px) rotate(-8deg)}.cbm-foot.r{right:6px;transform:translateZ(8px) rotate(8deg)}\
.tri .cbm-foot{bottom:-9px;width:19px;height:10px;background:radial-gradient(circle at 35% 30%,#fde68a,#d97706 80%)}\
.tri .cbm-foot.l{left:18px;transform:translateZ(6px) rotate(-10deg)}.tri .cbm-foot.r{right:18px;transform:translateZ(6px) rotate(10deg)}\
.cbm-tail{position:absolute;right:-13px;bottom:8px;width:22px;height:9px;border-radius:999px;background:var(--e);border:1.5px solid rgba(0,0,0,.18);transform-origin:left center;transform:translateZ(-8px) rotate(-28deg);animation:cbmTail .6s ease-in-out infinite alternate}\
@keyframes cbmTail{from{transform:translateZ(-8px) rotate(-20deg)}to{transform:translateZ(-8px) rotate(-42deg)}}\
.cbm-spot{position:absolute;background:#1f2937;border-radius:50%;transform:translateZ(12px)}\
.cbm-ear{position:absolute;transform-style:preserve-3d}\
.cbm-ear.pt{top:-13px;width:25px;height:28px;background:var(--c);clip-path:polygon(50% 0,100% 100%,0 100%);transform:translateZ(3px)}\
.cbm-ear.pt::after{content:"";position:absolute;left:7px;top:10px;width:11px;height:15px;background:#f9a8d4;clip-path:polygon(50% 0,100% 100%,0 100%)}\
.cbm-ear.pt.l{left:4px;transform:translateZ(3px) rotate(-12deg)}.cbm-ear.pt.r{right:4px;transform:translateZ(3px) rotate(12deg)}\
.cbm-ear.fl{top:6px;width:21px;height:38px;background:radial-gradient(circle at 30% 25%,var(--e),#111827 140%);border-radius:50% 50% 55% 55%;border:2px solid rgba(0,0,0,.22);transform-origin:50% 0;animation:cbmEar .7s ease-in-out infinite alternate}\
.cbm-ear.fl.l{left:-11px;transform:translateZ(6px) rotate(14deg)}.cbm-ear.fl.r{right:-11px;transform:translateZ(6px) rotate(-14deg);animation-delay:.3s}\
@keyframes cbmEar{from{transform:translateZ(6px) rotate(10deg)}to{transform:translateZ(6px) rotate(24deg)}}\
.cbm-ear.fl.r{animation-name:cbmEarR}@keyframes cbmEarR{from{transform:translateZ(6px) rotate(-10deg)}to{transform:translateZ(6px) rotate(-24deg)}}\
.cbm-face{position:absolute;inset:0;transform:translateZ(13px);transform-style:preserve-3d}\
.cbm-eye{position:absolute;width:18px;height:21px;background:radial-gradient(circle at 32% 28%,#fff,#e2e8f0);border-radius:50%;border:2px solid #451a03;overflow:hidden;animation:cbmBlink 4s infinite;transform:translateZ(3px)}\
.tri .cbm-eye{top:41px;width:19px;height:22px}.tri .cbm-eye.l{left:20px}.tri .cbm-eye.r{right:20px}\
.round .cbm-eye{top:18px}.round .cbm-eye.l{left:14px}.round .cbm-eye.r{right:14px}\
.cbm-pupil{position:absolute;left:50%;top:50%;width:9px;height:11px;margin:-5.5px 0 0 -4.5px;background:#111;border-radius:50%}\
.cbm-pupil::after{content:"";position:absolute;left:2px;top:2px;width:3px;height:3px;background:#fff;border-radius:50%}\
@keyframes cbmBlink{0%,92%,100%{transform:translateZ(3px) scaleY(1)}95%{transform:translateZ(3px) scaleY(.1)}}\
.cbm-brow{position:absolute;top:34px;width:18px;height:4px;background:#451a03;border-radius:3px;transform:translateZ(4px)}\
.cbm-brow.l{left:19px;transform:translateZ(4px) rotate(-14deg)}.cbm-brow.r{right:19px;transform:translateZ(4px) rotate(14deg)}\
.cbm-mouth{position:absolute;left:50%;width:24px;height:12px;margin-left:-12px;background:#7f1d1d;border-radius:0 0 24px 24px;overflow:hidden;border:2px solid #451a03;border-top-width:1px;transform:translateZ(4px)}\
.tri .cbm-mouth{top:70px}\
.cbm-mouth::after{content:"";position:absolute;left:5px;bottom:-4px;width:11px;height:7px;background:#f87171;border-radius:50%}\
.cbm-cheek{position:absolute;width:10px;height:6px;background:#f87171;opacity:.6;border-radius:50%;transform:translateZ(3px)}\
.tri .cbm-cheek{top:62px}.tri .cbm-cheek.l{left:10px}.tri .cbm-cheek.r{right:10px}\
.round .cbm-cheek{top:42px}.round .cbm-cheek.l{left:5px}.round .cbm-cheek.r{right:5px}\
.cbm-snout{position:absolute;left:50%;top:35px;width:36px;height:26px;margin-left:-18px;background:radial-gradient(circle at 40% 30%,#fffbeb,#fde68a);border-radius:50%;transform:translateZ(6px);transform-style:preserve-3d}\
.cbm-nose{position:absolute;left:50%;margin-left:-6px;width:12px;height:9px;background:#1f2937;border-radius:50% 50% 60% 60%;transform:translateZ(6px)}\
.cbm-nose.cat{top:39px;background:#ec4899;border-radius:30% 30% 70% 70%;width:10px;margin-left:-5px;height:8px}\
.cbm-nose.dog{top:3px}\
.cbm-mouth.dog{top:52px;width:19px;height:10px;margin-left:-9.5px;transform:translateZ(7px)}\
.cbm-mouth.cat{top:48px;width:15px;height:8px;margin-left:-7.5px;transform:translateZ(5px)}\
.cbm-whisk{position:absolute;top:45px;width:21px;height:2px;background:#78350f;opacity:.75;border-radius:2px;transform:translateZ(5px)}\
.cbm-whisk.l{left:-7px}.cbm-whisk.r{right:-7px}\
.cbm-paw{position:absolute;top:70px;width:15px;height:15px;background:radial-gradient(circle at 32% 28%,#fff6d6,var(--pc,#fcd34d) 65%,rgba(0,0,0,.16));border:1.5px solid rgba(0,0,0,.25);border-radius:50%;transform:translateZ(4px);animation:cbmArm .5s ease-in-out infinite alternate}\
.cbm-paw.l{left:-6px}.cbm-paw.r{right:-6px;animation-delay:.25s}\
@keyframes cbmArm{from{transform:translateZ(4px) translateY(0)}to{transform:translateZ(4px) translateY(-8px)}}\
.cbm-shadow{position:absolute;left:50%;bottom:-4px;width:72px;height:12px;margin-left:-36px;background:rgba(0,0,0,.24);border-radius:50%}\
.cbm-bubble{position:absolute;left:50%;bottom:100%;width:max-content;max-width:220px;transform:translate(-50%,6px) scale(.6);transform-origin:50% 100%;opacity:0;background:#fff;color:#1e293b;font:700 13px/1.3 system-ui,Arial,sans-serif;padding:8px 12px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.2);transition:all .3s cubic-bezier(.34,1.56,.64,1);text-align:center;margin-bottom:4px;pointer-events:none}\
.cbm-bubble small{display:block;font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:#f97316;margin-bottom:2px}\
.cbm-bubble.live{border:2px solid #10b981}.cbm-bubble.live small{color:#10b981}\
.cbm-bubble::after{content:"";position:absolute;left:50%;top:100%;margin-left:-6px;border:6px solid transparent;border-top-color:#fff}\
.cbm-bubble.on{opacity:1;transform:translate(-50%,0) scale(1)}\
.cbm-bounce{animation:cbmBounce .45s ease-in-out infinite alternate}\
@keyframes cbmBounce{from{transform:translateY(0) rotateY(-18deg) rotateZ(-5deg)}to{transform:translateY(-16px) rotateY(18deg) rotateZ(5deg)}}\
.cbm-spin{animation:cbmSpin 1.6s cubic-bezier(.34,1.2,.64,1)}\
@keyframes cbmSpin{0%{transform:rotateY(0) scale(1)}50%{transform:rotateY(540deg) scale(1.2)}100%{transform:rotateY(720deg) scale(1)}}\
.cbm-flip{animation:cbmFlip .8s cubic-bezier(.34,1.3,.64,1)}\
@keyframes cbmFlip{0%{transform:translateY(0) rotateX(0)}40%{transform:translateY(-48px) rotateX(200deg) scale(1.18)}100%{transform:translateY(0) rotateX(360deg)}}\
.cbm-sway{animation:cbmSway 1.2s ease-in-out infinite alternate}\
@keyframes cbmSway{from{transform:rotateY(-25deg) rotateZ(-4deg)}to{transform:rotateY(25deg) rotateZ(4deg)}}\
html.cb-off .cbm{display:none!important}\
@media (prefers-reduced-motion:reduce){.cbm{display:none!important}}\
@media (max-width:640px){.cbm{width:92px;height:114px}.cbm-hold{transform:scale(.82)}.cbm-bubble{font-size:12px;max-width:170px}}\
/* ---------------- Login Page Continuous Animated Tom & Jerry (SVG Rig, No Static Images) ---------------- */\
.cblb-host{position:relative}\
.cblb{position:absolute;right:calc(100% + 10px);bottom:6px;width:206px;height:198px;z-index:4;pointer-events:auto;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;transform-origin:right bottom;overflow:visible}\
.cblb-stage{position:relative;width:100%;height:100%;will-change:transform;transform:translateZ(0);backface-visibility:hidden;contain:layout style;overflow:visible}\
.cblb-svg{display:block;width:100%;height:100%;overflow:visible;transform:translateZ(0)}\
.cblb-tip{position:absolute;left:50%;bottom:calc(100% + 2px);transform:translate(-50%,6px) scale(.86);opacity:0;white-space:nowrap;background:#ffffff;color:#0f172a!important;font:800 11px/1.2 system-ui,Arial,sans-serif;padding:6px 11px;border-radius:9999px;box-shadow:0 8px 22px rgba(2,6,23,.38);pointer-events:none;transition:opacity .22s ease,transform .22s cubic-bezier(.34,1.56,.64,1);z-index:5}\
.cblb-tip::after{content:"";position:absolute;left:50%;top:100%;margin-left:-5px;border:5px solid transparent;border-top-color:#ffffff}\
.cblb-tip.on{opacity:1;transform:translate(-50%,0) scale(1)}\
html.cb-off .cblb{display:none!important}\
@media (min-width:640px) and (max-width:980px){.cblb{width:154px;height:148px;right:calc(100% + 6px)}}\
@media (max-width:767px) and (orientation:landscape){.cblb{width:118px;height:114px;right:calc(100% + 4px);bottom:4px}}\
@media (max-width:767px) and (orientation:portrait){\
  .cblb-host{margin-top:82px}\
  .cblb{left:50%;right:auto;top:-116px;bottom:auto;width:136px;height:130px;transform:translateX(-50%);transform-origin:center bottom}\
  .cblb-tip{bottom:calc(100% + 2px);font-size:10px;padding:5px 9px}\
}\
@media (max-height:680px) and (max-width:767px) and (orientation:portrait){.cblb-host{margin-top:62px}.cblb{top:-98px;width:112px;height:108px}}\
@media (prefers-reduced-motion:reduce){.cblb *{animation:none!important}}';

  /* ---------------- build ---------------- */
  function shell() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    root = document.createElement('div');
    root.className = 'cbm'; root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '<div class="cbm-shadow"></div><div class="cbm-wrap"><div class="cbm-body"></div></div><div class="cbm-bubble"></div>';
    document.body.appendChild(root);
    wrap = root.querySelector('.cbm-wrap'); body = root.querySelector('.cbm-body'); bubble = root.querySelector('.cbm-bubble');
    body.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.cbm-hold')) onPoke();
    });
    ['pointerdown', 'keydown', 'input', 'wheel', 'touchmove', 'scroll'].forEach(function (ev) {
      addEventListener(ev, function (e) {
        if (!(e.target && root.contains(e.target))) {
          lastInput = Date.now();
          clearTimeout(activityTimer);
          activityTimer = setTimeout(activityVisit, ACTIVITY_DELAY);
        }
      }, { passive: true, capture: true });
    });
    root.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') holding = true; });
    root.addEventListener('pointerleave', function () { holding = false; });
    root.addEventListener('pointerdown', function () {
      holding = true; clearTimeout(holdTimer); holdTimer = setTimeout(function () { holding = false; }, 5000);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        abortRoutine();
      } else {
        schedule(randomVisits === 0 ? (loggedIn() ? FIRST_DELAY : LOGIN_FIRST_DELAY) : undefined);
        requestLive();
      }
    });
    addEventListener('pointermove', function (e) {
      if (!root.classList.contains('on')) return;
      lastPtrX = e.clientX; lastPtrY = e.clientY;
      if (pupilRaf) return;
      pupilRaf = requestAnimationFrame(function () {
        pupilRaf = 0;
        if (!root || !root.classList.contains('on')) return;
        var r = root.getBoundingClientRect(), dx = lastPtrX - (r.left + r.width / 2), dy = lastPtrY - (r.top + r.height / 2);
        var d = Math.hypot(dx, dy) || 1, k = Math.min(3.5, d / 40);
        var tx = (dx / d * k).toFixed(2) + 'px', ty = (dy / d * k).toFixed(2) + 'px';
        pupils.forEach(function (p) { p.style.transform = 'translate3d(' + tx + ',' + ty + ',0)'; });
      });
    }, { passive: true });
  }

  function dress(key) {
    var c = CHARS[key]; cur = key;
    // Fast 3-layer GPU-only 3D extrusion (lightweight compositor layers -> smooth 60fps)
    var L = '', zs = [-9, 0, 9], i;
    for (i = 0; i < zs.length; i++) {
      var cls = i === zs.length - 1 ? ' is-front' : (i === 0 ? ' is-back' : '');
      L += '<div class="cbm-layer' + cls + '" style="transform:translateZ(' + zs[i] + 'px)"></div>';
    }
    var torso = '';
    if (c.type !== 'tri') {
      var TL = '', tzs = [-6, 6];
      for (i = 0; i < tzs.length; i++) {
        TL += '<div class="cbm-tlayer' + (i === tzs.length - 1 ? ' is-front' : '') + '" style="transform:translateZ(' + tzs[i] + 'px)"></div>';
      }
      torso = '<div class="cbm-torso">' + TL + '<div class="cbm-belly"></div><div class="cbm-tail"></div><div class="cbm-foot l"></div><div class="cbm-foot r"></div></div>';
    } else {
      torso = '<div class="cbm-foot l"></div><div class="cbm-foot r"></div>';
    }
    var eyes = '<div class="cbm-eye l"><div class="cbm-pupil"></div></div><div class="cbm-eye r"><div class="cbm-pupil"></div></div>';
    var cheeks = '<div class="cbm-cheek l"></div><div class="cbm-cheek r"></div>';
    var paws = '<div class="cbm-paw l"></div><div class="cbm-paw r"></div>';
    var extra = '', face = '';
    if (c.type === 'tri') {
      face = '<div class="cbm-brow l"></div><div class="cbm-brow r"></div>' + eyes + cheeks + '<div class="cbm-mouth"></div>' + paws;
    } else {
      if (c.ear === 'point') extra = '<div class="cbm-ear pt l"></div><div class="cbm-ear pt r"></div>';
      else extra = '<div class="cbm-ear fl l"></div><div class="cbm-ear fl r"></div>';
      if (c.spots) extra += '<div class="cbm-spot" style="left:10px;top:8px;width:14px;height:12px"></div><div class="cbm-spot" style="right:10px;top:24px;width:11px;height:11px"></div><div class="cbm-spot" style="left:28px;top:2px;width:9px;height:8px"></div><div class="cbm-spot" style="left:6px;top:44px;width:10px;height:9px"></div>';
      if (c.ear === 'point') {
        face = eyes + cheeks + '<div class="cbm-nose cat"></div><div class="cbm-mouth cat"></div>' +
          '<div class="cbm-whisk l" style="transform:rotate(8deg)"></div><div class="cbm-whisk l" style="top:53px;transform:rotate(-8deg)"></div>' +
          '<div class="cbm-whisk r" style="transform:rotate(-8deg)"></div><div class="cbm-whisk r" style="top:53px;transform:rotate(8deg)"></div>' + paws;
      } else {
        face = eyes + cheeks + '<div class="cbm-snout"><div class="cbm-nose dog"></div></div><div class="cbm-mouth dog" style="z-index:2"></div>' + paws;
      }
    }
    body.innerHTML = '<div class="cbm-hold ' + c.type + '" style="--c:' + c.color + ';--s:' + (c.shade || c.color) + ';--e:' + (c.earColor || c.color) + '">' + torso + '<div class="cbm-head3d">' + L + extra + '<div class="cbm-face">' + face + '</div></div></div>';
    pupils = [].slice.call(body.querySelectorAll('.cbm-pupil'));
    if (c.spots) body.querySelectorAll('.cbm-paw,.cbm-foot').forEach(function (p) { p.style.setProperty('--pc', '#fff'); });
  }

  function nextChar() {
    var pool = ORDER.filter(function (k) { return k !== lastChar; });
    lastChar = pool[Math.floor(Math.random() * pool.length)];
    return lastChar;
  }

  /* ---------------- helpers ---------------- */
  function allowed() { return adminOn && !userOff && !reduce && !document.documentElement.classList.contains('cb-off') && !document.hidden; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function calm() {
    if (Date.now() - lastInput < QUIET_MS) return false;
    var dialogs = document.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]');
    for (var i = 0; i < dialogs.length; i++) {
      var style = getComputedStyle(dialogs[i]);
      if (style.display !== 'none' && style.visibility !== 'hidden' && dialogs[i].getClientRects().length) return false;
    }
    return true;
  }
  function say(text, ms, live) {
    var c = CHARS[cur];
    bubble.className = 'cbm-bubble' + (live ? ' live' : '');
    bubble.textContent = '';
    var s = document.createElement('small'); s.textContent = c.emoji + ' ' + c.name + (live ? (String(text).indexOf('📢') === 0 ? ' • announcement' : ' • live update') : '');
    bubble.appendChild(s); bubble.appendChild(document.createTextNode(text));
    void bubble.offsetWidth; bubble.classList.add('on');
    var dur = Math.min(READ_MAX, Math.max(ms || 0, READ_BASE + String(text).length * READ_PER_CHAR));
    return wait(dur).then(function holdOn() { return holding ? wait(400).then(holdOn) : 0; })
      .then(function () { bubble.classList.remove('on'); });
  }
  function setAnim(cls) { body.className = 'cbm-body' + (cls ? ' ' + cls : ''); }
  function place(x, y) { root.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'; }
  function cancelMove() {
    if (activeAnim) { try { activeAnim.cancel(); } catch (e) {} activeAnim = null; }
  }
  function abortRoutine() {
    cancelMove();
    holding = false; clearTimeout(holdTimer);
    busy = false;
    if (root) { root.classList.remove('on'); }
    if (bubble) { bubble.classList.remove('on'); }
    if (wrap) { wrap.style.transform = ''; }
    if (body) { setAnim(''); }
  }
  function move(x, y, ms, ease) {
    cancelMove();
    var from = root.style.transform || 'translate3d(0px,0px,0)';
    var to = 'translate3d(' + x + 'px,' + y + 'px,0)';
    if (typeof root.animate !== 'function') { place(x, y); return wait(ms); }
    var a = root.animate([{ transform: from }, { transform: to }],
      { duration: ms, easing: ease || 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
    activeAnim = a;
    return Promise.race([a.finished.catch(function () {}), wait(ms + 120)]).then(function () {
      if (activeAnim === a) activeAnim = null;
      place(x, y);
      try { a.cancel(); } catch (e) {}
    });
  }
  function W() { return innerWidth; } function H() { return innerHeight; } function SZ() { return root.offsetWidth || 110; }
  function safeX() { var s = SZ(), m = Math.min(110, Math.max(10, (W() - s) / 2)); return rnd(m, W() - s - m); }

  /* what the mascot says: a pending live update, or a live fact, or a joke */
  function line() {
    if (showSource === 'live' && queue.length) { var qm = queue.shift(); if (annDone[qm]) { var cbf = annDone[qm]; delete annDone[qm]; try { cbf(); } catch (e) {} } return { t: qm, live: true }; }
    if (!loggedIn()) return { t: pick(LOGIN_LINES), live: false };
    if (Math.random() < 0.6) { var f = liveFact(); if (f) return { t: f, live: true }; }
    var c = CHARS[cur];
    return { t: (Math.random() < .35 ? c.sound : '') + pick(c.jokes), live: false };
  }
  function speak(ms) { var l = line(); return say(l.t, ms || (l.live ? 3200 : 2400), l.live); }

  /* ---------------- routines ---------------- */
  var routines = {
    peek: function () {
      var s = SZ(), x = safeX();
      place(x, H() + 10); setAnim('cbm-sway');
      return move(x, H() - s * 0.75, 600, 'cubic-bezier(.34,1.56,.64,1)')
        .then(function () { return speak(); })
        .then(function more() { return (showSource === 'live' && queue.length) ? speak().then(more) : 0; })
        .then(function () { return move(x, H() + 10, 450, 'ease-in'); });
    },
    run: function () {
      var s = SZ(), ltr = Math.random() > .5, y = H() - s - rnd(10, 60);
      var x0 = ltr ? -s - 10 : W() + 10, x1 = ltr ? W() + 10 : -s - 10, mid = (W() - s) / 2;
      place(x0, y); setAnim('cbm-bounce'); wrap.style.transform = ltr ? '' : 'scaleX(-1)';
      return move(mid, y, 2600, 'linear')
        .then(function () { setAnim('cbm-flip'); wrap.style.transform = ''; return speak(); })
        .then(function () { setAnim('cbm-bounce'); wrap.style.transform = ltr ? '' : 'scaleX(-1)'; return move(x1, y, 2600, 'linear'); });
    },
    spin: function () {
      var s = SZ(), x = safeX(), y = rnd(120, Math.max(160, H() - s - 100));
      place(x, y + 40); setAnim('cbm-spin');
      return move(x, y, 500, 'cubic-bezier(.34,1.56,.64,1)')
        .then(function () { return wait(1400); })
        .then(function () { return speak(); })
        .then(function () { return move(x, y - 30, 300).then(function () { return move(x, H() + 20, 500, 'ease-in'); }); });
    }
  };

  function show(kind, who, source) {
    source = source || 'random';
    if (busy || !root || !allowed() || (source === 'live' && !loggedIn()) || (source === 'random' && randomVisits >= MAX_SESSION)) return Promise.resolve(false);
    if (source !== 'admin' && !calm()) return Promise.resolve(false);
    busy = true;
    if (source === 'random') randomVisits++;
    showSource = source;
    dress(CHARS[who] ? who : nextChar());
    var name = routines[kind] ? kind : pick(Object.keys(routines));
    root.classList.add('on');
    return routines[name]().catch(function () {}).then(function () {
      root.classList.remove('on'); setAnim(''); wrap.style.transform = ''; bubble.classList.remove('on'); busy = false;
      if (queue.length) requestLive();
      return true;
    });
  }
  function onPoke() {
    if (!root.classList.contains('on')) return;
    setAnim(''); void body.offsetWidth; setAnim('cbm-flip');
    say((Math.random() < .5 ? CHARS[cur].sound : '') + pick(CHARS[cur].jokes), 2000);
  }
  function schedule(delay) {
    clearTimeout(timer);
    if (!adminOn || userOff || reduce || document.documentElement.classList.contains('cb-off') || randomVisits >= MAX_SESSION) return;
    timer = setTimeout(function () {
      show(undefined, undefined, 'random').then(function () { schedule(); });
    }, delay == null ? rnd(MIN_GAP, MAX_GAP) : delay);
  }

  function activityVisit() {
    if (!calm()) {
      activityTimer = setTimeout(activityVisit, ACTIVITY_DELAY);
      return;
    }
    show(undefined, undefined, 'random').then(function (shown) {
      if (shown) schedule();
    });
  }

  function requestLive() {
    clearTimeout(liveTimer);
    if (!queue.length || busy || !loggedIn() || !adminOn || userOff || reduce || document.documentElement.classList.contains('cb-off')) return;
    if (document.hidden) return;
    var waitFor = LIVE_GAP - (Date.now() - lastLive);
    if (waitFor > 0) {
      liveTimer = setTimeout(requestLive, waitFor);
      return;
    }
    if (!calm()) {
      liveTimer = setTimeout(requestLive, 1000);
      return;
    }
    lastLive = Date.now();
    show('peek', undefined, 'live').then(function () {
      if (queue.length) requestLive();
    });
  }

  /* ---------------- REAL-TIME WATCHER ---------------- */
  function g(name) { try { return (0, eval)(name); } catch (e) { return undefined; } }
  function loggedIn() { var r = g('typeof currentRole!=="undefined"?currentRole:null'); return !!r; }
  function firstDelay() { return loggedIn() ? FIRST_DELAY : LOGIN_FIRST_DELAY; }
  function menuList() { var m = g('typeof menu!=="undefined"?menu:null'); return Array.isArray(m) ? m : []; }
  function orderList() { var o = g('typeof orders!=="undefined"?orders:null'); return Array.isArray(o) ? o : []; }

  var base = null, baseAt = 0, wasIn = false;
  function snap() {
    var m = {}, o = {};
    var os = {}, tk = {}, r = role();
    menuList().forEach(function (x) {
      var own = r === 'owner' ? ownsItem(x) : true;
      m[x.id] = { n: x.name, q: Number(x.qty || 0), p: x.price, a: x.active !== false, e: x.emoji || '🍽️', sn: x.shopName || (typeof canteenKey === 'function' ? canteenKey(x) : 'abcltd'), own: own };
    });
    orderList().forEach(function (x) { if (x && x.token) { o[x.token] = x.status || ''; os[x.token] = x; } });
    (g('typeof reports!=="undefined"?reports:null') || []).forEach(function (t) { if (t && t.id != null) tk[t.id] = { no: t.no || t.id, sub: t.subject || '', pr: t.priority || '', st: t.status || '' }; });
    return { m: m, o: o, os: os, tk: tk };
  }
  function push(msg) { if (queue.indexOf(msg) < 0 && queue.length < 3) queue.push(msg); }

  function role() { return g('typeof currentRole!=="undefined"?currentRole:null') || ''; }
  function lowLevel() { try { return window.CBMaster ? CBMaster.lowStock() : 10; } catch (e) { return 10; } }
  function ownsItem(x) {
    try { if (typeof isCurrentOwnersItem === 'function' && isCurrentOwnersItem(x)) return true; } catch (e) {}
    var u = g('typeof currentUser!=="undefined"?currentUser:null') || {};
    return !u.shopId && !x.shopId && !x.ownerId;        // simple/local setups with no shop IDs: one shared canteen
  }
  function ownsOrder(o) {
    if (role() !== 'owner') return true;
    var u = g('typeof currentUser!=="undefined"?currentUser:null') || {};
    try { if (typeof isCurrentOwnersOrder === 'function') return !!isCurrentOwnersOrder(o); } catch (e) {}
    return !u.shopId || o.shopId === u.shopId;
  }
  /* Shop owner: only THEIR canteen.  Admin: every canteen + tickets + cancellations. */
  function staffPoll(now) {
    var admin = role() === 'admin', th = lowLevel(), msgs = [];
    Object.keys(now.m).forEach(function (id) {
      var a = now.m[id], b = base.m[id]; if (!b || !a.own) return;
      var where = admin ? ' (' + a.sn + ')' : '';
      if (a.q <= 0 && b.q > 0) msgs.push('😱 ' + a.n + ' is SOLD OUT' + where + '!');
      else if (a.q > 0 && a.q <= th && b.q > th) msgs.push('⚠️ Low stock: only ' + a.q + ' ' + a.n + ' left' + where + '.');
      else if (a.q > 0 && a.q <= th && a.q < b.q) msgs.push('📉 ' + a.n + ' down to ' + a.q + where + ' — restock soon.');
      else if (a.q > b.q && b.q <= th) msgs.push('📦 ' + a.n + ' restocked: ' + a.q + where + '.');
      if (admin && b.a && !a.a) msgs.push('🚫 ' + a.n + ' was switched off' + where + '.');
    });
    Object.keys(now.o).forEach(function (t) {
      var ord = now.os[t]; if (!ord || !ownsOrder(ord)) return;
      var where = admin && ord.shopName ? ' at ' + ord.shopName : '';
      if (!(t in base.o)) { if (!admin) msgs.push('🧾 New order ' + t + ' just came in!'); }
      else if (now.o[t] !== base.o[t]) {
        var st = now.o[t];
        if (st === 'Cancelled') msgs.push('❌ Order ' + t + ' was cancelled' + where + '.');
        else if (st === 'Refunded') msgs.push('💸 Order ' + t + ' was refunded' + where + '.');
        else if (!admin && st === 'Ready') msgs.push('🔔 Order ' + t + ' marked Ready.');
      }
    });
    if (admin) Object.keys(now.tk).forEach(function (id) {
      var t = now.tk[id];
      if (!(id in base.tk)) msgs.push((/high|crit|urgent/i.test(t.pr) ? '🚨 ' : '🎫 ') + 'New ticket ' + t.no + (t.pr ? ' (' + t.pr + ')' : '') + ': ' + t.sub);
    });
    msgs.slice(0, 3).forEach(push);
    if (msgs.length) requestLive();
  }
  function staffFact() {
    var admin = role() === 'admin', th = lowLevel(), facts = [];
    var items = menuList().filter(function (x) {
      if (x.active === false) return false;
      return admin ? true : ownsItem(x);
    });
    var low = items.filter(function (x) { return x.qty > 0 && x.qty <= th; }).sort(function (a, b) { return a.qty - b.qty; });
    var out = items.filter(function (x) { return !(x.qty > 0); });
    var lab = function (x) { return x.name + ' (' + x.qty + (admin ? ', ' + (x.shopName || (typeof canteenKey === 'function' ? canteenKey(x) : 'abcltd')) : '') + ')'; };
    if (low.length) facts.push('⚠️ Low stock (' + low.length + '): ' + low.slice(0, 3).map(lab).join(', ') + (low.length > 3 ? ' …' : ''));
    if (out.length) facts.push('😢 Sold out: ' + out.slice(0, 3).map(function (x) { return x.name + (admin ? ' (' + (x.shopName || (typeof canteenKey === 'function' ? canteenKey(x) : 'abcltd')) + ')' : ''); }).join(', ') + (out.length > 3 ? ' …' : ''));
    var cooking = orderList().filter(function (x) { return x && /prepar/i.test(x.status || '') && ownsOrder(x); }).length;
    if (cooking) facts.push('👨‍🍳 ' + cooking + ' order' + (cooking > 1 ? 's' : '') + ' cooking right now.');
    if (admin) {
      var open = (g('typeof reports!=="undefined"?reports:null') || []).filter(function (r) { return r && r.status !== 'Closed' && r.status !== 'Resolved'; }).length;
      if (open) facts.push('🎫 ' + open + ' open ticket' + (open > 1 ? 's' : '') + ' need attention.');
      try {
        var c = window.CBMaster && CBMaster.config;
        if (c && c.ordering.enabled === false) facts.push('⏸️ Ordering is PAUSED for everyone.');
        var closed = c ? Object.keys(c.closedShops || {}).length : 0;
        if (closed) facts.push('🏪 ' + closed + ' canteen' + (closed > 1 ? 's are' : ' is') + ' closed by admin.');
      } catch (e) {}
    }
    if (!facts.length) facts.push('✅ All stock levels look healthy.');
    return facts[Math.floor(Math.random() * facts.length)];
  }

  function poll() {
    adminSetup();
    var inNow = loggedIn();
    if (inNow && !wasIn) {
      base = null;
      baseAt = Date.now() + 2500;
      if (!timer) schedule(FIRST_DELAY);
    }
    if (!inNow && wasIn) {
      clearTimeout(liveTimer);
      queue.length = 0;
      base = null;
      abortRoutine();
      schedule(LOGIN_FIRST_DELAY);
    }
    wasIn = inNow;
    if (!inNow) return;
    if (!allowed()) return;
    var now = snap();
    if (!base || Date.now() < baseAt) { base = now; return; }
    if (role() === 'owner' || role() === 'admin') { staffPoll(now); base = now; return; }   // students keep the original live-menu updates below
    var msgs = [], changed = 0, i;
    Object.keys(now.m).forEach(function (id) {
      var a = now.m[id], b = base.m[id];
      if (!b) { changed++; msgs.push('🆕 New on the menu: ' + a.e + ' ' + a.n + ' for ₹' + a.p + '!'); return; }
      if (a.q !== b.q || a.p !== b.p || a.a !== b.a) changed++;
      if (b.a && !a.a) msgs.push('🚫 ' + a.n + ' is no longer available.');
      else if (!b.a && a.a) msgs.push('✅ ' + a.n + ' is back on the menu!');
      else if (a.q <= 0 && b.q > 0) msgs.push('😱 ' + a.n + ' just SOLD OUT!');
      else if (a.q > b.q && b.q <= 0) msgs.push('🎉 ' + a.n + ' is back in stock (' + a.q + ')!');
      else if (a.q <= 10 && a.q > 0 && b.q > 10) msgs.push('⚠️ Low stock! Only ' + a.q + ' ' + a.n + ' left.');
      else if (a.q < b.q) msgs.push('🔥 Someone just grabbed ' + a.n + '! ' + a.q + ' left.');
      else if (a.q > b.q) msgs.push('📦 ' + a.n + ' restocked: ' + a.q + ' available.');
      if (a.p !== b.p) msgs.push('💰 ' + a.n + ' price changed: ₹' + b.p + ' → ₹' + a.p + '.');
    });
    Object.keys(base.m).forEach(function (id) { if (!now.m[id]) { changed++; msgs.push('🗑️ ' + base.m[id].n + ' was removed from the menu.'); } });
    Object.keys(now.o).forEach(function (t) {
      if (!(t in base.o)) msgs.push('🧾 New order ' + t + ' just came in!');
      else if (now.o[t] !== base.o[t]) {
        var s = now.o[t];
        msgs.push((s === 'Ready' ? '🔔 Order ' + t + ' is READY for pickup!' : s === 'Completed' ? '✅ Order ' + t + ' completed. Enjoy!' : s === 'Cancelled' ? '❌ Order ' + t + ' was cancelled.' : '👨‍🍳 Order ' + t + ' is now ' + s + '.'));
      }
    });
    base = now;
    if (!msgs.length) return;
    if (changed > 4) msgs = ['📢 Menu updated live: ' + changed + ' items changed!'];
    msgs.slice(0, 3).forEach(push);
    requestLive();
  }

  function liveFact() {
    if (role() === 'owner' || role() === 'admin') return staffFact();
    var m = menuList().filter(function (x) { return x.active !== false; }), o = orderList();
    var cooking = o.filter(function (x) { return x && /prepar/i.test(x.status || ''); }).length;
    var ready = o.filter(function (x) { return x && x.status === 'Ready'; }).length;
    var low = m.filter(function (x) { return x.qty > 0 && x.qty <= 10; });
    var out = m.filter(function (x) { return !(x.qty > 0); });
    var facts = [];
    if (m.length) {
      var f = pick(m); facts.push((f.emoji || '🍽️') + ' ' + f.name + ': ₹' + f.price + ', ' + (f.qty > 0 ? f.qty + ' left' : 'sold out') + '.');
      var cheap = m.slice().sort(function (a, b) { return a.price - b.price; })[0];
      facts.push('💸 Cheapest bite right now: ' + cheap.name + ' at ₹' + cheap.price + '.');
      facts.push('📋 ' + m.length + ' items live on the menu.');
    }
    if (cooking) facts.push('👨‍🍳 ' + cooking + ' order' + (cooking > 1 ? 's' : '') + ' cooking right now!');
    if (ready) facts.push('🔔 ' + ready + ' order' + (ready > 1 ? 's' : '') + ' ready for pickup!');
    if (low.length) { var l = pick(low); facts.push('⚠️ Hurry! Only ' + l.qty + ' ' + l.name + ' left.'); }
    if (out.length) facts.push('😢 Sold out: ' + out.slice(0, 2).map(function (x) { return x.name; }).join(', ') + '.');
    return facts.length ? pick(facts) : null;
  }

  var fsHooked = false, card = null, saveInProgress = false, cardMessage = '';
  function mascotDoc() {
    try {
      if (!window.firebase || !firebase.firestore) return null;
      return firebase.firestore().collection('campusbite').doc('mascot');
    } catch (error) {
      console.error('Could not access the mascot setting in Firestore:', error);
      return null;
    }
  }
  function setCardMessage(message) {
    cardMessage = message || '';
    paintCard();
  }
  function paintCard() {
    if (!card) return;
    var toggle = card.querySelector('#cbMascotSwitch');
    var status = card.querySelector('#cbMascotState');
    if (!toggle || !status) return;
    toggle.setAttribute('aria-checked', String(adminOn));
    toggle.disabled = saveInProgress;
    toggle.style.background = adminOn ? '#10b981' : '#cbd5e1';
    toggle.firstChild.style.transform = adminOn ? 'translateX(22px)' : 'translateX(0)';
    status.textContent = saveInProgress ? 'Saving…' : (cardMessage || (adminOn ? 'ON for all users' : 'OFF for all users'));
  }
  function applyAdmin(on) {
    var changed = adminOn !== (on !== false);
    adminOn = on !== false;
    try { localStorage.setItem(ADMIN_KEY, adminOn ? '1' : '0'); } catch (error) {
      console.warn('Could not remember the mascot setting in this browser:', error);
    }
    if (!adminOn) {
      clearTimeout(timer);
      clearTimeout(liveTimer);
      queue.length = 0;
      abortRoutine();
    } else if (changed) {
      schedule(firstDelay());
      requestLive();
    }
    paintCard();
  }
  function connectAdminSetting() {
    if (fsHooked) return;
    var ref = mascotDoc();
    if (!ref) {
      setCardMessage('Cloud setting unavailable; using this browser’s setting.');
      return;
    }
    fsHooked = true;
    ref.onSnapshot(function (snapshot) {
      if (!snapshot.exists) {
        setCardMessage('Using this browser setting until an admin saves one.');
        return;
      }
      var setting = snapshot.data();
      if (!setting || typeof setting.enabled !== 'boolean') {
        console.error('Invalid mascot setting in Firestore: expected a boolean "enabled" value.');
        setCardMessage('Cloud setting is invalid; using this browser’s setting.');
        return;
      }
      cardMessage = '';
      applyAdmin(setting.enabled);
    }, function (error) {
      console.error('Could not read the shared mascot setting from Firestore:', error);
      setCardMessage('Cloud setting unavailable; using this browser’s setting.');
    });
  }
  function adminSetup() {
    var role = g('typeof currentRole!=="undefined"?currentRole:null');
    var view = document.getElementById('adminView');
    if (role !== 'admin' || !view) {
      if (card && card.parentNode) card.remove();
      card = null;
      return;
    }
    if (card && card.parentNode === view) return;

    card = document.createElement('section');
    card.id = 'cbMascotCard';
    card.className = 'bg-white rounded-2xl border border-slate-200 p-4 shadow-sm mb-4 flex flex-wrap items-center gap-3 justify-between';
    card.innerHTML = '<div><h3 class="font-black">🐾 Fun Mascots</h3><p class="text-xs text-slate-500">Sammy, Whiskers, Buddy &amp; Spotty pop up briefly with live food updates. Status: <b id="cbMascotState"></b></p></div>' +
      '<div class="flex items-center gap-3"><button type="button" id="cbMascotTest" class="px-3 py-2 rounded-xl bg-slate-100 font-bold text-sm">Test now</button>' +
      '<button type="button" id="cbMascotSwitch" role="switch" aria-label="Turn mascots on or off" style="position:relative;width:52px;height:30px;border-radius:9999px;border:0;cursor:pointer;transition:background .2s"><span style="position:absolute;left:4px;top:4px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .2s"></span></button></div>';
    view.insertBefore(card, view.firstChild);
    card.querySelector('#cbMascotSwitch').addEventListener('click', function () {
      if (saveInProgress) return;
      var ref = mascotDoc();
      if (!ref) {
        alert('Could not save the mascot setting. Check Firebase configuration and Firestore rules.');
        return;
      }
      var previous = adminOn, next = !adminOn;
      saveInProgress = true;
      cardMessage = '';
      applyAdmin(next);
      paintCard();
      try {
        ref.set({ enabled: next, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true })
          .then(function () { cardMessage = 'Saved for all users.'; })
          .catch(function (error) {
            console.error('Could not save the shared mascot setting:', error);
            cardMessage = '';
            applyAdmin(previous);
            alert('Could not save the mascot setting. Check that Firestore rules allow admins to update it.');
          })
          .finally(function () {
            saveInProgress = false;
            paintCard();
          });
      } catch (error) {
        console.error('Could not save the shared mascot setting:', error);
        saveInProgress = false;
        cardMessage = '';
        applyAdmin(previous);
        paintCard();
        alert('Could not save the mascot setting. Check that Firestore rules allow admins to update it.');
      }
    });
    card.querySelector('#cbMascotTest').addEventListener('click', function () {
      if (!adminOn) { alert('Mascots are OFF. Turn the switch on first.'); return; }
      if (userOff) { alert('Mascots are disabled in this browser.'); return; }
      show('peek', pick(ORDER), 'admin');
    });
    paintCard();
  }

  /* ---------------- Login Page Continuous Animated Tom & Jerry (SVG Rig, No Static Images) ---------------- */
  function initLoginBuddy() {
    var lv = document.getElementById('loginView');
    var cardShell = lv && lv.querySelector('.modal-shell');
    if (!cardShell || cardShell.querySelector('.cblb')) return;

    cardShell.classList.add('cblb-host');
    var buddy = document.createElement('div');
    buddy.className = 'cblb';
    buddy.setAttribute('aria-hidden', 'true');
    buddy.innerHTML =
      '<div class="cblb-tip">Nom nom! Sign in for snacks 🧀</div>' +
      '<div class="cblb-stage">' +
        '<svg class="cblb-svg" viewBox="0 0 238 216" xmlns="http://www.w3.org/2000/svg">' +
          '<defs>' +
            '<linearGradient id="tjTomFur" x1="0%" y1="0%" x2="100%" y2="100%">' +
              '<stop offset="0%" stop-color="#8b99ab"/><stop offset="52%" stop-color="#6e7d8f"/><stop offset="100%" stop-color="#536070"/>' +
            '</linearGradient>' +
            '<linearGradient id="tjTomBelly" x1="0%" y1="0%" x2="0%" y2="100%">' +
              '<stop offset="0%" stop-color="#eef2f6"/><stop offset="100%" stop-color="#c9d3de"/>' +
            '</linearGradient>' +
            '<linearGradient id="tjJerryFur" x1="0%" y1="0%" x2="100%" y2="100%">' +
              '<stop offset="0%" stop-color="#c56c39"/><stop offset="55%" stop-color="#a24e23"/><stop offset="100%" stop-color="#7f3917"/>' +
            '</linearGradient>' +
            '<linearGradient id="tjJerryBelly" x1="0%" y1="0%" x2="0%" y2="100%">' +
              '<stop offset="0%" stop-color="#fde4c8"/><stop offset="100%" stop-color="#f2ba82"/>' +
            '</linearGradient>' +
            '<linearGradient id="tjPinkEar" x1="0%" y1="0%" x2="0%" y2="100%">' +
              '<stop offset="0%" stop-color="#fba8a4"/><stop offset="100%" stop-color="#ea7d76"/>' +
            '</linearGradient>' +
            '<linearGradient id="tjCheese" x1="0%" y1="0%" x2="100%" y2="100%">' +
              '<stop offset="0%" stop-color="#fef08a"/><stop offset="48%" stop-color="#facc15"/><stop offset="100%" stop-color="#ca8a04"/>' +
            '</linearGradient>' +
            '<linearGradient id="tjSamosa" x1="0%" y1="0%" x2="0%" y2="100%">' +
              '<stop offset="0%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#d97706"/>' +
            '</linearGradient>' +
            '<clipPath id="tjTomEyeClipL"><ellipse cx="89" cy="69" rx="7.2" ry="12.2"/></clipPath>' +
            '<clipPath id="tjTomEyeClipR"><ellipse cx="72" cy="70" rx="8" ry="12.8"/></clipPath>' +
            '<clipPath id="tjJerryEyeClipL"><ellipse cx="14.5" cy="-6.5" rx="4.4" ry="6.4"/></clipPath>' +
            '<clipPath id="tjJerryEyeClipR"><ellipse cx="4.5" cy="-6" rx="4.8" ry="6.8"/></clipPath>' +
          '</defs>' +

          '<g id="tjDuo">' +
            /* Ground shadows */
            '<ellipse id="tjTomShadow" cx="70" cy="197" rx="35" ry="6.5" fill="rgba(15,23,42,.38)"/>' +
            '<ellipse id="tjFoodShadow" cx="132" cy="196" rx="25" ry="5.2" fill="rgba(15,23,42,.3)"/>' +
            '<ellipse id="tjJerryShadow" cx="185" cy="197" rx="21" ry="5" fill="rgba(15,23,42,.34)"/>' +

            /* ---------------- TOM ---------------- */
            /* Tapered S-curved tail with multi-tufted classic white tip */
            '<g id="tjTomTail" transform="translate(46,156)">' +
              '<path d="M2,3 C-17,4 -32,-12 -30,-31 C-29,-39 -24,-46 -18,-44 C-15,-42 -18,-35 -21,-29 C-22,-17 -11,-5 4,-4 Z" fill="url(#tjTomFur)" stroke="#14181f" stroke-width="2.2" stroke-linejoin="round"/>' +
              '<path d="M-21,-38 C-26,-43 -22,-53 -15,-49 C-13,-53 -8,-48 -12,-42 C-8,-40 -12,-35 -18,-36 Z" fill="#f8fafc" stroke="#14181f" stroke-width="1.9" stroke-linejoin="round"/>' +
            '</g>' +

            /* Tom far leg + fluffy anklet + 3-toed cat foot */
            '<g id="tjTomLegL" transform="translate(75,155)">' +
              '<path d="M-5.5,0 L-4.5,19 C-4.5,22 4.5,22 4.5,19 L5.5,0 Z" fill="#596777" stroke="#14181f" stroke-width="2.2" stroke-linejoin="round"/>' +
              '<g id="tjTomShinL" transform="translate(0,19)">' +
                '<path d="M-4,0 L-3.8,11 L-5.5,13 L4.8,13 L3.8,11 L4,0 Z" fill="#596777" stroke="#14181f" stroke-width="2.1"/>' +
                '<path d="M-5.5,12 C-7,17 -4,20 9,20 C16,20 18,16 14,13.5 C16,12 13,10 9,10.5 C5,9 -2,10 -5.5,12 Z" fill="#f1f5f9" stroke="#14181f" stroke-width="2.1" stroke-linejoin="round"/>' +
                '<path d="M8,16 Q12,16 15,15 M9,13.5 Q12,13 14,12.5" fill="none" stroke="#14181f" stroke-width="1.35" stroke-linecap="round"/>' +
              '</g>' +
            '</g>' +

            /* Tom near leg + fluffy anklet + 3-toed cat foot */
            '<g id="tjTomLegR" transform="translate(61,155)">' +
              '<path d="M-6,0 L-5,19 C-5,22 5,22 5,19 L6,0 Z" fill="url(#tjTomFur)" stroke="#14181f" stroke-width="2.2" stroke-linejoin="round"/>' +
              '<g id="tjTomShinR" transform="translate(0,19)">' +
                '<path d="M-4.2,0 L-4,11 L-5.8,13 L5,13 L4,11 L4.2,0 Z" fill="url(#tjTomFur)" stroke="#14181f" stroke-width="2.1"/>' +
                '<path d="M-5.5,12 C-7,17 -4,20 10,20 C17,20 19,16 15,13.5 C17,12 14,10 10,10.5 C6,9 -2,10 -5.5,12 Z" fill="#ffffff" stroke="#14181f" stroke-width="2.2" stroke-linejoin="round"/>' +
                '<path d="M9,16 Q13,16 16,15 M9.5,13.5 Q13,13 15,12.5" fill="none" stroke="#14181f" stroke-width="1.35" stroke-linecap="round"/>' +
              '</g>' +
            '</g>' +

            /* Tom upper body */
            '<g id="tjTomUpper">' +
              /* Tom far arm + cuff + 4-finger glove */
              '<g id="tjTomArmL" transform="translate(84,115)">' +
                '<path d="M-4.5,0 L-4,20 C-4,22 4,22 4,20 L4.5,0 Z" fill="#596777" stroke="#14181f" stroke-width="2.1"/>' +
                '<g id="tjTomForeL" transform="translate(0,20)">' +
                  '<path d="M-3.5,0 L-3.2,13 L-4.8,15 L4.8,15 L3.2,13 L3.5,0 Z" fill="#596777" stroke="#14181f" stroke-width="2.1"/>' +
                  '<path d="M-5,14 C-8,16 -8,21 -5,22 C-5.5,26 -1.5,28 1,27 C3.5,28 6.5,26 6,22 C8.5,20 8,16 5,14 Z" fill="#f1f5f9" stroke="#14181f" stroke-width="2" stroke-linejoin="round"/>' +
                  '<path d="M-2,21 L-2,26 M2,21 L2,26" stroke="#14181f" stroke-width="1.25" stroke-linecap="round"/>' +
                '</g>' +
              '</g>' +

              /* Tom torso + cel shadow + iconic M-curved silvery belly patch */
              '<g id="tjTomTorso">' +
                '<path d="M56,105 C44,117 41,142 48,157 C54,167 85,167 90,155 C95,140 89,114 79,104 Z" fill="url(#tjTomFur)" stroke="#14181f" stroke-width="2.4" stroke-linejoin="round"/>' +
                '<path d="M56,108 C47,120 45,142 51,156 C55,162 61,163 63,160 C55,148 53,125 60,108 Z" fill="rgba(15,23,42,.14)"/>' +
                '<path d="M62,107 C67,114 72,110 76,107 C84,120 86,144 80,157 C72,161 61,160 57,153 C53,140 55,119 62,107 Z" fill="url(#tjTomBelly)" stroke="#14181f" stroke-width="1.6"/>' +
              '</g>' +

              /* Tom Head (classic large cat proportions, wide cheek tufts, expressive brow) */
              '<g id="tjTomHead">' +
                /* Far ear */
                '<g id="tjTomEarL" transform="translate(86,52)">' +
                  '<path d="M-4,4 C1,-11 9,-22 14,-24 C15,-14 14,-2 11,7 Z" fill="#596777" stroke="#14181f" stroke-width="2.2" stroke-linejoin="round"/>' +
                  '<path d="M-1,2 C3,-9 8,-17 11,-18 C11,-11 10,-2 8,5 Z" fill="url(#tjPinkEar)"/>' +
                '</g>' +
                /* Cranium + signature 3-point cheek tufts + crown hair spikes */
                '<path d="M57,102 C45,97 41,89 47,84 L38,81 L46,76 L39,69 L48,66 C47,52 57,42 70,41 L66,33 L73,39 L77,32 L80,41 C93,43 101,55 98,69 C103,76 102,91 91,98 C83,104 68,106 57,102 Z" fill="url(#tjTomFur)" stroke="#14181f" stroke-width="2.4" stroke-linejoin="round"/>' +
                /* Cheek fur highlight */
                '<path d="M56,95 C64,101 81,102 89,96" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="3" stroke-linecap="round"/>' +
                /* Near ear */
                '<g id="tjTomEarR" transform="translate(56,52)">' +
                  '<path d="M-7,6 C-11,-7 -13,-20 -11,-25 C-3,-20 4,-9 8,1 Z" fill="url(#tjTomFur)" stroke="#14181f" stroke-width="2.2" stroke-linejoin="round"/>' +
                  '<path d="M-4,3 C-7,-6 -8,-15 -7,-18 C-2,-14 2,-7 4,-1 Z" fill="url(#tjPinkEar)"/>' +
                '</g>' +
                /* Forehead silvery blaze */
                '<path d="M74,52 Q80,60 81,74 L77,74 Q75,62 71,54 Z" fill="#dbe2ea"/>' +

                /* Far eye */
                '<ellipse cx="89" cy="69" rx="7.2" ry="12.2" fill="#f8f186" stroke="#14181f" stroke-width="2.1"/>' +
                '<g clip-path="url(#tjTomEyeClipL)">' +
                  '<g id="tjTomPupilL"><ellipse cx="90.5" cy="69.5" rx="3.1" ry="5.9" fill="#0f172a"/><circle cx="89.4" cy="66.8" r="1.3" fill="#ffffff"/></g>' +
                  '<rect id="tjTomLidL" x="79" y="55" width="20" height="27" fill="#6e7d8f"/>' +
                  '<ellipse id="tjTomSquintL" cx="89" cy="83.5" rx="8.5" ry="5.5" fill="#6e7d8f"/>' +
                '</g>' +

                /* Near eye */
                '<ellipse cx="72" cy="70" rx="8" ry="12.8" fill="#f8f186" stroke="#14181f" stroke-width="2.1"/>' +
                '<g clip-path="url(#tjTomEyeClipR)">' +
                  '<g id="tjTomPupilR"><ellipse cx="73.5" cy="70.5" rx="3.4" ry="6.2" fill="#0f172a"/><circle cx="72.3" cy="67.8" r="1.4" fill="#ffffff"/></g>' +
                  '<rect id="tjTomLidR" x="61" y="55" width="22" height="29" fill="#6e7d8f"/>' +
                  '<ellipse id="tjTomSquintR" cx="72" cy="84.5" rx="9.5" ry="5.5" fill="#6e7d8f"/>' +
                '</g>' +

                /* Bold tapered classic cartoon eyebrows */
                '<path id="tjTomBrowL" d="M82,53 C86,47 93,48 96,54 C92,51 86,51 82,53 Z" fill="#14181f" stroke="#14181f" stroke-width="1.3" stroke-linejoin="round"/>' +
                '<path id="tjTomBrowR" d="M62,53 C66,46 74,47 78,53 C73,50 67,50 62,53 Z" fill="#14181f" stroke="#14181f" stroke-width="1.3" stroke-linejoin="round"/>' +

                /* Animated mouth + maroon cavity + pink tongue + chin */
                '<g id="tjTomMouthGroup" transform="translate(83,89)">' +
                  '<path d="M-9,-1 C-6,13 10,14 14,2 C14,-2 -9,-2 -9,-1 Z" fill="#6b1025" stroke="#14181f" stroke-width="2"/>' +
                  '<ellipse cx="3" cy="7" rx="5.8" ry="3.4" fill="#fb7185"/>' +
                  '<path d="M-4,0 Q2,3 8,0" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>' +
                '</g>' +

                /* Fluffy twin muzzle whisker pads + shiny black nose */
                '<path d="M67,85 C64,78 74,74 83,78 C92,73 105,77 104,86 C103,92 92,92 85,89 C77,93 69,91 67,85 Z" fill="#f4f6f9" stroke="#14181f" stroke-width="2.1" stroke-linejoin="round"/>' +
                '<ellipse cx="97.5" cy="79.5" rx="4.9" ry="3.4" fill="#14181f"/>' +
                '<ellipse cx="96.2" cy="78.4" rx="1.6" ry="1" fill="#ffffff"/>' +
                /* Whiskers */
                '<path d="M74,83 Q56,79 42,84 M74,86 Q57,86 44,91 M75,89 Q60,92 49,96 M99,82 Q111,78 120,80 M99,85 Q111,85 119,88" fill="none" stroke="#14181f" stroke-width="1.35" stroke-linecap="round"/>' +
              '</g>' +

              /* Tom near arm + fur cuff + 4-finger cartoon glove + held cheese bite */
              '<g id="tjTomArmR" transform="translate(58,114)">' +
                '<path d="M-4.5,0 L-4,22 C-4,24 4,24 4,22 L4.5,0 Z" fill="url(#tjTomFur)" stroke="#14181f" stroke-width="2.1"/>' +
                '<g id="tjTomForeR" transform="translate(0,22)">' +
                  '<path d="M-3.5,0 L-3.2,14 L-5,16 L5,16 L3.2,14 L3.5,0 Z" fill="url(#tjTomFur)" stroke="#14181f" stroke-width="2.1"/>' +
                  '<g id="tjTomBite" transform="translate(4,22)" opacity="0">' +
                    '<polygon points="-5,2 7,2 2,-7" fill="url(#tjCheese)" stroke="#14181f" stroke-width="1.7" stroke-linejoin="round"/>' +
                  '</g>' +
                  '<path d="M-5.5,15 C-9,17 -9,22 -5.5,23.5 C-6,28 -1.5,30 1.2,29 C4,30 7.2,27.5 6.8,23.5 C9.5,21.5 9,17 5.5,15 Z" fill="#ffffff" stroke="#14181f" stroke-width="2.1" stroke-linejoin="round"/>' +
                  '<path d="M-2.2,22 L-2.2,27.5 M2.2,22 L2.2,27.5" stroke="#14181f" stroke-width="1.3" stroke-linecap="round"/>' +
                '</g>' +
              '</g>' +
            '</g>' +

            /* ---------------- FOOD PLATTER ---------------- */
            '<g id="tjFoodGroup" transform="translate(132,188)">' +
              '<path id="tjSteam1" d="M-9,-20 Q-14,-29 -7,-38" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="2.1" stroke-linecap="round"/>' +
              '<path id="tjSteam2" d="M9,-21 Q14,-30 8,-39" fill="none" stroke="rgba(255,255,255,.58)" stroke-width="2.1" stroke-linecap="round"/>' +
              '<ellipse cx="0" cy="0" rx="26" ry="7.6" fill="#f8fafc" stroke="#14181f" stroke-width="2.1"/>' +
              '<ellipse cx="0" cy="-.6" rx="19" ry="4.6" fill="#e2e8f0"/>' +
              '<path d="M-17,-1 L-6,-20 L6,-1 Z" fill="url(#tjSamosa)" stroke="#14181f" stroke-width="2" stroke-linejoin="round"/>' +
              '<path d="M-11,-5 Q-6,-12 -1,-5" fill="none" stroke="#92400e" stroke-width="1.25" stroke-linecap="round"/>' +
              '<polygon points="-1,-1 20,-1 13,-19" fill="url(#tjCheese)" stroke="#14181f" stroke-width="2" stroke-linejoin="round"/>' +
              '<circle cx="8" cy="-5.5" r="2.2" fill="#a16207"/><circle cx="13" cy="-10" r="1.6" fill="#a16207"/><circle cx="3.5" cy="-10" r="1.5" fill="#a16207"/>' +
            '</g>' +

            /* ---------------- JERRY (classic chestnut mouse, huge cupped ears, upturned snout) ---------------- */
            '<g id="tjJerryRoot" transform="translate(185,189)">' +
              '<g id="tjJerryTail" transform="translate(-8,-10)">' +
                '<path d="M0,0 C-15,-1 -21,-17 -11,-27" fill="none" stroke="#14181f" stroke-width="4.4" stroke-linecap="round"/>' +
                '<path d="M0,0 C-15,-1 -21,-17 -11,-27" fill="none" stroke="#a24e23" stroke-width="2.4" stroke-linecap="round"/>' +
              '</g>' +
              '<g id="tjJerryLegL" transform="translate(3,-14)">' +
                '<path d="M-2.5,0 L-2,11 L2,11 L2.5,0 Z" fill="#7f3917" stroke="#14181f" stroke-width="1.8"/>' +
                '<path d="M-3,10 C-4,14 -1,15 8,15 C12,15 13,12 9,10.5 C6,9.5 0,9.5 -3,10 Z" fill="#f2ba82" stroke="#14181f" stroke-width="1.8" stroke-linejoin="round"/>' +
              '</g>' +
              '<g id="tjJerryLegR" transform="translate(-5,-14)">' +
                '<path d="M-2.5,0 L-2,11 L2,11 L2.5,0 Z" fill="url(#tjJerryFur)" stroke="#14181f" stroke-width="1.8"/>' +
                '<path d="M-3,10 C-4,14 -1,15 9,15 C13,15 14,12 10,10.5 C7,9.5 0,9.5 -3,10 Z" fill="#fde4c8" stroke="#14181f" stroke-width="1.8" stroke-linejoin="round"/>' +
              '</g>' +

              '<g id="tjJerryUpper">' +
                '<g id="tjJerryArmL" transform="translate(7,-31)">' +
                  '<path d="M-2.5,0 L-2,12 C-2,14 2.5,14 2.5,12 L2.5,0 Z" fill="#7f3917" stroke="#14181f" stroke-width="1.8"/>' +
                  '<circle cx="1" cy="13" r="3.5" fill="#f2ba82" stroke="#14181f" stroke-width="1.7"/>' +
                '</g>' +
                /* Jerry torso */
                '<path d="M-11,-35 C-16,-22 -14,-11 -6,-9 C4,-8 13,-14 11,-28 C10,-35 2,-39 -11,-35 Z" fill="url(#tjJerryFur)" stroke="#14181f" stroke-width="2.1"/>' +
                '<ellipse cx="2.5" cy="-21" rx="6.2" ry="9.5" fill="url(#tjJerryBelly)"/>' +

                /* Jerry Head (huge ears + hair tuft + upturned snout) */
                '<g id="tjJerryHead" transform="translate(0,-35)">' +
                  '<g id="tjJerryEarL" transform="translate(12,-19)">' +
                    '<ellipse cx="0" cy="0" rx="11.2" ry="12.2" transform="rotate(14)" fill="#7f3917" stroke="#14181f" stroke-width="2"/>' +
                    '<ellipse cx="-.5" cy=".6" rx="7.6" ry="8.4" transform="rotate(14)" fill="url(#tjPinkEar)"/>' +
                    '<path d="M-3,3 Q1,0 4,4" fill="none" stroke="#c25951" stroke-width="1.3" stroke-linecap="round"/>' +
                  '</g>' +
                  '<path d="M-14,-2 C-16,-15 -6,-24 6,-23 L5,-29 L8,-24 L11,-28 L11,-22 C18,-19 22,-11 20,-2 C18,6 9,11 -2,10 C-11,9 -14,3 -14,-2 Z" fill="url(#tjJerryFur)" stroke="#14181f" stroke-width="2.1" stroke-linejoin="round"/>' +
                  '<g id="tjJerryEarR" transform="translate(-14,-18)">' +
                    '<ellipse cx="0" cy="0" rx="11.6" ry="12.6" transform="rotate(-16)" fill="url(#tjJerryFur)" stroke="#14181f" stroke-width="2"/>' +
                    '<ellipse cx=".6" cy=".6" rx="7.8" ry="8.6" transform="rotate(-16)" fill="url(#tjPinkEar)"/>' +
                    '<path d="M-3,3 Q0,0 3,4" fill="none" stroke="#c25951" stroke-width="1.3" stroke-linecap="round"/>' +
                  '</g>' +
                  /* Cute peach muzzle + happy mouth + upturned black mouse nose */
                  '<path d="M-1,2 C-1,-3 7,-6 16,-4 C23,-2 25,3 20,7 C14,10 1,9 -1,2 Z" fill="url(#tjJerryBelly)" stroke="#14181f" stroke-width="1.7" stroke-linejoin="round"/>' +
                  '<path id="tjJerryMouth" d="M6,2 C9,8 16,8 18,2 Z" fill="#7f1d1d" stroke="#14181f" stroke-width="1.7" stroke-linejoin="round"/>' +
                  '<ellipse cx="21" cy="-3.2" rx="3.2" ry="2.3" fill="#14181f"/>' +
                  '<ellipse cx="20.2" cy="-3.9" rx="1" ry=".7" fill="#ffffff"/>' +
                  '<path d="M18,-1 Q25,-3 29,-1 M18,1 Q25,1 28,3 M0,1 Q-8,-1 -13,1 M0,3 Q-7,4 -11,6" fill="none" stroke="#14181f" stroke-width="1.15" stroke-linecap="round"/>' +

                  /* Jerry expressive white eyes */
                  '<ellipse cx="14.5" cy="-6.5" rx="4.4" ry="6.4" fill="#ffffff" stroke="#14181f" stroke-width="1.75"/>' +
                  '<g clip-path="url(#tjJerryEyeClipL)">' +
                    '<g id="tjJerryPupilL"><ellipse cx="15.6" cy="-6.2" rx="2.2" ry="3.7" fill="#0f172a"/><circle cx="14.8" cy="-7.8" r="1" fill="#ffffff"/></g>' +
                    '<rect id="tjJerryLidL" x="8" y="-14" width="13" height="16" fill="#a24e23"/>' +
                  '</g>' +
                  '<ellipse cx="4.5" cy="-6" rx="4.8" ry="6.8" fill="#ffffff" stroke="#14181f" stroke-width="1.75"/>' +
                  '<g clip-path="url(#tjJerryEyeClipR)">' +
                    '<g id="tjJerryPupilR"><ellipse cx="5.8" cy="-5.8" rx="2.4" ry="3.9" fill="#0f172a"/><circle cx="5" cy="-7.5" r="1.05" fill="#ffffff"/></g>' +
                    '<rect id="tjJerryLidR" x="-2" y="-14" width="14" height="17" fill="#a24e23"/>' +
                  '</g>' +
                  '<path id="tjJerryBrowL" d="M10.5,-15 Q14.5,-18.5 18.5,-15" fill="none" stroke="#14181f" stroke-width="1.9" stroke-linecap="round"/>' +
                  '<path id="tjJerryBrowR" d="M0,-15 Q4.5,-18.5 9,-15" fill="none" stroke="#14181f" stroke-width="1.9" stroke-linecap="round"/>' +
                '</g>' +

                /* Jerry cheese wedge in hand */
                '<g id="tjJerryCheese" transform="translate(12,-22)">' +
                  '<polygon points="-6,4 9,4 3,-9" fill="url(#tjCheese)" stroke="#14181f" stroke-width="1.7" stroke-linejoin="round"/>' +
                  '<circle cx="1.5" cy="0" r="1.5" fill="#a16207"/>' +
                '</g>' +

                /* Jerry near arm */
                '<g id="tjJerryArmR" transform="translate(-5,-30)">' +
                  '<path d="M-2.5,0 L-2,12 C-2,14 2.5,14 2.5,12 L2.5,0 Z" fill="url(#tjJerryFur)" stroke="#14181f" stroke-width="1.8"/>' +
                  '<circle cx="1" cy="13" r="3.6" fill="#fde4c8" stroke="#14181f" stroke-width="1.7"/>' +
                '</g>' +
              '</g>' +
            '</g>' +
          '</g>' +
        '</svg>' +
      '</div>';
    cardShell.appendChild(buddy);

    var tip = buddy.querySelector('.cblb-tip');
    var el = {
      duo: buddy.querySelector('#tjDuo'),
      tomShadow: buddy.querySelector('#tjTomShadow'),
      foodShadow: buddy.querySelector('#tjFoodShadow'),
      jerryShadow: buddy.querySelector('#tjJerryShadow'),
      tomTail: buddy.querySelector('#tjTomTail'),
      tomLegL: buddy.querySelector('#tjTomLegL'),
      tomShinL: buddy.querySelector('#tjTomShinL'),
      tomLegR: buddy.querySelector('#tjTomLegR'),
      tomShinR: buddy.querySelector('#tjTomShinR'),
      tomUpper: buddy.querySelector('#tjTomUpper'),
      tomArmL: buddy.querySelector('#tjTomArmL'),
      tomForeL: buddy.querySelector('#tjTomForeL'),
      tomHead: buddy.querySelector('#tjTomHead'),
      tomEarL: buddy.querySelector('#tjTomEarL'),
      tomEarR: buddy.querySelector('#tjTomEarR'),
      tomPupilL: buddy.querySelector('#tjTomPupilL'),
      tomPupilR: buddy.querySelector('#tjTomPupilR'),
      tomLidL: buddy.querySelector('#tjTomLidL'),
      tomLidR: buddy.querySelector('#tjTomLidR'),
      tomSquintL: buddy.querySelector('#tjTomSquintL'),
      tomSquintR: buddy.querySelector('#tjTomSquintR'),
      tomBrowL: buddy.querySelector('#tjTomBrowL'),
      tomBrowR: buddy.querySelector('#tjTomBrowR'),
      tomMouth: buddy.querySelector('#tjTomMouthGroup'),
      tomArmR: buddy.querySelector('#tjTomArmR'),
      tomForeR: buddy.querySelector('#tjTomForeR'),
      tomBite: buddy.querySelector('#tjTomBite'),
      food: buddy.querySelector('#tjFoodGroup'),
      steam1: buddy.querySelector('#tjSteam1'),
      steam2: buddy.querySelector('#tjSteam2'),
      jerryRoot: buddy.querySelector('#tjJerryRoot'),
      jerryTail: buddy.querySelector('#tjJerryTail'),
      jerryLegL: buddy.querySelector('#tjJerryLegL'),
      jerryLegR: buddy.querySelector('#tjJerryLegR'),
      jerryUpper: buddy.querySelector('#tjJerryUpper'),
      jerryArmL: buddy.querySelector('#tjJerryArmL'),
      jerryArmR: buddy.querySelector('#tjJerryArmR'),
      jerryHead: buddy.querySelector('#tjJerryHead'),
      jerryEarL: buddy.querySelector('#tjJerryEarL'),
      jerryEarR: buddy.querySelector('#tjJerryEarR'),
      jerryPupilL: buddy.querySelector('#tjJerryPupilL'),
      jerryPupilR: buddy.querySelector('#tjJerryPupilR'),
      jerryLidL: buddy.querySelector('#tjJerryLidL'),
      jerryLidR: buddy.querySelector('#tjJerryLidR'),
      jerryBrowL: buddy.querySelector('#tjJerryBrowL'),
      jerryBrowR: buddy.querySelector('#tjJerryBrowR'),
      jerryMouth: buddy.querySelector('#tjJerryMouth'),
      jerryCheese: buddy.querySelector('#tjJerryCheese')
    };

    var tipTimer = 0, rafId = 0, lastTs = 0;
    var walkElapsed = 0, walkPhase = 0;
    var state = {
      isWalking: true,
      looking: false,
      covering: false,
      oops: 0,
      hopY: 0,
      hopV: 0,
      gazeX: 0,
      sitBlend: 0,
      eatMix: 0,
      lookMix: 0,
      coverMix: 0,
      eatClock: 0,
      blinkClock: 2.2
    };

    function lerp(a, b, t) { return a + (b - a) * t; }
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function smoothstep(a, b, x) {
      var t = clamp((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    }

    function flashTip(txt, ms) {
      if (!tip) return;
      tip.textContent = txt;
      tip.classList.add('on');
      clearTimeout(tipTimer);
      tipTimer = setTimeout(function () { tip.classList.remove('on'); }, ms || 2000);
    }

    function isVisible() {
      return !!(lv && !lv.classList.contains('hidden') && !document.hidden && !document.documentElement.classList.contains('cb-off'));
    }

    function ensureLoop() {
      if (!rafId && isVisible()) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function startWalkIn() {
      walkElapsed = reduce ? 2 : 0;
      walkPhase = 0;
      state.isWalking = !reduce;
      state.looking = false;
      state.covering = false;
      state.oops = 0;
      state.sitBlend = reduce ? 1 : 0;
      state.eatMix = reduce ? 1 : 0;
      state.lookMix = 0;
      state.coverMix = 0;
      ensureLoop();
    }

    function tick(now) {
      rafId = 0;
      if (!isVisible()) return;
      var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      var t = now / 1000;
      var sm = 1 - Math.exp(-dt * 9);

      /* 1. Continuous walk-in (1.85s) -> smooth sit down */
      var WALK_DUR = 1.85;
      walkElapsed += dt;
      var walkProgress = clamp(walkElapsed / WALK_DUR, 0, 1);
      var easeWalk = 1 - Math.pow(1 - walkProgress, 3);
      var slideDist = innerWidth < 768 ? -68 : -124;
      var slideX = (state.looking || state.covering) ? 0 : slideDist * (1 - easeWalk);
      var walkAmp = (state.looking || state.covering) ? 0 : (1 - smoothstep(0.76, 1.0, walkProgress));
      if (walkProgress >= 1) state.isWalking = false;

      walkPhase += dt * (7.8 * walkAmp);
      var targetSit = (walkProgress >= 0.74 || state.looking || state.covering) ? 1 : 0;
      state.sitBlend = lerp(state.sitBlend, targetSit, 1 - Math.exp(-dt * 5.5));

      var targetLook = state.looking && !state.covering ? 1 : 0;
      var targetCover = state.covering ? 1 : 0;
      var targetEat = (!state.isWalking && !state.looking && !state.covering && state.oops < 0.25) ? 1 : 0;
      state.lookMix = lerp(state.lookMix, targetLook, sm);
      state.coverMix = lerp(state.coverMix, targetCover, 1 - Math.exp(-dt * 11));
      state.eatMix = lerp(state.eatMix, targetEat, 1 - Math.exp(-dt * 5));
      state.oops = Math.max(0, state.oops - dt * 1.45);

      /* Vertical hop spring */
      if (state.hopY > 0 || state.hopV !== 0) {
        state.hopY += state.hopV * dt;
        state.hopV -= 980 * dt;
        if (state.hopY <= 0) { state.hopY = 0; state.hopV = 0; }
      }

      /* Natural blink every ~3.4s */
      state.blinkClock -= dt;
      if (state.blinkClock <= -0.16) state.blinkClock = 2.6 + Math.random() * 2.2;
      var blink = state.blinkClock < 0 ? Math.sin((-state.blinkClock / 0.16) * Math.PI) : 0;

      /* Continuous eating timelines (3.3s Tom loop, 1.65s Jerry nibble loop) */
      state.eatClock += dt;
      var tomLoop = (state.eatClock % 3.3) / 3.3; // 0..1
      var pickPhase = smoothstep(0.05, 0.24, tomLoop) * (1 - smoothstep(0.32, 0.45, tomLoop));
      var liftPhase = smoothstep(0.18, 0.40, tomLoop) * (1 - smoothstep(0.50, 0.64, tomLoop));
      var biteVisible = smoothstep(0.16, 0.22, tomLoop) * (1 - smoothstep(0.45, 0.50, tomLoop)) * state.eatMix;
      var chewEnvelope = smoothstep(0.42, 0.48, tomLoop) * (1 - smoothstep(0.84, 0.90, tomLoop));
      var chewBeat = Math.max(0, Math.sin((tomLoop - 0.44) * Math.PI * 11)) * chewEnvelope * state.eatMix;
      var openBite = smoothstep(0.35, 0.42, tomLoop) * (1 - smoothstep(0.45, 0.50, tomLoop)) * state.eatMix;

      var jerryNibble = (Math.sin(t * 9.5) * 0.5 + 0.5) * state.eatMix;
      var jerryDip = (Math.sin(t * 4.75) * 0.5 + 0.5) * state.eatMix;

      /* Walk stride & sit folding */
      var wSin = Math.sin(walkPhase);
      var wCos = Math.cos(walkPhase);
      var walkBounce = Math.abs(wSin) * 5.5 * walkAmp;
      var breath = Math.sin(t * 2.3) * 1.4;
      var tomBodyY = lerp(-walkBounce, 15 + breath * 0.6 + chewBeat * 1.2, state.sitBlend);
      var oopsShake = Math.sin(t * 46) * 5.5 * state.oops;

      /* Duo global position & ground shadow scaling */
      var hopScale = clamp(1 - state.hopY / 85, 0.55, 1);
      el.duo.setAttribute('transform', 'translate(' + (slideX + oopsShake).toFixed(2) + ',' + (-state.hopY).toFixed(2) + ')');
      el.tomShadow.setAttribute('rx', (34 * hopScale).toFixed(1));
      el.foodShadow.setAttribute('rx', (24 * lerp(0.5, 1, state.sitBlend)).toFixed(1));
      el.jerryShadow.setAttribute('rx', (20 * hopScale).toFixed(1));

      /* Tom Tail */
      var tomTailAng = Math.sin(t * (3.1 + state.eatMix * 1.8 + walkAmp * 3.8)) * (13 + walkAmp * 12);
      el.tomTail.setAttribute('transform', 'translate(46,' + (156 + tomBodyY * 0.85).toFixed(1) + ') rotate(' + tomTailAng.toFixed(1) + ')');

      /* Tom Legs: walk stride smoothly -> fold forward to sit */
      var legWalkL = wSin * 28 * walkAmp;
      var legWalkR = -wSin * 28 * walkAmp;
      var shinWalkL = Math.max(0, -wCos) * 34 * walkAmp;
      var shinWalkR = Math.max(0, wCos) * 34 * walkAmp;
      var thighL = lerp(legWalkL, -68, state.sitBlend);
      var thighR = lerp(legWalkR, -64, state.sitBlend);
      var shinL = lerp(shinWalkL, 72, state.sitBlend);
      var shinR = lerp(shinWalkR, 68, state.sitBlend);
      var hipY = 155 + tomBodyY;
      el.tomLegL.setAttribute('transform', 'translate(75,' + hipY.toFixed(1) + ') rotate(' + thighL.toFixed(1) + ')');
      el.tomShinL.setAttribute('transform', 'translate(0,19) rotate(' + shinL.toFixed(1) + ')');
      el.tomLegR.setAttribute('transform', 'translate(61,' + hipY.toFixed(1) + ') rotate(' + thighR.toFixed(1) + ')');
      el.tomShinR.setAttribute('transform', 'translate(0,19) rotate(' + shinR.toFixed(1) + ')');

      /* Tom Upper body lean + cartoon squash-and-stretch on walk steps & hops */
      var lean = wSin * 3.2 * walkAmp + walkAmp * 4 + state.lookMix * 7 + chewBeat * 2.1 - state.coverMix * 3.5;
      var hopSy = state.hopY > 3 ? clamp(1 + state.hopV / 2200, 0.93, 1.07) : (1 - Math.abs(wSin) * 0.035 * walkAmp - Math.max(0, chewBeat) * 0.022);
      var hopSx = 2 - hopSy;
      el.tomUpper.setAttribute('transform', 'translate(0,' + tomBodyY.toFixed(1) + ') translate(70,150) scale(' + hopSx.toFixed(3) + ',' + hopSy.toFixed(3) + ') rotate(' + lean.toFixed(1) + ') translate(-70,-150)');

      /* Tom Head & Ears */
      var headRot = Math.sin(t * 2.1) * 2.2 + state.lookMix * 6.5 - chewBeat * 4.2 + openBite * 3.2 + state.coverMix * (Math.sin(t * 4.2) * 3.5);
      el.tomHead.setAttribute('transform', 'rotate(' + headRot.toFixed(1) + ',72,106)');
      var earTwitch = Math.sin(t * 3.5) * 2.6 + state.lookMix * -7.5 - state.oops * 13 - state.coverMix * 5;
      el.tomEarL.setAttribute('transform', 'translate(86,52) rotate(' + (-earTwitch).toFixed(1) + ')');
      el.tomEarR.setAttribute('transform', 'translate(56,52) rotate(' + earTwitch.toFixed(1) + ')');

      /* Tom Eyes, Pupils, Blink, Happy Squints, Brows */
      var px = clamp(state.lookMix * (2.6 + state.gazeX * 1.4) + state.eatMix * 0.8 * (1 - liftPhase), -2.5, 4.2);
      var py = clamp(state.eatMix * 1.5 - state.lookMix * 0.6 - state.oops * 1.2, -2.5, 3);
      var pTrans = 'translate(' + px.toFixed(2) + ',' + py.toFixed(2) + ')';
      el.tomPupilL.setAttribute('transform', pTrans);
      el.tomPupilR.setAttribute('transform', pTrans);

      var lidScale = clamp(blink + state.coverMix * 0.85, 0, 1);
      el.tomLidL.setAttribute('transform', 'translate(0,55) scale(1,' + lidScale.toFixed(2) + ') translate(0,-55)');
      el.tomLidR.setAttribute('transform', 'translate(0,55) scale(1,' + lidScale.toFixed(2) + ') translate(0,-55)');

      var squintOffset = chewEnvelope * state.eatMix * 4.6;
      el.tomSquintL.setAttribute('transform', 'translate(0,' + (-squintOffset).toFixed(1) + ')');
      el.tomSquintR.setAttribute('transform', 'translate(0,' + (-squintOffset).toFixed(1) + ')');

      var browLift = state.lookMix * -3.8 - state.oops * 5 + chewBeat * -1.4 + state.coverMix * 2.2;
      el.tomBrowL.setAttribute('transform', 'translate(0,' + browLift.toFixed(1) + ')');
      el.tomBrowR.setAttribute('transform', 'translate(0,' + browLift.toFixed(1) + ')');

      /* Tom Mouth open/chew */
      var jawScale = clamp(0.18 + openBite * 0.92 + chewBeat * 0.68 + state.oops * 0.85 + walkAmp * 0.14, 0.16, 1.15);
      el.tomMouth.setAttribute('transform', 'translate(83,89) scale(1,' + jawScale.toFixed(2) + ')');

      /* Tom Right Arm (front): walk swing -> carry tray -> reach plate & lift bite to mouth -> cover eyes */
      var walkUaR = -wSin * 28 * walkAmp;
      var walkFaR = -12 - Math.abs(wSin) * 14 * walkAmp;
      var trayCarryBlend = (1 - state.sitBlend) * (1 - state.coverMix) * (1 - state.lookMix);
      var eatUaR = lerp(-36, -62, pickPhase);
      var eatFaR = lerp(-28, -42, pickPhase);
      eatUaR = lerp(eatUaR, -84, liftPhase);
      eatFaR = lerp(eatFaR, -74, liftPhase);

      var uaR = lerp(walkUaR, lerp(-44, lerp(eatUaR, -28, state.lookMix), state.sitBlend), 1 - trayCarryBlend * 0.7);
      var faR = lerp(walkFaR, lerp(-56, lerp(eatFaR, -24, state.lookMix), state.sitBlend), 1 - trayCarryBlend * 0.7);
      uaR = lerp(uaR, -142, state.coverMix);
      faR = lerp(faR, -34, state.coverMix);
      el.tomArmR.setAttribute('transform', 'translate(58,114) rotate(' + uaR.toFixed(1) + ')');
      el.tomForeR.setAttribute('transform', 'translate(0,22) rotate(' + faR.toFixed(1) + ')');
      el.tomBite.setAttribute('opacity', biteVisible.toFixed(2));

      /* Tom Left Arm (far): walk swing -> rest -> sweep up to cover far eye */
      var walkUaL = wSin * 26 * walkAmp;
      var walkFaL = -10;
      var uaL = lerp(walkUaL, lerp(-18, -32, state.lookMix), state.sitBlend);
      var faL = lerp(walkFaL, -36, state.sitBlend);
      uaL = lerp(uaL, -158, state.coverMix);
      faL = lerp(faL, -24, state.coverMix);
      el.tomArmL.setAttribute('transform', 'translate(84,115) rotate(' + uaL.toFixed(1) + ')');
      el.tomForeL.setAttribute('transform', 'translate(0,20) rotate(' + faL.toFixed(1) + ')');

      /* Food platter (carried smoothly while walking, rests at floor 132,188 when sitting) */
      var plateX = lerp(108, 132, state.sitBlend);
      var plateY = lerp(148 - walkBounce, 188, state.sitBlend);
      el.food.setAttribute('transform', 'translate(' + plateX.toFixed(1) + ',' + plateY.toFixed(1) + ')');
      var stY1 = -((t * 14) % 10), stOp1 = 1 - Math.abs(((t * 1.4) % 1) - 0.5) * 2;
      var stY2 = -(((t + 0.5) * 14) % 10), stOp2 = 1 - Math.abs((((t + 0.5) * 1.4) % 1) - 0.5) * 2;
      el.steam1.setAttribute('transform', 'translate(0,' + stY1.toFixed(1) + ')');
      el.steam1.setAttribute('opacity', (stOp1 * 0.7).toFixed(2));
      el.steam2.setAttribute('transform', 'translate(0,' + stY2.toFixed(1) + ')');
      el.steam2.setAttribute('opacity', (stOp2 * 0.6).toFixed(2));

      /* ---------------- JERRY ---------------- */
      var jPhase = walkPhase * 1.55;
      var jSin = Math.sin(jPhase);
      var jBounce = Math.abs(jSin) * 5 * walkAmp;
      var jerryY = lerp(-jBounce, 5 + jerryDip * 1.8, state.sitBlend);
      el.jerryRoot.setAttribute('transform', 'translate(185,' + (189 + jerryY).toFixed(1) + ')');

      var jTailAng = Math.sin(t * (4.4 + state.eatMix * 2)) * 18;
      el.jerryTail.setAttribute('transform', 'translate(-8,-10) rotate(' + jTailAng.toFixed(1) + ')');

      var jLegL = lerp(jSin * 28 * walkAmp, -48, state.sitBlend);
      var jLegR = lerp(-jSin * 28 * walkAmp, -42, state.sitBlend);
      el.jerryLegL.setAttribute('transform', 'translate(3,-14) rotate(' + jLegL.toFixed(1) + ')');
      el.jerryLegR.setAttribute('transform', 'translate(-5,-14) rotate(' + jLegR.toFixed(1) + ')');

      var jLean = jSin * 4 * walkAmp + state.lookMix * 9 + jerryDip * 7 - state.coverMix * 4;
      el.jerryUpper.setAttribute('transform', 'rotate(' + jLean.toFixed(1) + ',0,-12)');

      var jHeadRot = jerryDip * 11 + state.lookMix * 7 - state.oops * 8 + Math.sin(t * 3.1) * 3;
      el.jerryHead.setAttribute('transform', 'translate(0,-35) rotate(' + jHeadRot.toFixed(1) + ')');
      var jEarWig = Math.sin(t * 5.2) * 3 + state.oops * 10;
      el.jerryEarL.setAttribute('transform', 'translate(12,-19) rotate(' + jEarWig.toFixed(1) + ')');
      el.jerryEarR.setAttribute('transform', 'translate(-14,-18) rotate(' + (-jEarWig).toFixed(1) + ')');

      var jPx = clamp(state.lookMix * (2 + state.gazeX) + state.eatMix * 0.7, -1.5, 2.8);
      var jPy = clamp(jerryDip * 1.4 - state.lookMix * 0.5, -1.5, 2);
      el.jerryPupilL.setAttribute('transform', 'translate(' + jPx.toFixed(2) + ',' + jPy.toFixed(2) + ')');
      el.jerryPupilR.setAttribute('transform', 'translate(' + jPx.toFixed(2) + ',' + jPy.toFixed(2) + ')');
      el.jerryLidL.setAttribute('transform', 'translate(0,-14) scale(1,' + clamp(blink + state.coverMix * 0.9, 0, 1).toFixed(2) + ') translate(0,14)');
      el.jerryLidR.setAttribute('transform', 'translate(0,-14) scale(1,' + clamp(blink + state.coverMix * 0.9, 0, 1).toFixed(2) + ') translate(0,14)');

      var jBrowY = state.lookMix * -2 - state.oops * 2.5;
      el.jerryBrowL.setAttribute('transform', 'translate(0,' + jBrowY.toFixed(1) + ')');
      el.jerryBrowR.setAttribute('transform', 'translate(0,' + jBrowY.toFixed(1) + ')');
      el.jerryMouth.setAttribute('transform', 'translate(10,3) scale(1,' + (0.6 + jerryNibble * 0.7 + state.oops * 0.9).toFixed(2) + ') translate(-10,-3)');

      /* Jerry arms & held cheese: nibble -> cover eyes on password */
      var jArmCover = lerp(-18, -148, state.coverMix);
      var jArmR = lerp(-24 - jerryDip * 22, -140, state.coverMix);
      var jArmL = lerp(-12 - jerryDip * 18, jArmCover, state.coverMix);
      el.jerryArmR.setAttribute('transform', 'translate(-5,-30) rotate(' + jArmR.toFixed(1) + ')');
      el.jerryArmL.setAttribute('transform', 'translate(7,-31) rotate(' + jArmL.toFixed(1) + ')');
      el.jerryCheese.setAttribute('transform', 'translate(' + lerp(12, 8, state.coverMix).toFixed(1) + ',' + lerp(-22 - jerryDip * 5, -14, state.coverMix).toFixed(1) + ') rotate(' + lerp(-8 + jerryDip * 16, 18, state.coverMix).toFixed(1) + ')');
      el.jerryCheese.setAttribute('opacity', (1 - state.coverMix * 0.85).toFixed(2));

      if (!reduce) rafId = requestAnimationFrame(tick);
    }

    startWalkIn();

    var userIn = document.getElementById('loginUser');
    var passIn = document.getElementById('loginPass');
    var loginErr = document.getElementById('loginError');

    if (userIn) {
      var lookAtUser = function () {
        state.looking = true;
        state.covering = false;
        state.gazeX = clamp(((userIn.value || '').length % 18) / 18, 0, 1);
        ensureLoop();
      };
      userIn.addEventListener('focus', lookAtUser);
      userIn.addEventListener('input', lookAtUser);
      userIn.addEventListener('blur', function () {
        state.looking = false;
      });
    }

    if (passIn) {
      passIn.addEventListener('focus', function () {
        state.covering = true;
        state.looking = false;
        ensureLoop();
      });
      passIn.addEventListener('blur', function () {
        state.covering = false;
      });
    }

    ['loginStudent', 'loginOwner', 'loginAdmin'].forEach(function (id) {
      var btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', function () {
        state.hopV = 195;
        ensureLoop();
      });
    });

    if (loginErr && window.MutationObserver) {
      new MutationObserver(function () {
        if (!loginErr.classList.contains('hidden') && loginErr.textContent.trim()) {
          state.covering = false;
          state.oops = 1.1;
          state.hopV = 180;
          ensureLoop();
          flashTip('Oops! Check your login 👀', 2200);
        }
      }).observe(loginErr, { attributes: true, attributeFilter: ['class'], childList: true });
    }

    if (lv && window.MutationObserver) {
      var wasLvHidden = lv.classList.contains('hidden');
      new MutationObserver(function () {
        var isHidden = lv.classList.contains('hidden');
        if (wasLvHidden && !isHidden) {
          startWalkIn();
        }
        wasLvHidden = isHidden;
      }).observe(lv, { attributes: true, attributeFilter: ['class'] });
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) ensureLoop();
    });

    buddy.addEventListener('click', function () {
      state.hopV = 220;
      ensureLoop();
      flashTip(pick([
        'Nom nom! Sharing cheese & samosa 🧀🥟',
        'Tom & Jerry promise not to peek! 🙈',
        'Fresh snacks waiting inside! 🍽️',
        'Ready for your lunch break? 😺🐭'
      ]), 2200);
    });
  }

  /* ---------------- init ---------------- */
  function init() {
    shell();
    initLoginBuddy();
    connectAdminSetting();
    adminSetup();
    schedule(firstDelay());
    setInterval(poll, POLL);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();

  window.CampusBiteMascot = {
    /* Make a mascot read an announcement aloud (front of the live queue).
       onSpoken() fires once the mascot has really said it. Returns false if it could not be queued. */
    announce: function (text, onSpoken) {
      text = String(text || '').trim();
      if (!text) return false;
      var msg = '📢 ' + text.slice(0, 160);
      if (queue.indexOf(msg) < 0) queue.unshift(msg);
      if (queue.length > 4) queue.length = 4;
      if (typeof onSpoken === 'function') annDone[msg] = onSpoken;
      requestLive();
      return true;
    },
    show: function (kind, who) { return show(kind, who, 'random'); },
    setEnabled: function (v) {
      userOff = !v; try { localStorage.setItem(KEY, v ? '0' : '1'); } catch (e) {}
      if (v) { schedule(); requestLive(); }
      else {
        clearTimeout(timer);
        clearTimeout(liveTimer);
        if (root) { root.classList.remove('on'); bubble.classList.remove('on'); }
      }
    }
  };
})();
/* ==========================================================================
   CampusBite Mascot — mascot.js
   "Sammy the Samosa": a funny 3D cartoon character (pure CSS 3D, no images,
   no libraries) that randomly pops up on the page.

   Install: add ONE line in index.html, right after animations.js:
     <script src="mascot.js"></script>

   Behaviours (picked at random every 8-20 seconds):
     peek   - pokes up from the bottom edge, looks around, hides
     run    - sprints across the screen, bouncing and flipping
     spin   - appears mid-screen, spins in 3D, says a joke, vanishes
   Click / tap him: he does a flip and says something silly.
   Tip: his eyes follow your mouse / finger.

   Turn off:  CampusBiteMascot.setEnabled(false)   (remembered in browser)
   Force one: CampusBiteMascot.show('run')
   Honors prefers-reduced-motion and the page's html.cb-off setting.
   ========================================================================== */
(function () {
  'use strict';
  if (window.CampusBiteMascot) return;

  var KEY = 'campusbite_mascot_off';
  var MIN_GAP = 8000, MAX_GAP = 20000;
  var MAX_PER_LOGIN = 4;
  var JOKES = [
    "I'm 100% samosa, 0% calories! 🤥",
    "Don't skip the queue... I'm already in it!",
    "Warning: I'm too hot to handle 🔥",
    "Roses are red, samosas are fried 🎵",
    "Order me! I'm triangle-tastic!",
    "Exams are tough. Chai is tougher ☕",
    "Hey! Eyes up here, not at the menu 👀",
    "I did 3 flips for this order!",
    "Bro, who ate my chutney?!",
    "Studying on an empty stomach? Never!",
    "I'm not fried, I'm just crispy 😎",
    "Free hugs! (Not free samosas.)"
  ];

  var userOff = false;
  try { userOff = localStorage.getItem(KEY) === '1'; } catch (e) {}

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var timer = null, busy = false, root, el, bubble, pupils = [];
  var signedIn = false, shownThisLogin = 0;

  /* ---------------- styles ---------------- */
  var css = '\
.cbm{position:fixed;left:0;top:0;width:110px;height:130px;z-index:9998;pointer-events:none;\
 perspective:600px;will-change:transform;display:none}\
.cbm.on{display:block}\
.cbm-hit{position:absolute;inset:0;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}\
.cbm-body{position:absolute;inset:0;transform-style:preserve-3d;transform-origin:50% 60%}\
.cbm-layer{position:absolute;left:50%;top:50%;width:96px;height:112px;margin:-56px 0 0 -48px;\
 clip-path:polygon(50% 0,100% 100%,0 100%);border-radius:8px}\
.cbm-l0{background:#b45309;transform:translateZ(-12px)}\
.cbm-l1{background:#c2680c;transform:translateZ(-8px)}\
.cbm-l2{background:#d97706;transform:translateZ(-4px)}\
.cbm-l3{background:#e68a12;transform:translateZ(0)}\
.cbm-l4{background:#f59e0b;transform:translateZ(4px)}\
.cbm-l5{background:linear-gradient(160deg,#fcd34d,#f59e0b 60%,#d97706);transform:translateZ(8px)}\
.cbm-face{position:absolute;left:50%;top:50%;width:96px;height:112px;margin:-56px 0 0 -48px;\
 transform:translateZ(14px);transform-style:preserve-3d}\
.cbm-eye{position:absolute;top:50px;width:22px;height:26px;background:#fff;border-radius:50%;\
 border:2px solid #451a03;overflow:hidden;animation:cbmBlink 4s infinite}\
.cbm-eye.l{left:20px}.cbm-eye.r{right:20px}\
.cbm-pupil{position:absolute;left:50%;top:50%;width:10px;height:12px;margin:-6px 0 0 -5px;\
 background:#111;border-radius:50%}\
.cbm-pupil::after{content:"";position:absolute;left:2px;top:2px;width:3px;height:3px;background:#fff;border-radius:50%}\
@keyframes cbmBlink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}\
.cbm-brow{position:absolute;top:42px;width:20px;height:4px;background:#451a03;border-radius:3px}\
.cbm-brow.l{left:19px;transform:rotate(-14deg)}.cbm-brow.r{right:19px;transform:rotate(14deg)}\
.cbm-mouth{position:absolute;left:50%;top:84px;width:30px;height:15px;margin-left:-15px;\
 background:#7f1d1d;border-radius:0 0 30px 30px;overflow:hidden;border:2px solid #451a03;border-top-width:1px}\
.cbm-mouth::after{content:"";position:absolute;left:6px;bottom:-4px;width:14px;height:9px;background:#f87171;border-radius:50%}\
.cbm-cheek{position:absolute;top:74px;width:11px;height:7px;background:#f87171;opacity:.55;border-radius:50%}\
.cbm-cheek.l{left:9px}.cbm-cheek.r{right:9px}\
.cbm-arm{position:absolute;top:84px;width:14px;height:14px;background:#fcd34d;border:2px solid #92400e;\
 border-radius:50%;transform:translateZ(18px);animation:cbmArm .5s ease-in-out infinite alternate}\
.cbm-arm.l{left:-8px}.cbm-arm.r{right:-8px;animation-delay:.25s}\
@keyframes cbmArm{from{transform:translateZ(18px) translateY(0)}to{transform:translateZ(18px) translateY(-9px)}}\
.cbm-shadow{position:absolute;left:50%;bottom:-6px;width:70px;height:12px;margin-left:-35px;\
 background:rgba(0,0,0,.25);border-radius:50%;filter:blur(3px)}\
.cbm-bubble{position:absolute;left:50%;bottom:100%;width:max-content;max-width:210px;\
 transform:translate(-50%,6px) scale(.6);transform-origin:50% 100%;opacity:0;\
 background:#fff;color:#1e293b;font:700 13px/1.3 system-ui,Arial,sans-serif;padding:8px 12px;\
 border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.2);transition:all .3s cubic-bezier(.34,1.56,.64,1);\
 text-align:center;margin-bottom:4px;pointer-events:none}\
.cbm-bubble::after{content:"";position:absolute;left:50%;top:100%;margin-left:-6px;border:6px solid transparent;border-top-color:#fff}\
.cbm-bubble.on{opacity:1;transform:translate(-50%,0) scale(1)}\
.cbm-bounce{animation:cbmBounce .45s ease-in-out infinite alternate}\
@keyframes cbmBounce{from{transform:translateY(0) rotateY(-18deg) rotateZ(-5deg)}to{transform:translateY(-16px) rotateY(18deg) rotateZ(5deg)}}\
.cbm-spin{animation:cbmSpin 1.6s cubic-bezier(.34,1.2,.64,1)}\
@keyframes cbmSpin{0%{transform:rotateY(0) scale(1)}50%{transform:rotateY(540deg) scale(1.25)}100%{transform:rotateY(720deg) scale(1)}}\
.cbm-flip{animation:cbmFlip .8s cubic-bezier(.34,1.3,.64,1)}\
@keyframes cbmFlip{0%{transform:translateY(0) rotateX(0)}40%{transform:translateY(-50px) rotateX(200deg) scale(1.2)}100%{transform:translateY(0) rotateX(360deg)}}\
.cbm-sway{animation:cbmSway 1.2s ease-in-out infinite alternate}\
@keyframes cbmSway{from{transform:rotateY(-25deg) rotateZ(-4deg)}to{transform:rotateY(25deg) rotateZ(4deg)}}\
html.cb-off .cbm{display:none!important}\
@media (prefers-reduced-motion:reduce){.cbm{display:none!important}}\
@media (max-width:640px){.cbm{width:84px;height:100px}.cbm-bubble{font-size:12px;max-width:170px}}';

  /* ---------------- build DOM ---------------- */
  function build() {
    var st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);

    root = document.createElement('div');
    root.className = 'cbm';
    root.setAttribute('aria-hidden', 'true');
    var layers = '';
    for (var i = 0; i < 6; i++) layers += '<div class="cbm-layer cbm-l' + i + '"></div>';
    root.innerHTML =
      '<div class="cbm-shadow"></div>' +
      '<div class="cbm-body">' + layers +
        '<div class="cbm-face">' +
          '<div class="cbm-brow l"></div><div class="cbm-brow r"></div>' +
          '<div class="cbm-eye l"><div class="cbm-pupil"></div></div>' +
          '<div class="cbm-eye r"><div class="cbm-pupil"></div></div>' +
          '<div class="cbm-cheek l"></div><div class="cbm-cheek r"></div>' +
          '<div class="cbm-mouth"></div>' +
          '<div class="cbm-arm l"></div><div class="cbm-arm r"></div>' +
        '</div>' +
      '</div>' +
      '<div class="cbm-bubble"></div>' +
      '<div class="cbm-hit"></div>';
    document.body.appendChild(root);

    el = root.querySelector('.cbm-body');
    bubble = root.querySelector('.cbm-bubble');
    pupils = [].slice.call(root.querySelectorAll('.cbm-pupil'));

    root.querySelector('.cbm-hit').addEventListener('click', onPoke);

    var look = function (x, y) {
      var r = root.getBoundingClientRect();
      var dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
      var d = Math.hypot(dx, dy) || 1, k = Math.min(3.5, d / 40);
      pupils.forEach(function (p) {
        p.style.transform = 'translate(' + (dx / d * k) + 'px,' + (dy / d * k) + 'px)';
      });
    };
    addEventListener('pointermove', function (e) { if (root.classList.contains('on')) look(e.clientX, e.clientY); }, { passive: true });
  }

  /* ---------------- helpers ---------------- */
  function isLoggedIn() {
    var loginView = document.getElementById('loginView');
    var logoutBtn = document.getElementById('logoutBtn');
    return !!(loginView && loginView.classList.contains('hidden') &&
      logoutBtn && !logoutBtn.classList.contains('hidden'));
  }
  function allowed() {
    return signedIn && !userOff && !reduce && !document.documentElement.classList.contains('cb-off') && !document.hidden;
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function say(text, ms) {
    bubble.textContent = text;
    bubble.classList.add('on');
    return wait(ms || 2200).then(function () { bubble.classList.remove('on'); });
  }
  function setAnim(cls) {
    el.className = 'cbm-body' + (cls ? ' ' + cls : '');
  }
  function move(x, y, rot, ms, ease) {
    return root.animate(
      [{ transform: root.style.transform || 'translate(0,0)' },
       { transform: 'translate(' + x + 'px,' + y + 'px) rotate(' + (rot || 0) + 'deg)' }],
      { duration: ms, easing: ease || 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' }
    ).finished.then(function () {
      root.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + (rot || 0) + 'deg)';
    });
  }
  function place(x, y, rot) {
    root.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + (rot || 0) + 'deg)';
  }

  /* ---------------- routines ---------------- */
  var W = function () { return innerWidth; }, H = function () { return innerHeight; };
  var SZ = function () { return root.offsetWidth || 110; };

  var routines = {
    peek: function () {
      var s = SZ(), x = rnd(20, W() - s - 20);
      place(x, H() + 10, 0);
      root.classList.add('on'); setAnim('cbm-sway');
      return move(x, H() - s * 0.75, 0, 600, 'cubic-bezier(.34,1.56,.64,1)')
        .then(function () { return say(pick(JOKES), 2400); })
        .then(function () { return move(x, H() + 10, 0, 450, 'ease-in'); });
    },
    run: function () {
      var s = SZ(), ltr = Math.random() > .5, y = H() - s - rnd(10, 60);
      var x0 = ltr ? -s - 10 : W() + 10, x1 = ltr ? W() + 10 : -s - s;
      place(x0, y, 0);
      root.classList.add('on'); setAnim('cbm-bounce');
      root.style.scale = ltr ? '1' : '-1 1';
      bubble.style.transform = '';
      var mid = (x0 + x1) / 2;
      return move(mid, y, 0, 1800, 'linear')
        .then(function () { setAnim('cbm-flip'); root.style.scale = '1'; return say(pick(JOKES), 1700); })
        .then(function () { setAnim('cbm-bounce'); root.style.scale = ltr ? '1' : '-1 1'; return move(x1, y, 0, 1800, 'linear'); })
        .then(function () { root.style.scale = '1'; });
    },
    spin: function () {
      var s = SZ(), x = rnd(40, W() - s - 40), y = rnd(100, Math.max(140, H() - s - 100));
      place(x, y + 40, 0);
      root.classList.add('on'); setAnim('cbm-spin');
      return move(x, y, 0, 500, 'cubic-bezier(.34,1.56,.64,1)')
        .then(function () { return wait(1100); })
        .then(function () { return say(pick(JOKES), 2200); })
        .then(function () { return move(x, y - 30, 0, 300).then(function () { return move(x, H() + 20, 0, 500, 'ease-in'); }); });
    }
  };

  function show(kind) {
    if (busy || !root || !allowed() || shownThisLogin >= MAX_PER_LOGIN) return Promise.resolve();
    busy = true;
    shownThisLogin++;
    var name = routines[kind] ? kind : pick(Object.keys(routines));
    return routines[name]().catch(function () {}).then(function () {
      root.classList.remove('on'); setAnim('');
      bubble.classList.remove('on');
      busy = false;
    });
  }

  function onPoke() {
    if (!root.classList.contains('on')) return;
    setAnim('');
    void el.offsetWidth;
    setAnim('cbm-flip');
    say(pick(JOKES), 2000);
  }

  function schedule() {
    clearTimeout(timer);
    if (!signedIn || shownThisLogin >= MAX_PER_LOGIN) return;
    timer = setTimeout(function () {
      show().then(schedule);
    }, rnd(MIN_GAP, MAX_GAP));
  }

  /* ---------------- init ---------------- */
  function syncLoginState() {
    var nextSignedIn = isLoggedIn();
    if (nextSignedIn === signedIn) return;
    signedIn = nextSignedIn;
    clearTimeout(timer);
    if (signedIn) {
      shownThisLogin = 0;
      timer = setTimeout(function () { show('peek').then(schedule); }, 3500);
    } else {
      if (root) root.classList.remove('on');
      if (bubble) bubble.classList.remove('on');
    }
  }

  function init() {
    build();
    syncLoginState();
    ['loginView', 'logoutBtn'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) new MutationObserver(syncLoginState).observe(el, { attributes: true, attributeFilter: ['class'] });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();

  window.CampusBiteMascot = {
    show: show,
    setEnabled: function (v) {
      userOff = !v;
      try { localStorage.setItem(KEY, v ? '0' : '1'); } catch (e) {}
      if (v) schedule(); else { clearTimeout(timer); if (root) root.classList.remove('on'); }
    }
  };
})();
