/* ==========================================================================
   CampusBite Live Cake Top Customizer — cake-customizer.js
   Real-time overhead cake-top preview for Celebration Pre-Order cakes.
   Supports Topic, Name, Date, Cake Base (e.g. Black Forest), and Writing Styles.
   ========================================================================== */
(function () {
  'use strict';

  var BASES = [
    { id: 'black-forest', label: 'Black Forest', emoji: '🍫🍒', accent: '#fde68a', text: '#fff8eb', rim: '#f8fafc', garnish: 'cherry' },
    { id: 'choco-truffle', label: 'Choco Truffle', emoji: '🍫', accent: '#fcd34d', text: '#fef3c7', rim: '#78350f', garnish: 'gold' },
    { id: 'vanilla-cream', label: 'Vanilla Cream', emoji: '🤍', accent: '#be185d', text: '#881337', rim: '#fff1f2', garnish: 'pastel' },
    { id: 'strawberry', label: 'Strawberry', emoji: '🍓', accent: '#fff1f2', text: '#ffffff', rim: '#ffe4e6', garnish: 'berry' },
    { id: 'royal-gold', label: 'Royal Velvet', emoji: '✨', accent: '#fde047', text: '#fef9c3', rim: '#facc15', garnish: 'star' }
  ];

  var STYLES = [
    { id: 'script', label: 'Script Gold', icon: '✍️' },
    { id: 'piped', label: 'Bold Piped', icon: '🎂' },
    { id: 'party', label: 'Party Pop', icon: '🎉' },
    { id: 'classic', label: 'Clean Classic', icon: '🌿' }
  ];

  var TOPICS = ['Happy Birthday', 'Happy Anniversary', 'Congratulations', 'Best Wishes', 'Farewell'];

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function findBase(id) {
    return BASES.find(function (b) { return b.id === id; }) || BASES[0];
  }

  function findStyle(id) {
    return STYLES.find(function (s) { return s.id === id; }) || STYLES[0];
  }

  function defaultBaseForName(foodName) {
    var s = String(foodName || '').toLowerCase();
    if (/black\s*forest/.test(s)) return 'black-forest';
    if (/strawberr|berry|red\s*velvet|pink/.test(s)) return 'strawberry';
    if (/truffle|choco|fudge|brownie|oreo/.test(s)) return 'choco-truffle';
    if (/vanilla|pineapple|cream|mango|butterscotch|white/.test(s)) return 'vanilla-cream';
    if (/royal|gold|special|anniversary/.test(s)) return 'royal-gold';
    return 'black-forest';
  }

  function normalizeConfig(raw, foodName) {
    var r = raw && typeof raw === 'object' ? raw : {};
    return {
      topic: String(r.topic || '').trim().slice(0, 34),
      name: String(r.name || '').trim().slice(0, 28),
      date: String(r.date || '').trim().slice(0, 24),
      base: BASES.some(function (b) { return b.id === r.base; }) ? r.base : defaultBaseForName(foodName),
      style: STYLES.some(function (s) { return s.id === r.style; }) ? r.style : 'script'
    };
  }

  function configSignature(raw) {
    var c = normalizeConfig(raw);
    return [c.base, c.style, c.topic.toLowerCase(), c.name.toLowerCase(), c.date.toLowerCase()].join('|');
  }

  function formatSummary(raw) {
    if (!raw) return '';
    var c = normalizeConfig(raw);
    var baseObj = findBase(c.base);
    var styleObj = findStyle(c.style);
    var parts = [baseObj.emoji + ' ' + baseObj.label + ' (' + styleObj.label + ')'];
    if (c.topic) parts.push('Topic: ' + c.topic);
    if (c.name) parts.push('Name: ' + c.name);
    if (c.date) parts.push('Date: ' + c.date);
    return parts.join(' • ');
  }

  function buildGarnishRing(baseId, mini) {
    var count = mini ? 8 : 12;
    var r = mini ? 41 : 42.5;
    var items = [];
    for (var i = 0; i < count; i++) {
      var ang = (Math.PI * 2 * i) / count - Math.PI / 2;
      var x = 50 + Math.cos(ang) * r;
      var y = 50 + Math.sin(ang) * r;
      var cls = 'cb-cake-rosette';
      var inner = '';
      if (baseId === 'black-forest') {
        cls += ' is-cream';
        if (i % 2 === 0) inner = '<span class="cb-cake-cherry" aria-hidden="true"></span>';
        else inner = '<span class="cb-cake-flake" aria-hidden="true"></span>';
      } else if (baseId === 'choco-truffle') {
        cls += ' is-cocoa';
        if (i % 2 === 0) inner = '<span class="cb-cake-gold-pearl" aria-hidden="true"></span>';
      } else if (baseId === 'strawberry') {
        cls += ' is-berry';
        if (i % 2 === 0) inner = '<span class="cb-cake-cherry is-pink" aria-hidden="true"></span>';
      } else if (baseId === 'royal-gold') {
        cls += ' is-royal';
        if (i % 2 === 0) inner = '<span class="cb-cake-star" aria-hidden="true">✦</span>';
      } else {
        cls += ' is-vanilla';
        if (i % 2 === 0) inner = '<span class="cb-cake-pastel-dot" aria-hidden="true"></span>';
      }
      items.push('<span class="' + cls + '" style="left:' + x.toFixed(1) + '%;top:' + y.toFixed(1) + '%">' + inner + '</span>');
    }
    return items.join('');
  }

  function renderPreviewHtml(raw, opts) {
    var options = opts || {};
    var mini = !!options.mini;
    var c = normalizeConfig(raw, options.foodName);
    var base = findBase(c.base);
    var style = findStyle(c.style);
    var topicText = c.topic || (mini ? '' : 'Happy Birthday');
    var nameText = c.name || (mini ? '' : 'Your Name');
    var dateText = c.date || (mini ? '' : '');
    var isPlaceholder = !c.topic && !c.name && !c.date;

    var nameScale = nameText.length > 18 ? 'is-xs' : nameText.length > 11 ? 'is-sm' : '';
    var topicScale = topicText.length > 22 ? 'is-sm' : '';

    var bodyHtml = '';
    if (mini) {
      bodyHtml =
        (c.topic ? '<div class="cb-cake-topic cb-mini-topic">' + esc(c.topic) + '</div>' : '') +
        (c.name ? '<div class="cb-cake-name cb-mini-name ' + nameScale + '">' + esc(c.name) + '</div>' : '') +
        (c.date ? '<div class="cb-cake-date cb-mini-date">' + esc(c.date) + '</div>' : '') +
        (!c.topic && !c.name && !c.date ? '<div class="cb-cake-topic">🎂</div>' : '');
    } else {
      bodyHtml =
        (style.id === 'classic' ? '<div class="cb-cake-divider" aria-hidden="true">✦ ─── ✦</div>' : '') +
        '<div class="cb-cake-topic ' + topicScale + (c.topic ? '' : ' is-ghost') + '">' + esc(topicText) + '</div>' +
        '<div class="cb-cake-name ' + nameScale + (c.name ? '' : ' is-ghost') + '">' + esc(nameText) + '</div>' +
        (dateText
          ? '<div class="cb-cake-date">' + esc(dateText) + '</div>'
          : (isPlaceholder ? '<div class="cb-cake-date is-ghost">14 Dec 2026</div>' : '')) +
        (style.id === 'classic' ? '<div class="cb-cake-divider" aria-hidden="true">✦ ─── ✦</div>' : '');
    }

    return '<div class="cb-cake-stage ' + (mini ? 'is-mini' : 'is-full') + '" data-base="' + esc(base.id) + '" data-style="' + esc(style.id) + '">' +
      '<div class="cb-cake-board">' +
        '<div class="cb-cake-top base-' + esc(base.id) + ' style-' + esc(style.id) + '">' +
          '<div class="cb-cake-glaze" aria-hidden="true"></div>' +
          '<div class="cb-cake-ring" aria-hidden="true">' + buildGarnishRing(base.id, mini) + '</div>' +
          '<div class="cb-cake-center">' + bodyHtml + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* ------------------------------------------------------------------
     Interactive Cake Top Customizer Modal Controller
     ------------------------------------------------------------------ */
  var state = {
    food: null,
    config: normalizeConfig({}),
    onConfirm: null
  };

  function $(id) { return document.getElementById(id); }

  function pulsePreview() {
    var box = $('cakeLivePreview');
    if (!box) return;
    var stage = box.querySelector('.cb-cake-center');
    if (!stage) return;
    stage.classList.remove('cb-cake-text-pop');
    void stage.offsetWidth;
    stage.classList.add('cb-cake-text-pop');
  }

  function updateLivePreview(animatePop) {
    var preview = $('cakeLivePreview');
    if (!preview) return;
    preview.innerHTML = renderPreviewHtml(state.config, { foodName: state.food && state.food.name });
    var summary = $('cakePreviewMeta');
    if (summary) {
      var b = findBase(state.config.base), s = findStyle(state.config.style);
      summary.textContent = b.emoji + ' ' + b.label + ' • ' + s.icon + ' ' + s.label;
    }
    document.querySelectorAll('[data-cake-base]').forEach(function (btn) {
      var active = btn.getAttribute('data-cake-base') === state.config.base;
      btn.setAttribute('aria-pressed', String(active));
      btn.className = 'px-3 py-1.5 rounded-xl text-xs font-bold border transition ' +
        (active ? 'bg-purple-700 text-white border-purple-700 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-purple-50');
    });
    document.querySelectorAll('[data-cake-style]').forEach(function (btn) {
      var active = btn.getAttribute('data-cake-style') === state.config.style;
      btn.setAttribute('aria-pressed', String(active));
      btn.className = 'px-3 py-1.5 rounded-xl text-xs font-bold border transition ' +
        (active ? 'bg-slate-900 text-white border-slate-900 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100');
    });
    if (animatePop) pulsePreview();
  }

  function buildOptionPills() {
    var basesHost = $('cakeBaseOptions');
    if (basesHost && !basesHost.dataset.built) {
      basesHost.dataset.built = '1';
      basesHost.innerHTML = BASES.map(function (b) {
        return '<button type="button" data-cake-base="' + b.id + '">' + b.emoji + ' ' + esc(b.label) + '</button>';
      }).join('');
    }
    var stylesHost = $('cakeStyleOptions');
    if (stylesHost && !stylesHost.dataset.built) {
      stylesHost.dataset.built = '1';
      stylesHost.innerHTML = STYLES.map(function (s) {
        return '<button type="button" data-cake-style="' + s.id + '">' + s.icon + ' ' + esc(s.label) + '</button>';
      }).join('');
    }
    var topicsHost = $('cakeTopicPresets');
    if (topicsHost && !topicsHost.dataset.built) {
      topicsHost.dataset.built = '1';
      topicsHost.innerHTML = TOPICS.map(function (t) {
        return '<button type="button" data-cake-topic="' + esc(t) + '" class="px-2.5 py-1 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-800 text-[11px] font-bold border border-purple-200">' + esc(t) + '</button>';
      }).join('');
    }
  }

  function wireEventsOnce() {
    var modal = $('cakeCustomizerModal');
    if (!modal || modal.dataset.wired) return;
    modal.dataset.wired = '1';

    var topicIn = $('cakeTopicInput');
    var nameIn = $('cakeNameInput');
    var dateIn = $('cakeDateInput');

    if (topicIn) topicIn.addEventListener('input', function () { state.config.topic = topicIn.value.slice(0, 34); updateLivePreview(false); });
    if (nameIn) nameIn.addEventListener('input', function () { state.config.name = nameIn.value.slice(0, 28); updateLivePreview(false); });
    if (dateIn) dateIn.addEventListener('input', function () { state.config.date = dateIn.value.slice(0, 24); updateLivePreview(false); });

    modal.addEventListener('click', function (e) {
      if (e.target === modal) { close(); return; }
      var baseBtn = e.target.closest && e.target.closest('[data-cake-base]');
      if (baseBtn) {
        state.config.base = baseBtn.getAttribute('data-cake-base');
        updateLivePreview(true);
        return;
      }
      var styleBtn = e.target.closest && e.target.closest('[data-cake-style]');
      if (styleBtn) {
        state.config.style = styleBtn.getAttribute('data-cake-style');
        updateLivePreview(true);
        return;
      }
      var topicBtn = e.target.closest && e.target.closest('[data-cake-topic]');
      if (topicBtn) {
        var val = topicBtn.getAttribute('data-cake-topic') || '';
        state.config.topic = val;
        if (topicIn) topicIn.value = val;
        updateLivePreview(true);
        return;
      }
    });

    var todayBtn = $('cakeDateTodayBtn');
    if (todayBtn) {
      todayBtn.addEventListener('click', function () {
        var d = new Date();
        var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        var txt = d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
        state.config.date = txt;
        if (dateIn) dateIn.value = txt;
        updateLivePreview(true);
      });
    }

    var closeBtn = $('cakeCustomizerClose');
    var cancelBtn = $('cakeCustomizerCancel');
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (cancelBtn) cancelBtn.addEventListener('click', close);

    var saveBtn = $('cakeCustomizerConfirm');
    if (saveBtn) {
      saveBtn.addEventListener('click', function () {
        var finalCfg = normalizeConfig(state.config, state.food && state.food.name);
        if (!finalCfg.topic && !finalCfg.name) {
          alert('Please enter at least a Topic (like Happy Birthday) or Name to appear on the cake top.');
          if (topicIn && !finalCfg.topic) topicIn.focus();
          return;
        }
        var cb = state.onConfirm;
        close();
        if (typeof cb === 'function') cb(finalCfg);
      });
    }
  }

  function open(food, options) {
    var modal = $('cakeCustomizerModal');
    if (!modal || !food) return;
    buildOptionPills();
    wireEventsOnce();

    var opts = options || {};
    state.food = food;
    state.onConfirm = opts.onConfirm || null;
    state.config = normalizeConfig(opts.initial || {
      topic: opts.defaultTopic || (food.preOrderEvent || ''),
      name: '',
      date: '',
      base: defaultBaseForName(food.name),
      style: 'script'
    }, food.name);

    var title = $('cakeCustomizerFoodName');
    if (title) title.textContent = food.name + (food.preOrderEvent ? ' • 🎉 ' + food.preOrderEvent : '');
    var topicIn = $('cakeTopicInput');
    var nameIn = $('cakeNameInput');
    var dateIn = $('cakeDateInput');
    if (topicIn) topicIn.value = state.config.topic;
    if (nameIn) nameIn.value = state.config.name;
    if (dateIn) dateIn.value = state.config.date;

    var confirmBtn = $('cakeCustomizerConfirm');
    if (confirmBtn) confirmBtn.textContent = opts.confirmLabel || 'Add Customized Cake to Cart';

    updateLivePreview(false);
    var body = $('cakeCustomizerBody');
    if (body) body.scrollTop = 0;
    modal.classList.remove('hidden');
  }

  function close() {
    var modal = $('cakeCustomizerModal');
    if (modal) modal.classList.add('hidden');
  }

  window.CBCake = {
    BASES: BASES,
    STYLES: STYLES,
    TOPICS: TOPICS,
    defaultBaseForName: defaultBaseForName,
    normalizeConfig: normalizeConfig,
    configSignature: configSignature,
    formatSummary: formatSummary,
    renderPreviewHtml: renderPreviewHtml,
    open: open,
    close: close
  };
})();
