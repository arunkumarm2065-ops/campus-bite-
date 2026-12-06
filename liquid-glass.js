/* ==========================================================================
   CampusBite — Real-Time WebGL Liquid Glass Engine (liquid-glass.js)
   Zero-dependency real-time WebGL fragment shader + optical dispersion/refraction
   UI system with 8 presets, usable standalone OR layered across Classic & The Wok.
   ========================================================================== */
(function () {
  'use strict';
  if (window.CBLiquidGlass) return;

  var PRESETS = [
    { id: 'crystal',  name: 'Crystal',  label: 'Crystal Clear',  c1: [0.22, 0.74, 0.97], c2: [0.39, 0.40, 0.95], c3: [0.88, 0.95, 1.00], hex: ['#38bdf8', '#6366f1', '#e0f2fe'], disp1: '56,189,248',  disp2: '129,140,248' },
    { id: 'aurora',   name: 'Aurora',   label: 'Aurora Prism',   c1: [0.06, 0.73, 0.51], c2: [0.02, 0.71, 0.83], c3: [0.66, 0.33, 0.97], hex: ['#10b981', '#06b6d4', '#a855f7'], disp1: '16,185,129',  disp2: '168,85,247' },
    { id: 'sunset',   name: 'Sunset',   label: 'Amber Silk',     c1: [0.98, 0.45, 0.09], c2: [0.98, 0.44, 0.52], c3: [0.99, 0.88, 0.28], hex: ['#f97316', '#fb7185', '#fde047'], disp1: '249,115,22',  disp2: '251,113,133' },
    { id: 'midnight', name: 'Midnight', label: 'Obsidian Smoke', c1: [0.23, 0.51, 0.96], c2: [0.39, 0.40, 0.95], c3: [0.09, 0.14, 0.28], hex: ['#3b82f6', '#6366f1', '#0f172a'], disp1: '59,130,246',  disp2: '99,102,241' },
    { id: 'rose',     name: 'Rose',     label: 'Rose Quartz',    c1: [0.93, 0.28, 0.60], c2: [0.96, 0.45, 0.71], c3: [0.99, 0.86, 0.92], hex: ['#ec4899', '#f472b6', '#fbcfe8'], disp1: '236,72,153',  disp2: '244,114,182' },
    { id: 'ocean',    name: 'Ocean',    label: 'Deep Ocean',     c1: [0.01, 0.52, 0.78], c2: [0.05, 0.65, 0.91], c3: [0.08, 0.72, 0.65], hex: ['#0284c7', '#0ea5e9', '#14b8a6'], disp1: '2,132,199',   disp2: '20,184,166' },
    { id: 'neon',     name: 'Prism',    label: 'Prism Chrome',   c1: [0.85, 0.27, 0.94], c2: [0.13, 0.83, 0.93], c3: [0.49, 0.23, 0.93], hex: ['#d946ef', '#22d3ee', '#7c3aed'], disp1: '217,70,239',  disp2: '34,211,238' },
    { id: 'frosted',  name: 'Frost',    label: 'Arctic Frost',   c1: [0.58, 0.64, 0.72], c2: [0.80, 0.84, 0.88], c3: [0.96, 0.98, 1.00], hex: ['#94a3b8', '#cbd5e1', '#f8fafc'], disp1: '148,163,184', disp2: '56,189,248' }
  ];

  function getPreset(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return PRESETS[0];
  }

  /* ---------- Universal CSS + Optical Dispersion ---------- */
  var CSS = ''
    + '#cbLiquidCanvas{position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;pointer-events:none;display:none;transform:translateZ(0)}'
    + 'body.cb-liquid-on #cbLiquidCanvas{display:block}'
    + 'body.cb-liquid-on{background-color:transparent!important;background-image:none!important}'
    + 'body.cb-liquid-on.theme-glass:not(.theme-dark){color:#0f172a}'
    + 'body.cb-liquid-on::before{content:"";position:fixed;inset:0;z-index:-2;pointer-events:none;background:radial-gradient(circle at 15% 20%,rgba(var(--lg-d1,56,189,248),.34),transparent 52%),radial-gradient(circle at 82% 76%,rgba(var(--lg-d2,129,140,248),.30),transparent 55%),linear-gradient(135deg,var(--lg-bg1,#e0f2fe) 0%,var(--lg-bg2,#eef2ff) 100%)}'
    + 'body.cb-liquid-on.theme-dark::before{background:radial-gradient(circle at 18% 22%,rgba(var(--lg-d1,56,189,248),.28),transparent 52%),radial-gradient(circle at 82% 78%,rgba(var(--lg-d2,129,140,248),.24),transparent 55%),linear-gradient(135deg,#020617 0%,#0f172a 100%)}'
    /* Translucent refractive glass surfaces across ALL themes (GPU-friendly: blur on sticky chrome & modals, crisp frosted fill on cards) */
    + 'body.cb-liquid-on header{background:rgba(255,255,255,.68)!important;-webkit-backdrop-filter:blur(10px) saturate(155%)!important;backdrop-filter:blur(10px) saturate(155%)!important;border-bottom:1px solid rgba(255,255,255,.72)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.85),0 6px 20px rgba(15,23,42,.08)!important}'
    + 'body.cb-liquid-on:not(.theme-wok) main .bg-white,body.cb-liquid-on:not(.theme-wok) .food-card,body.cb-liquid-on:not(.theme-wok) .dashboard-stat-card,body.cb-liquid-on:not(.theme-wok) .management-card,body.cb-liquid-on:not(.theme-wok) .report-card,body.cb-liquid-on:not(.theme-wok) .user-management-card{background:rgba(255,255,255,.78)!important;border-color:rgba(255,255,255,.82)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.92),-1px 0 0 rgba(var(--lg-d1,56,189,248),.14),1px 0 0 rgba(var(--lg-d2,129,140,248),.14),0 10px 24px rgba(15,23,42,.09)!important}'
    + 'body.cb-liquid-on .notification-panel,body.cb-liquid-on #cartDrawer aside{background:rgba(255,255,255,.78)!important;-webkit-backdrop-filter:blur(10px) saturate(155%)!important;backdrop-filter:blur(10px) saturate(155%)!important;border-color:rgba(255,255,255,.78)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.88),0 14px 32px rgba(15,23,42,.12)!important}'
    + 'body.cb-liquid-on .modal-shell{background:rgba(255,255,255,.84)!important;-webkit-backdrop-filter:blur(12px) saturate(160%)!important;backdrop-filter:blur(12px) saturate(160%)!important;border:1px solid rgba(255,255,255,.86)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.92),0 20px 44px rgba(15,23,42,.18)!important}'
    + 'body.cb-liquid-on .food-card{transition:transform .22s ease,box-shadow .22s ease}'
    + 'body.cb-liquid-on .food-card:hover{transform:translateY(-3px);box-shadow:inset 0 1px 0 rgba(255,255,255,.95),-1.5px 0 0 rgba(var(--lg-d1,56,189,248),.3),1.5px 0 0 rgba(var(--lg-d2,129,140,248),.3),0 14px 28px rgba(15,23,42,.14)!important}'
    + 'body.cb-liquid-on.theme-glass:not(.theme-wok) #studentView>section:first-child{background:linear-gradient(135deg,rgba(15,23,42,.80),rgba(30,41,59,.72))!important;border:1px solid rgba(255,255,255,.28);box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 16px 32px rgba(15,23,42,.18)}'
    /* The Wok + Liquid Glass harmony */
    + 'body.cb-liquid-on.theme-wok header{background:rgba(250,245,235,.74)!important;border-bottom-color:rgba(245,184,29,.45)!important}'
    + 'body.cb-liquid-on.theme-wok .bg-white,body.cb-liquid-on.theme-wok .food-card,body.cb-liquid-on.theme-wok .wok-set-table,body.cb-liquid-on.theme-wok .wok-ticket,body.cb-liquid-on.theme-wok .wok-book-shell{background:rgba(255,250,240,.84)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.8),0 10px 26px rgba(122,9,32,.12)!important}'
    /* Dark Mode Liquid Glass */
    + 'body.cb-liquid-on.theme-dark header{background:rgba(15,23,42,.74)!important;border-bottom-color:rgba(255,255,255,.14)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 8px 24px rgba(2,6,23,.42)!important}'
    + 'body.cb-liquid-on.theme-dark main .bg-white,body.cb-liquid-on.theme-dark .food-card,body.cb-liquid-on.theme-dark .dashboard-stat-card,body.cb-liquid-on.theme-dark .management-card,body.cb-liquid-on.theme-dark .report-card,body.cb-liquid-on.theme-dark .user-management-card,body.cb-liquid-on.theme-dark .modal-shell,body.cb-liquid-on.theme-dark .notification-panel,body.cb-liquid-on.theme-dark #cartDrawer aside{background:rgba(15,23,42,.78)!important;color:#f8fafc!important;border-color:rgba(255,255,255,.16)!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.2),-1px 0 0 rgba(var(--lg-d1,56,189,248),.24),1px 0 0 rgba(var(--lg-d2,129,140,248),.24),0 14px 30px rgba(2,6,23,.42)!important}'
    + 'body.cb-liquid-on.theme-dark.theme-wok .wok-set-table,body.cb-liquid-on.theme-dark.theme-wok .wok-ticket,body.cb-liquid-on.theme-dark.theme-wok .wok-book-shell{background:rgba(33,14,17,.82)!important}'
    + 'body.cb-liquid-on .cat-btn[data-selected]{background:linear-gradient(135deg,rgba(var(--lg-d1,56,189,248),.92),rgba(var(--lg-d2,129,140,248),.92))!important;color:#fff!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 6px 18px rgba(var(--lg-d1,56,189,248),.35)!important}'
    + 'body.cb-liquid-on #cbProfilePanel>section{background:rgba(248,250,252,.84)!important;-webkit-backdrop-filter:blur(12px) saturate(160%);backdrop-filter:blur(12px) saturate(160%)}'
    + 'body.cb-liquid-on.theme-dark #cbProfilePanel>section{background:rgba(15,23,42,.80)!important}'
    + '@media (prefers-reduced-motion:reduce){body.cb-liquid-on .food-card{transition:none}}'
    + 'html.cb-off body.cb-liquid-on .food-card{transition:none}';

  function injectCss() {
    if (document.getElementById('cbLiquidCss') || !document.head) return;
    var st = document.createElement('style');
    st.id = 'cbLiquidCss';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  /* ---------- WebGL Liquid Refraction & Caustics Renderer ---------- */
  var canvas = null, gl = null, prog = null, unis = null;
  var rafId = 0, running = false, startTime = 0, lastDraw = 0, ptrX = 0.5, ptrY = 0.5;
  var curC1 = [0.22, 0.74, 0.97], curC2 = [0.39, 0.40, 0.95], curC3 = [0.88, 0.95, 1.00];
  var tgtC1 = curC1.slice(), tgtC2 = curC2.slice(), tgtC3 = curC3.slice();
  var webglBroken = false;

  var VERT_SRC = 'attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}';
  var FRAG_SRC = ''
    + 'precision mediump float;'
    + 'uniform vec2 u_res;'
    + 'uniform float u_time;'
    + 'uniform vec2 u_mouse;'
    + 'uniform vec3 u_c1;'
    + 'uniform vec3 u_c2;'
    + 'uniform vec3 u_c3;'
    + 'uniform float u_dark;'
    + 'float wave(vec2 p,float t){'
    + '  float v=0.0;'
    + '  v+=sin(p.x*2.4+t*0.7+cos(p.y*1.9-t*0.5))*0.5;'
    + '  v+=cos(p.y*2.8-t*0.6+sin(p.x*2.1+t*0.4))*0.5;'
    + '  v+=sin((p.x+p.y)*1.7+t*0.45)*0.35;'
    + '  return v;'
    + '}'
    + 'void main(){'
    + '  vec2 uv=gl_FragCoord.xy/u_res;'
    + '  vec2 asp=vec2(u_res.x/max(u_res.y,1.0),1.0);'
    + '  vec2 p=(uv-0.5)*asp*2.2;'
    + '  float dMouse=length((uv-u_mouse)*asp);'
    + '  vec2 refractOff=normalize(uv-u_mouse+0.0001)*exp(-dMouse*4.5)*0.12;'
    + '  float t=u_time;'
    + '  float wR=wave(p+refractOff*1.12,t);'
    + '  float wG=wave(p+refractOff*1.00+vec2(0.03,-0.02),t*0.98);'
    + '  float wB=wave(p+refractOff*0.88-vec2(0.03,0.02),t*1.03);'
    + '  float m1=smoothstep(-0.9,1.0,wR);'
    + '  float m2=smoothstep(-0.7,1.1,wG);'
    + '  float spec=pow(max(0.0,sin(wB*2.6+p.x*1.2)*0.5+0.5),4.0)*0.45;'
    + '  vec3 base=mix(u_c3,mix(u_c1,u_c2,m2),m1*0.78+0.16);'
    + '  vec3 darkBase=mix(vec3(0.03,0.06,0.14),mix(u_c1,u_c2,m2)*0.45,m1*0.7+0.18);'
    + '  vec3 col=mix(base,darkBase,u_dark);'
    + '  col+=vec3(spec*(1.0-u_dark*0.55));'
    + '  col.r+=0.04*(wR-wG);col.b+=0.04*(wB-wG);'
    + '  gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);'
    + '}';

  function compileShader(context, type, src) {
    var sh = context.createShader(type);
    context.shaderSource(sh, src);
    context.compileShader(sh);
    if (!context.getShaderParameter(sh, context.COMPILE_STATUS)) {
      context.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function initWebGL() {
    if (webglBroken || gl) return !!gl;
    if (!document.body) return false;
    if (!canvas) {
      canvas = document.getElementById('cbLiquidCanvas');
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'cbLiquidCanvas';
        canvas.setAttribute('aria-hidden', 'true');
        document.body.insertBefore(canvas, document.body.firstChild);
      }
    }
    try {
      gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' })
        || canvas.getContext('experimental-webgl', { alpha: false, antialias: false });
      if (!gl) { webglBroken = true; return false; }
      var vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      var fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) { webglBroken = true; gl = null; return false; }
      prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { webglBroken = true; gl = null; return false; }
      gl.useProgram(prog);
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      unis = {
        res: gl.getUniformLocation(prog, 'u_res'),
        time: gl.getUniformLocation(prog, 'u_time'),
        mouse: gl.getUniformLocation(prog, 'u_mouse'),
        c1: gl.getUniformLocation(prog, 'u_c1'),
        c2: gl.getUniformLocation(prog, 'u_c2'),
        c3: gl.getUniformLocation(prog, 'u_c3'),
        dark: gl.getUniformLocation(prog, 'u_dark')
      };
      resize();
      return true;
    } catch (e) {
      webglBroken = true;
      gl = null;
      return false;
    }
  }

  function resize() {
    if (!canvas || !gl) return;
    // Render ambient shader at ~0.45x CSS pixel resolution for rock-solid 60fps
    var scale = 0.28;
    var w = Math.max(200, Math.round((window.innerWidth || 1280) * scale));
    var h = Math.max(150, Math.round((window.innerHeight || 720) * scale));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
  }

  function reducedMotion() {
    return (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      || document.documentElement.classList.contains('cb-off');
  }

  function renderFrame(now) {
    if (!running || !gl || !unis) return;
    if (!startTime) startTime = now;
    if (lastDraw && now - lastDraw < 40) {
      if (!reducedMotion() && !document.hidden) {
        rafId = requestAnimationFrame(renderFrame);
      } else {
        running = false;
        rafId = 0;
      }
      return;
    }
    lastDraw = now;
    for (var i = 0; i < 3; i++) {
      curC1[i] += (tgtC1[i] - curC1[i]) * 0.08;
      curC2[i] += (tgtC2[i] - curC2[i]) * 0.08;
      curC3[i] += (tgtC3[i] - curC3[i]) * 0.08;
    }
    var dark = document.body.classList.contains('theme-dark') ? 1.0 : 0.0;
    gl.uniform2f(unis.res, canvas.width, canvas.height);
    gl.uniform1f(unis.time, ((now - startTime) * 0.001) % 600);
    gl.uniform2f(unis.mouse, ptrX, 1.0 - ptrY);
    gl.uniform3f(unis.c1, curC1[0], curC1[1], curC1[2]);
    gl.uniform3f(unis.c2, curC2[0], curC2[1], curC2[2]);
    gl.uniform3f(unis.c3, curC3[0], curC3[1], curC3[2]);
    gl.uniform1f(unis.dark, dark);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!reducedMotion() && !document.hidden) {
      rafId = requestAnimationFrame(renderFrame);
    } else {
      running = false;
      rafId = 0;
    }
  }

  function startLoop() {
    if (!initWebGL()) return;
    resize();
    if (!running) {
      running = true;
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  function stopLoop() {
    running = false;
    lastDraw = 0;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  function applyState() {
    injectCss();
    var on = document.body && document.body.classList.contains('cb-liquid-on');
    var presetId = (document.body && document.body.dataset.glassPreset) || 'crystal';
    var p = getPreset(presetId);
    tgtC1 = p.c1.slice();
    tgtC2 = p.c2.slice();
    tgtC3 = p.c3.slice();
    if (document.documentElement) {
      var st = document.documentElement.style;
      st.setProperty('--lg-d1', p.disp1);
      st.setProperty('--lg-d2', p.disp2);
      st.setProperty('--lg-bg1', p.hex[2]);
      st.setProperty('--lg-bg2', p.hex[0] + '33');
    }
    if (on && !document.hidden) startLoop();
    else stopLoop();
  }

  window.addEventListener('cb-theme-change', applyState);
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', applyState);
  window.addEventListener('pointermove', function (e) {
    if (!running || !window.innerWidth || !window.innerHeight) return;
    ptrX = Math.max(0, Math.min(1, e.clientX / window.innerWidth));
    ptrY = Math.max(0, Math.min(1, e.clientY / window.innerHeight));
  }, { passive: true });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyState, { once: true });
  else applyState();

  window.CBLiquidGlass = {
    presets: PRESETS,
    getPreset: getPreset,
    refresh: applyState
  };
})();
