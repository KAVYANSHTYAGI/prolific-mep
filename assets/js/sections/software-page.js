/* ==========================================================================
   software-page.js — software.html
   1. command-palette terminal (hero)      3. FAQ accordion (APG)
   2. pack explorer: tabs + figure motion
   Never throws when markup is absent. Transform / opacity only (+ DrawSVG strokes).
   ========================================================================== */
(function () {
  'use strict';
  if (!window.PM) return;
  var gsap = PM.gsap;

  PM.onReady(function () {
    initTerminal();
    initPacks();
    initFaq();
  });

  /* ------------------------------------------------------------ helpers */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* ====================================================================
     1. TERMINAL — types real v1 command names; the <ul> beneath is the
        real content, so reduced-motion / no-JS simply shows the list.
     ==================================================================== */
  function initTerminal() {
    var root = $('#swp-term');
    if (!root) return;
    var typedEl = $('#swp-typed', root), outEl = $('#swp-out', root), pauseBtn = $('#swp-term-pause', root);
    var rows = $$('.swp-cmd', root);
    if (!typedEl || !outEl || !rows.length) return;

    var PACK = { fire: 'Fire Protection Pack', hvac: 'HVAC & Ventilation Pack', plumb: 'Plumbing & PHE Pack', elec: 'Electrical & ELV Pack' };
    var SPR = [
      { t: '; Prolific MEP · Fire Protection Pack', c: 'dim' },
      { h: 'Select sprinkler blocks by window/crossing: <b>12 found</b>' },
      { t: '✓ grid detected — 3 columns × 4 rows', c: 'ok' },
      { t: '✓ branch + main piping drawn', c: 'ok' },
      { t: '✓ Ø25 / Ø32 / Ø40 / Ø50 — colour-coded + labelled', c: 'ok' },
      { t: '✓ feed header set', c: 'ok' },
      { t: 'Sprinkler piping created successfully.' }
    ];
    var data = rows.map(function (li) {
      return { name: li.getAttribute('data-cmd'), desc: li.querySelector('span').textContent, disc: li.getAttribute('data-disc'), li: li };
    });

    function setActive(d) { rows.forEach(function (r) { r.classList.toggle('is-active', !!d && r === d.li); }); }
    function filter(prefix) {
      rows.forEach(function (r, i) {
        var hit = !prefix || data[i].name.indexOf(prefix) === 0;
        r.classList.toggle('is-dim', !hit);
      });
    }

    /* reduced motion: static. First row marked, nothing moves. */
    if (PM.reduce) { setActive(data[0]); return; }
    setActive(data[0]);

    var idx = 0, run = false, paused = false, visible = false, timer = null, next = null, firstHold = true;
    function fire() { var f = next; next = null; if (f) f(); }
    function later(ms, fn) {          /* schedule fn; if paused/offscreen it is parked until resumed */
      next = fn; clearTimeout(timer);
      if (run) timer = setTimeout(fire, ms);
    }
    function setRun(v) {
      if (v === run) return;
      run = v;
      if (run) { if (next) { clearTimeout(timer); timer = setTimeout(fire, firstHold ? 3000 : 80); firstHold = false; } }
      else clearTimeout(timer);
    }
    function update() { setRun(visible && !paused && !document.hidden); }

    function addLine(l) {
      var p = document.createElement('p');
      if (l.c) p.className = l.c;
      if (l.h) p.innerHTML = l.h; else p.textContent = l.t;
      outEl.appendChild(p);
    }
    function linesFor(d) {
      if (d.name === 'SPRAUTO2') return SPR;
      return [{ t: '; Prolific MEP · ' + PACK[d.disc], c: 'dim' }, { t: d.desc }];
    }

    function erase() {
      var s = typedEl.textContent;
      if (s.length) {
        typedEl.textContent = s.slice(0, -1);
        later(22, erase);
      } else {
        outEl.textContent = '';
        filter('');
        idx = (idx + 1) % data.length;
        later(260, typeNext);
      }
    }
    function typeNext() {
      var d = data[idx], k = 0;
      setActive(null); filter('');
      outEl.textContent = '';
      (function step() {
        if (k <= d.name.length) {
          var pre = d.name.slice(0, k);
          typedEl.textContent = pre; filter(pre); k++;
          later(k === 1 ? 160 : 78, step);
        } else {
          setActive(d);
          var lines = linesFor(d), j = 0;
          (function print() {
            if (j < lines.length) { addLine(lines[j]); j++; later(d.name === 'SPRAUTO2' ? 420 : 520, print); }
            else later(d.name === 'SPRAUTO2' ? 3200 : 2400, erase);
          })();
        }
      })();
    }

    /* start: SPRAUTO2 is already on screen (static HTML) — hold, then clear and move on */
    later(3400, erase);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; update(); }, { threshold: 0.2 }).observe(root);
    } else { visible = true; update(); }
    document.addEventListener('visibilitychange', update);

    if (pauseBtn) {
      pauseBtn.hidden = false;
      pauseBtn.addEventListener('click', function () {
        paused = !paused;
        pauseBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
        pauseBtn.textContent = paused ? 'Play' : 'Pause';
        update();
      });
    }
  }

  /* ====================================================================
     2. PACK EXPLORER — WAI-ARIA tabs (automatic activation)
     ==================================================================== */
  function initPacks() {
    var root = $('#swp-pk');
    if (!root) return;
    var list = $('[role="tablist"]', root);
    var tabs = $$('[role="tab"]', root);
    var stage = $('#swp-stage', root);
    if (!list || !tabs.length || !stage) return;
    var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });

    /* orientation follows the layout: vertical rail >=900px, horizontal strip below */
    var mq = window.matchMedia('(min-width: 900px)');
    function orient() { list.setAttribute('aria-orientation', mq.matches ? 'vertical' : 'horizontal'); }
    orient();
    if (mq.addEventListener) mq.addEventListener('change', orient);

    /* equal panel heights: the stage keeps the tallest, panels stretch to fill (no jump on switch) */
    function equalise() {
      stage.style.minHeight = '';
      var max = 0;
      panels.forEach(function (p) {
        var was = p.hidden;
        if (was) { p.hidden = false; }
        max = Math.max(max, p.offsetHeight);
        if (was) p.hidden = true;
      });
      if (max) stage.style.minHeight = max + 'px';
    }
    var rz;
    window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(equalise, 160); }, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(equalise);
    equalise();

    var current = 0;
    function select(i, focus, animate) {
      current = i;
      tabs.forEach(function (t, k) {
        var on = k === i;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        panels[k].hidden = !on;
      });
      if (focus) tabs[i].focus();
      var panel = panels[i];
      if (animate !== false && !PM.reduce && gsap) {
        var pp = $('.swp-pp', panel);
        if (pp) gsap.fromTo(pp, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out', clearProps: 'opacity,transform' });
        playFigure(panel, true);
      }
    }
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(i, false); });
      t.addEventListener('keydown', function (e) {
        var n = tabs.length, to = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % n;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + n) % n;
        else if (e.key === 'Home') to = 0;
        else if (e.key === 'End') to = n - 1;
        if (to < 0) return;
        e.preventDefault();
        select(to, true);
      });
    });

    /* deep link: software.html#panel-hvac etc. */
    var h = (location.hash || '').replace('#', '');
    var hi = panels.findIndex(function (p) { return p && p.id === h; });
    if (hi > 0) select(hi, false, false);

    /* fire drawing: play once when it scrolls into view */
    initFire();
    if (PM.reduce) {
      $$('.swp-step').forEach(function (s) { s.classList.add('is-on'); });
    }
  }

  /* ---- figures -------------------------------------------------------- */
  var fireTL = null, fireSeen = false;

  function primeStrokes(els) {
    var primed = [];
    els.forEach(function (el) {
      try { gsap.set(el, { drawSVG: '0%' }); primed.push(el); } catch (e) { /* zero-length shape */ }
    });
    return primed;
  }
  function drawIn(tl, els, at, dur, stagger) {
    var primed = primeStrokes(els);
    if (!primed.length) return;
    tl.to(primed, {
      drawSVG: '100%', duration: dur, ease: 'power2.inOut', stagger: stagger || 0,
      onComplete: function () { gsap.set(primed, { clearProps: 'strokeDasharray,strokeDashoffset' }); }
    }, at);
  }

  function playFigure(panel, fromSelect) {
    if (PM.reduce || !gsap) return;
    if (panel.id === 'panel-fire') { if (fromSelect) playFire(panel); return; }
    var svg = $('svg', panel);
    if (!svg) return;
    var strokes = $$('path.d,line.d,rect.d,circle.d', svg);
    var tint = $$('.f,.f2', svg), notes = $$('.lb', svg), guides = $$('.cl,.dm,.ld', svg);
    var tl = gsap.timeline();
    gsap.set([tint, notes, guides], { opacity: 0 });
    drawIn(tl, strokes, 0, 0.9, 0.035);
    tl.to(tint, { opacity: 1, duration: 0.6, ease: 'power1.out' }, 0.55);
    tl.to(guides, { opacity: 1, duration: 0.5, stagger: 0.05 }, 0.9);
    tl.to(notes, { opacity: 1, duration: 0.5, stagger: 0.12, ease: 'power1.out' }, 1.1);
    tl.add(function () { gsap.set([tint, notes, guides], { clearProps: 'opacity' }); });
  }

  function initFire() {
    var panel = $('#panel-fire');
    var svg = panel && $('#fs-svg', panel);
    if (!svg) return;
    var btn = $('#swp-replay', panel);
    if (btn && !PM.reduce) {
      btn.hidden = false;
      btn.addEventListener('click', function () { playFire(panel); });
    }
    if (PM.reduce || !PM.ScrollTrigger) return;
    PM.ScrollTrigger.create({
      trigger: svg, start: 'top 72%',
      onEnter: function () { if (fireSeen) return; fireSeen = true; if (!panel.hidden) playFire(panel); }
    });
    /* don't leave the drawing half-primed before it has played: hide until the trigger fires */
    gsap.set($$('.fs-head', svg), { opacity: 0 });
    gsap.set($$('.fs-shared .d, .fs-side .d', svg), { opacity: 0 });
    gsap.set($$('.lbl-g', svg), { opacity: 0 });
    gsap.set($$('.fs-feed-in', svg), { opacity: 0 });
    gsap.set($$('.fs-grid', svg), { opacity: 0 });
    /* failsafe: if the user is already past it / trigger missed */
    setTimeout(function () { if (!fireSeen && svg.getBoundingClientRect().top < window.innerHeight * 0.9) { fireSeen = true; playFire(panel); } }, 1200);
  }

  function playFire(panel) {
    var svg = $('#fs-svg', panel);
    if (!svg || !gsap) return;
    if (fireTL) { fireTL.kill(); fireTL = null; }
    var q = function (s) { return $$(s, svg); };
    var heads = q('.fs-head'), win = q('.fs-win'), found = q('.fs-found'), gridTxt = q('.fs-grid');
    var shared = q('.fs-shared .d'), d25s = q('.fs-shared .d25 .d');
    var side = q('.fs-side'), sideD32 = q('.fs-side .d32 .d'), sideD40 = q('.fs-side .d40 .d'), sideD50 = q('.fs-side .d50 .d');
    var lblSide = q('.fs-side .lbl-g'), lblShared = q('.fs-shared-lbl');
    var centre = q('.fs-centre'), feedIn = q('.fs-feed-in'), ftSide = q('.fs-ft-side'), ftCentre = q('.fs-ft-centre');
    var steps = $$('.swp-step', panel);

    /* reset to the pre-play state */
    gsap.killTweensOf([heads, win, found, gridTxt, shared, side, centre, feedIn, ftSide, ftCentre, lblSide, lblShared]);
    gsap.set(heads, { opacity: 0, scale: 0.3, transformOrigin: '50% 50%' });
    gsap.set([shared, sideD32, sideD40, sideD50, q('.fs-centre .d')], { opacity: 1 });
    gsap.set([win, found, gridTxt, lblSide, lblShared, feedIn, centre, ftCentre], { opacity: 0 });
    gsap.set(side, { opacity: 1 });
    gsap.set(ftSide, { opacity: 1 });
    gsap.set(feedIn, { x: 0 });
    steps.forEach(function (s) { s.classList.remove('is-on'); });

    var tl = fireTL = gsap.timeline({ defaults: { ease: 'power2.out' } });
    var on = function (n) { return function () { steps.forEach(function (s, i) { s.classList.toggle('is-on', i === n); }); }; };

    /* 01 reads the layout */
    tl.add(on(0), 0);
    tl.to(heads, { opacity: 1, scale: 1, duration: 0.5, stagger: 0.06, ease: 'back.out(2.2)' }, 0.1);
    tl.to(win, { opacity: 1, duration: 0.45 }, 1.05);
    tl.to(found, { opacity: 1, duration: 0.4 }, 1.3);
    tl.to(gridTxt, { opacity: 1, duration: 0.4 }, 1.75);

    /* 02 sizes + colours pipe */
    tl.add(on(1), 2.5);
    tl.to([win, found], { opacity: 0, duration: 0.4 }, 2.5);
    drawIn(tl, d25s, 2.6, 0.7, 0.08);
    drawIn(tl, sideD32, 3.0, 0.7, 0.08);
    drawIn(tl, sideD40, 3.4, 0.7, 0.08);
    drawIn(tl, sideD50, 3.9, 0.8, 0);
    tl.to(feedIn, { opacity: 1, duration: 0.4 }, 4.3);
    tl.to([lblSide, lblShared], { opacity: 1, duration: 0.5 }, 4.4);

    /* 03 feed header slides to the centre, then back */
    tl.add(on(2), 5.4);
    tl.to(feedIn, { x: 250, duration: 1.2, ease: 'power2.inOut' }, 5.5);
    tl.to(side, { opacity: 0, duration: 0.45 }, 5.9);
    tl.to(lblShared, { opacity: 0, duration: 0.3 }, 5.9);
    tl.to(centre, { opacity: 1, duration: 0.45 }, 5.95);
    tl.to(lblShared, { opacity: 1, duration: 0.3 }, 6.3);
    tl.to(ftSide, { opacity: 0, duration: 0.3 }, 5.6);
    tl.to(ftCentre, { opacity: 1, duration: 0.3 }, 6.4);
    tl.to(feedIn, { x: 0, duration: 1.2, ease: 'power2.inOut' }, 8.3);
    tl.to(centre, { opacity: 0, duration: 0.45 }, 8.7);
    tl.to(side, { opacity: 1, duration: 0.45 }, 8.75);
    tl.to(ftCentre, { opacity: 0, duration: 0.3 }, 8.4);
    tl.to(ftSide, { opacity: 1, duration: 0.3 }, 9.2);
  }

  /* ====================================================================
     3. FAQ ACCORDION (APG): button in heading, aria-expanded, region panel
     ==================================================================== */
  function initFaq() {
    var root = $('#swp-acc');
    if (!root) return;
    var btns = $$('.swp-acc__btn', root);
    if (!btns.length) return;
    function panelOf(b) { return document.getElementById(b.getAttribute('aria-controls')); }
    function setOpen(b, open) {
      var p = panelOf(b);
      if (!p) return;
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
      p.hidden = !open;
    }
    btns.forEach(function (b, i) {
      setOpen(b, i === 0);                                   /* first answer open: skimmers see one */
      b.addEventListener('click', function () {
        setOpen(b, b.getAttribute('aria-expanded') !== 'true');
        PM.refresh();
      });
      b.addEventListener('keydown', function (e) {           /* optional APG arrows between headers */
        var to = -1, n = btns.length;
        if (e.key === 'ArrowDown') to = (i + 1) % n;
        else if (e.key === 'ArrowUp') to = (i - 1 + n) % n;
        else if (e.key === 'Home') to = 0;
        else if (e.key === 'End') to = n - 1;
        if (to < 0) return;
        e.preventDefault();
        btns[to].focus();
      });
    });
    /* deep link: #faq-p3 opens that answer */
    var h = (location.hash || '').replace('#', '');
    if (/^faq-p\d+$/.test(h)) {
      var b = btns.filter(function (x) { return x.getAttribute('aria-controls') === h; })[0];
      if (b) setOpen(b, true);
    }
  }
})();
