(function () {
  const STORAGE_KEY = 'campusbite_theme';
  const STYLE_KEY = 'campusbite_style';
  const GLASS_KEY = 'campusbite_glass';
  const GLASS_PRESET_KEY = 'campusbite_glass_preset';
  const VALID_PRESETS = ['crystal', 'aurora', 'sunset', 'midnight', 'rose', 'ocean', 'neon', 'frosted'];
  const toggleId = 'themeToggle';
  const FONT_LINK_ID = 'cbWokFonts';
  const WOK_FONT_URL = 'https://fonts.googleapis.com/css2?family=Anton&family=Archivo:wght@500;600;700;800&display=swap';
  let currentToggleStyle = 'clouds';

  function isSignedInSession() {
    const loginView = document.getElementById('loginView');
    const logoutBtn = document.getElementById('logoutBtn');
    return Boolean(
      loginView &&
      loginView.classList.contains('hidden') &&
      logoutBtn &&
      !logoutBtn.classList.contains('hidden')
    );
  }

  function ensureWokFonts() {
    if (document.getElementById(FONT_LINK_ID) || !document.head) return;
    const link = document.createElement('link');
    link.id = FONT_LINK_ID;
    link.rel = 'stylesheet';
    link.href = WOK_FONT_URL;
    link.addEventListener('load', realignTabs);
    document.head.appendChild(link);
  }

  function realignTabs() {
    if (typeof window.syncCategoryTabs === 'function') {
      window.requestAnimationFrame(() => window.syncCategoryTabs());
    }
  }

  function bootstrapTheme(theme) {
    const useDark = theme === 'dark' && isSignedInSession();
    document.body.classList.toggle('theme-dark', useDark);
    const toggle = document.getElementById(toggleId);
    if (!toggle) return;
    const checkbox = toggle.querySelector('input[type="checkbox"]');
    if (checkbox) {
      checkbox.checked = useDark;
    }
    toggle.setAttribute('aria-pressed', String(useDark));
  }

  function getAdminPolicy() {
    try {
      if (window.CBMaster && typeof CBMaster.getGlassPolicy === 'function') {
        const p = CBMaster.getGlassPolicy();
        if (p && typeof p === 'object') {
          return {
            policy: (p.policy === 'on' || p.policy === 'off') ? p.policy : 'user',
            preset: VALID_PRESETS.includes(p.preset) ? p.preset : 'crystal',
            appTheme: ['classic', 'wok', 'glass'].includes(p.appTheme) ? p.appTheme : 'user'
          };
        }
      }
    } catch (e) {}
    return { policy: 'user', preset: 'crystal', appTheme: 'user' };
  }

  function bootstrapStyle(style) {
    const signed = isSignedInSession();
    const adminPol = getAdminPolicy();
    const effectiveStyle = (adminPol.appTheme !== 'user') ? adminPol.appTheme : style;
    const useWok = effectiveStyle === 'wok' && signed;
    const useGlassTheme = effectiveStyle === 'glass' && signed;
    const glassOn = signed && (
      adminPol.policy === 'on'
        ? true
        : adminPol.policy === 'off'
          ? false
          : (effectiveStyle === 'glass' || getSavedGlassPref())
    );
    const preset = getEffectivePreset(adminPol);

    if (useWok) ensureWokFonts();
    document.body.classList.toggle('theme-wok', useWok);
    document.body.classList.toggle('theme-glass', useGlassTheme);
    document.body.classList.toggle('cb-liquid-on', glassOn);
    document.body.dataset.glassPreset = preset;

    realignTabs();
    if (useWok && document.fonts && document.fonts.ready) {
      document.fonts.ready.then(realignTabs).catch(() => {});
    }
  }

  function getSavedTheme() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (error) {}
    return 'light';
  }

  function getSavedStyle() {
    const adminPol = getAdminPolicy();
    if (adminPol.appTheme !== 'user') return adminPol.appTheme;
    try {
      const saved = localStorage.getItem(STYLE_KEY);
      if (saved === 'wok' || saved === 'classic' || saved === 'glass') return saved;
    } catch (error) {}
    return 'classic';
  }

  function getSavedGlassPref() {
    try {
      const saved = localStorage.getItem(GLASS_KEY);
      if (saved === 'on') return true;
      if (saved === 'off') return false;
    } catch (e) {}
    return false;
  }

  function getEffectivePreset(adminPol) {
    const pol = adminPol || getAdminPolicy();
    if (pol.policy === 'on') return pol.preset;
    try {
      const saved = localStorage.getItem(GLASS_PRESET_KEY);
      if (VALID_PRESETS.includes(saved)) return saved;
    } catch (e) {}
    return pol.preset || 'crystal';
  }

  function isGlassOn() {
    const pol = getAdminPolicy();
    if (pol.policy === 'on') return true;
    if (pol.policy === 'off') return false;
    return getSavedStyle() === 'glass' || getSavedGlassPref();
  }

  function emitThemeChange() {
    window.dispatchEvent(new CustomEvent('cb-theme-change', {
      detail: {
        style: getSavedStyle(),
        mode: getSavedTheme(),
        glassOn: isGlassOn(),
        glassPreset: getEffectivePreset()
      }
    }));
  }

  function canPlayThemeTransition() {
    if (!isSignedInSession()) return false;
    if (document.documentElement.classList.contains('cb-off')) return false;
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    } catch (e) {}
    return true;
  }

  function removeEl(el) {
    if (!el) return;
    if (typeof el.remove === 'function') el.remove();
    else if (el.parentNode && typeof el.parentNode.removeChild === 'function') el.parentNode.removeChild(el);
  }

  function triggerBodyMorph() {
    if (!document.body || !canPlayThemeTransition()) return;
    if (document.body.classList && typeof document.body.classList.add === 'function') {
      document.body.classList.add('cb-theme-morph');
    }
    clearTimeout(triggerBodyMorph._t);
    triggerBodyMorph._t = setTimeout(() => {
      if (document.body && document.body.classList && typeof document.body.classList.remove === 'function') {
        document.body.classList.remove('cb-theme-morph');
      }
    }, 460);
  }

  function playModeVeil(mode) {
    if (!document.body || !canPlayThemeTransition()) return;
    removeEl(document.getElementById('cbThemeModeVeil'));
    const veil = document.createElement('div');
    veil.id = 'cbThemeModeVeil';
    veil.className = 'cb-theme-mode-veil ' + (mode === 'dark' ? 'is-dark' : 'is-light');
    if (typeof veil.setAttribute === 'function') veil.setAttribute('aria-hidden', 'true');
    document.body.appendChild(veil);
    setTimeout(() => { removeEl(veil); }, 480);
  }

  function playThemeSwitchSplash(style, subtitle) {
    if (!document.body || !canPlayThemeTransition()) return;
    if (style === 'wok' && window.CBWokTheme) return; // wok-theme.js plays its own #wokIntroSplash
    removeEl(document.getElementById('cbThemeSwitchSplash'));
    const sp = document.createElement('div');
    sp.id = 'cbThemeSwitchSplash';
    sp.className = 'cb-theme-switch-splash ' + (style === 'glass' ? 'is-glass' : 'is-classic');
    if (typeof sp.setAttribute === 'function') sp.setAttribute('aria-hidden', 'true');
    const cSvg = (window.CampusBiteMotion && typeof window.CampusBiteMotion.buildBrandCSvg === 'function')
      ? window.CampusBiteMotion.buildBrandCSvg('cbTS')
      : '<svg class="cb-c-logo-svg" viewBox="0 0 132 132" xmlns="http://www.w3.org/2000/svg"><circle cx="66" cy="66" r="40" fill="#ff6b00"/></svg>';
    const badgeLabel = subtitle || (style === 'glass' ? '🫧 LIQUID GLASS THEME' : '🎨 CLASSIC THEME');
    sp.innerHTML =
      '<div class="cb-brand-splash-aura"></div>' +
      '<div class="cb-brand-splash-core">' +
        '<div class="cb-brand-splash-row">' +
          '<div class="cb-c-logo is-popped cb-brand-splash-c">' + cSvg + '</div>' +
          '<div class="cb-brand-splash-text">' +
            '<div class="cb-wordmark cb-brand-splash-word">Campus<span class="cb-bite-word"><span class="cb-bite-paint cb-bite-b">B</span><span class="cb-bite-paint">it</span><span class="cb-bite-e"><span class="cb-bite-paint">e</span><svg class="cb-bite-rays" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M7 9.5L8.5 3M11.5 12L17.5 6.8M13 16.5L19.8 14.8" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg></span></span></div>' +
            '<div class="cb-brand-splash-tag"><span class="cb-keep-tag"><span class="cb-keep-dash" aria-hidden="true"></span><span>Keep CampusBite</span><span class="cb-keep-dash" aria-hidden="true"></span></span></div>' +
          '</div>' +
        '</div>' +
        '<p class="cb-brand-splash-sub">' + badgeLabel + '</p>' +
      '</div>';
    document.body.appendChild(sp);
    const close = () => {
      if (sp.dataset && sp.dataset.out) return;
      if (sp.dataset) sp.dataset.out = '1';
      if (sp.classList && typeof sp.classList.add === 'function') sp.classList.add('is-leaving');
      setTimeout(() => { removeEl(sp); }, 380);
    };
    if (typeof sp.addEventListener === 'function') sp.addEventListener('click', close);
    setTimeout(close, 1050);
  }

  function setSavedStyle(style) {
    const prev = getSavedStyle();
    const next = (style === 'wok' || style === 'glass') ? style : 'classic';
    try {
      localStorage.setItem(STYLE_KEY, next);
      if (next === 'glass') localStorage.setItem(GLASS_KEY, 'on');
    } catch (error) {
      console.error('Unable to save the theme style preference:', error);
    }
    triggerBodyMorph();
    bootstrapStyle(next);
    emitThemeChange();
    if (next !== prev) playThemeSwitchSplash(next);
    return next;
  }

  function setGlassEnabled(on) {
    const prev = isGlassOn();
    const flag = !!on;
    try {
      localStorage.setItem(GLASS_KEY, flag ? 'on' : 'off');
      if (!flag && getSavedStyle() === 'glass') {
        localStorage.setItem(STYLE_KEY, 'classic');
      }
    } catch (e) {}
    triggerBodyMorph();
    bootstrapStyle(getSavedStyle());
    emitThemeChange();
    if (flag !== prev) playThemeSwitchSplash(flag ? 'glass' : getSavedStyle(), flag ? '🫧 LIQUID GLASS ON' : '🫧 LIQUID GLASS OFF');
    return flag;
  }

  function setGlassPreset(presetId) {
    const prev = getEffectivePreset();
    const next = VALID_PRESETS.includes(presetId) ? presetId : 'crystal';
    try {
      localStorage.setItem(GLASS_PRESET_KEY, next);
    } catch (e) {}
    triggerBodyMorph();
    bootstrapStyle(getSavedStyle());
    emitThemeChange();
    if (next !== prev) playThemeSwitchSplash('glass', '🫧 ' + next.toUpperCase() + ' GLASS');
    return next;
  }

  function setSavedMode(mode) {
    const prev = getSavedTheme();
    const next = mode === 'dark' ? 'dark' : 'light';
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch (error) {
      console.error('Unable to save the theme preference:', error);
    }
    triggerBodyMorph();
    bootstrapTheme(next);
    emitThemeChange();
    if (next !== prev) playModeVeil(next);
    return next;
  }

  function syncToggleVisibility() {
    const toggle = document.getElementById(toggleId);
    if (!toggle) return;
    toggle.style.display = isSignedInSession() ? '' : 'none';
  }

  function syncThemeContext() {
    bootstrapTheme(getSavedTheme());
    bootstrapStyle(getSavedStyle());
    syncToggleVisibility();
    emitThemeChange();
  }

  /*
   * Toggle Switch UI Style 1:
   * From Uiverse.io by Galahhad - https://uiverse.io/Galahhad/strong-squid-82
   * MIT License, Copyright (c) https://youtu.be/S6T6hrc8cQo, Galahhad (Galahad)
   *
   * Toggle Switch UI Style 2:
   * From Uiverse.io by Galahhad - https://uiverse.io/Galahhad/silent-robin-40
   * MIT License, Copyright (c) Galahhad (Galahad)
   */
  function buildToggleNode(style) {
    const useBb8 = style === 'bb8';
    const toggle = document.createElement('label');
    toggle.id = toggleId;
    toggle.dataset.toggleStyle = useBb8 ? 'bb8' : 'clouds';
    toggle.setAttribute('title', 'Toggle dark mode');

    if (useBb8) {
      toggle.className = 'cb-bb8-toggle';
      toggle.innerHTML = '<input class="cb-bb8-toggle__checkbox" type="checkbox" aria-label="Toggle dark mode">'
        + '<div class="cb-bb8-toggle__container">'
        +   '<div class="cb-bb8-toggle__scenery">'
        +     '<div class="cb-bb8-toggle__star"></div>'
        +     '<div class="cb-bb8-toggle__star"></div>'
        +     '<div class="cb-bb8-toggle__star"></div>'
        +     '<div class="cb-bb8-toggle__star"></div>'
        +     '<div class="cb-bb8-toggle__star"></div>'
        +     '<div class="cb-bb8-toggle__star"></div>'
        +     '<div class="cb-bb8-toggle__star"></div>'
        +     '<div class="cb-bb8-tatto-1"></div>'
        +     '<div class="cb-bb8-tatto-2"></div>'
        +     '<div class="cb-bb8-gomrassen"></div>'
        +     '<div class="cb-bb8-hermes"></div>'
        +     '<div class="cb-bb8-chenini"></div>'
        +     '<div class="cb-bb8-toggle__cloud"></div>'
        +     '<div class="cb-bb8-toggle__cloud"></div>'
        +     '<div class="cb-bb8-toggle__cloud"></div>'
        +   '</div>'
        +   '<div class="cb-bb8">'
        +     '<div class="cb-bb8__head-container">'
        +       '<div class="cb-bb8__antenna"></div>'
        +       '<div class="cb-bb8__antenna"></div>'
        +       '<div class="cb-bb8__head"></div>'
        +     '</div>'
        +     '<div class="cb-bb8__body"></div>'
        +   '</div>'
        +   '<div class="cb-bb8-artificial__hidden">'
        +     '<div class="cb-bb8__shadow"></div>'
        +   '</div>'
        + '</div>';
    } else {
      toggle.className = 'cb-uiverse-switch';
      toggle.innerHTML = '<input type="checkbox" class="cb-uiverse-switch__checkbox" aria-label="Toggle dark mode">'
        + '<div class="cb-uiverse-switch__container">'
        +   '<div class="cb-uiverse-switch__clouds"></div>'
        +   '<div class="cb-uiverse-switch__stars-container">'
        +     '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 55" fill="none">'
        +       '<path fill-rule="evenodd" clip-rule="evenodd" d="M135.831 3.00688C135.055 3.85027 134.111 4.29946 133 4.35447C134.111 4.40947 135.055 4.85867 135.831 5.71123C136.607 6.55462 136.996 7.56303 136.996 8.72727C136.996 7.95722 137.172 7.25134 137.525 6.59129C137.886 5.93124 138.372 5.39954 138.98 5.00535C139.598 4.60199 140.268 4.39114 141 4.35447C139.88 4.2903 138.936 3.85027 138.16 3.00688C137.384 2.16348 136.996 1.16425 136.996 0C136.996 1.16425 136.607 2.16348 135.831 3.00688ZM31 23.3545C32.1114 23.2995 33.0551 22.8503 33.8313 22.0069C34.6075 21.1635 34.9956 20.1642 34.9956 19C34.9956 20.1642 35.3837 21.1635 36.1599 22.0069C36.9361 22.8503 37.8798 23.2903 39 23.3545C38.2679 23.3911 37.5976 23.602 36.9802 24.0053C36.3716 24.3995 35.8864 24.9312 35.5248 25.5913C35.172 26.2513 34.9956 26.9572 34.9956 27.7273C34.9956 26.563 34.6075 25.5546 33.8313 24.7112C33.0551 23.8587 32.1114 23.4095 31 23.3545ZM0 36.3545C1.11136 36.2995 2.05513 35.8503 2.83131 35.0069C3.6075 34.1635 3.99559 33.1642 3.99559 32C3.99559 33.1642 4.38368 34.1635 5.15987 35.0069C5.93605 35.8503 6.87982 36.2903 8 36.3545C7.26792 36.3911 6.59757 36.602 5.98015 37.0053C5.37155 37.3995 4.88644 37.9312 4.52481 38.5913C4.172 39.2513 3.99559 39.9572 3.99559 40.7273C3.99559 39.563 3.6075 38.5546 2.83131 37.7112C2.05513 36.8587 1.11136 36.4095 0 36.3545ZM56.8313 24.0069C56.0551 24.8503 55.1114 25.2995 54 25.3545C55.1114 25.4095 56.0551 25.8587 56.8313 26.7112C57.6075 27.5546 57.9956 28.563 57.9956 29.7273C57.9956 28.9572 58.172 28.2513 58.5248 27.5913C58.8864 26.9312 59.3716 26.3995 59.9802 26.0053C60.5976 25.602 61.2679 25.3911 62 25.3545C60.8798 25.2903 59.9361 24.8503 59.1599 24.0069C58.3837 23.1635 57.9956 22.1642 57.9956 21C57.9956 22.1642 57.6075 23.1635 56.8313 24.0069ZM81 25.3545C82.1114 25.2995 83.0551 24.8503 83.8313 24.0069C84.6075 23.1635 84.9956 22.1642 84.9956 21C84.9956 22.1642 85.3837 23.1635 86.1599 24.0069C86.9361 24.8503 87.8798 25.2903 89 25.3545C88.2679 25.3911 87.5976 25.602 86.9802 26.0053C86.3716 26.3995 85.8864 26.9312 85.5248 27.5913C85.172 28.2513 84.9956 28.9572 84.9956 29.7273C84.9956 28.563 84.6075 27.5546 83.8313 26.7112C83.0551 25.8587 82.1114 25.4095 81 25.3545ZM136 36.3545C137.111 36.2995 138.055 35.8503 138.831 35.0069C139.607 34.1635 139.996 33.1642 139.996 32C139.996 33.1642 140.384 34.1635 141.16 35.0069C141.936 35.8503 142.88 36.2903 144 36.3545C143.268 36.3911 142.598 36.602 141.98 37.0053C141.372 37.3995 140.886 37.9312 140.525 38.5913C140.172 39.2513 139.996 39.9572 139.996 40.7273C139.996 39.563 139.607 38.5546 138.831 37.7112C138.055 36.8587 137.111 36.4095 136 36.3545ZM101.831 49.0069C101.055 49.8503 100.111 50.2995 99 50.3545C100.111 50.4095 101.055 50.8587 101.831 51.7112C102.607 52.5546 102.996 53.563 102.996 54.7273C102.996 53.9572 103.172 53.2513 103.525 52.5913C103.886 51.9312 104.372 51.3995 104.98 51.0053C105.598 50.602 106.268 50.3911 107 50.3545C105.88 50.2903 104.936 49.8503 104.16 49.0069C103.384 48.1635 102.996 47.1642 102.996 46C102.996 47.1642 102.607 48.1635 101.831 49.0069Z" fill="currentColor"></path>'
        +     '</svg>'
        +   '</div>'
        +   '<div class="cb-uiverse-switch__circle-container">'
        +     '<div class="cb-uiverse-switch__sun-moon-container">'
        +       '<div class="cb-uiverse-switch__moon">'
        +         '<div class="cb-uiverse-switch__spot"></div>'
        +         '<div class="cb-uiverse-switch__spot"></div>'
        +         '<div class="cb-uiverse-switch__spot"></div>'
        +       '</div>'
        +     '</div>'
        +   '</div>'
        + '</div>';
    }

    const checkbox = toggle.querySelector('input[type="checkbox"]');
    checkbox.addEventListener('change', () => {
      setSavedMode(checkbox.checked ? 'dark' : 'light');
    });
    return toggle;
  }

  function getConfiguredToggleStyle() {
    try {
      if (window.CBMaster && typeof CBMaster.getToggleStyle === 'function') {
        return CBMaster.getToggleStyle() === 'bb8' ? 'bb8' : 'clouds';
      }
    } catch (e) {}
    return currentToggleStyle === 'bb8' ? 'bb8' : 'clouds';
  }

  function setToggleStyle(style) {
    const next = style === 'bb8' ? 'bb8' : 'clouds';
    currentToggleStyle = next;
    const existing = document.getElementById(toggleId);
    if (!existing) {
      attachThemeToggle();
      bootstrapTheme(getSavedTheme());
      return next;
    }
    if (existing.dataset.toggleStyle === next) {
      bootstrapTheme(getSavedTheme());
      syncToggleVisibility();
      return next;
    }
    const replacement = buildToggleNode(next);
    existing.replaceWith(replacement);
    bootstrapTheme(getSavedTheme());
    syncToggleVisibility();
    return next;
  }

  function attachThemeToggle() {
    const pinnedBox = document.getElementById('cbHeaderPinned');
    const navGroup = pinnedBox || document.querySelector('header > div > div:last-child');
    if (!navGroup || document.getElementById(toggleId)) return;
    currentToggleStyle = getConfiguredToggleStyle();
    const toggleNode = buildToggleNode(currentToggleStyle);
    const anchor = document.getElementById('cbProfileBtn') || document.getElementById('roleBadge') || document.getElementById('logoutBtn');
    if (anchor && anchor.parentNode === navGroup) navGroup.insertBefore(toggleNode, anchor);
    else navGroup.appendChild(toggleNode);
    syncToggleVisibility();
  }

  function initTheme() {
    attachThemeToggle();
    syncThemeContext();

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
      const observer = new MutationObserver(syncThemeContext);
      observer.observe(logoutBtn, { attributes: true, attributeFilter: ['class'] });
    }
    const loginView = document.getElementById('loginView');
    if (loginView) {
      const observer = new MutationObserver(syncThemeContext);
      observer.observe(loginView, { attributes: true, attributeFilter: ['class'] });
    }
  }

  window.CBTheme = {
    getStyle: getSavedStyle,
    setStyle: setSavedStyle,
    getMode: getSavedTheme,
    setMode: setSavedMode,
    isGlassOn: isGlassOn,
    setGlassEnabled: setGlassEnabled,
    getGlassPreset: function () { return getEffectivePreset(); },
    setGlassPreset: setGlassPreset,
    getGlassPolicy: getAdminPolicy,
    refresh: syncThemeContext,
    getToggleStyle: getConfiguredToggleStyle,
    setToggleStyle: setToggleStyle
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTheme, { once: true });
  } else {
    initTheme();
  }
})();
