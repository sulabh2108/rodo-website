/* Rodo web site -- one live demo on each program page (2026-12-22). Plain JavaScript, no libraries, nothing sent anywhere.
   A page puts <div class="demo" data-demo="NAME"></div>; this file draws it. Pointer events (mouse, pen and touch all drag).
   The demos are small, simplified pictures of what each program does; the programs themselves do the full job. */
(function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* a phone gets its own drawing sizes, so no label is smaller than about 11 px there (2026-12-26) */
  var phone = window.innerWidth < 640;
  function T(wide, small) { return phone ? small : wide; }

  /* ================= helpers ================= */
  function snd(n) { if (window.RodoSound) window.RodoSound.play(n); }
  function S(tag, attrs, parent, text) {
    var e = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function H(tag, cls, parent, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function fx(n, d) { return Number(n).toFixed(d); }
  function inr(n, d) { d = d === undefined ? 2 : d; return Number(n).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function svgPt(svg, cx, cy) { var p = svg.createSVGPoint(); p.x = cx; p.y = cy; var m = svg.getScreenCTM(); return m ? p.matrixTransform(m.inverse()) : { x: 0, y: 0 }; }
  function inside(el, cx, cy) { var r = el.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; }
  function chText(ch) { var km = Math.floor(ch / 1000), m = Math.round(ch - km * 1000); return km + '+' + ('00' + m).slice(-3); }
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function later(fn, ms) { return calm ? (fn(), 0) : setTimeout(fn, ms); }
  function whenVisible(el, cb) {
    if (!('IntersectionObserver' in window)) { cb(true); return; }
    new IntersectionObserver(function (es) { es.forEach(function (e) { cb(e.isIntersecting); }); }, { threshold: 0.05 }).observe(el);
  }
  function frame(root, cap, sub) {
    root.innerHTML = '';
    var head = H('div', 'dhead', root);
    H('div', 'cap', head, esc(cap) + (sub ? '<small>' + sub + '</small>' : ''));
    H('div', 'sp', head);
    var tools = H('div', 'tools btns', head);
    tools.style.gap = '8px';
    var body = H('div', 'dbody', root);
    return { head: head, tools: tools, body: body };
  }
  function button(parent, text, cls, fn) { var b = H('button', 'dbtn' + (cls ? ' ' + cls : ''), parent, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function slider(parent, label, min, max, step, val, fmt, fn) {
    var w = H('div', 'ctrl', parent), l = H('label', '', w), id = 'r' + Math.random().toString(36).slice(2, 8);
    l.setAttribute('for', id);
    var t = H('span', '', l, esc(label)), b = H('b', '', l);
    var r = H('input', '', w); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.value = val; r.id = id;
    function show() { b.textContent = fmt(+r.value); }
    r.addEventListener('input', function () { show(); snd('tick'); fn(+r.value); });
    show();
    return { input: r, set: function (v) { r.value = v; show(); } };
  }
  /* drag something from a palette (HTML) with a floating picture; a plain click (or Enter) = place it at the best spot */
  function dragSource(src, o) {
    var sx = 0, sy = 0, moved = false, ghost = null, pid = null, suppress = false;
    src.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      pid = e.pointerId; sx = e.clientX; sy = e.clientY; moved = false; suppress = false;
      try { src.setPointerCapture(pid); } catch (x) { }
      e.preventDefault();
    });
    src.addEventListener('pointermove', function (e) {
      if (pid !== e.pointerId) return;
      if (!moved && Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 6) {
        moved = true; ghost = H('div', 'ghost-drag', document.body, o.ghost()); snd('pick'); if (o.start) o.start();
      }
      if (moved) { ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; if (o.move) o.move(e.clientX, e.clientY); }
    });
    function end(e, cancel) {
      if (pid !== e.pointerId) return;
      pid = null;
      if (moved) { if (ghost) ghost.remove(); ghost = null; suppress = true; if (!cancel) o.drop(e.clientX, e.clientY); if (o.end) o.end(); }
    }
    src.addEventListener('pointerup', function (e) { end(e, false); });
    src.addEventListener('pointercancel', function (e) { end(e, true); });
    src.addEventListener('click', function () { if (suppress) { suppress = false; return; } if (o.click) o.click(); });
  }
  /* drag an SVG element (handle) */
  function dragSvg(svg, el, onMove, onEnd) {
    var pid = null;
    el.style.cursor = 'grab';
    el.addEventListener('pointerdown', function (e) {
      pid = e.pointerId; try { el.setPointerCapture(pid); } catch (x) { }
      e.preventDefault(); el.style.cursor = 'grabbing'; snd('pick');
      onMove(svgPt(svg, e.clientX, e.clientY), true);
    });
    el.addEventListener('pointermove', function (e) { if (pid === e.pointerId) onMove(svgPt(svg, e.clientX, e.clientY), false); });
    function up(e) { if (pid !== e.pointerId) return; pid = null; el.style.cursor = 'grab'; if (onEnd) onEnd(); snd('drop'); }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  function hint(el, html) { el.innerHTML = html; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }

  var demos = {};

  /* =====================================================================================================
     RODO FURNISH -- a left-hand curve; drag chevrons, the curve warning sign and cat's eyes onto it
     ===================================================================================================== */
  demos.fur = function (root) {
    var F = frame(root, 'Drag a sign onto the road', 'Chevrons snap to the outer edge of the curve, cat\u2019s eyes into the gaps of the centre line, the warning sign before the curve on the left.');
    var R = 170, C = { x: 330, y: 160 }, L1 = 350, LA = R * Math.PI / 2, L3 = 200, L = L1 + LA + L3;
    function at(s) {
      if (s <= L1) return { x: -20 + s, y: 330, a: 0 };
      if (s <= L1 + LA) { var th = Math.PI / 2 - (s - L1) / R; return { x: C.x + R * Math.cos(th), y: C.y + R * Math.sin(th), a: Math.atan2(-Math.cos(th), Math.sin(th)) }; }
      return { x: C.x + R, y: C.y - (s - L1 - LA), a: -Math.PI / 2 };
    }
    function off(s, d) { var p = at(s); return { x: p.x + Math.sin(p.a) * d, y: p.y - Math.cos(p.a) * d, a: p.a }; }   // d > 0 = left of the traffic
    function line(d, s0, s1) { var str = ''; for (var s = s0; s < s1 + 2.9; s += 3) { var q = off(Math.min(s, s1), d); str += (str ? 'L' : 'M') + fx(q.x, 1) + ' ' + fx(q.y, 1); } return str; }

    var tools = F.tools;
    var row = H('div', 'row', F.body), left = H('div', 'grow', row), side = H('div', 'side', row);
    var pal = H('div', 'palette', left);
    var ICON = {
      chev: '<svg viewBox="0 0 40 40"><rect x="5" y="5" width="30" height="30" rx="3" fill="#F7C531" stroke="#1B2330" stroke-width="1.5"/><path d="M24 11 14 20l10 9" fill="none" stroke="#111" stroke-width="5" stroke-linejoin="miter"/></svg>',
      warn: '<svg viewBox="0 0 40 40"><path d="M20 4 37 34H3z" fill="#fff" stroke="#D32F2F" stroke-width="4" stroke-linejoin="round"/><path d="M23 30v-9q0-5-5-5h-2" fill="none" stroke="#111" stroke-width="2.6"/><path d="M17 12l-4 4 4 4" fill="none" stroke="#111" stroke-width="2.6"/></svg>',
      stud: '<svg viewBox="0 0 40 40"><rect x="10" y="13" width="20" height="14" rx="3" fill="#E9ECEF" stroke="#8A919C"/><circle cx="16" cy="20" r="3.4" fill="#fff" stroke="#E8A33D" stroke-width="1.6"/><circle cx="24" cy="20" r="3.4" fill="#fff" stroke="#E8A33D" stroke-width="1.6"/></svg>'
    };
    var NAMES = { chev: 'Chevron', warn: 'Left curve sign', stud: 'Cat\u2019s eye' };

    var svg = S('svg', { viewBox: '0 0 640 400', role: 'img', 'aria-label': 'A two-lane road with a left-hand curve' }, left);
    var defs = S('defs', null, svg);
    var gr = S('linearGradient', { id: 'furGrass', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    S('stop', { offset: 0, 'stop-color': '#EAF3E4' }, gr); S('stop', { offset: 1, 'stop-color': '#D7E8D2' }, gr);
    var gl = S('filter', { id: 'furGlow', x: '-1', y: '-1', width: 3, height: 3 }, defs); S('feGaussianBlur', { stdDeviation: 2.2 }, gl);
    S('rect', { x: 0, y: 0, width: 640, height: 400, fill: 'url(#furGrass)', rx: 12 }, svg);
    for (var t = 0; t < 14; t++) S('path', { d: 'M' + (t * 52 - 40) + ' 400 L' + (t * 52 + 60) + ' 0', stroke: '#CFE2C9', 'stroke-width': 1, opacity: .5 }, svg);
    S('path', { d: line(0, 0, L), stroke: '#CDBB98', 'stroke-width': 84, fill: 'none', 'stroke-linecap': 'butt' }, svg);   // earthen shoulders
    S('path', { d: line(0, 0, L), stroke: '#4B5361', 'stroke-width': 60, fill: 'none' }, svg);   // 7.0 m carriageway
    S('path', { d: line(27, 0, L), stroke: '#fff', 'stroke-width': 2, fill: 'none' }, svg);
    S('path', { d: line(-27, 0, L), stroke: '#fff', 'stroke-width': 2, fill: 'none' }, svg);
    S('path', { d: line(0, 0, L), stroke: '#fff', 'stroke-width': 2.4, fill: 'none', 'stroke-dasharray': '24 36' }, svg);   // broken centre line 3 m / 4.5 m
    // labels
    var pc = at(L1), pt = at(L1 + LA);
    S('text', { x: pc.x - 4, y: pc.y + T(58, 66), 'font-size': T(11, 24), fill: '#5A6372', 'text-anchor': 'middle' }, svg, 'PC');
    S('text', { x: pt.x + 52, y: pt.y + 4, 'font-size': T(11, 24), fill: '#5A6372' }, svg, 'PT');
    S('path', { d: 'M' + C.x + ' ' + C.y + 'm-3 0h6m-3 -3v6', stroke: '#8A919C' }, svg);
    S('text', { x: C.x + T(8, -8), y: C.y - 6, 'font-size': T(11, 24), fill: '#5A6372', 'text-anchor': T('start', 'end') }, svg, 'centre of the curve');
    S('text', { x: T(40, 10), y: T(300, 262), 'font-size': T(11, 24), fill: T('#fff', '#5A6372'), opacity: .9 }, svg, 'traffic \u2192 (keep left)');
    var layerMarks = S('g', null, svg), layerSigns = S('g', null, svg);
    var car = S('g', null, svg);
    S('rect', { x: -9, y: -5, width: 18, height: 10, rx: 3, fill: '#E8A33D', stroke: '#7A4B05', 'stroke-width': .8 }, car);
    S('rect', { x: 1, y: -4, width: 5, height: 8, rx: 1.5, fill: '#2B3A55', opacity: .7 }, car);

    // where things go (IRC rules, simplified for the picture)
    var slots = { chev: [], warn: [], stud: [] };
    for (var i = 0; i < 7; i++) { var q = off(L1 + (i + 0.5) * LA / 7, -52); slots.chev.push({ x: q.x, y: q.y, used: null }); }
    var w = off(L1 - 150, 50); slots.warn.push({ x: w.x, y: w.y, used: null });
    for (var s = 42; s < L - 8; s += 60) { var g = off(s, 0); if (g.x > 4 && g.y > 4) slots.stud.push({ x: g.x, y: g.y, used: null }); }

    var qt = H('table', 'mini', side);
    var chk = H('div', 'hint', side);
    var note = H('div', 'hint', left);
    note.innerHTML = 'Drag from the row above, or click one to place it. Click a placed sign to take it off.';

    function place(kind, slot, quiet) {
      var gOut = S('g', { transform: 'translate(' + fx(slot.x, 1) + ' ' + fx(slot.y, 1) + ')', style: 'cursor:pointer' }, kind === 'stud' ? layerMarks : layerSigns);
      var gIn = S('g', { class: quiet && calm ? '' : 'popin' }, gOut);
      if (kind === 'stud') {
        S('circle', { r: 5, fill: '#FFE9B0', filter: 'url(#furGlow)' }, gIn);
        S('circle', { r: 2.8, fill: '#fff', stroke: '#E8A33D', 'stroke-width': 1.2 }, gIn);
      } else {
        S('line', { x1: 0, y1: 0, x2: 0, y2: -10, stroke: '#5A6372', 'stroke-width': 1.6 }, gIn);
        var ic = S('svg', { x: -14, y: -38, width: 28, height: 28, viewBox: '0 0 40 40' }, gIn);
        ic.innerHTML = ICON[kind].replace(/^<svg[^>]*>|<\/svg>$/g, '');
        S('circle', { r: 2, fill: '#5A6372' }, gIn);
      }
      S('title', null, gOut, NAMES[kind] + ' \u2013 click to take it off');
      slot.used = gOut;
      gOut.addEventListener('click', function () { gOut.remove(); slot.used = null; snd('remove'); update(); });
      if (!quiet) snd(kind === 'stud' ? 'snap' : 'drop');
      update();
    }
    function nearestFree(kind, p) {
      var best = null, bd = 1e9;
      slots[kind].forEach(function (sl) { if (sl.used) return; var d = p ? Math.hypot(sl.x - p.x, sl.y - p.y) : 0; if (d < bd) { bd = d; best = sl; } });
      return best;
    }
    function put(kind, p) {
      var sl = nearestFree(kind, p);
      if (!sl) { hint(note, kind === 'warn' ? 'The <b>warning sign</b> is already up before the curve.' : kind === 'chev' ? 'All <b>7 chevron places</b> on this curve are used.' : 'Every gap already has a <b>cat\u2019s eye</b>.'); snd('bad'); return; }
      var msg = '';
      if (kind === 'chev') {
        var inner = p && Math.hypot(p.x - C.x, p.y - C.y) < R;
        msg = inner ? 'Chevrons go on the <b>outer edge</b> of the curve, where a driver would run off &ndash; moved there.' : 'Chevron on the <b>outer edge</b>, facing the traffic (IRC:67).';
      } else if (kind === 'warn') msg = 'Curve warning sign on the <b>left, before the curve</b> (IRC:67), so the driver slows down in time.';
      else msg = 'Cat\u2019s eye placed <b>in the gap</b> of the broken centre line, never on the paint (IRC:35).';
      place(kind, sl, false); hint(note, msg);
    }
    ['chev', 'warn', 'stud'].forEach(function (kind) {
      var b = H('button', 'pal', pal, ICON[kind] + '<span>' + NAMES[kind] + '</span>'); b.type = 'button';
      b.setAttribute('aria-label', 'Place a ' + NAMES[kind]);
      dragSource(b, {
        ghost: function () { return ICON[kind]; },
        drop: function (cx, cy) { if (!inside(svg, cx, cy)) { hint(note, 'Drop it <b>on the drawing</b>.'); return; } put(kind, svgPt(svg, cx, cy)); },
        click: function () { put(kind, null); }
      });
    });
    function count(kind) { return slots[kind].filter(function (x) { return x.used; }).length; }
    var wasDone = false;
    function update() {
      var c = count('chev'), wn = count('warn'), st = count('stud');
      qt.innerHTML = '<tr><th>Quantities</th><th>Nos</th></tr>' +
        '<tr><td>Chevron sign</td><td class="num">' + c + '</td></tr>' +
        '<tr><td>Left hand curve sign</td><td class="num">' + wn + '</td></tr>' +
        '<tr><td>Road stud (cat\u2019s eye)</td><td class="num">' + st + '</td></tr>' +
        '<tr class="tot"><td>Items</td><td class="num">' + (c + wn + st) + '</td></tr>';
      var done = c === slots.chev.length && wn === 1 && st === slots.stud.length;
      chk.innerHTML = '<span class="badge2 ' + (done ? 'ok' : 'wait') + '">' + (done ? '\u2713 Curve treated by IRC' : 'Checks: ' + (3 - (c === slots.chev.length) - (wn === 1) - (st === slots.stud.length)) + ' to do') + '</span>' +
        '<div style="margin-top:8px">Chevrons ' + c + ' / ' + slots.chev.length + ' &middot; warning ' + wn + ' / 1 &middot; studs ' + st + ' / ' + slots.stud.length + '</div>';
      if (done && !wasDone) snd('ok');
      wasDone = done;
    }
    var busy = false;
    button(tools, 'Place all by IRC', 'main', function () {
      if (busy) return; busy = true;
      var list = [];
      slots.warn.forEach(function (x) { if (!x.used) list.push(['warn', x]); });
      slots.chev.forEach(function (x) { if (!x.used) list.push(['chev', x]); });
      slots.stud.forEach(function (x) { if (!x.used) list.push(['stud', x]); });
      list.forEach(function (it, k) { later(function () { place(it[0], it[1], k % 3 !== 0); if (k === list.length - 1) busy = false; }, k * 70); });
      if (!list.length) busy = false;
      hint(note, 'Placed the way Rodo Furnish does it: warning sign first, chevrons round the outer edge, studs in every gap.');
    });
    button(tools, 'Clear', '', function () {
      ['chev', 'warn', 'stud'].forEach(function (k) { slots[k].forEach(function (x) { if (x.used) { x.used.remove(); x.used = null; } }); });
      snd('remove'); update(); note.innerHTML = 'Cleared. Drag the signs back on.';
    });
    update();

    // a car drives round (paused when off screen, still in the calm version)
    var sCar = 0, run = false, lastT = 0;
    function drive(tm) {
      if (!run) return;
      var dt = lastT ? Math.min(50, tm - lastT) : 16; lastT = tm;
      sCar = (sCar + dt * 0.09) % L;
      var p = off(sCar, 15);
      car.setAttribute('transform', 'translate(' + fx(p.x, 1) + ' ' + fx(p.y, 1) + ') rotate(' + fx(p.a * 180 / Math.PI, 1) + ')');
      requestAnimationFrame(drive);
    }
    var p0 = off(60, 15); car.setAttribute('transform', 'translate(' + p0.x + ' ' + p0.y + ')');
    if (!calm) whenVisible(svg, function (v) { if (v && !run) { run = true; lastT = 0; requestAnimationFrame(drive); } else if (!v) run = false; });
  };

  /* =====================================================================================================
     RODO L SECTION -- drag the F.R.L. grade points; cut / fill and the level table follow
     ===================================================================================================== */
  demos.lsec = function (root) {
    var F = frame(root, 'Drag a grade point of the F.R.L. up or down', 'Filling (green) and cutting (red) and the level rows under the drawing change as you drag.');
    var ch = [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
    var ogl = [100.20, 100.65, 101.40, 101.10, 100.30, 99.80, 100.10, 101.20, 102.05, 101.60, 100.90];
    var start = [[0, 100.80], [300, 101.20], [700, 100.60], [1000, 101.50]];
    var vip = start.map(function (v) { return v.slice(); });
    var nar = window.innerWidth < 800;   // narrow: a taller drawing, and the levels in a table under it
    var X0 = nar ? 58 : 112, X1 = nar ? 396 : 784, Y0 = nar ? 40 : 24, Y1 = nar ? 260 : 214, ZL = 98.5, ZH = 103.5, FS = nar ? 16 : 11;
    function X(c) { return X0 + (X1 - X0) * c / 1000; }
    function Y(z) { return Y1 - (Y1 - Y0) * (z - ZL) / (ZH - ZL); }
    function Z(y) { return ZL + (Y1 - y) / (Y1 - Y0) * (ZH - ZL); }
    function og(c) { var i = Math.min(9, Math.floor(c / 100)); return ogl[i] + (ogl[i + 1] - ogl[i]) * (c - ch[i]) / 100; }
    function fr(c) { for (var i = 0; i < vip.length - 1; i++) if (c <= vip[i + 1][0]) return vip[i][1] + (vip[i + 1][1] - vip[i][1]) * (c - vip[i][0]) / (vip[i + 1][0] - vip[i][0]); return vip[vip.length - 1][1]; }

    var svg = S('svg', { viewBox: nar ? '0 0 420 300' : '0 0 820 420', role: 'img', 'aria-label': 'L-section: ground line and formation line with cut and fill' }, F.body);
    S('rect', { x: 0, y: 0, width: 820, height: 420, fill: '#fff' }, svg);
    var grid = S('g', null, svg);
    for (var z = 99; z <= 103; z += 1) { S('line', { x1: X0, x2: X1, y1: Y(z), y2: Y(z), stroke: '#EEF0F3' }, grid); S('text', { x: X0 - 8, y: Y(z) + 4, 'font-size': FS, fill: '#626B79', 'text-anchor': 'end' }, grid, fx(z, 2)); }
    ch.forEach(function (c) { S('line', { x1: X(c), x2: X(c), y1: Y0, y2: nar ? Y1 : 384, stroke: '#EEF0F3' }, grid); if (nar && c % 200 === 0) S('text', { x: X(c), y: Y1 + 24, 'font-size': FS, 'text-anchor': 'middle', fill: '#5A6372' }, grid, c); });
    var fillP = S('path', { fill: 'rgba(46,140,80,.30)', stroke: 'none' }, svg);
    var cutP = S('path', { fill: 'rgba(194,57,43,.28)', stroke: 'none' }, svg);
    S('polyline', { points: ch.map(function (c, i) { return X(c) + ',' + Y(ogl[i]); }).join(' '), fill: 'none', stroke: '#1B2330', 'stroke-width': 2 }, svg);
    ch.forEach(function (c, i) { S('circle', { cx: X(c), cy: Y(ogl[i]), r: 2.6, fill: '#1B2330' }, svg); });
    var frlL = S('polyline', { fill: 'none', stroke: '#C2571A', 'stroke-width': 3 }, svg);
    var gradeT = S('g', null, svg);
    S('text', { x: nar ? 10 : X0, y: 16, 'font-size': FS, fill: '#1B2330' }, svg, '\u2014 O.G.L. (ground)');
    S('text', { x: nar ? 190 : X0 + 120, y: 16, 'font-size': FS, fill: '#C2571A' }, svg, '\u2014 F.R.L. (road top)');
    if (!nar) S('text', { x: 806, y: 16, 'font-size': 11, fill: '#8A919C', 'text-anchor': 'end' }, svg, 'vertical scale exaggerated');
    // the level rows, as on the sheet
    var rows = ['Chainage (m)', 'O.G.L.', 'F.R.L.', 'Filling', 'Cutting'], RY = 236, RH = 30;
    if (!nar) rows.forEach(function (r, k) {
      S('rect', { x: 4, y: RY + k * RH, width: 812, height: RH, fill: k % 2 ? '#FAFBFC' : '#fff', stroke: '#E2E5EA' }, svg);
      S('text', { x: 10, y: RY + k * RH + 19, 'font-size': 11.5, 'font-weight': 600, fill: '#535C6B' }, svg, r);
    });
    var lt = nar ? H('table', 'mini', F.body, '<tr><th>Ch. m</th><th>O.G.L.</th><th>F.R.L.</th><th>Fill</th><th>Cut</th></tr>') : null, ltr = nar ? ch.map(function () { return H('tr', '', lt.tBodies[0] || lt); }) : null;
    var cells = rows.map(function (r, k) { return ch.map(function (c, i) { return nar ? H('td', 'num', ltr[i]) : S('text', { x: X(c), y: RY + k * RH + 19, 'font-size': 11, 'text-anchor': 'middle', fill: '#1B2330', 'font-family': 'Consolas, monospace' }, svg); }); });
    var handles = vip.map(function (v, k) {
      var g = S('g', { tabindex: 0, role: 'slider', 'aria-label': 'F.R.L. at chainage ' + v[0] }, svg);
      S('circle', { r: nar ? 24 : 14, fill: 'rgba(194,87,26,.14)' }, g);
      S('circle', { r: 7, fill: '#fff', stroke: '#C2571A', 'stroke-width': 3 }, g);
      var lab = S('text', { y: -16, 'font-size': FS, 'text-anchor': 'middle', fill: '#C2571A', 'font-weight': 700 }, g);
      dragSvg(svg, g, function (p) { v[1] = Math.round(clamp(Z(p.y), 99, 103.2) * 20) / 20; draw(); });
      g.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); v[1] = clamp(v[1] + (e.key === 'ArrowUp' ? .05 : -.05), 99, 103.2); v[1] = Math.round(v[1] * 20) / 20; snd('tick'); draw(); }
      });
      return { g: g, lab: lab, v: v };
    });
    var info = H('div', 'hint', F.body);
    button(F.tools, 'Balance cut and fill', 'main', function () {
      // move the whole F.R.L. up / down until cut = fill (roughly) -- like trying grades by hand
      var lo = -2, hi = 2;
      for (var it = 0; it < 40; it++) { var m = (lo + hi) / 2; var a = areas(m); if (a.fill > a.cut) hi = m; else lo = m; }
      var sh = Math.round((lo + hi) / 2 * 20) / 20;
      vip.forEach(function (v) { v[1] = Math.round(clamp(v[1] + sh, 99, 103.2) * 20) / 20; });
      snd('ok'); draw();
    });
    button(F.tools, 'Reset', '', function () { vip.forEach(function (v, k) { v[1] = start[k][1]; }); snd('remove'); draw(); });
    function areas(shift) {
      var cut = 0, fill = 0;
      for (var c = 0; c < 1000; c += 5) { var d = (fr(c + 2.5) + (shift || 0)) - og(c + 2.5); if (d > 0) fill += d * 5; else cut -= d * 5; }
      return { cut: cut, fill: fill };
    }
    function draw() {
      var pf = '', pc = '';
      for (var c = 0; c < 1000; c += 5) {
        var segs = [[c, c + 5]], d0 = fr(c) - og(c), d1 = fr(c + 5) - og(c + 5);
        if (d0 * d1 < 0) { var cx = c + 5 * d0 / (d0 - d1); segs = [[c, cx], [cx, c + 5]]; }
        segs.forEach(function (sg) {
          var a = sg[0], b = sg[1], dm = fr((a + b) / 2) - og((a + b) / 2);
          var poly = 'M' + X(a) + ' ' + Y(og(a)) + 'L' + X(b) + ' ' + Y(og(b)) + 'L' + X(b) + ' ' + Y(fr(b)) + 'L' + X(a) + ' ' + Y(fr(a)) + 'Z';
          if (dm > 0) pf += poly; else pc += poly;
        });
      }
      fillP.setAttribute('d', pf); cutP.setAttribute('d', pc);
      frlL.setAttribute('points', vip.map(function (v) { return X(v[0]) + ',' + Y(v[1]); }).join(' '));
      handles.forEach(function (hd) { hd.g.setAttribute('transform', 'translate(' + X(hd.v[0]) + ' ' + Y(hd.v[1]) + ')'); hd.lab.textContent = fx(hd.v[1], 2); hd.g.setAttribute('aria-valuenow', hd.v[1]); });
      gradeT.innerHTML = '';
      for (var i = 0; !nar && i < vip.length - 1; i++) {
        var g = (vip[i + 1][1] - vip[i][1]) / (vip[i + 1][0] - vip[i][0]) * 100, mx = (vip[i][0] + vip[i + 1][0]) / 2;
        S('text', { x: X(mx), y: Y((vip[i][1] + vip[i + 1][1]) / 2) - 12, 'font-size': 11, 'text-anchor': 'middle', fill: '#7A3A12', 'font-weight': 600 }, gradeT,
          (g >= 0 ? '+' : '\u2212') + fx(Math.abs(g), 3) + ' %' + (Math.abs(g) > 1e-9 ? '  (1 in ' + Math.round(100 / Math.abs(g)) + ')' : ''));
      }
      var maxF = 0, maxC = 0, atF = 0, atC = 0;
      ch.forEach(function (c, i) {
        var f = fr(c), d = f - ogl[i];
        cells[0][i].textContent = c; cells[1][i].textContent = fx(ogl[i], 3); cells[2][i].textContent = fx(f, 3);
        cells[3][i].textContent = d > 0.0005 ? fx(d, 3) : '';
        cells[4][i].textContent = d < -0.0005 ? fx(-d, 3) : '';
        if (nar) { cells[3][i].style.color = '#2E7D4F'; cells[4][i].style.color = '#B3261E'; } else { cells[3][i].setAttribute('fill', '#2E7D4F'); cells[4][i].setAttribute('fill', '#B3261E'); }
        if (d > maxF) { maxF = d; atF = c; } if (-d > maxC) { maxC = -d; atC = c; }
      });
      var a = areas(0);
      info.innerHTML = 'Biggest filling <b>' + fx(maxF, 3) + ' m</b> at ' + chText(atF) + ' &middot; biggest cutting <b>' + fx(maxC, 3) + ' m</b> at ' + chText(atC) +
        ' &middot; area on the L-section: fill <b>' + fx(a.fill, 0) + '</b>, cut <b>' + fx(a.cut, 0) + '</b> m\u00b2 (length \u00d7 depth)';
    }
    draw();
  };

  /* =====================================================================================================
     RODO DRAW -- the cross-section at a chainage, its area box, and a sheet of sections with the area table
     ===================================================================================================== */
  demos.draw = function (root) {
    var F = frame(root, 'Slide along the road', 'The cross-section, its cut / fill area box and the sheet of sections with the area table change with the chainage.');
    function ground(c, x) { var b = 100.2 + 0.8 * Math.sin(c / 130) + 0.45 * Math.sin(c / 47 + 1); var sl = 0.07 * Math.sin(c / 90 + 0.5); return b + sl * x + 0.12 * Math.sin(x / 2.6 + c / 31) - 0.0016 * x * x; }
    function frl(c) { return 100.75 + 0.0006 * c; }
    var HC = 3.5, SH = 1.5, CAM = 0.025, SCAM = 0.03, FS = 2, CS = 1;   // 7.0 m carriageway, 1.5 m shoulders, side slopes 2:1 fill, 1:1 cut
    function tmpl(c, x) { var f = frl(c), ax = Math.abs(x); return ax <= HC ? f - CAM * ax : f - CAM * HC - SCAM * (ax - HC); }
    function section(c) {
      var e = HC + SH, pts = [], cut = 0, fill = 0, dx = 0.05;
      function side(sg) {
        var te = tmpl(c, sg * e), ge = ground(c, sg * e), isFill = te > ge, x = e, d = te;
        var out = [];
        while (x < 30) { x += dx; d = isFill ? te - (x - e) / FS : te + (x - e) / CS; var gx = ground(c, sg * x); if (isFill ? d <= gx : d >= gx) { d = gx; out.push([sg * x, d]); break; } }
        return out[0] || [sg * x, d];
      }
      var lc = side(-1), rc = side(1);
      function des(x) { var ax = Math.abs(x); if (ax <= e) return tmpl(c, x); var te = tmpl(c, Math.sign(x) * e), ge = ground(c, Math.sign(x) * e); return te > ge ? te - (ax - e) / FS : te + (ax - e) / CS; }
      for (var x = lc[0]; x < rc[0]; x += dx) { var m = x + dx / 2, dd = des(m) - ground(c, m); if (dd > 0) fill += dd * dx; else cut -= dd * dx; }
      pts = [lc, [-e, tmpl(c, -e)], [-HC, tmpl(c, -HC)], [0, frl(c)], [HC, tmpl(c, HC)], [e, tmpl(c, e)], rc];
      return { c: c, cut: cut, fill: fill, pts: pts, des: des, lc: lc[0], rc: rc[0] };
    }
    var row = H('div', 'row', F.body), left = H('div', 'grow', row), side = H('div', 'side', row);
    var sl = slider(left, 'Chainage', 0, 900, 10, 340, function (v) { return 'CH ' + chText(v); }, function () { draw(); });
    var SW = T(640, 420), SHH = T(290, 330);
    var svg = S('svg', { viewBox: '0 0 ' + SW + ' ' + SHH, role: 'img', 'aria-label': 'Cross-section at the chosen chainage' }, left);
    var sheetT = H('div', '', side);
    sheetT.innerHTML = '<div style="font-size:13px;color:var(--muted);margin-bottom:6px">SHEET &middot; 6 sections, chainage order</div>';
    var sheet = S('svg', { viewBox: '0 0 300 250', role: 'img', 'aria-label': 'A sheet with six cross-sections' }, side);
    var tbl = H('table', 'mini', side);
    tbl.style.marginTop = '10px';

    function drawSec(g, s, W, Hh, small, sel) {
      var xs = 22, ys;
      var zs = [], x;
      for (x = -xs; x <= xs; x += 0.5) zs.push(ground(s.c, x));
      s.pts.forEach(function (p) { zs.push(p[1]); });
      var zmin = Math.min.apply(null, zs) - 0.4, zmax = Math.max.apply(null, zs) + 0.6;
      var pad = small ? 6 : T(40, 22), top = small ? 18 : T(30, 84), bot = small ? 15 : T(48, 58);
      function PX(x) { return pad + (W - 2 * pad) * (x + xs) / (2 * xs); }
      function PY(z) { return top + (Hh - top - bot) * (zmax - z) / (zmax - zmin); }
      // cut / fill shading
      var pf = '', pc = '', dx = 0.25;
      for (x = s.lc; x < s.rc - 1e-9; x += dx) {
        var b = Math.min(s.rc, x + dx), m = (x + b) / 2, d = s.des(m) - ground(s.c, m);
        var poly = 'M' + fx(PX(x), 1) + ' ' + fx(PY(ground(s.c, x)), 1) + 'L' + fx(PX(b), 1) + ' ' + fx(PY(ground(s.c, b)), 1) + 'L' + fx(PX(b), 1) + ' ' + fx(PY(s.des(b)), 1) + 'L' + fx(PX(x), 1) + ' ' + fx(PY(s.des(x)), 1) + 'Z';
        if (d > 0) pf += poly; else pc += poly;
      }
      S('path', { d: pf, fill: 'rgba(46,125,79,.30)' }, g); S('path', { d: pc, fill: 'rgba(179,38,30,.25)' }, g);
      var gp = ''; for (x = -xs; x <= xs; x += 0.5) gp += (gp ? 'L' : 'M') + fx(PX(x), 1) + ' ' + fx(PY(ground(s.c, x)), 1);
      S('path', { d: gp, fill: 'none', stroke: '#1B2330', 'stroke-width': small ? 1 : 1.6 }, g);
      S('polyline', { points: s.pts.map(function (p) { return fx(PX(p[0]), 1) + ',' + fx(PY(p[1]), 1); }).join(' '), fill: 'none', stroke: '#2E7D4F', 'stroke-width': small ? 1.4 : 2.6, 'stroke-linejoin': 'round' }, g);
      if (!small) {
        for (x = -20; x <= 20; x += 5) {
          S('circle', { cx: PX(x), cy: PY(ground(s.c, x)), r: 2.4, fill: '#1B2330' }, g);
          S('line', { x1: PX(x), x2: PX(x), y1: Hh - bot + 6, y2: Hh - bot + 12, stroke: '#8A919C' }, g);
          if (!phone || x % 10 === 0) S('text', { x: PX(x), y: Hh - bot + T(25, 30), 'font-size': T(11.5, 16), 'text-anchor': 'middle', fill: '#5A6372' }, g, (x > 0 ? '+' : '') + x);
        }
        S('text', { x: T(pad, 6), y: Hh - 4, 'font-size': T(11.5, 16), fill: '#626B79' }, g, 'offset from the centre line (m)');
        S('line', { x1: PX(0), x2: PX(0), y1: top - 6, y2: Hh - bot, stroke: '#2E7D4F', 'stroke-dasharray': '4 4', opacity: .6 }, g);
        S('text', { x: T(PX(0) + 4, 6), y: T(top - 10, 24), 'font-size': T(11.5, 16), fill: '#2E7D4F' }, g, 'C/L  F.R.L. ' + fx(frl(s.c), 3));
        // the area box, as Rodo Draw prints it on each section
        var bx = W - 176, by = 8, bg = S('g', null, g);
        S('rect', { x: bx, y: by, width: 168, height: 58, fill: '#fff', stroke: '#1B2330' }, bg);
        S('line', { x1: bx, x2: bx + 168, y1: by + 20, y2: by + 20, stroke: '#1B2330' }, bg);
        S('line', { x1: bx + 84, x2: bx + 84, y1: by + 20, y2: by + 58, stroke: '#1B2330' }, bg);
        S('text', { x: bx + 84, y: by + 15, 'font-size': T(11.5, 15), 'text-anchor': 'middle', 'font-weight': 700 }, bg, 'CH ' + chText(s.c));
        S('text', { x: bx + 42, y: by + 34, 'font-size': T(11.5, 14), 'text-anchor': 'middle', fill: '#5A6372' }, bg, 'CUT m\u00b2');
        S('text', { x: bx + 126, y: by + 34, 'font-size': T(11.5, 14), 'text-anchor': 'middle', fill: '#5A6372' }, bg, 'FILL m\u00b2');
        S('text', { x: bx + 42, y: by + 51, 'font-size': T(12, 16), 'text-anchor': 'middle', 'font-weight': 700, fill: '#B3261E' }, bg, fx(s.cut, 3));
        S('text', { x: bx + 126, y: by + 51, 'font-size': T(12, 16), 'text-anchor': 'middle', 'font-weight': 700, fill: '#2E7D4F' }, bg, fx(s.fill, 3));
      } else {
        S('text', { x: W / 2, y: 13, 'font-size': 11.5, 'text-anchor': 'middle', 'font-weight': 700, fill: sel ? '#2E7D4F' : '#1B2330' }, g, 'CH ' + chText(s.c));
        S('text', { x: W / 2, y: Hh - 4, 'font-size': 11, 'text-anchor': 'middle', fill: '#5A6372' }, g, 'C ' + fx(s.cut, 2) + '  F ' + fx(s.fill, 2));
      }
    }
    function draw() {
      var c = +sl.input.value;
      svg.innerHTML = '';
      S('rect', { x: 0, y: 0, width: SW, height: SHH, fill: '#fff' }, svg);
      drawSec(svg, section(c), SW, SHH, false);
      // the sheet: six sections every 20 m from the chosen one (grid layout, chainage order)
      sheet.innerHTML = '';
      S('rect', { x: 1, y: 1, width: 298, height: 248, fill: '#fff', stroke: '#1B2330' }, sheet);
      var c0 = Math.min(Math.floor(c / 20) * 20, 900), secs = [];
      for (var k = 0; k < 6; k++) {
        var cc = Math.min(c0 + k * 20, 1000), s = section(cc); secs.push(s);
        var col = k % 3, rw = Math.floor(k / 3), g = S('g', { transform: 'translate(' + (4 + col * 97.3) + ' ' + (4 + rw * 108) + ')', style: 'cursor:pointer' }, sheet);
        S('rect', { x: 0, y: 0, width: 95, height: 104, fill: cc === c ? '#EEF7F1' : '#fff', stroke: '#C9CED6' }, g);
        drawSec(g, s, 95, 104, true, cc === c);
        (function (val) { g.addEventListener('click', function () { sl.set(val); snd('tick'); draw(); }); })(cc);
      }
      S('rect', { x: 4, y: 222, width: 292, height: 24, fill: '#FAFBFC', stroke: '#C9CED6' }, sheet);
      S('text', { x: 10, y: 238, 'font-size': 11, fill: '#5A6372' }, sheet, 'CH ' + chText(secs[0].c) + ' TO ' + chText(secs[5].c));
      S('text', { x: 290, y: 238, 'font-size': 11, fill: '#5A6372', 'text-anchor': 'end' }, sheet, 'SHEET ' + (Math.floor(c0 / 120) + 1) + ' OF 9');
      // the area table, volumes by the average-end-area rule
      var html = '<tr><th>CH</th><th>Cut m\u00b2</th><th>Fill m\u00b2</th><th>Fill m\u00b3</th></tr>', vf = 0, vc = 0;
      secs.forEach(function (s, i) {
        var v = i ? (secs[i - 1].fill + s.fill) / 2 * (s.c - secs[i - 1].c) : 0, w = i ? (secs[i - 1].cut + s.cut) / 2 * (s.c - secs[i - 1].c) : 0;
        vf += v; vc += w;
        html += '<tr' + (s.c === c ? ' class="hl"' : '') + '><td>' + chText(s.c) + '</td><td class="num">' + fx(s.cut, 3) + '</td><td class="num">' + fx(s.fill, 3) + '</td><td class="num">' + (i ? fx(v, 1) : '') + '</td></tr>';
      });
      html += '<tr class="tot"><td>Total</td><td class="num" colspan="2">cut ' + fx(vc, 1) + ' m\u00b3</td><td class="num">' + fx(vf, 1) + '</td></tr>';
      tbl.innerHTML = html;
    }
    draw();
  };

  /* =====================================================================================================
     RODO SPEC -- a BOQ line is matched to the specification library
     ===================================================================================================== */
  demos.spec = function (root) {
    var F = frame(root, 'A BOQ item finds its specification', 'Type any item the way it is written in Schedule B, or watch the samples. The best match slides in with its score.');
    var LIB = [
      { t: 'Earthwork in embankment', b: 'MoRTH Section 300', k: 'earthwork embankment construction approved material borrow pit compact layer omc mdd 95 soil fill', x: 'Approved soil spread in layers, watered to the optimum moisture content and compacted: 95 % of MDD for the embankment, 97 % for the subgrade.' },
      { t: 'Granular sub-base (GSB)', b: 'MoRTH Section 400', k: 'granular sub base gsb close coarse graded material grading mix spread compact 98 mdd', x: 'Close or coarse graded granular material of the grading in the contract, mixed, laid and compacted to 98 % of MDD.' },
      { t: 'Wet mix macadam (WMM)', b: 'MoRTH Section 400', k: 'wet mix macadam wmm crushed aggregate filler water mixing plant paver layer base', x: 'Crushed aggregate and filler mixed with water in a plant, laid by paver and compacted to 98 % of MDD.' },
      { t: 'Water bound macadam (WBM)', b: 'MoRTH Section 400', k: 'water bound macadam wbm stone aggregate screening binding material grading roll', x: 'Clean crushed stone rolled dry, then screenings and binding material worked in with water and rolling.' },
      { t: 'Tack coat', b: 'MoRTH Section 500', k: 'tack coat bitumen emulsion rs pressure distributor spray rate kg sqm existing surface', x: 'A light spray of bitumen emulsion or binder on the existing surface, at the rate in the contract, before the next bituminous layer.' },
      { t: 'Dense bituminous macadam (DBM)', b: 'MoRTH Section 500', k: 'dense bituminous macadam dbm hot mix plant paver vg 30 40 binder course grading', x: 'Hot mix from a plant, laid by paver as the binder course; mix to the Marshall design in the contract.' },
      { t: 'Bituminous concrete (BC)', b: 'MoRTH Section 500', k: 'bituminous concrete bc wearing course hot mix plant paver vg 40 surface', x: 'The dense wearing course: hot mix laid by paver and rolled to the density and surface tolerance in the contract.' },
      { t: 'Road marking, hot applied thermoplastic', b: 'MoRTH Section 800 / IRC:35', k: 'road marking hot applied thermoplastic paint reflectorising glass bead 2.5 mm thick compound line', x: 'Thermoplastic compound applied hot, 2.5 mm thick, with glass beads for night visibility.' },
      { t: 'Road studs (cat\u2019s eye)', b: 'MoRTH Section 800 / IRC:35', k: 'road stud cat eye reflective rpm raised pavement marker fix centre line', x: 'Raised reflective studs fixed with adhesive in the gaps of the markings, at the spacing in the contract.' },
      { t: 'Metal beam crash barrier (W-beam)', b: 'MoRTH Section 800 / IRC:119', k: 'metal beam crash barrier w single double 3 mm thick post spacer galvanised', x: 'Galvanised W-beam on posts with spacers, set to the height and line on the drawings.' },
      { t: 'Kilometre stone', b: 'MoRTH Section 800 / IRC:8', k: 'kilometre stone km precast cement concrete irc type painting lettering', x: 'Precast concrete stone of the IRC shape, painted and lettered, set at each kilometre.' },
      { t: 'Reinforcement steel (TMT)', b: 'MoRTH Section 1600', k: 'tmt bar fe 500d 550d reinforcement steel cutting bending binding placing', x: 'TMT bars of the grade in the contract, cut, bent, tied and placed to the drawings.' }
    ];
    var SAMPLES = [
      'Providing and laying wet mix macadam with crushed aggregates in 2 layers of 125 mm by paver',
      'Construction of granular sub base by providing close graded material, spreading and compacting',
      'Providing and applying tack coat with bitumen emulsion using pressure distributor',
      'Road marking with hot applied thermoplastic paint with reflectorising glass beads 2.5 mm thick',
      'Supply and fixing of reflective cat eye road studs on the centre line',
      'Construction of embankment with approved material from borrow pits compacted to 95 % MDD'
    ];
    var STOP = ' and the of with in on by to a an for from using including at all as per or providing laying construction supply fixing etc mm no nos ';
    var SYN = { wmm: 'wet mix macadam', gsb: 'granular sub base', wbm: 'water bound macadam', dbm: 'dense bituminous macadam', bc: 'bituminous concrete', cats: 'cat', eyes: 'eye', studs: 'stud', subbase: 'sub base', 'sub-base': 'sub base', km: 'kilometre', tmt: 'tmt bar' };
    function words(s) {
      var out = [];
      s.toLowerCase().replace(/[^a-z0-9.\- ]/g, ' ').split(/\s+/).forEach(function (w) {
        w = w.replace(/^[.\-]+|[.\-]+$/g, ''); if (!w) return;
        var r = SYN[w] || w;
        r.split(' ').forEach(function (x) { if (x.length > 1 && x.length > 2 || /\d/.test(x)) { if (/[a-z]s$/.test(x) && x.length > 4) x = x.slice(0, -1); if (STOP.indexOf(' ' + x + ' ') < 0 && out.indexOf(x) < 0) out.push(x); } });
      });
      return out;
    }
    LIB.forEach(function (l) { l.w = words(l.t + ' ' + l.k); });
    function match(q) {
      var qw = words(q);
      return LIB.map(function (l) {
        var hit = qw.filter(function (w) { return l.w.indexOf(w) >= 0; });
        var sc = qw.length ? 100 * hit.length / Math.sqrt(qw.length * Math.min(l.w.length, 12)) : 0;
        return { l: l, s: Math.min(99, sc), hit: hit };
      }).sort(function (a, b) { return b.s - a.s; });
    }
    var row = H('div', 'row', F.body), left = H('div', 'grow', row), right = H('div', 'side', row);
    right.style.flexBasis = '360px';
    H('div', '', left, '<div style="font-size:13px;color:var(--muted);margin-bottom:4px">Item description (from the BOQ)</div>');
    var inp = H('input', '', left); inp.type = 'text'; inp.setAttribute('aria-label', 'BOQ item description'); inp.placeholder = 'e.g. Providing WMM by paver';
    var list = H('div', '', left); list.style.marginTop = '14px';
    var card = H('div', '', right);
    card.style.cssText = 'border:1px solid var(--border);border-radius:14px;padding:16px 18px;min-height:210px;background:#FBFAFE;transition:transform .45s cubic-bezier(.2,.8,.2,1),opacity .45s';
    var auto = true, idx = 0, timer = 0, visible = false, typing = 0;
    function show(q, animateCard) {
      var m = match(q), top = m[0];
      list.innerHTML = '<div style="font-size:13px;color:var(--muted);margin-bottom:6px">Best matches in the library</div>';
      m.slice(0, 4).forEach(function (r, i) {
        var low = r.s < 35, item = H('div', '', list);
        item.style.cssText = 'display:grid;grid-template-columns:1fr 54px;gap:4px 10px;align-items:center;margin-bottom:8px;font-size:14px';
        item.innerHTML = '<div' + (i === 0 ? ' style="font-weight:700"' : '') + '>' + esc(r.l.t) + '</div><div style="text-align:right;font-variant-numeric:tabular-nums;color:' + (low ? '#B3261E' : 'var(--text)') + '">' + fx(r.s, 1) + '</div>' +
          '<div style="grid-column:1/3;height:6px;border-radius:4px;background:var(--surface-alt);overflow:hidden"><i style="display:block;height:100%;width:0;border-radius:4px;background:' + (low ? '#D9776F' : i === 0 ? 'var(--p)' : '#B9AEDB') + ';transition:width .7s cubic-bezier(.2,.8,.2,1)"></i></div>';
        var bar = item.querySelector('i');
        requestAnimationFrame(function () { requestAnimationFrame(function () { bar.style.width = clamp(r.s, 0, 100) + '%'; }); });
      });
      if (!q.trim()) { card.innerHTML = '<div style="color:var(--muted)">Type an item to see its specification.</div>'; return; }
      var low = top.s < 35;
      var html = '<div style="font-size:12px;text-transform:uppercase;letter-spacing:.5px;color:var(--faint)">Specification</div>' +
        '<div style="font-size:19px;font-weight:700;margin:2px 0 4px">' + esc(top.l.t) + '</div>' +
        '<div style="font-size:13px;color:var(--p);font-weight:600">' + esc(top.l.b) + '</div>' +
        '<p style="font-size:14px;color:var(--muted);margin:10px 0">' + esc(top.l.x) + '</p>' +
        '<div style="font-size:13px"><span class="badge2 ' + (low ? 'no' : 'ok') + '">' + (low ? 'Low match \u2013 choose by hand' : 'Match ' + fx(top.s, 1)) + '</span></div>' +
        '<div style="font-size:12px;color:var(--faint);margin-top:8px">Words that matched: ' + esc(top.hit.join(', ') || 'none') + '</div>';
      if (animateCard && !calm) {
        card.style.transform = 'translateX(24px)'; card.style.opacity = '0';
        setTimeout(function () { card.innerHTML = html; card.style.transform = 'none'; card.style.opacity = '1'; snd(low ? 'bad' : 'drop'); }, 220);
      } else { card.innerHTML = html; }
    }
    function typeIt(text, done) {
      clearInterval(typing);
      if (calm) { inp.value = text; done(); return; }
      var i = 0; inp.value = '';
      typing = setInterval(function () { i += 2; inp.value = text.slice(0, i); if (i % 6 === 0) snd('tick'); if (i >= text.length) { clearInterval(typing); inp.value = text; done(); } }, 28);
    }
    function next() {
      clearTimeout(timer);
      var text = SAMPLES[idx % SAMPLES.length]; idx++;
      list.innerHTML = ''; card.style.opacity = calm ? '1' : '.35';
      typeIt(text, function () { show(text, true); if (auto && visible) timer = setTimeout(next, 5200); });
    }
    inp.addEventListener('input', function () { auto = false; clearTimeout(timer); clearInterval(typing); show(inp.value, false); });
    button(F.tools, 'Next sample', 'main', function () { auto = true; next(); });
    button(F.tools, 'Type my own', '', function () { auto = false; clearTimeout(timer); clearInterval(typing); inp.value = ''; show('', false); inp.focus(); });
    show('', false);
    whenVisible(root, function (v) { visible = v; if (v && auto && !timer) next(); if (!v) { clearTimeout(timer); timer = 0; } });
    setTimeout(function () { if (!inp.value && auto) { inp.value = SAMPLES[0]; show(SAMPLES[0], false); } }, 2500);
  };

  /* =====================================================================================================
     RODO TRAFFIC -- target PCU and CVPD -> a day of hourly counts by vehicle class
     ===================================================================================================== */
  demos.traffic = function (root) {
    var F = frame(root, 'Drag the targets', 'Rodo Traffic makes a day of hourly counts that adds up to your average PCU and CVPD (the TC SK 1 way). PCU factors of IRC:64.');
    var CL = [
      { n: '2-wheeler', pcu: 0.5, cv: false, share: 0.55, col: '#7FC8CE', night: false },
      { n: 'Car / jeep / van', pcu: 1.0, cv: false, share: 0.35, col: '#3FA7B0', night: false },
      { n: 'Auto-rickshaw', pcu: 1.0, cv: false, share: 0.10, col: '#9BD3B8', night: false },
      { n: 'Bus', pcu: 3.0, cv: true, share: 0.20, col: '#E8A33D', night: false },
      { n: 'LCV', pcu: 1.5, cv: true, share: 0.30, col: '#D9822B', night: false },
      { n: '2 / 3-axle truck', pcu: 3.0, cv: true, share: 0.35, col: '#0E5E66', night: true },
      { n: 'Multi-axle (MAV)', pcu: 4.5, cv: true, share: 0.15, col: '#2B3A55', night: true }
    ];
    var DAY = [3.0, 4.6, 6.0, 6.9, 6.3, 5.4, 5.0, 4.8, 4.9, 5.2, 5.8, 6.6, 7.0, 6.5, 5.3, 4.0, 3.0, 2.2, 1.6, 1.3, 1.1, 1.0, 1.2, 1.8];  // 06-07 ... 05-06
    var NIGHT = [3.6, 4.2, 4.8, 5.0, 4.8, 4.6, 4.5, 4.4, 4.5, 4.6, 4.8, 5.0, 5.0, 4.8, 4.4, 4.0, 3.7, 3.4, 3.2, 3.1, 3.0, 3.0, 3.1, 3.4];
    function split(total, w) {   // whole numbers that add up exactly (largest remainder)
      var sw = w.reduce(function (a, b) { return a + b; }, 0), raw = w.map(function (x) { return total * x / sw; }), fl = raw.map(Math.floor);
      var left = total - fl.reduce(function (a, b) { return a + b; }, 0);
      raw.map(function (r, i) { return [r - fl[i], i]; }).sort(function (a, b) { return b[0] - a[0]; }).slice(0, left).forEach(function (p) { fl[p[1]]++; });
      return fl;
    }
    var row = H('div', 'row', F.body), left = H('div', 'grow', row), side = H('div', 'side', row);
    var sP = slider(left, 'Target average PCU a day', 2000, 20000, 100, 8000, function (v) { return inr(v, 0); }, calc);
    var sC = slider(left, 'Target CVPD (commercial vehicles a day)', 100, 3000, 10, 1200, function (v) { return inr(v, 0); }, calc);
    var chart = H('div', '', left);
    chart.style.cssText = 'position:relative;height:220px;display:grid;grid-template-columns:repeat(24,1fr);gap:3px;align-items:end;border-bottom:1px solid var(--border);padding-top:18px';
    var scaleT = H('div', '', chart); scaleT.style.cssText = 'position:absolute;left:0;top:0;font-size:12px;color:var(--faint)';
    var cols = [];
    for (var hr = 0; hr < 24; hr++) {
      var c = H('div', '', chart); c.style.cssText = 'display:flex;flex-direction:column-reverse;height:100%;justify-content:flex-start';
      c.title = ''; var segs = CL.map(function (k) { var s = H('div', '', c); s.style.cssText = 'background:' + k.col + ';height:0;transition:height .6s cubic-bezier(.2,.8,.2,1)'; return s; });
      cols.push({ el: c, segs: segs });
    }
    var axis = H('div', '', left); axis.style.cssText = 'display:grid;grid-template-columns:repeat(24,1fr);font-size:11px;color:var(--faint);text-align:center;margin-top:3px';
    for (hr = 0; hr < 24; hr++) H('div', '', axis, hr % 3 === 0 ? ('0' + ((6 + hr) % 24)).slice(-2) : '');
    var leg = H('div', '', left); leg.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12px;color:var(--muted);margin-top:10px';
    CL.forEach(function (k) { H('span', '', leg, '<i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + k.col + ';margin-right:5px"></i>' + k.n); });
    var tbl = H('table', 'mini', side), tbl2 = H('table', 'mini', side); tbl2.style.marginTop = '12px';
    var msg = H('div', 'hint', side);
    function calc() {
      var P = +sP.input.value, CV = +sC.input.value;
      var cvC = CL.filter(function (k) { return k.cv; }), nC = CL.filter(function (k) { return !k.cv; });
      var cvN = split(CV, cvC.map(function (k) { return k.share; }));
      var cvP = cvN.reduce(function (a, n, i) { return a + n * cvC[i].pcu; }, 0);
      var avg = nC.reduce(function (a, k) { return a + k.share * k.pcu; }, 0);
      var rest = Math.max(0, P - cvP), nN = split(Math.round(rest / avg), nC.map(function (k) { return k.share; }));
      var daily = CL.map(function (k) { return k.cv ? cvN[cvC.indexOf(k)] : nN[nC.indexOf(k)]; });
      var hours = CL.map(function (k, i) { return split(daily[i], k.night ? NIGHT : DAY); });
      var tot = []; for (var h = 0; h < 24; h++) { var t = 0; for (var i = 0; i < CL.length; i++) t += hours[i][h]; tot.push(t); }
      var mx = Math.max.apply(null, tot), nice = Math.max(50, Math.ceil(mx / 50) * 50), peak = tot.indexOf(mx);
      scaleT.textContent = 'vehicles an hour (top = ' + nice + ')';
      cols.forEach(function (c, h) {
        c.segs.forEach(function (s, i) { s.style.height = (hours[i][h] / nice * 100) + '%'; });
        c.el.title = ('0' + ((6 + h) % 24)).slice(-2) + '.00: ' + tot[h] + ' vehicles';
      });
      var genP = daily.reduce(function (a, n, i) { return a + n * CL[i].pcu; }, 0), genV = daily.reduce(function (a, b) { return a + b; }, 0);
      var genCV = daily.reduce(function (a, n, i) { return a + (CL[i].cv ? n : 0); }, 0);
      var html = '<tr><th>Class</th><th>Veh/day</th><th>PCU</th></tr>';
      CL.forEach(function (k, i) { html += '<tr><td><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:' + k.col + ';margin-right:6px"></i>' + k.n + '</td><td class="num">' + inr(daily[i], 0) + '</td><td class="num">' + inr(daily[i] * k.pcu, 1) + '</td></tr>'; });
      html += '<tr class="tot"><td>Total</td><td class="num">' + inr(genV, 0) + '</td><td class="num">' + inr(genP, 1) + '</td></tr>';
      tbl.innerHTML = html;
      var dP = genP - P, okP = Math.abs(dP) <= 1;
      tbl2.innerHTML = '<tr><th></th><th>Target</th><th>Made</th></tr>' +
        '<tr><td>PCU a day</td><td class="num">' + inr(P, 0) + '</td><td class="num" style="color:' + (okP ? 'var(--good)' : 'var(--bad)') + '">' + inr(genP, 1) + '</td></tr>' +
        '<tr><td>CVPD</td><td class="num">' + inr(CV, 0) + '</td><td class="num" style="color:var(--good)">' + inr(genCV, 0) + '</td></tr>' +
        '<tr><td>Peak hour</td><td class="num" colspan="2">' + ('0' + ((6 + peak) % 24)).slice(-2) + '.00 &middot; ' + fx(mx / genV * 100, 1) + ' % of the day</td></tr>';
      msg.innerHTML = cvP > P ? '<span class="badge2 no">CVPD too high for this PCU</span> The commercial vehicles alone make ' + inr(cvP, 0) + ' PCU.' :
        '<span class="badge2 ok">\u2713 Matches the targets</span>';
    }
    calc();
  };

  /* =====================================================================================================
     RODO PIC -- drag site photos onto an A4 page
     ===================================================================================================== */
  demos.pic = function (root) {
    var F = frame(root, 'Drag the site photos onto the page', 'Choose 2, 4 or 6 a page. The chainage, GPS and time go under each photo, as Rodo Pic prints them.');
    var P = [
      { d: 'Earthwork in embankment', ch: '0/150', t: '09:05', k: 'earth' },
      { d: 'GSB being rolled', ch: '0/420', t: '09:40', k: 'roller' },
      { d: 'Pipe culvert, inlet', ch: '0/780', t: '10:15', k: 'culvert' },
      { d: 'WMM laid by paver', ch: '1/200', t: '10:50', k: 'paver' },
      { d: 'Curve warning sign', ch: '1/640', t: '11:30', k: 'sign' },
      { d: 'Kilometre stone', ch: '2/000', t: '12:05', k: 'stone' },
      { d: 'Side drain', ch: '2/350', t: '12:40', k: 'drain' },
      { d: 'Level check with staff', ch: '2/900', t: '13:20', k: 'staff' }
    ];
    P.forEach(function (p, i) { p.id = i; p.gps = (23.0412 + i * 0.0021).toFixed(4) + '\u00b0 N, ' + (72.5531 + i * 0.0017).toFixed(4) + '\u00b0 E'; });
    function photo(k) {
      var sky = '<rect width="120" height="90" fill="#BFDDF2"/><circle cx="98" cy="18" r="8" fill="#FFE08A"/>', gnd = '<rect y="52" width="120" height="38" fill="#B9C98C"/>';
      var road = '<path d="M38 90 54 52h12l16 38z" fill="#596170"/><path d="M60 54v6m0 6v8m0 6v8" stroke="#fff" stroke-width="1.4"/>';
      var m = {
        earth: gnd + '<path d="M0 66 40 54h40l40 12v24H0z" fill="#B98A57"/><path d="M0 70 40 58h40l40 12" stroke="#8D6438" fill="none"/>',
        roller: gnd + '<path d="M0 64h120v26H0z" fill="#C8B796"/><rect x="40" y="44" width="34" height="14" rx="2" fill="#E8A33D"/><rect x="58" y="34" width="14" height="12" fill="#2B3A55"/><circle cx="44" cy="62" r="8" fill="#6B7280"/><rect x="62" y="56" width="20" height="12" rx="6" fill="#6B7280"/>',
        culvert: gnd + '<rect x="0" y="62" width="120" height="28" fill="#8FB3C9"/><rect x="30" y="46" width="60" height="18" fill="#B8B2A7"/><circle cx="60" cy="64" r="10" fill="#3B4250"/><circle cx="60" cy="64" r="7" fill="#1E2430"/>',
        paver: gnd + road + '<rect x="56" y="58" width="34" height="14" rx="2" fill="#F2C744"/><rect x="62" y="48" width="14" height="10" fill="#2B3A55"/><rect x="50" y="68" width="44" height="5" fill="#3B4250"/>',
        sign: gnd + road + '<rect x="96" y="40" width="2.4" height="24" fill="#6B7280"/><path d="M97 22 108 41H86z" fill="#fff" stroke="#D32F2F" stroke-width="2.6"/>',
        stone: gnd + road + '<path d="M20 74v-22q0-7 8-7t8 7v22z" fill="#F4F1EA" stroke="#8A919C"/><path d="M20 52q0-7 8-7t8 7v2H20z" fill="#E6A23C"/><text x="28" y="66" font-size="6" text-anchor="middle" fill="#1B2330">2</text>',
        drain: gnd + road + '<path d="M86 52 104 90h10L94 52z" fill="#A6A196"/><path d="M90 52 107 90" stroke="#6F9BB6" stroke-width="3"/>',
        staff: gnd + road + '<rect x="84" y="20" width="5" height="52" fill="#fff" stroke="#D32F2F"/><path d="M84 26h5M84 34h5M84 42h5M84 50h5M84 58h5" stroke="#D32F2F"/><circle cx="96" cy="40" r="3.6" fill="#7A4B2C"/><path d="M96 44v16M92 50h8M96 60l-3 10M96 60l3 10" stroke="#2B3A55" stroke-width="2.2"/>'
      };
      return '<svg viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice">' + sky + m[k] + '</svg>';
    }
    var per = 4, placed = [], page = 0;
    var bar = H('div', '', F.tools);
    var seg = H('div', 'seg', bar);
    [2, 4, 6].forEach(function (n) { var b = H('button', n === per ? 'on' : '', seg, n + ' a page'); b.type = 'button'; b.addEventListener('click', function () { per = n; Array.prototype.forEach.call(seg.children, function (x) { x.className = x === b ? 'on' : ''; }); page = 0; snd('tick'); render(); }); });
    button(F.tools, 'Fill in order', 'main', function () { placed = P.map(function (p) { return p.id; }); page = 0; snd('whoosh'); render(); });
    button(F.tools, 'Clear', '', function () { placed = []; page = 0; snd('remove'); render(); });
    var row = H('div', 'row', F.body), trayW = H('div', 'grow', row), pageW = H('div', 'side', row);
    trayW.style.flexBasis = '300px'; pageW.style.flex = '0 1 340px';
    H('div', '', trayW, '<div style="font-size:13px;color:var(--muted);margin-bottom:6px">Photos from the site (in the order they were taken)</div>');
    var tray = H('div', '', trayW); tray.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:10px';
    var note = H('div', 'hint', trayW);
    var sheet = H('div', '', pageW);
    sheet.style.cssText = 'background:#fff;border:1px solid #C9CED6;box-shadow:0 10px 30px rgba(15,27,45,.12);aspect-ratio:210/297;padding:5% 6%;display:flex;flex-direction:column;font-size:9px;color:#1B2330;border-radius:3px';
    var pager = H('div', '', pageW); pager.style.cssText = 'display:flex;justify-content:center;gap:10px;align-items:center;margin-top:8px;font-size:13px;color:var(--muted)';
    function thumb(p, cls) {
      var t = H('div', cls || '', null, photo(p.k));
      t.style.cssText = 'border-radius:8px;overflow:hidden;border:1px solid var(--border);background:#fff;cursor:grab;touch-action:none;user-select:none;position:relative;aspect-ratio:4/3';
      t.querySelector('svg').style.cssText = 'width:100%;height:100%;display:block';
      return t;
    }
    function slotAt(cx, cy) {
      var e = document.elementFromPoint(cx, cy); while (e && e !== document.body) { if (e.getAttribute && e.getAttribute('data-slot') !== null) return +e.getAttribute('data-slot'); e = e.parentNode; }
      return inside(sheet, cx, cy) ? -1 : null;
    }
    function moveTo(id, slotIdx) {
      var from = placed.indexOf(id), at = slotIdx === -1 ? placed.length : page * per + slotIdx;
      if (from >= 0) { if (at < placed.length && placed[at] !== undefined) { placed[from] = placed[at]; placed[at] = id; } else { placed.splice(from, 1); placed.push(id); } }
      else { at = Math.min(at, placed.length); placed.splice(at, 0, id); }
      snd('drop');
    }
    function makeDraggable(el, p) {
      dragSource(el, {
        ghost: function () { return '<div style="width:110px;border-radius:8px;overflow:hidden;border:2px solid #fff">' + photo(p.k).replace('<svg', '<svg style="width:110px;height:82px;display:block"') + '</div>'; },
        drop: function (cx, cy) {
          var s = slotAt(cx, cy);
          if (s === null) { if (placed.indexOf(p.id) >= 0 && inside(trayW, cx, cy)) { placed.splice(placed.indexOf(p.id), 1); snd('remove'); render(); } return; }
          moveTo(p.id, s); render();
          hint(note, 'Placed: <b>' + esc(p.d) + '</b> at Ch. ' + p.ch + '.');
        },
        click: function () {
          var i = placed.indexOf(p.id);
          if (i >= 0) { placed.splice(i, 1); snd('remove'); } else { placed.push(p.id); snd('drop'); page = Math.floor((placed.length - 1) / per); }
          render();
        }
      });
    }
    function render() {
      tray.innerHTML = '';
      P.forEach(function (p) {
        var on = placed.indexOf(p.id) >= 0, w = H('div', '', tray);
        var t = thumb(p); w.appendChild(t);
        if (on) { t.style.opacity = '.35'; t.style.cursor = 'pointer'; }
        H('div', '', w, '<div style="font-size:12px;margin-top:3px;color:' + (on ? 'var(--faint)' : 'var(--text)') + '">' + esc(p.d) + '</div>');
        t.title = on ? 'On the page \u2013 click to take it off' : 'Drag onto the page, or click';
        makeDraggable(t, p);
      });
      var pages = Math.max(1, Math.ceil(placed.length / per)); page = Math.min(page, pages - 1);
      sheet.innerHTML = '<div style="text-align:center;font-weight:700;font-size:10px;letter-spacing:.4px">PHOTOGRAPHS</div><div style="text-align:center;color:#5A6372;margin-bottom:4%">Sample village road, Ch. 0/000 to 3/000</div>';
      var g = H('div', '', sheet), colsN = per === 2 ? 1 : 2, rowsN = per / colsN;
      g.style.cssText = 'flex:1;display:grid;gap:4%;grid-template-columns:repeat(' + colsN + ',1fr);grid-template-rows:repeat(' + rowsN + ',1fr);min-height:0';
      for (var i = 0; i < per; i++) {
        var id = placed[page * per + i], slot = H('div', '', g);
        slot.setAttribute('data-slot', i);
        slot.style.cssText = 'display:flex;flex-direction:column;min-height:0;border:1px dashed ' + (id === undefined ? '#C9CED6' : 'transparent') + ';border-radius:3px';
        if (id === undefined) { H('div', '', slot, '<div style="margin:auto;color:#A0A7B2;font-size:9px;text-align:center">drop a photo</div>').style.cssText = 'flex:1;display:flex'; continue; }
        var p = P[id], im = H('div', '', slot, photo(p.k));
        im.style.cssText = 'flex:1;min-height:0;overflow:hidden;border:1px solid #1B2330;cursor:grab;touch-action:none' + (calm ? '' : ';animation:fadeup .4s ease');
        im.querySelector('svg').style.cssText = 'width:100%;height:100%;display:block';
        im.title = 'Drag to another place, or click to take it off';
        makeDraggable(im, p);
        H('div', '', slot, '<b>Ch. ' + p.ch + '</b> &middot; ' + esc(p.d) + '<br><span style="color:#5A6372">' + p.gps + ' &middot; 07-12-2026 ' + p.t + '</span>').style.cssText = 'font-size:' + (per === 6 ? 7 : 8) + 'px;line-height:1.3;margin-top:2px';
      }
      H('div', '', sheet, '<div>Dy. Executive Engineer</div><div>Executive Engineer</div>').style.cssText = 'display:flex;justify-content:space-between;margin-top:5%;padding-top:3%;border-top:1px solid #C9CED6;color:#5A6372';
      pager.innerHTML = '';
      var pv = H('button', 'dbtn', pager, '\u2039'); pv.type = 'button'; pv.disabled = page === 0; pv.setAttribute('aria-label', 'Previous page');
      H('span', '', pager, 'Page ' + (page + 1) + ' of ' + pages);
      var nx = H('button', 'dbtn', pager, '\u203a'); nx.type = 'button'; nx.disabled = page >= pages - 1; nx.setAttribute('aria-label', 'Next page');
      pv.addEventListener('click', function () { page--; render(); }); nx.addEventListener('click', function () { page++; render(); });
    }
    note.innerHTML = 'Drag a photo onto the page (or click it). Drag one on the page to another place; drag it back here to take it off.';
    render();
  };

  /* =====================================================================================================
     RODO PDF -- drag pages to re-order, turn, delete; page numbers follow
     ===================================================================================================== */
  demos.pdf = function (root) {
    var F = frame(root, 'Drag the pages into order', 'Turn a page with \u27f3, take it out with \u2715. Tick page numbers or a watermark; the new PDF is made once, your file stays as it is.');
    var KINDS = [['Cover', 'cover'], ['Index', 'text'], ['Plan', 'plan'], ['L-Section', 'lsec'], ['Cross-sections', 'xs'], ['Quantities', 'table'], ['Photos', 'photo'], ['Certificate', 'text2']];
    function mini(k) {
      var lines = function (y0, n, w) { var s = ''; for (var i = 0; i < n; i++) s += '<rect x="10" y="' + (y0 + i * 7) + '" width="' + (w - (i % 3) * 8) + '" height="2.6" rx="1" fill="#C9CED6"/>'; return s; };
      var m = {
        cover: '<rect x="10" y="30" width="80" height="10" rx="2" fill="#A8322D" opacity=".8"/>' + lines(52, 3, 70) + '<rect x="30" y="96" width="40" height="18" rx="2" fill="none" stroke="#C9CED6"/>',
        text: '<rect x="10" y="12" width="44" height="5" rx="2" fill="#5A6372"/>' + lines(26, 13, 80),
        text2: '<rect x="26" y="14" width="48" height="5" rx="2" fill="#5A6372"/>' + lines(30, 8, 80) + '<path d="M60 110q8-10 16 0" stroke="#1F4E8C" fill="none"/>',
        plan: '<path d="M6 100 C30 90 40 40 94 30" stroke="#596170" stroke-width="9" fill="none"/><path d="M6 100 C30 90 40 40 94 30" stroke="#fff" stroke-width="1" stroke-dasharray="4 4" fill="none"/><path d="M58 52l6-10 6 10z" fill="#fff" stroke="#D32F2F" stroke-width="1.6"/>',
        lsec: '<path d="M8 70 24 60 40 66 56 50 72 58 92 44" stroke="#1B2330" fill="none"/><path d="M8 64 92 52" stroke="#C2571A" stroke-width="1.6"/>' + lines(84, 4, 80),
        xs: '<g fill="none" stroke="#1B2330"><path d="M8 40l12-4 14 2 10-8h12l10 8 14-2 12 4"/><path d="M8 88l12-4 14 2 10-8h12l10 8 14-2 12 4"/></g><path d="M20 36 40 30h20l20 6M20 84 40 78h20l20 6" stroke="#2E7D4F" fill="none"/>',
        table: '<g stroke="#C9CED6"><rect x="8" y="14" width="84" height="100" fill="none"/>' + [26, 38, 50, 62, 74, 86, 98].map(function (y) { return '<path d="M8 ' + y + 'h84"/>'; }).join('') + '<path d="M36 14v100M64 14v100"/></g><rect x="8" y="14" width="84" height="12" fill="#EEF0F3"/>',
        photo: '<rect x="12" y="12" width="76" height="46" fill="#BFDDF2"/><rect x="12" y="40" width="76" height="18" fill="#B9C98C"/><rect x="12" y="66" width="76" height="46" fill="#BFDDF2"/><rect x="12" y="94" width="76" height="18" fill="#B9C98C"/>'
      };
      return m[k];
    }
    var start = KINDS.map(function (k, i) { return { id: i, name: k[0], k: k[1], rot: 0 }; });
    var pages = [], gone = [], nums = false, wm = false;
    var row = H('div', '', F.tools);
    function tick(label, fn) { var l = H('label', '', row, '<input type="checkbox"> ' + label); l.style.cssText = 'font-size:14px;display:inline-flex;gap:6px;align-items:center;margin-right:10px;cursor:pointer'; l.querySelector('input').addEventListener('change', function (e) { fn(e.target.checked); snd('tick'); }); }
    tick('Page numbers', function (v) { nums = v; paint(); });
    tick('Watermark DRAFT', function (v) { wm = v; paint(); });
    button(F.tools, 'Undo all', '', function () { reset(); snd('remove'); });
    var grid = H('div', '', F.body); grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:14px;min-height:180px';
    var status = H('div', 'hint', F.body);
    function card(pg) {
      var c = H('div', '', null);
      c.style.cssText = 'background:#fff;border:1px solid var(--border);border-radius:12px;padding:8px;touch-action:none;user-select:none;cursor:grab;transition:box-shadow .2s,border-color .2s,opacity .25s,transform .25s';
      c.innerHTML = '<div style="display:flex;justify-content:space-between;margin-bottom:6px"><button type="button" class="dbtn" data-a="rot" title="Turn right" aria-label="Turn page right" style="padding:2px 8px">\u27f3</button><button type="button" class="dbtn" data-a="del" title="Take out" aria-label="Take the page out" style="padding:2px 8px">\u2715</button></div>' +
        '<div class="pv" style="aspect-ratio:1/1;display:grid;place-items:center"><svg viewBox="0 0 100 128" style="height:100%;max-width:100%;background:#fff;border:1px solid #C9CED6;box-shadow:0 2px 6px rgba(15,27,45,.1);transition:transform .35s cubic-bezier(.2,.8,.2,1)">' + mini(pg.k) +
        '<text class="wm" x="50" y="70" text-anchor="middle" font-size="20" font-weight="700" fill="#A8322D" opacity=".22" transform="rotate(-35 50 64)">DRAFT</text><text class="no" x="92" y="123" text-anchor="end" font-size="7" fill="#5A6372"></text></svg></div>' +
        '<div style="text-align:center;font-size:13px;margin-top:4px"><b class="n"></b> &middot; ' + esc(pg.name) + '</div>';
      c.pg = pg;
      c.querySelector('[data-a=rot]').addEventListener('click', function (e) { e.stopPropagation(); pg.rot = (pg.rot + 90) % 360; snd('whoosh'); paint(); });
      c.querySelector('[data-a=del]').addEventListener('click', function (e) {
        e.stopPropagation(); snd('remove');
        c.style.opacity = '0'; c.style.transform = 'scale(.8)';
        later(function () { gone.push(pg); pages.splice(pages.indexOf(pg), 1); build(); }, 220);
      });
      Array.prototype.forEach.call(c.querySelectorAll('button'), function (b) { b.addEventListener('pointerdown', function (e) { e.stopPropagation(); }); });
      // drag to move: the card follows the pointer, the others make room (FLIP)
      var pid = null, sx, sy, moved = false;
      // window listeners (not pointer capture): the card is moved in the page while it is dragged
      c.addEventListener('pointerdown', function (e) { if (e.button) return; pid = e.pointerId; sx = e.clientX; sy = e.clientY; moved = false; e.preventDefault(); window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); });
      function mv(e) {
        if (pid !== e.pointerId) return;
        var dx = e.clientX - sx, dy = e.clientY - sy;
        if (!moved && Math.abs(dx) + Math.abs(dy) > 6) { moved = true; snd('pick'); c.style.boxShadow = '0 16px 34px rgba(15,27,45,.2)'; c.style.borderColor = 'var(--p)'; c.style.zIndex = 5; c.style.position = 'relative'; c.style.transition = 'box-shadow .2s'; }
        if (!moved) return;
        var kids = Array.prototype.slice.call(grid.children), me = kids.indexOf(c), target = me;
        kids.forEach(function (k, i) { if (k === c) return; var r = k.getBoundingClientRect(); if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) target = i; });
        if (target !== me) {
          var before = kids.map(function (k) { return k.getBoundingClientRect(); }), cr = c.getBoundingClientRect();
          grid.insertBefore(c, target > me ? kids[target].nextSibling : kids[target]);
          pages = Array.prototype.map.call(grid.children, function (k) { return k.pg; });
          kids.forEach(function (k, i) { if (k === c) return; var a = k.getBoundingClientRect(), b = before[i]; k.style.transition = 'none'; k.style.transform = 'translate(' + (b.left - a.left) + 'px,' + (b.top - a.top) + 'px)'; requestAnimationFrame(function () { k.style.transition = 'transform .25s cubic-bezier(.2,.8,.2,1)'; k.style.transform = ''; }); });
          var nr = c.getBoundingClientRect(); sx += nr.left - cr.left; sy += nr.top - cr.top; dx = e.clientX - sx; dy = e.clientY - sy;
          snd('tick'); numbers();
        }
        c.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(2deg)';
      }
      function up(e) { if (pid !== e.pointerId) return; pid = null; window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (moved) { snd('drop'); c.style.transition = 'transform .25s, box-shadow .2s'; c.style.transform = ''; c.style.boxShadow = ''; c.style.borderColor = ''; c.style.zIndex = ''; numbers(); } }
      c.tabIndex = 0; c.setAttribute('aria-label', pg.name + ' page; arrow keys move it');
      c.addEventListener('keydown', function (e) {
        var i = pages.indexOf(pg), j = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : -2;
        if (j < 0 || j >= pages.length) return; e.preventDefault(); pages.splice(i, 1); pages.splice(j, 0, pg); build(); grid.children[j].focus(); snd('tick');
      });
      return c;
    }
    function numbers() {
      Array.prototype.forEach.call(grid.children, function (c, i) { c.querySelector('.n').textContent = i + 1; c.querySelector('.no').textContent = nums ? 'Page ' + (i + 1) + ' of ' + grid.children.length : ''; });
      var turned = pages.filter(function (p) { return p.rot; }).length, order = pages.some(function (p, i) { return i && p.id < pages[i - 1].id; });
      status.innerHTML = '<b>' + pages.length + ' pages</b>' + (turned ? ' &middot; ' + turned + ' turned' : '') + (gone.length ? ' &middot; ' + gone.length + ' taken out' : '') + (order ? ' &middot; new order' : '') +
        ' &rarr; Save makes one new PDF.' + (gone.length ? ' <button type="button" class="dbtn" style="padding:2px 10px;margin-left:6px">Put back the last one</button>' : '');
      var b = status.querySelector('button'); if (b) b.addEventListener('click', function () { var p = gone.pop(); pages.push(p); snd('drop'); build(); });
    }
    function paint() {
      Array.prototype.forEach.call(grid.children, function (c) { c.querySelector('svg').style.transform = 'rotate(' + c.pg.rot + 'deg)'; c.querySelector('.wm').style.display = wm ? '' : 'none'; });
      numbers();
    }
    function build() { grid.innerHTML = ''; pages.forEach(function (p) { grid.appendChild(card(p)); }); paint(); }
    function reset() { start.forEach(function (p) { p.rot = 0; }); pages = start.slice(); gone = []; build(); }
    reset();
  };

  /* =====================================================================================================
     RODO PLAN -- drag works onto the days; late ones turn red
     ===================================================================================================== */
  demos.plan = function (root) {
    var F = frame(root, 'Drag a job onto a day', 'Anything left on a day that has gone turns red as late. Tick it when it is done.');
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var DAYS = []; for (var i = -3; i <= 3; i++) { var d = new Date(today); d.setDate(d.getDate() + i); DAYS.push(d); }
    var JOBS = [
      { t: 'Site visit \u2013 CC road, Ch 0/000\u20130/500', w: 'Village road', day: -2, done: false },
      { t: 'Check RA bill no. 3', w: 'Widening work', day: 0, done: false },
      { t: 'Level survey for the estimate', w: 'New link road', day: null, done: false },
      { t: 'Send the excess proposal to E.E.', w: 'Resurfacing work', day: null, done: false },
      { t: 'WMM sample to the lab', w: 'Widening work', day: -1, done: true },
      { t: 'Meeting with the agency', w: 'Bridge work', day: 2, done: false }
    ];
    var counts = H('div', '', F.body); counts.style.cssText = 'display:flex;gap:12px;flex-wrap:wrap;margin-bottom:12px';
    var cal = H('div', '', F.body); cal.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px';
    var trayH = H('div', '', F.body, '<div style="font-size:13px;color:var(--muted);margin:14px 0 6px">Not on a day yet</div>');
    var tray = H('div', '', F.body); tray.setAttribute('data-day', 'tray'); tray.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;min-height:54px;border:1px dashed var(--border);border-radius:12px;padding:8px';
    var note = H('div', 'hint', F.body);
    var DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    function state(j) { if (j.day === null) return 'none'; if (j.done) return 'done'; return j.day < 0 ? 'late' : j.day === 0 ? 'today' : 'soon'; }
    var COL = { late: ['#FBE6E4', '#B3261E', 'Late'], today: ['#FDF1DC', '#7A4B05', 'Today'], soon: ['#fff', '#535C6B', ''], done: ['#E3F3E8', '#1E7B45', 'Done'], none: ['#fff', '#535C6B', ''] };
    function jobCard(j) {
      var st = state(j), c = H('div', '');
      c.style.cssText = 'background:' + COL[st][0] + ';border:1px solid ' + (st === 'late' ? '#E9A39C' : 'var(--border)') + ';border-left:4px solid ' + (st === 'late' ? '#B3261E' : st === 'done' ? '#1E7B45' : 'var(--p)') +
        ';border-radius:9px;padding:6px 8px;font-size:12.5px;line-height:1.3;cursor:grab;touch-action:none;user-select:none;max-width:220px' + (calm ? '' : ';animation:fadeup .35s ease');
      c.innerHTML = '<label style="display:flex;gap:6px;align-items:flex-start;cursor:pointer"><input type="checkbox"' + (j.done ? ' checked' : '') + ' aria-label="Done" style="margin-top:2px"><span style="' + (j.done ? 'text-decoration:line-through;color:var(--faint)' : '') + '">' + esc(j.t) + '</span></label>' +
        '<div style="color:var(--faint);font-size:12px;margin-top:2px">' + esc(j.w) + (COL[st][2] ? ' &middot; <b style="color:' + COL[st][1] + '">' + COL[st][2] + '</b>' : '') + '</div>';
      var cb = c.querySelector('input');
      cb.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
      cb.addEventListener('change', function () { j.done = cb.checked; snd(j.done ? 'ok' : 'tick'); render(); });
      dragSource(c, {
        ghost: function () { return '<div style="background:#fff;border:1px solid var(--border);border-left:4px solid var(--p);border-radius:9px;padding:6px 8px;font-size:12.5px;width:200px;font-family:Segoe UI,system-ui,sans-serif">' + esc(j.t) + '</div>'; },
        drop: function (cx, cy) {
          var e = document.elementFromPoint(cx, cy); while (e && e !== document.body && !(e.getAttribute && e.getAttribute('data-day'))) e = e.parentNode;
          if (!e || e === document.body) return;
          var v = e.getAttribute('data-day'); j.day = v === 'tray' ? null : +v;
          var st2 = state(j); snd(st2 === 'late' ? 'bad' : 'drop');
          hint(note, st2 === 'late' ? '<b>' + esc(j.t) + '</b> is on a day that has gone, so it shows as <b style="color:#B3261E">late</b> until you tick it.' : st2 === 'today' ? 'Due <b>today</b> \u2013 it shows on Home first thing.' : st2 === 'none' ? 'Back in the list.' : 'Planned.');
          render();
        },
        click: function () { }
      });
      return c;
    }
    function render() {
      cal.innerHTML = '';
      DAYS.forEach(function (d, k) {
        var off = k - 3, col = H('div', '', cal); col.setAttribute('data-day', off);
        col.style.cssText = 'min-width:0;min-height:' + (window.innerWidth < 640 ? 84 : 170) + 'px;border:1px solid ' + (off === 0 ? 'var(--p)' : 'var(--border)') + ';border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:6px;background:' + (off < 0 ? '#FAFBFC' : off === 0 ? 'color-mix(in srgb, var(--p) 7%, #fff)' : '#fff');
        H('div', '', col, '<b>' + DN[d.getDay()] + '</b> <span style="color:var(--faint)">' + d.getDate() + ' ' + MN[d.getMonth()] + '</span>' + (off === 0 ? ' <span class="badge2 wait" style="padding:0 6px;font-size:12px">today</span>' : '')).style.fontSize = '13px';
        JOBS.forEach(function (j) { if (j.day === off) col.appendChild(jobCard(j)); });
      });
      tray.innerHTML = '';
      JOBS.forEach(function (j) { if (j.day === null) tray.appendChild(jobCard(j)); });
      if (!tray.children.length) H('div', '', tray, '<span style="color:var(--faint);font-size:13px">Everything is on a day.</span>');
      var late = JOBS.filter(function (j) { return state(j) === 'late'; }).length, tod = JOBS.filter(function (j) { return state(j) === 'today'; }).length, wk = JOBS.filter(function (j) { return j.day !== null && j.day > 0 && !j.done; }).length;
      counts.innerHTML = [[late, 'late', late ? '#B3261E' : 'var(--faint)'], [tod, 'due today', tod ? '#B07A0C' : 'var(--faint)'], [wk, 'in the next days', 'var(--text)']].map(function (x) {
        return '<div style="border:1px solid var(--border);border-radius:12px;padding:8px 16px;min-width:110px;background:#fff"><div style="font-size:26px;font-weight:700;line-height:1.1;color:' + x[2] + '">' + x[0] + '</div><div style="font-size:12px;color:var(--muted)">' + x[1] + '</div></div>';
      }).join('');
    }
    note.innerHTML = 'Drag the cards between the days, or back to the list.';
    render();
  };

  /* =====================================================================================================
     RODO EXCESS -- one Schedule B item: tender % and the quantity the site needs
     ===================================================================================================== */
  demos.excess = function (root) {
    var F = frame(root, 'Move the tender % and the quantity', 'Excess up to 30 % of the tender quantity is paid at the Schedule B rate with the tender %, the rest at the SOR rate; less quantity is a saving.');
    var Q = 1000, RATE = 1850, SOR = 2050;
    var row = H('div', 'row', F.body), left = H('div', 'grow', row), side = H('div', 'side', row);
    side.style.flexBasis = '330px';
    H('div', '', left, '<div style="font-size:14px;margin-bottom:10px"><b>Item 4: Wet mix macadam (WMM)</b> &middot; tender quantity <b>' + inr(Q, 2) + ' cum</b> &middot; Schedule B rate <b>\u20b9 ' + inr(RATE) + '</b> &middot; SOR rate (today) <b>\u20b9 ' + inr(SOR) + '</b></div>');
    var sP = slider(left, 'Tender percentage (above + / below \u2212)', -25, 25, 0.5, 5, function (v) { return (v > 0 ? '+' : v < 0 ? '\u2212' : '') + fx(Math.abs(v), 2) + ' %' + (v > 0 ? ' above' : v < 0 ? ' below' : ' at par'); }, calc);
    var sQ = slider(left, 'Quantity the site needs (cum)', 500, 1700, 10, 1420, function (v) { return inr(v, 2); }, calc);
    var bar = H('div', '', left); bar.style.cssText = 'position:relative;height:54px;margin:28px 0 8px;border-radius:10px;background:var(--surface-alt);overflow:visible';
    var segs = ['#2B3A55', '#E8A33D', '#B3261E', 'repeating-linear-gradient(45deg,#9DC7AA 0 6px,#E3F3E8 6px 12px)'].map(function (c) { var s = H('div', '', bar); s.style.cssText = 'position:absolute;top:0;bottom:0;background:' + c + ';transition:left .35s,width .35s'; return s; });
    var mk = H('div', '', bar); mk.style.cssText = 'position:absolute;top:-20px;bottom:-6px;border-left:2px dashed #1B2330;font-size:11px;padding-left:4px;white-space:nowrap;color:#1B2330';
    var mk0 = H('div', '', bar); mk0.style.cssText = 'position:absolute;top:-20px;bottom:-6px;border-left:2px solid #1B2330;font-size:11px;padding-left:4px;white-space:nowrap;color:#1B2330';
    var leg = H('div', '', left); leg.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px 14px;font-size:12px;color:var(--muted)';
    [['#2B3A55', 'Tender quantity'], ['#E8A33D', 'Excess up to 30 %'], ['#B3261E', 'Excess above 30 %'], ['#9DC7AA', 'Saving']].forEach(function (x) { H('span', '', leg, '<i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + x[0] + ';margin-right:5px"></i>' + x[1]); });
    var work = H('div', 'hint', left); work.style.fontFamily = 'Consolas, monospace'; work.style.fontSize = '12.5px'; work.style.lineHeight = '1.7';
    var tbl = H('table', 'mini', side);
    function calc() {
      var p = +sP.input.value, need = +sQ.input.value, f = 1 + p / 100;
      var ex = Math.max(0, need - Q), up = Math.min(ex, 0.30 * Q), above = ex - up, sav = Math.max(0, Q - need);
      var aUp = up * RATE * f, aAb = above * SOR, aSav = sav * RATE * f, tender = Q * RATE * f;
      var full = 1700, W = function (q) { return q / full * 100 + '%'; };
      var base = Math.min(need, Q);
      segs[0].style.left = '0'; segs[0].style.width = W(base);
      segs[1].style.left = W(Q); segs[1].style.width = W(up);
      segs[2].style.left = W(Q + up); segs[2].style.width = W(above);
      segs[3].style.left = W(need); segs[3].style.width = W(sav);
      mk.style.left = W(1.3 * Q); mk.textContent = '30 % limit (' + inr(1.3 * Q, 0) + ')';
      mk0.style.left = W(Q); mk0.textContent = 'tender ' + inr(Q, 0);
      var pct = (p >= 0 ? '+ ' : '\u2212 ') + fx(Math.abs(p), 2) + ' %';
      work.innerHTML =
        (up ? 'Up to 30 %:  ' + inr(up) + ' \u00d7 ' + inr(RATE) + ' \u00d7 (1 ' + pct + ') = \u20b9 ' + inr(aUp) + '<br>' : '') +
        (above ? 'Above 30 %:  ' + inr(above) + ' \u00d7 ' + inr(SOR) + ' (SOR, no tender %) = \u20b9 ' + inr(aAb) + '<br>' : '') +
        (sav ? 'Saving:      ' + inr(sav) + ' \u00d7 ' + inr(RATE) + ' \u00d7 (1 ' + pct + ') = \u20b9 ' + inr(aSav) + '<br>' : '') +
        (!ex && !sav ? 'Quantity as tendered: no excess, no saving.' : '');
      var net = aUp + aAb - aSav;
      tbl.innerHTML = '<tr><th>Item 4</th><th>\u20b9</th></tr>' +
        '<tr><td>Tender amount</td><td class="num">' + inr(tender) + '</td></tr>' +
        '<tr><td>Excess up to 30 %</td><td class="num">' + inr(aUp) + '</td></tr>' +
        '<tr><td>Excess above 30 %</td><td class="num">' + inr(aAb) + '</td></tr>' +
        '<tr><td>Saving</td><td class="num">' + (aSav ? '\u2212 ' + inr(aSav) : inr(0)) + '</td></tr>' +
        '<tr class="tot"><td>Net ' + (net >= 0 ? 'excess' : 'saving') + '</td><td class="num" style="color:' + (net > 0 ? 'var(--bad)' : 'var(--good)') + '">' + inr(Math.abs(net)) + '</td></tr>' +
        '<tr><td>Work as executed</td><td class="num">' + inr(tender + net) + '</td></tr>';
    }
    calc();
  };

  /* =====================================================================================================
     RODO PLOTTER -- survey points -> triangles -> centre line and sections; drag a point
     ===================================================================================================== */
  demos.plotter = function (root) {
    var F = frame(root, 'Drag a survey point', 'The ground model (triangles) is made again at once and the cross-section under it changes. Click a section line to see that one.');
    function clY(x) { return 175 + 42 * Math.sin(x / 150); }
    function zAt(x, y) { var o = y - clY(x); return 100 + 0.004 * x + 0.65 * Math.sin(x / 95) - 0.010 * o + 0.0001 * o * o * Math.sin(x / 60 + 1); }
    var pts = [];
    function make(seed) {
      var r = rng(seed); pts = [];
      for (var x = 20; x <= 620; x += 60) {
        pts.push({ x: x, y: clY(x), cl: true });
        [-130, -85, -40, 40, 85, 130].forEach(function (o) { var xx = x + (r() - .5) * 34, yy = clY(xx) + o + (r() - .5) * 18; if (yy > 8 && yy < 342) pts.push({ x: xx, y: yy }); });
      }
      pts.forEach(function (p) { p.z = zAt(p.x, p.y); });
    }
    function delaunay(P) {   // Bowyer-Watson
      var big = [{ x: -2000, y: -2000 }, { x: 3000, y: -2000 }, { x: 320, y: 3000 }], all = P.concat(big), n = P.length;
      function circ(a, b, c) {
        var A = all[a], B = all[b], C = all[c], d = 2 * (A.x * (B.y - C.y) + B.x * (C.y - A.y) + C.x * (A.y - B.y));
        if (Math.abs(d) < 1e-12) return { x: 0, y: 0, r: Infinity };
        var ux = ((A.x * A.x + A.y * A.y) * (B.y - C.y) + (B.x * B.x + B.y * B.y) * (C.y - A.y) + (C.x * C.x + C.y * C.y) * (A.y - B.y)) / d;
        var uy = ((A.x * A.x + A.y * A.y) * (C.x - B.x) + (B.x * B.x + B.y * B.y) * (A.x - C.x) + (C.x * C.x + C.y * C.y) * (B.x - A.x)) / d;
        return { x: ux, y: uy, r: (A.x - ux) * (A.x - ux) + (A.y - uy) * (A.y - uy) };
      }
      var tris = [[n, n + 1, n + 2]]; tris[0].c = circ(n, n + 1, n + 2);
      for (var i = 0; i < n; i++) {
        var p = all[i], bad = [], keep = [];
        tris.forEach(function (t) { var dx = p.x - t.c.x, dy = p.y - t.c.y; (dx * dx + dy * dy < t.c.r ? bad : keep).push(t); });
        var edges = {};
        bad.forEach(function (t) { [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]].forEach(function (e) { var k = Math.min(e[0], e[1]) + '_' + Math.max(e[0], e[1]); edges[k] = edges[k] ? null : e; }); });
        tris = keep;
        for (var k in edges) if (edges[k]) { var t = [edges[k][0], edges[k][1], i]; t.c = circ(t[0], t[1], t[2]); tris.push(t); }
      }
      return tris.filter(function (t) { return t[0] < n && t[1] < n && t[2] < n; });
    }
    var tris = [], selSt = 4;
    var stations = []; for (var sx = 80; sx <= 560; sx += 80) stations.push(sx);
    var svg = S('svg', { viewBox: '0 0 640 350', role: 'img', 'aria-label': 'Survey points joined into triangles with the centre line and section lines' }, F.body);
    S('rect', { width: 640, height: 350, fill: '#FBFAFC', rx: 10 }, svg);
    var gT = S('g', null, svg), gC = S('g', null, svg), gS = S('g', null, svg), gP = S('g', null, svg);
    var QW = T(640, 420), QT = T(20, 54), QB = T(150, 184), QF = T(10.5, 16);
    var sec = S('svg', { viewBox: '0 0 ' + QW + ' ' + T(190, 232), role: 'img', 'aria-label': 'The cross-section from the ground model' }, F.body);
    var note = H('div', 'hint', F.body);
    function zTin(x, y) {
      for (var i = 0; i < tris.length; i++) {
        var a = pts[tris[i][0]], b = pts[tris[i][1]], c = pts[tris[i][2]];
        var d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y); if (Math.abs(d) < 1e-9) continue;
        var l1 = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / d, l2 = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / d, l3 = 1 - l1 - l2;
        if (l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9) return l1 * a.z + l2 * b.z + l3 * c.z;
      }
      return null;
    }
    function secLine(x) { var dydx = 42 / 150 * Math.cos(x / 150), n = Math.hypot(1, dydx); return { x: x, y: clY(x), nx: -dydx / n, ny: 1 / n }; }   // square to the centre line
    function drawTin(anim) {
      tris = delaunay(pts);
      gT.innerHTML = '';
      tris.forEach(function (t, i) {
        var a = pts[t[0]], b = pts[t[1]], c = pts[t[2]], zm = (a.z + b.z + c.z) / 3, h = clamp((zm - 99.2) / 2.2, 0, 1);
        var col = 'hsl(' + (130 - h * 100) + ',45%,' + (86 - h * 10) + '%)';
        var pg = S('polygon', { points: a.x + ',' + a.y + ' ' + b.x + ',' + b.y + ' ' + c.x + ',' + c.y, fill: col, stroke: '#7A3E6E', 'stroke-width': .6, 'stroke-opacity': .55 }, gT);
        if (anim && !calm) { pg.style.opacity = 0; pg.style.transition = 'opacity .5s'; setTimeout(function () { pg.style.opacity = 1; }, 600 + i * 6); }
      });
      drawSec();
    }
    function drawLines(anim) {
      gC.innerHTML = ''; gS.innerHTML = '';
      var d = ''; for (var x = 0; x <= 640; x += 4) d += (d ? 'L' : 'M') + x + ' ' + fx(clY(x), 1);
      var cl = S('path', { d: d, fill: 'none', stroke: '#7A3E6E', 'stroke-width': 2.2, 'stroke-dasharray': '10 4 2 4' }, gC);
      S('text', { x: 6, y: clY(0) - 8, 'font-size': T(11.5, 24), fill: '#7A3E6E', 'font-weight': 700 }, gC, 'C/L');
      stations.forEach(function (x, k) {
        var s = secLine(x), g = S('g', { style: 'cursor:pointer' }, gS);
        S('line', { x1: s.x - s.nx * 150, y1: s.y - s.ny * 150, x2: s.x + s.nx * 150, y2: s.y + s.ny * 150, stroke: 'transparent', 'stroke-width': 14 }, g);
        S('line', { x1: s.x - s.nx * 140, y1: s.y - s.ny * 140, x2: s.x + s.nx * 140, y2: s.y + s.ny * 140, stroke: k === selSt ? '#E8A33D' : '#5A6372', 'stroke-width': k === selSt ? 3 : 1.2, 'stroke-dasharray': k === selSt ? '' : '5 4' }, g);
        if (!phone || k === selSt) S('text', { x: s.x + s.nx * 146 + 3, y: Math.min(346, s.y + s.ny * 146 + 4), 'font-size': T(11.5, 24), fill: k === selSt ? '#7A4B05' : '#5A6372', 'font-weight': k === selSt ? 700 : 400 }, g, chText(x / 2));
        g.addEventListener('click', function () { selSt = k; snd('tick'); drawLines(false); drawSec(); });
        if (anim && !calm) { g.style.opacity = 0; g.style.transition = 'opacity .4s'; setTimeout(function () { g.style.opacity = 1; }, 1500 + k * 90); }
      });
      if (anim && !calm) { var L = cl.getTotalLength ? cl.getTotalLength() : 700; cl.style.strokeDasharray = L; cl.style.strokeDashoffset = L; cl.style.transition = 'stroke-dashoffset 1s ease'; setTimeout(function () { cl.style.strokeDashoffset = 0; setTimeout(function () { cl.style.strokeDasharray = '10 4 2 4'; cl.style.transition = ''; }, 1100); }, 1100); }
    }
    function drawPts(anim) {
      gP.innerHTML = '';
      pts.forEach(function (p, i) {
        var g = S('g', { transform: 'translate(' + fx(p.x, 1) + ' ' + fx(p.y, 1) + ')' }, gP);
        S('circle', { r: T(11, 22), fill: 'transparent' }, g);
        S('circle', { r: (p.cl ? 4.2 : 3.4) * T(1, 1.5), fill: p.cl ? '#7A3E6E' : '#1B2330', stroke: '#fff', 'stroke-width': 1.4 }, g);
        S('title', null, g, (p.cl ? 'CL point' : 'Ground point') + ', level ' + fx(p.z, 3) + ' \u2013 drag me');
        if (anim && !calm) { g.style.opacity = 0; g.style.transition = 'opacity .3s'; setTimeout(function () { g.style.opacity = 1; if (i % 6 === 0) snd('tick'); }, i * 8); }
        dragSvg(svg, g, function (q) {
          p.x = clamp(q.x, 4, 636); p.y = clamp(q.y, 4, 346);
          g.setAttribute('transform', 'translate(' + fx(p.x, 1) + ' ' + fx(p.y, 1) + ')');
          drawTin(false);
          note.innerHTML = 'Point moved; it keeps its level <b>' + fx(p.z, 3) + '</b>. Triangles: <b>' + tris.length + '</b>.';
        });
      });
    }
    function drawSec() {
      sec.innerHTML = '';
      S('rect', { width: QW, height: T(190, 232), fill: '#fff' }, sec);
      var s = secLine(stations[selSt]), prof = [];
      for (var o = -140; o <= 140; o += 2) { var z = zTin(s.x + s.nx * o, s.y + s.ny * o); prof.push([o, z]); }
      var zs = prof.filter(function (p) { return p[1] !== null; }).map(function (p) { return p[1]; });
      if (!zs.length) return;
      var lo = Math.min.apply(null, zs) - 0.2, hi = Math.max.apply(null, zs) + 0.3;
      var PX = function (o) { return T(50, 60) + (o + 140) / 280 * T(570, 348); }, PY = function (z) { return QT + 130 * (hi - z) / (hi - lo); };
      for (var k = 0; k <= 4; k++) { var zz = lo + (hi - lo) * k / 4; S('line', { x1: PX(-140), x2: PX(140), y1: PY(zz), y2: PY(zz), stroke: '#EEF0F3' }, sec); S('text', { x: PX(-140) - 6, y: PY(zz) + 4, 'font-size': QF, 'text-anchor': 'end', fill: '#626B79' }, sec, fx(zz, 2)); }
      var d = '', area = 'M' + PX(-140) + ' ' + QB;
      prof.forEach(function (p) { if (p[1] === null) return; d += (d ? 'L' : 'M') + fx(PX(p[0]), 1) + ' ' + fx(PY(p[1]), 1); area += 'L' + fx(PX(p[0]), 1) + ' ' + fx(PY(p[1]), 1); });
      area += 'L' + PX(140) + ' ' + QB + 'Z';
      S('path', { d: area, fill: 'rgba(122,62,110,.10)' }, sec);
      S('path', { d: d, fill: 'none', stroke: '#1B2330', 'stroke-width': 1.8 }, sec);
      S('line', { x1: PX(0), x2: PX(0), y1: QT - 6, y2: QB + 6, stroke: '#7A3E6E', 'stroke-dasharray': '4 4' }, sec);
      T([-120, -80, -40, 0, 40, 80, 120], [-120, -60, 0, 60, 120]).forEach(function (o) { S('text', { x: PX(o), y: QB + 22, 'font-size': QF, 'text-anchor': 'middle', fill: '#5A6372' }, sec, (o > 0 ? '+' : '') + (o / 2)); });
      S('text', { x: T(50, 6), y: T(12, 18), 'font-size': T(11.5, 16), 'font-weight': 700, fill: '#1B2330' }, sec, 'CH ' + chText(stations[selSt] / 2) + '  \u2013 ground from the triangles');
      S('text', { x: PX(140), y: QB + T(36, 42), 'font-size': QF, 'text-anchor': 'end', fill: '#626B79' }, sec, 'offset (m)');
      var cz = zTin(s.x, s.y); if (cz !== null) S('text', { x: PX(0) + 5, y: T(26, 44), 'font-size': T(11.5, 16), fill: '#7A3E6E' }, sec, 'C/L ' + fx(cz, 3));
    }
    function all(anim) { drawTin(anim); drawLines(anim); drawPts(anim); }
    button(F.tools, 'New survey', 'main', function () { make(Math.floor(Math.random() * 1e6)); all(true); snd('whoosh'); note.innerHTML = 'A new set of points: ' + pts.length + ' points, ' + tris.length + ' triangles.'; });
    button(F.tools, 'Reset', '', function () { make(7); all(false); snd('remove'); });
    make(7);
    var shown = false;
    whenVisible(root, function (v) { if (v && !shown) { shown = true; all(true); note.innerHTML = pts.length + ' survey points, ' + tris.length + ' triangles, a section every 40 m square to the centre line.'; } });
    setTimeout(function () { if (!shown) { shown = true; all(false); note.innerHTML = pts.length + ' survey points, ' + tris.length + ' triangles, a section every 40 m square to the centre line.'; } }, 2500);
  };

  /* =====================================================================================================
     RODO PAVE -- drag the layer thicknesses; an INDICATIVE fatigue / rutting check
     ===================================================================================================== */
  demos.pave = function (root) {
    var F = frame(root, 'Drag a layer to make it thicker or thinner', 'An indicative IRC:37 check of the two strains. Rodo Pave itself works them out by full layered elastic analysis.');
    var L = [{ n: 'BC', h: 40, min: 25, max: 50, col: '#2A2A2A' }, { n: 'DBM', h: 110, min: 50, max: 200, col: '#4A3B33' }, { n: 'WMM', h: 250, min: 150, max: 300, col: '#9A8F83' }, { n: 'GSB', h: 200, min: 150, max: 300, col: '#CDB58A' }];
    var st = { msa: 43.42, cbr: 8, E: 3000 };
    var P = 20000, PR = 0.56, A = Math.sqrt(P / (Math.PI * PR)), SP = 310;
    // vertical / horizontal strain in a half-space (E, nu) at depth z under the IRC dual wheel, by adding up point loads (Boussinesq)
    var GRID = (function () { var g = [], nr = 10, nt = 24; for (var i = 0; i < nr; i++) for (var j = 0; j < nt; j++) { var r0 = A * i / nr, r1 = A * (i + 1) / nr, rm = (r0 + r1) / 2, th = 2 * Math.PI * (j + .5) / nt; g.push([rm * Math.cos(th), rm * Math.sin(th), PR * Math.PI * (r1 * r1 - r0 * r0) / nt]); } return g; })();
    function strains(E, nu, z, px) {
      var sx = 0, sy = 0, sz = 0;
      [-SP / 2, SP / 2].forEach(function (wx) {
        GRID.forEach(function (c) {
          var x = px - (wx + c[0]), y = -c[1], Q = c[2], r2 = x * x + y * y, R2 = r2 + z * z, R = Math.sqrt(R2), R5 = R2 * R2 * R;
          sz += 3 * Q * z * z * z / (2 * Math.PI * R5);
          // Boussinesq point load, cartesian: sx = Q/2pi [3x2z/R5 + (1-2nu)(1/(R(R+z)) - (2R+z)x2/(R3(R+z)2) - z/R3)]
          var t1 = 3 * z / R5, a1 = 1 / (R * (R + z)) - z / (R2 * R), a2 = (2 * R + z) / (R2 * R * (R + z) * (R + z)), k = 1 - 2 * nu;
          sx += Q / (2 * Math.PI) * (t1 * x * x + k * (a1 - a2 * x * x));
          sy += Q / (2 * Math.PI) * (t1 * y * y + k * (a1 - a2 * y * y));
        });
      });
      return { ez: (sz - nu * (sx + sy)) / E, ex: (sx - nu * (sy + sz)) / E, ey: (sy - nu * (sx + sz)) / E };
    }
    var KV = 1, KT = 1;
    function analyse(Lh, cbr, E) {
      var Ms = cbr <= 5 ? 10 * cbr : 17.6 * Math.pow(cbr, 0.64), hg = Lh[2] + Lh[3], Mg = 0.2 * Math.pow(hg, 0.45) * Ms, hb = Lh[0] + Lh[1];
      var he = 0.9 * (hb * Math.cbrt(E / Ms) + hg * Math.cbrt(Mg / Ms)), heb = 0.9 * hb * Math.cbrt(E / Mg);
      var ev = 0, et = 0;
      [0, SP / 2].forEach(function (x) {
        ev = Math.max(ev, strains(Ms, 0.35, he, x).ez);
        var s = strains(Mg, 0.35, heb, x); et = Math.max(et, -Math.min(s.ex, s.ey));
      });
      return { ev: ev * KV, et: et * KT, Ms: Ms, Mg: Mg };
    }
    // tuned once so that the standard case (BC 40, DBM 110, WMM 250, GSB 200, CBR 8, VG40) gives Rodo Pave's layered answer (182.6 / 303.9 microstrain)
    (function () { var r = analyse([40, 110, 250, 200], 8, 3000); KV = 303.9e-6 / r.ev; KT = 182.6e-6 / r.et; })();
    var row = H('div', 'row', F.body), left = H('div', 'grow', row), side = H('div', 'side', row);
    left.style.flex = '0 1 330px'; side.style.flex = '1 1 320px';
    var svg = S('svg', { viewBox: '0 0 330 430', role: 'img', 'aria-label': 'The pavement layers; drag a layer edge' }, left);
    var sMsa = slider(side, 'Design traffic (msa)', 1, 150, 0.01, st.msa, function (v) { return fx(v, 2) + ' msa'; }, function (v) { st.msa = v; calc(); });
    var sCbr = slider(side, 'Subgrade CBR', 2, 15, 0.5, st.cbr, function (v) { return fx(v, 1) + ' %'; }, function (v) { st.cbr = v; calc(); });
    var bin = H('div', '', side); bin.style.margin = '0 0 12px';
    H('span', '', bin, 'Binder &nbsp;').style.cssText = 'font-size:14px;color:var(--muted)';
    var seg = H('div', 'seg', bin);
    [['VG40', 3000], ['VG30', 2000]].forEach(function (b) { var x = H('button', b[1] === st.E ? 'on' : '', seg, b[0]); x.type = 'button'; x.addEventListener('click', function () { st.E = b[1]; Array.prototype.forEach.call(seg.children, function (y) { y.className = y === x ? 'on' : ''; }); snd('tick'); calc(); }); });
    var verdict = H('div', '', side); verdict.style.margin = '6px 0 10px';
    var tbl = H('table', 'mini', side);
    var noteP = H('div', 'hint', side);
    button(F.tools, 'Find DBM thickness', 'main', function () {
      for (var h = 50; h <= 200; h += 5) { L[1].h = h; if (calc(true)) break; }
      calc(); snd('ok');
    });
    button(F.tools, 'Reset', '', function () { L[0].h = 40; L[1].h = 110; L[2].h = 250; L[3].h = 200; st.msa = 43.42; st.cbr = 8; sMsa.set(43.42); sCbr.set(8); calc(); snd('remove'); });
    var SC = 0.55, X0 = 70, W = 170, Y0 = 30;
    // built once; drawStack() only moves things, so a layer being dragged keeps the pointer
    S('rect', { width: 330, height: 430, fill: '#fff' }, svg);
    [X0 + W / 2 - 40, X0 + W / 2 + 40].forEach(function (x) { S('rect', { x: x - 18, y: 2, width: 36, height: 22, rx: 6, fill: '#1B2330' }, svg); S('path', { d: 'M' + (x - 12) + ' 27l12 -4 12 4', stroke: '#E8A33D', fill: 'none', 'stroke-width': 2 }, svg); });
    var subR = S('rect', { x: X0, width: W, fill: '#D8C3A5' }, svg), subT = S('text', { x: X0 + W + 10, 'font-size': 12.5, 'font-weight': 700, fill: '#1B2330' }, svg, 'Subgrade');
    var subC = S('text', { x: X0 + W + 10, 'font-size': 12.5, fill: '#5A6372' }, svg), totT = S('text', { x: X0 + W + 10, y: 424, 'font-size': 12.5, fill: '#626B79' }, svg);
    var parts = L.map(function (l, i) {
      var o = { r: S('rect', { x: X0, width: W, fill: l.col }, svg), dots: S('g', null, svg), t: S('text', { x: X0 + W + 10, 'font-size': 12.5, 'font-weight': 700, fill: '#1B2330' }, svg), mm: S('text', { x: X0 - 8, 'font-size': 12.5, 'text-anchor': 'end', fill: '#626B79' }, svg, 'mm') };
      var hd = S('g', { tabindex: 0, role: 'slider', 'aria-label': l.n + ' thickness in mm' }, svg);
      o.hit = S('rect', { x: X0 - 4, width: W + 8, height: 16, fill: 'transparent' }, hd);
      o.ln = S('line', { x1: X0, x2: X0 + W, stroke: '#E8A33D', 'stroke-width': 2.4, 'stroke-dasharray': '6 4' }, hd);
      o.dot = S('circle', { cx: X0 + W, r: 6.5, fill: '#fff', stroke: '#E8A33D', 'stroke-width': 2.6 }, hd);
      o.hd = hd;
      dragSvg(svg, hd, function (p) {
        var top0 = Y0; for (var k = 0; k < i; k++) top0 += L[k].h * SC;
        var v = Math.round(clamp((p.y - top0) / SC, l.min, l.max) / 5) * 5;
        if (v !== l.h) { l.h = v; snd('tick'); calc(); }
      });
      hd.addEventListener('keydown', function (e) { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); l.h = clamp(l.h + (e.key === 'ArrowDown' ? 5 : -5), l.min, l.max); calc(); } });
      return o;
    });
    function drawStack() {
      var y = Y0;
      L.forEach(function (l, i) {
        var o = parts[i], h = l.h * SC;
        o.r.setAttribute('y', y); o.r.setAttribute('height', h);
        o.dots.innerHTML = '';
        if (l.n === 'GSB' || l.n === 'WMM') for (var k = 0; k < 18; k++) S('circle', { cx: X0 + 8 + (k * 37) % (W - 12), cy: y + 6 + (k * 23) % Math.max(4, h - 10), r: l.n === 'WMM' ? 2.2 : 1.6, fill: 'rgba(255,255,255,.35)' }, o.dots);
        o.t.setAttribute('y', y + h / 2 + 4); o.t.textContent = l.n + ' ' + l.h;
        o.mm.setAttribute('y', y + h / 2 + 4);
        y += h;
        o.hit.setAttribute('y', y - 8); o.ln.setAttribute('y1', y); o.ln.setAttribute('y2', y); o.dot.setAttribute('cy', y);
        o.hd.setAttribute('aria-valuenow', l.h);
      });
      subR.setAttribute('y', y); subR.setAttribute('height', Math.max(0, 430 - y - 6));
      subT.setAttribute('y', y + 22); subC.setAttribute('y', y + 38); subC.textContent = 'CBR ' + fx(st.cbr, 1) + ' %';
      totT.textContent = 'crust ' + (L[0].h + L[1].h + L[2].h + L[3].h) + ' mm';
    }    function calc(quiet) {
      var r = analyse(L.map(function (l) { return l.h; }), st.cbr, st.E);
      var rel90 = st.msa >= 20, C = 2.35;
      var Nf = (rel90 ? 0.5161 : 1.6064) * C * 1e-4 * Math.pow(1 / r.et, 3.89) * Math.pow(1 / st.E, 0.854) / 1e6;
      var Nr = (rel90 ? 1.41e-8 : 4.1656e-8) * Math.pow(1 / r.ev, 4.5337) / 1e6;
      var aT = Math.pow((rel90 ? 0.5161 : 1.6064) * C * 1e-4 * Math.pow(1 / st.E, 0.854) / (st.msa * 1e6), 1 / 3.89);
      var aV = Math.pow((rel90 ? 1.41e-8 : 4.1656e-8) / (st.msa * 1e6), 1 / 4.5337);
      var ok = Nf >= st.msa && Nr >= st.msa;
      if (quiet === true) return ok;
      drawStack();
      verdict.innerHTML = '<span class="badge2 ' + (ok ? 'ok' : 'no') + '" style="font-size:16px">' + (ok ? 'PASS' : 'FAIL') + '</span> <span style="font-size:13px;color:var(--muted)">indicative &middot; ' + (rel90 ? '90' : '80') + ' % reliability</span>';
      tbl.innerHTML = '<tr><th>Check</th><th>Strain</th><th>Allowed</th><th>Life msa</th></tr>' +
        '<tr><td>Fatigue (bottom of DBM)</td><td class="num">' + fx(r.et * 1e6, 1) + '</td><td class="num">' + fx(aT * 1e6, 1) + '</td><td class="num" style="color:' + (Nf >= st.msa ? 'var(--good)' : 'var(--bad)') + '">' + (Nf > 9999 ? '> 9999' : fx(Nf, 1)) + '</td></tr>' +
        '<tr><td>Rutting (top of subgrade)</td><td class="num">' + fx(r.ev * 1e6, 1) + '</td><td class="num">' + fx(aV * 1e6, 1) + '</td><td class="num" style="color:' + (Nr >= st.msa ? 'var(--good)' : 'var(--bad)') + '">' + (Nr > 9999 ? '> 9999' : fx(Nr, 1)) + '</td></tr>';
      noteP.innerHTML = 'Strains in microstrain. Subgrade M<sub>R</sub> ' + fx(r.Ms, 1) + ' MPa &middot; granular ' + fx(r.Mg, 1) + ' MPa &middot; bituminous ' + st.E + ' MPa. Dual wheel 2 \u00d7 20 kN at 0.56 MPa. ' +
        'This page uses a simple equivalent-thickness method set to agree with Rodo Pave on the standard case; for a design use the program.';
      if (!quiet) { if (ok !== calc.last && calc.last !== undefined) snd(ok ? 'ok' : 'bad'); calc.last = ok; }
      return ok;
    }
    calc();
  };

  /* =====================================================================================================
     RODO TEST -- sieve analysis of sand (IS 383 grading zones)
     ===================================================================================================== */
  demos.test = function (root) {
    var F = frame(root, 'Drag the mass on each sieve', 'Sieve analysis of sand: the grading curve is drawn against the IS 383 zone limits, with the fineness modulus and PASS / FAIL.');
    var SV = [10, 4.75, 2.36, 1.18, 0.6, 0.3, 0.15], LBL = ['10 mm', '4.75 mm', '2.36 mm', '1.18 mm', '600 \u00b5m', '300 \u00b5m', '150 \u00b5m', 'Pan'];
    var Z = [
      [[100, 100], [90, 100], [60, 95], [30, 70], [15, 34], [5, 20], [0, 10]],
      [[100, 100], [90, 100], [75, 100], [55, 90], [35, 59], [8, 30], [0, 10]],
      [[100, 100], [90, 100], [85, 100], [75, 100], [60, 79], [12, 40], [0, 10]],
      [[100, 100], [95, 100], [95, 100], [90, 100], [80, 100], [15, 50], [0, 15]]];
    var ZN = ['Zone I', 'Zone II', 'Zone III', 'Zone IV'];
    var start = [0, 20, 55, 95, 105, 130, 70, 25], m = start.slice(), want = -1;
    var tools = F.tools, seg = H('div', 'seg', tools);
    [['Any zone', -1], ['Zone I', 0], ['Zone II', 1], ['Zone III', 2], ['Zone IV', 3]].forEach(function (z) { var b = H('button', z[1] === want ? 'on' : '', seg, z[0]); b.type = 'button'; b.addEventListener('click', function () { want = z[1]; Array.prototype.forEach.call(seg.children, function (x) { x.className = x === b ? 'on' : ''; }); snd('tick'); calc(); }); });
    button(tools, 'Reset', '', function () { m = start.slice(); snd('remove'); calc(); });
    var row = H('div', 'row', F.body), left = H('div', 'grow', row), side = H('div', 'side', row);
    side.style.flexBasis = '330px';
    var bars = S('svg', { viewBox: '0 0 520 170', role: 'img', 'aria-label': 'Mass retained on each sieve; drag the bars' }, left);
    var curve = S('svg', { viewBox: '0 0 520 ' + T(260, 284), role: 'img', 'aria-label': 'Grading curve against the zone limits' }, left);
    var verdict = H('div', '', side); verdict.style.marginBottom = '10px';
    var tbl = H('table', 'mini', side);
    var BX = function (i) { return 52 + i * 58; }, BY = function (g) { return 140 - g / 250 * 116; };
    S('rect', { width: 520, height: 170, fill: '#fff' }, bars);
    T([0, 50, 100, 150, 200, 250], [0, 100, 200]).forEach(function (g) { S('line', { x1: 40, x2: 516, y1: BY(g), y2: BY(g), stroke: '#EEF0F3' }, bars); S('text', { x: 36, y: BY(g) + T(4, 6), 'font-size': T(11, 20), 'text-anchor': 'end', fill: '#626B79' }, bars, g); });
    S('text', { x: 4, y: T(12, 17), 'font-size': T(11.5, 20), fill: '#5A6372' }, bars, 'mass retained (g)');
    var barEls = LBL.map(function (lb, i) {
      var x = BX(i), hd = S('g', { tabindex: 0, role: 'slider', 'aria-label': 'Mass retained on ' + lb + ' in grams' }, bars);
      S('rect', { x: x - 22, y: 16, width: 44, height: 130, fill: 'transparent' }, hd);
      var o = { hd: hd,
        bar: S('rect', { x: x - 16, width: 32, rx: 4, fill: i === 7 ? '#9AA3AE' : '#5C6B7A' }, hd),
        cap: S('rect', { x: x - 16, width: 32, height: 7, rx: 3, fill: '#E8A33D' }, hd),
        val: S('text', { x: x, 'font-size': T(11.5, 20), 'text-anchor': 'middle', 'font-weight': 700, fill: '#1B2330' }, hd) };
      S('text', { x: x, y: T(158, 163), 'font-size': T(11, 20), 'text-anchor': 'middle', fill: '#5A6372' }, bars, phone ? lb.replace(' mm', '').replace(' \u00b5m', '\u00b5') : lb);
      hd.style.cursor = 'ns-resize';
      dragSvg(bars, hd, function (p) { var v = Math.round(clamp((140 - p.y) / 116 * 250, 0, 250) / 5) * 5; if (v !== m[i]) { m[i] = v; snd('tick'); calc(); } });
      hd.addEventListener('keydown', function (e) { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); m[i] = clamp(m[i] + (e.key === 'ArrowUp' ? 5 : -5), 0, 250); snd('tick'); calc(); } });
      return o;
    });
    function calc() {
      var tot = m.reduce(function (a, b) { return a + b; }, 0) || 1, cum = 0, pass = [], cr = [];
      for (var i = 0; i < 7; i++) { cum += m[i]; cr.push(cum / tot * 100); pass.push(100 - cum / tot * 100); }
      var fm = cr.reduce(function (a, b) { return a + b; }, 0) / 100;
      var fits = Z.map(function (z) { return z.every(function (lim, i) { return pass[i] >= lim[0] - 1e-9 && pass[i] <= lim[1] + 1e-9; }); });
      var zone = fits.indexOf(true), show = want >= 0 ? want : (zone >= 0 ? zone : 1), ok = want >= 0 ? fits[want] : zone >= 0;
      // bars (built once below; only moved here, so a bar being dragged keeps the pointer)
      m.forEach(function (g, i) {
        var o = barEls[i];
        o.bar.setAttribute('y', BY(g)); o.bar.setAttribute('height', 140 - BY(g));
        o.cap.setAttribute('y', BY(g) - 4); o.val.setAttribute('y', BY(g) - 8); o.val.textContent = g;
        o.hd.setAttribute('aria-valuenow', g);
      });
      // curve on a log scale
      curve.innerHTML = '';
      S('rect', { width: 520, height: T(260, 284), fill: '#fff' }, curve);
      var LX = function (d) { return 50 + (Math.log10(d) - Math.log10(0.1)) / (Math.log10(12) - Math.log10(0.1)) * 455; }, LY = function (p) { return 225 - p * 2.05; };
      [0, 20, 40, 60, 80, 100].forEach(function (p) { S('line', { x1: 50, x2: 505, y1: LY(p), y2: LY(p), stroke: '#EEF0F3' }, curve); S('text', { x: 44, y: LY(p) + T(4, 6), 'font-size': T(11, 20), 'text-anchor': 'end', fill: '#626B79' }, curve, p); });
      SV.forEach(function (d, i) { S('line', { x1: LX(d), x2: LX(d), y1: LY(0), y2: LY(100), stroke: '#EEF0F3' }, curve); S('text', { x: LX(d), y: T(242, 248), 'font-size': T(11, 20), 'text-anchor': 'middle', fill: '#5A6372' }, curve, d < 1 ? (d * 1000) + '\u00b5' : d); });
      S('text', { x: 505, y: T(257, 276), 'font-size': T(11, 20), 'text-anchor': 'end', fill: '#626B79' }, curve, 'sieve size (mm, log scale)');
      S('text', { x: T(4, 58), y: T(12, 15), 'font-size': T(11.5, 20), fill: '#5A6372' }, curve, '% passing');
      var z = Z[show], up = '', dn = '';
      SV.forEach(function (d, i) { up += (i ? 'L' : 'M') + fx(LX(d), 1) + ' ' + fx(LY(z[i][1]), 1); });
      for (var k = 6; k >= 0; k--) dn += 'L' + fx(LX(SV[k]), 1) + ' ' + fx(LY(z[k][0]), 1);
      S('path', { d: up + dn + 'Z', fill: ok ? 'rgba(30,123,69,.12)' : 'rgba(179,38,30,.10)', stroke: ok ? '#1E7B45' : '#B3261E', 'stroke-dasharray': '5 4', 'stroke-width': 1.2 }, curve);
      S('text', { x: T(LX(0.2), 58), y: T(LY(z[6][1]) - 50, LY(72)), 'font-size': T(11.5, 20), fill: ok ? '#1E7B45' : '#B3261E', 'font-weight': 700 }, curve, ZN[show] + ' limits');
      var cp = ''; SV.forEach(function (d, i) { cp += (i ? 'L' : 'M') + fx(LX(d), 1) + ' ' + fx(LY(pass[i]), 1); });
      S('path', { d: cp, fill: 'none', stroke: '#5C6B7A', 'stroke-width': 2.6 }, curve);
      SV.forEach(function (d, i) { var out = pass[i] < z[i][0] - 1e-9 || pass[i] > z[i][1] + 1e-9; S('circle', { cx: LX(d), cy: LY(pass[i]), r: 4.5, fill: out ? '#B3261E' : '#fff', stroke: out ? '#B3261E' : '#5C6B7A', 'stroke-width': 2 }, curve); });
      // table + verdict
      var html = '<tr><th>Sieve</th><th>Ret. g</th><th>Cum %</th><th>Pass %</th><th>Limit</th></tr>';
      for (i = 0; i < 7; i++) { var bad = pass[i] < z[i][0] - 1e-9 || pass[i] > z[i][1] + 1e-9; html += '<tr><td>' + LBL[i].replace(' ', '&nbsp;') + '</td><td class="num">' + m[i] + '</td><td class="num">' + fx(cr[i], 1) + '</td><td class="num" style="color:' + (bad ? 'var(--bad)' : 'inherit') + ';font-weight:' + (bad ? 700 : 400) + '">' + fx(pass[i], 1) + '</td><td class="num">' + z[i][0] + '\u2013' + z[i][1] + '</td></tr>'; }
      html += '<tr><td>Pan</td><td class="num">' + m[7] + '</td><td></td><td></td><td></td></tr><tr class="tot"><td>Total</td><td class="num">' + tot + '</td><td colspan="3" class="num">FM = ' + fx(fm, 2) + '</td></tr>';
      tbl.innerHTML = html;
      var vtxt = want >= 0 ? (ok ? 'Meets ' + ZN[want] : 'Not ' + ZN[want] + (zone >= 0 ? ' (it is ' + ZN[zone] + ')' : '')) : (zone >= 0 ? 'Falls in ' + ZN[zone] : 'Fits no zone');
      verdict.innerHTML = '<span class="badge2 ' + (ok ? 'ok' : 'no') + '" style="font-size:16px">' + (ok ? 'PASS' : 'FAIL') + '</span> <b style="margin-left:6px">' + vtxt + '</b><div style="font-size:13px;color:var(--muted);margin-top:4px">Fineness modulus ' + fx(fm, 2) + ' &middot; sample ' + tot + ' g &middot; IS 383 Table 9</div>';
      if (calc.last !== undefined && calc.last !== ok) snd(ok ? 'ok' : 'bad'); calc.last = ok;
    }
    calc();
  };

  /* =====================================================================================================
     RODO GAMES -- a car on a curve: speed, radius, superelevation; above f 0.15 it slides outwards
     ===================================================================================================== */
  demos.games = function (root) {
    var F = frame(root, 'How fast can you take this curve?', 'Move the speed, the radius and the superelevation. The design uses a side friction of only 0.15; above it the car slides to the outer side.');
    var row = H('div', 'row', F.body), left = H('div', 'grow', row), side = H('div', 'side', row);
    var svg = S('svg', { viewBox: '0 0 640 360', role: 'img', 'aria-label': 'A car driving round a curve' }, left);
    S('rect', { width: 640, height: 360, fill: '#DDEBD3', rx: 12 }, svg);
    var g = S('g', null, svg), car = S('g', null, svg);
    S('ellipse', { rx: 20, ry: 11, cx: 2, cy: 3, fill: 'rgba(0,0,0,.22)' }, car);
    S('rect', { x: -19, y: -9, width: 38, height: 18, rx: 6, fill: '#E0218A' }, car);
    S('rect', { x: -8, y: -7, width: 16, height: 14, rx: 3, fill: '#22303C' }, car);
    S('rect', { x: 15, y: -8, width: 4, height: 5, rx: 1, fill: '#FFF3C4' }, car); S('rect', { x: 15, y: 3, width: 4, height: 5, rx: 1, fill: '#FFF3C4' }, car);
    var v = 80, r = 150, e = 7, pos = 0, out = 0, off = 0, last = 0, run = false;
    var badge = H('div', '', side); badge.style.marginBottom = '10px';
    slider(side, 'Speed', 20, 140, 5, v, function (x) { return x + ' km/h'; }, function (x) { v = x; calc(); });
    slider(side, 'Radius', 30, 600, 10, r, function (x) { return x + ' m'; }, function (x) { r = x; road(); calc(); });
    slider(side, 'Superelevation', 0, 10, 0.5, e, function (x) { return x + ' %'; }, function (x) { e = x; calc(); });
    var sum = H('div', '', side); sum.style.fontSize = '13.5px'; sum.style.color = 'var(--muted)';
    // the road: a straight, an arc bending to the right, a straight; the arc on screen gets tighter with the radius
    var W = 74, arcR = 200, C, L1 = 210, LA, L;
    function at(s) {
      if (s < L1) return { x: -30 + s, y: 84, a: 0 };
      if (s < L1 + LA) { var t = (s - L1) / arcR; return { x: C.x + arcR * Math.sin(t), y: C.y - arcR * Math.cos(t), a: t }; }
      return { x: C.x + arcR, y: C.y + (s - L1 - LA), a: Math.PI / 2 };
    }
    function path(d) { var str = ''; for (var s = 0; s <= L; s += 6) { var p = at(s); str += (str ? 'L' : 'M') + fx(p.x + Math.sin(p.a) * d, 1) + ' ' + fx(p.y - Math.cos(p.a) * d, 1); } return str; }
    function road() {
      arcR = 90 + (r - 30) / 570 * 170; C = { x: -30 + L1, y: 84 + arcR }; LA = arcR * Math.PI / 2; L = L1 + LA + Math.max(40, 400 - C.y);
      g.innerHTML = '';
      S('path', { d: path(0), fill: 'none', stroke: '#B79F78', 'stroke-width': W + 22 }, g);
      S('path', { d: path(0), fill: 'none', stroke: '#565A60', 'stroke-width': W }, g);
      S('path', { d: path(W / 2 - 4), fill: 'none', stroke: '#fff', 'stroke-width': 2 }, g); S('path', { d: path(4 - W / 2), fill: 'none', stroke: '#fff', 'stroke-width': 2 }, g);
      S('path', { d: path(0), fill: 'none', stroke: '#F6C915', 'stroke-width': 2.5 }, g);
      for (var k = 0; k < 5; k++) { var p = at(L1 + LA * (k + .5) / 5), q = { x: p.x + Math.sin(p.a) * (W / 2 + 24), y: p.y - Math.cos(p.a) * (W / 2 + 24) }, c = S('g', { transform: 'translate(' + fx(q.x, 1) + ',' + fx(q.y, 1) + ') rotate(' + fx(p.a * 57.3, 1) + ')' }, g); S('rect', { x: -9, y: -9, width: 18, height: 18, rx: 2, fill: '#F6C915' }, c); S('path', { d: 'M-4 -5 2 0 -4 5', fill: 'none', stroke: '#111', 'stroke-width': 3 }, c); }
    }
    function need() { return Math.max(0, v * v / (127 * r) - e / 100); }
    function calc() {
      var f = need(), safe = Math.sqrt(127 * r * (e / 100 + .15)), least = v * v / (127 * (e / 100 + .15)), ok = f <= .1505;
      badge.innerHTML = '<span class="badge2 ' + (ok ? 'ok' : 'no') + '" style="font-size:16px">' + (ok ? 'SAFE' : f > .3 ? 'SLIDES OFF' : 'TOO FAST') + '</span> <b style="margin-left:6px">f = ' + fx(f, 2) + '</b> <span style="font-size:13px;color:var(--muted)">(design 0.15)</span>';
      sum.innerHTML = 'Safe speed on this curve: <b>' + Math.floor(safe) + ' km/h</b><br>Least radius for ' + v + ' km/h: <b>' + Math.ceil(least) + ' m</b><br>f = V&sup2; / 127R &minus; e';
      if (calc.last !== undefined && calc.last !== ok) snd(ok ? 'ok' : 'bad'); calc.last = ok;
    }
    function put() {
      var p = at(pos), d = W / 4 + off;                       // keep left = the outer lane of a right-hand bend
      car.setAttribute('transform', 'translate(' + fx(p.x + Math.sin(p.a) * d, 1) + ',' + fx(p.y - Math.cos(p.a) * d, 1) + ') rotate(' + fx(p.a * 57.3 - Math.min(28, off * .5), 1) + ')');
    }
    function step(t) {
      if (!run) return;
      var dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
      if (out > 0) { out -= dt; if (out <= 0) { pos = 0; off = 0; } }
      else {
        pos += (60 + v * 1.7) * dt;
        var on = pos > L1 && pos < L1 + LA, f = need();
        if (on && f > .15) off += (f - .15) * 420 * dt; else if (!on) off = Math.max(0, off - 40 * dt);
        if (off > W * .75) { out = 1.1; snd('bad'); }
        if (pos > L) { pos = 0; off = 0; }
      }
      put();
      requestAnimationFrame(step);
    }
    road(); calc(); pos = L1 + LA * .35; put();
    if (!calm) whenVisible(root, function (vis) { if (vis && !run) { run = true; last = performance.now(); requestAnimationFrame(step); } else if (!vis) run = false; });
  };

  /* =====================================================================================================
     RODO GAMES -- Layer Drop, played on the page: one button, drop each pavement layer exactly on the last
     ===================================================================================================== */
  demos.layerdrop = function (root) {
    var F = frame(root, 'Play Layer Drop', 'Press Drop, click the picture, or press Space. What hangs over breaks off. Three perfect layers in a row make the road wider.');
    var cv = H('canvas', '', F.body), c = cv.getContext('2d'), W = root.clientWidth < 600 ? 600 : 960, HH = 460, U = W < 960 ? 52 : 64, T = 26;
    cv.style.cssText = 'display:block;width:100%;height:auto;border-radius:12px;cursor:pointer;touch-action:manipulation';
    cv.tabIndex = 0; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Layer Drop: a sliding road layer over a stack of layers. Space drops it.');
    var dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = HH * dpr;
    var line = H('div', '', F.body); line.style.cssText = 'margin-top:10px;font-size:14px;color:var(--muted);min-height:22px'; line.setAttribute('aria-live', 'polite');
    var go = button(F.tools, 'Play', 'main', function () { act(); cv.focus({ preventScroll: true }); });
    var K = [
      { n: 'Subgrade', c: '#8A5A34', t: '#fff', say: 'Subgrade: the compacted soil that carries everything above it.' },
      { n: 'GSB', c: '#B99A6B', t: '#2A2118', say: 'GSB, granular sub-base: lets water drain out of the road.' },
      { n: 'WMM', c: '#8F979F', t: '#16191C', say: 'WMM, wet mix macadam: crushed stone that spreads the load.' },
      { n: 'DBM', c: '#3E4348', t: '#fff', say: 'DBM, dense bituminous macadam: the strong bituminous layer.' },
      { n: 'BC', c: '#1E2226', t: '#fff', say: 'BC, bituminous concrete: the smooth top that wheels run on.' }];
    var st, mode = 'start', best = 0, last = 0, on = false, cam = 0, word = '', wordT = 0, bits = [];
    try { best = +localStorage.getItem('rodo-layerdrop') || 0; } catch (e) { }
    function fresh() { st = { L: [{ x: 0, w: 6, k: 0 }], score: 0, row: 0, roads: 0, t: 0 }; cam = 0; bits = []; word = ''; aim(); }
    function top() { return st.L[st.L.length - 1]; }
    function aim() { var n = st.L.length; st.mv = { w: top().w, k: n % 5, from: n % 2 ? -1 : 1, t: 0, sp: Math.min(6.6, 2.6 + n * .09) }; }
    function mx() { var span = 6.2, p = st.mv.t * st.mv.sp, u = p % (4 * span); return st.mv.from * (u < 2 * span ? span - u : u - 3 * span); }
    function say(s) { word = s; wordT = 1.1; }
    function drop() {
      var a = top(), x = mx(), d = x - a.x, w = a.w - Math.abs(d), n = st.L.length, k = st.mv.k;
      if (w <= .12) { bits.push({ x: x, w: a.w, y: n, k: k, v: 0 }); over(); return; }
      if (Math.abs(d) <= .12) {
        st.row++; var g = 10 + 5 * Math.min(10, st.row), nw = a.w, nx = a.x;
        if (st.row % 3 === 0 && nw < 6) { nw = Math.min(6, nw + .5); say('Perfect x ' + st.row + ', wider'); } else say('Perfect x ' + st.row);
        st.score += g; st.L.push({ x: nx, w: nw, k: k }); snd('ok');
      } else {
        st.row = 0; st.score += 10; var nx2 = a.x + d / 2;
        st.L.push({ x: nx2, w: w, k: k }); bits.push({ x: d > 0 ? nx2 + w / 2 + Math.abs(d) / 2 : nx2 - w / 2 - Math.abs(d) / 2, w: Math.abs(d), y: n, k: k, v: 0 }); snd('drop');
      }
      line.textContent = K[k].say;
      if (k === 4) { st.roads++; st.score += 100; say('Road ' + st.roads + ' finished  +100'); }
      aim();
    }
    function over() {
      mode = 'end'; snd('bad'); var nb = st.score > best; if (nb) { best = st.score; try { localStorage.setItem('rodo-layerdrop', best); } catch (e) { } }
      go.textContent = 'Play again'; st.isBest = nb;
      line.textContent = st.score + ' points, ' + (st.L.length - 1) + (st.L.length === 2 ? ' layer, ' : ' layers, ') + st.roads + (st.roads === 1 ? ' road' : ' roads') + ' finished. Rollers, wide pavers and hot mix that cools down wait in the full game.';
    }
    var ended = 0;
    function act() {
      if (mode === 'play') { drop(); if (mode === 'end') ended = performance.now(); return; }
      if (mode === 'end' && performance.now() - ended < 350) return;       // a late press is not a new game
      fresh(); mode = 'play'; go.textContent = 'Drop'; line.textContent = 'The subgrade is ready. Lay the GSB on it.'; wake();
    }
    cv.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); cv.focus({ preventScroll: true }); act(); });
    cv.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) act(); } });
    function yOf(i) { return HH - 70 - (i + 1) * T + cam * T; }
    function slab(x, y, w, k, a) {
      var X = W / 2 + (x - w / 2) * U, V = w * U; c.globalAlpha = a === undefined ? 1 : a;
      c.fillStyle = K[k].c; c.fillRect(X, y, V, T); c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(X, y + T - 4, V, 4);
      if (k === 4) { c.fillStyle = '#fff'; for (var q = 12; q < V - 20; q += 44) c.fillRect(X + q, y + 2, 22, 3); }
      if (V > 74) { c.fillStyle = K[k].t; c.font = '600 14px "Segoe UI", system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(K[k].n, X + V / 2, y + T / 2 + 5); }
      c.globalAlpha = 1;
    }
    function text(s, x, y, size, col, al, wt) { c.font = (wt || 700) + ' ' + size + 'px "Segoe UI", system-ui, sans-serif'; c.textAlign = al || 'left'; c.fillStyle = col; c.fillText(s, x, y); }
    function draw() {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      var g = c.createLinearGradient(0, 0, 0, HH); g.addColorStop(0, '#8CC6EC'); g.addColorStop(1, '#D9ECF7'); c.fillStyle = g; c.fillRect(0, 0, W, HH);
      c.fillStyle = '#F8E9A8'; c.beginPath(); c.arc(W - 90, 90, 32, 0, 7); c.fill();
      c.fillStyle = '#A9C3D3'; for (var i = 0; i < 20; i++) { var h = 50 + (i * 37 % 60); c.fillRect(i * 50, HH - 70 - h + cam * 5, 34, h + 60); }
      c.fillStyle = '#6E9E52'; c.fillRect(0, HH - 70 + cam * T, W, HH);
      st.L.forEach(function (l, i) { var y = yOf(i); if (y < HH + T) slab(l.x, y, l.w, l.k); });
      bits.forEach(function (b) { slab(b.x, yOf(b.y) + b.v, b.w, b.k, Math.max(0, 1 - b.v / 320)); });
      if (mode === 'play') { var y = yOf(st.L.length) - 16; slab(mx(), y, st.mv.w, st.mv.k); }
      c.fillStyle = 'rgba(28,36,44,.86)'; c.fillRect(16, 16, 168, 74);
      text(String(st.score), 30, 50, 28, '#fff'); text('Layer ' + (st.L.length - 1) + '   Best ' + best, 30, 76, 14, '#D5DCE2', 'left', 500);
      if (wordT > 0) { c.lineWidth = 4; c.strokeStyle = 'rgba(20,28,36,.75)'; c.font = '700 26px "Segoe UI", system-ui, sans-serif'; c.textAlign = 'center'; c.strokeText(word, W / 2, 70); text(word, W / 2, 70, 26, '#FFE27A', 'center'); }
      if (mode !== 'play') {
        c.fillStyle = 'rgba(255,255,255,.94)'; c.fillRect(W / 2 - 230, 128, 460, 128);
        text(mode === 'start' ? 'Layer Drop' : st.score + ' points' + (st.isBest ? ', your best!' : ''), W / 2, 178, 30, '#1C242C', 'center');
        text(mode === 'start' ? 'Click, tap or press Play' : 'Click, tap or press Play again', W / 2, 218, 18, '#5B6670', 'center', 500);
      }
    }
    function tick(t) {
      if (!on) return;
      var dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
      if (mode === 'play') st.mv.t += dt;
      wordT -= dt; cam += (Math.max(0, st.L.length - 7) - cam) * Math.min(1, dt * 7);
      bits.forEach(function (b) { b.v += (60 + b.v * 4) * dt; }); bits = bits.filter(function (b) { return b.v < 320; });
      draw();
      if (mode === 'play' || bits.length || wordT > 0) requestAnimationFrame(tick); else on = false;   // a quiet page costs nothing
    }
    var seen = true;
    function wake() { if (!on && seen) { on = true; last = performance.now(); requestAnimationFrame(tick); } }
    fresh(); draw();
    whenVisible(root, function (v) { seen = v; if (!v) on = false; else if (mode === 'play') wake(); });
    root.play = { act: act, x: mx, wait: function (s) { st.mv.t += s; draw(); }, state: function () { return { mode: mode, score: st.score, layers: st.L.length - 1, top: top().x, w: top().w }; } };   // for the site's own checks
  };

  /* ================= start every demo on the page ================= */
  function boot() {
    Array.prototype.forEach.call(document.querySelectorAll('.demo[data-demo]'), function (root) {
      var name = root.getAttribute('data-demo');
      if (!demos[name]) return;
      try { demos[name](root); }
      catch (e) { root.innerHTML = '<p class="nojs">This live drawing could not start in this browser.</p>'; if (window.console) console.error(e); }
    });
  }
  if (document.readyState !== 'loading') boot(); else document.addEventListener('DOMContentLoaded', boot);
  window.RodoDemos = demos;   // for the site's own checks
})();
