/* ==========================================================================
   software.js — A-107 · the illustrative command-line session
   Markup: src/sections/home-software.html · Styles: assets/css/sections/software.css

   When the terminal scrolls into view it types out a short SPRAUTO2 session while a small CAD viewport
   selects 42 heads and routes the piping. Everything is real DOM text: with prefers-reduced-motion (or no
   GSAP) nothing is hidden or animated and the finished transcript simply shows. The visible mock is
   aria-hidden; screen readers get the .sr-only transcript. No `once:true`.
   ========================================================================== */
(function () {
  'use strict';
  if (!window.PM) return;

  PM.onReady(function () {
    var term = PM.qs('#sw-term');
    if (!term) return;
    var gsap = PM.gsap, ST = PM.ScrollTrigger;
    if (PM.reduce || !gsap || !ST) return;            /* static, fully visible */

    var body = PM.qs('#sw-term-body', term);
    var lines = PM.qsa('.term__line', body);
    var caret = PM.qs('.term__caret', body);
    var replay = PM.qs('.term__replay', term);
    var svg = PM.qs('.term__svg', term);
    if (!body || !lines.length || !caret || !svg) return;

    var SHAPES = 'path,line,rect,circle';
    function fx(name) { return PM.qsa('[data-fx="' + name + '"]', svg); }

    var tl = null;
    var started = false;

    function setCaret(line) {
      if (line) { line.appendChild(caret); caret.style.display = ''; }
      else caret.style.display = 'none';
    }

    function prime() {
      term.classList.add('is-armed');
      PM.qsa('.t-in[data-type]', body).forEach(function (el) {
        if (el.getAttribute('data-text') === null) el.setAttribute('data-text', el.textContent);
        el.textContent = '';
      });
      setCaret(null);
      /* viewport pieces */
      gsap.set(fx('win'), { opacity: 0 });
      gsap.set(PM.qsa('circle', fx('heads')[0]), { opacity: 0, attr: { r: 1 } });
      gsap.set(fx('count'), { opacity: 0 });
      gsap.set(fx('labels'), { opacity: 0 });
      PM.qsa(SHAPES, fx('pipes')[0]).forEach(function (p) { gsap.set(p, { drawSVG: '0%' }); });
    }

    function build() {
      var heads = PM.qsa('circle', fx('heads')[0]);
      var feed = fx('feed'), main = fx('main'), branches = fx('br');
      var t = gsap.timeline({
        paused: true,
        onComplete: function () {
          term.classList.remove('is-typing');
          if (replay) replay.hidden = false;
        }
      });

      lines.forEach(function (line) {
        var at = parseFloat(line.getAttribute('data-at') || '0');
        t.set(line, { visibility: 'visible' }, at);
        var typed = PM.qs('.t-in[data-type]', line);
        var isFinal = line.hasAttribute('data-final');
        if (typed) {
          var txt = typed.getAttribute('data-text') || '';
          var o = { n: 0 };
          t.call(function () { typed.textContent = ''; setCaret(line); }, null, at);
          t.fromTo(o, { n: 0 }, {
            n: txt.length, duration: Math.max(0.22, txt.length * 0.07), ease: 'none',
            onUpdate: function () { typed.textContent = txt.slice(0, Math.round(o.n)); }
          }, at + 0.3);
          t.call(function () { typed.textContent = txt; setCaret(null); }, null, at + 0.3 + Math.max(0.22, txt.length * 0.07) + 0.02);
        } else if (isFinal) {
          t.call(function () { setCaret(line); }, null, at);
        }
      });

      /* viewport: select 42 heads -> pipe them -> label the diameters */
      t.to(fx('win'), { opacity: 1, duration: 0.35, ease: 'power1.out' }, 1.25);
      t.to(heads, { opacity: 1, attr: { r: 3.3 }, duration: 0.25, stagger: { each: 0.011, from: 'start' }, ease: 'back.out(2)' }, 1.4);
      t.to(fx('count'), { opacity: 1, duration: 0.25 }, 1.8);
      t.to(fx('win'), { opacity: 0, duration: 0.3 }, 3.4);
      t.to(fx('count'), { opacity: 0, duration: 0.2 }, 3.4);
      t.to(feed, { drawSVG: '100%', duration: 0.25, ease: 'power1.inOut' }, 3.45);
      t.to(main, { drawSVG: '100%', duration: 0.4, ease: 'power1.inOut' }, 3.65);
      /* branches: three segments per row, rows cascade */
      var perRow = 3;
      for (var r = 0; r < branches.length / perRow; r++) {
        for (var k = 0; k < perRow; k++) {
          t.to(branches[r * perRow + k], { drawSVG: '100%', duration: 0.2, ease: 'none' }, 3.95 + r * 0.07 + k * 0.17);
        }
      }
      t.to(heads, { stroke: 'rgba(216,64,47,1)', duration: 0.3, stagger: 0.006 }, 4.1);
      t.to(fx('labels'), { opacity: 1, duration: 0.45, ease: 'power1.out' }, 4.55);
      return t;
    }

    function play() {
      if (!tl) return;
      term.classList.add('is-typing');
      if (replay) replay.hidden = true;
      tl.restart();
    }

    try {
      prime();
      tl = build();
    } catch (e) {
      term.classList.remove('is-armed', 'is-typing');
      if (window.console && console.warn) console.warn('[software] terminal fell back to static', e);
      return;
    }

    ST.create({
      trigger: term, start: 'top 78%',
      onEnter: function () { if (started) return; started = true; play(); }
    });

    if (replay) {
      replay.addEventListener('click', function () {
        PM.qsa('.t-in[data-type]', body).forEach(function (el) { el.textContent = ''; });
        setCaret(null);
        gsap.set(PM.qsa('circle', fx('heads')[0]), { stroke: 'rgba(238,242,246,.78)' });
        play();
      });
    }
  });
})();
