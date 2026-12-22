/* Rodo web site -- small things on every page (2026-12-22):
   - soft UI sounds made in code (Web Audio, no sound files), OFF until the visitor turns the speaker on; remembered in localStorage
   - scroll reveal (cards and headings glide in once)
   - a drawn, slowly moving background on each program page top in the program's own colour
   Nothing is sent anywhere; no outside files. Calm version under prefers-reduced-motion. */
(function () {
  'use strict';
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- sounds ---------- */
  var KEY = 'rodo-sound', ctx = null, on = false;
  try { on = localStorage.getItem(KEY) === 'on'; } catch (e) { }
  function audio() {
    if (!ctx) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, start, dur, type, vol, slideTo) {
    var a = audio(); if (!a) return;
    var t = a.currentTime + start, o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.06, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  var sounds = {
    pick: function () { tone(520, 0, 0.08, 'sine', 0.05, 700); },
    drop: function () { tone(660, 0, 0.09, 'triangle', 0.07); tone(990, 0.06, 0.12, 'sine', 0.05); },
    snap: function () { tone(880, 0, 0.05, 'square', 0.025); tone(1320, 0.04, 0.08, 'sine', 0.04); },
    tick: function () { tone(1200, 0, 0.03, 'sine', 0.025); },
    ok: function () { tone(523, 0, 0.12, 'sine', 0.06); tone(659, 0.09, 0.12, 'sine', 0.06); tone(784, 0.18, 0.2, 'sine', 0.06); },
    bad: function () { tone(330, 0, 0.16, 'triangle', 0.07, 220); },
    whoosh: function () { tone(300, 0, 0.18, 'sine', 0.03, 900); },
    remove: function () { tone(500, 0, 0.1, 'sine', 0.05, 260); }
  };
  var last = {};
  window.RodoSound = {
    play: function (name) {
      if (!on || !sounds[name]) return;
      var now = Date.now(); if (last[name] && now - last[name] < 45) return; last[name] = now;   // never a buzz while dragging
      try { sounds[name](); } catch (e) { }
    },
    get on() { return on; }
  };

  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }

  ready(function () {
    var btn = document.querySelector('.snd');
    if (btn) {
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.addEventListener('click', function () {
        on = !on;
        try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { }
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        btn.title = on ? 'Sounds on (click to turn off)' : 'Sounds off (click to turn on)';
        if (on) RodoSound.play('ok');
      });
      btn.title = on ? 'Sounds on (click to turn off)' : 'Sounds off (click to turn on)';
    }
    // a soft tick when a program card is pointed at (only with sounds on)
    document.addEventListener('pointerenter', function (e) {
      var t = e.target; if (t && t.matches && t.matches('a.prog, .btn')) RodoSound.play('tick');
    }, true);

    /* ---------- scroll reveal ---------- */
    var items = document.querySelectorAll('main section h2, main section p.sub, main .card, main .can, main .demo, main .shot, main table.facts, main .note, .band .wrap');
    if (!calm && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
      Array.prototype.forEach.call(items, function (el) {
        // cards in one grid come in one after the other
        var p = el.parentElement, i = p ? Array.prototype.indexOf.call(p.children, el) : 0;
        if (el.classList.contains('card')) el.style.transitionDelay = Math.min(i, 8) * 60 + 'ms';
        el.classList.add('rv'); io.observe(el);
      });
      // safety net: a hidden or throttled page may not report intersections -- never leave content invisible
      var pending = Array.prototype.slice.call(items);
      function sweep() {
        pending = pending.filter(function (el) {
          if (el.classList.contains('in')) return false;
          if (el.getBoundingClientRect().top < window.innerHeight * 0.98) { el.classList.add('in'); return false; }
          return true;
        });
      }
      window.addEventListener('scroll', function () { if (pending.length) requestAnimationFrame(sweep); }, { passive: true });
      setTimeout(sweep, 1200);
    }

    /* ---------- a drawn background on a program page top ---------- */
    var top = document.querySelector('.ptop');
    if (top && !top.querySelector('.deco')) {
      var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('class', 'deco'); svg.setAttribute('viewBox', '0 0 1200 400'); svg.setAttribute('preserveAspectRatio', 'xMidYMid slice'); svg.setAttribute('aria-hidden', 'true');
      var d = '';
      for (var k = 0; k < 9; k++) {   // contour-like lines, like a survey drawing
        var y = 40 + k * 42, s = 'M-20 ' + y;
        for (var x = 0; x <= 1240; x += 80) s += ' Q' + (x + 40) + ' ' + (y + Math.sin((x + k * 90) / 170) * 26) + ' ' + (x + 80) + ' ' + (y + Math.cos((x + k * 60) / 210) * 18);
        d += '<path d="' + s + '"' + (k % 3 === 1 ? ' class="flow"' : '') + '/>';
      }
      svg.innerHTML = d;
      top.insertBefore(svg, top.firstChild);
      var w = top.querySelector('.wrap'); if (w) w.style.zIndex = 1;
    }

    /* ---------- calm version: the hero car stands still ---------- */
    if (calm) Array.prototype.forEach.call(document.querySelectorAll('animateMotion'), function (a) { a.parentNode.removeChild(a); });

    /* ---------- the home page's numbers count up ---------- */
    if (!calm) Array.prototype.forEach.call(document.querySelectorAll('[data-count]'), function (el) {
      var to = +el.getAttribute('data-count'), t0 = null;
      function step(t) { if (!t0) t0 = t; var f = Math.min(1, (t - t0) / 1200); el.textContent = Math.round(to * (1 - Math.pow(1 - f, 3))); if (f < 1) requestAnimationFrame(step); }
      el.textContent = '0'; requestAnimationFrame(step);
    });
  });
})();
