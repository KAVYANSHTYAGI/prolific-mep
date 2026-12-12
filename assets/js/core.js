/* ==========================================================================
   core.js — Prolific MEP v2 · window.PM + the declarative motion API
   Loaded `defer` AFTER the vendor libs. Never throws when markup is absent.
   See docs/DESIGN.md §4 and docs/NOTES-foundation.md
   ========================================================================== */
(function () {
  'use strict';

  var w = window, d = document, html = d.documentElement;

  /* ---------------------------------------------------------------- helpers */
  function qs(sel, root) { return (root || d).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || d).querySelectorAll(sel)); }
  function num(v, fallback) { var n = parseFloat(v); return isNaN(n) ? fallback : n; }
  function safe(fn, label) {
    try { return fn(); } catch (e) { if (w.console && console.warn) console.warn('[PM] ' + (label || 'error') + ':', e); }
  }
  var mq = function (q) { return !!(w.matchMedia && w.matchMedia(q).matches); };

  var reduce = mq('(prefers-reduced-motion: reduce)');
  var finePointer = mq('(hover: hover) and (pointer: fine)');
  var isTouch = !finePointer;

  html.classList.add('js');
  if (reduce) html.classList.add('reduce');
  if (isTouch) html.classList.add('is-touch');

  /* ------------------------------------------------------------------- PM */
  var queue = [];
  var ready = false;
  var PM = w.PM = {
    gsap: w.gsap || null,
    ScrollTrigger: w.ScrollTrigger || null,
    SplitText: w.SplitText || null,
    Flip: w.Flip || null,
    Observer: w.Observer || null,
    reduce: reduce,
    isTouch: isTouch,
    lenis: null,
    qs: qs,
    qsa: qsa,
    onReady: function (fn) {
      if (typeof fn !== 'function') return;
      if (ready) safe(fn, 'onReady callback'); else queue.push(fn);
    },
    /* re-wire the data- attributes inside a freshly inserted subtree */
    scan: function (root) { wireMotion(root || d); },
    /* debounced ScrollTrigger.refresh() */
    refresh: refresh,
    /* smooth-scroll helper that works with or without Lenis */
    scrollTo: function (target, opts) { scrollToTarget(target, opts); }
  };

  var gsap = w.gsap, ScrollTrigger = w.ScrollTrigger, SplitText = w.SplitText, DrawSVGPlugin = w.DrawSVGPlugin;
  var hasGsap = !!(gsap && ScrollTrigger);

  if (!hasGsap) {
    /* vendor libs failed: show everything, keep the non-GSAP features alive */
    html.classList.remove('js');
    html.classList.add('no-gsap');
  } else {
    safe(function () {
      var plugins = [ScrollTrigger, SplitText, DrawSVGPlugin, w.Flip, w.Observer].filter(Boolean);
      gsap.registerPlugin.apply(gsap, plugins);
      ScrollTrigger.config({ ignoreMobileResize: true });
    }, 'registerPlugin');
  }

  var refreshTimer;
  function refresh() {
    if (!hasGsap) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(function () { safe(function () { ScrollTrigger.sort(); ScrollTrigger.refresh(); }, 'refresh'); }, 80);
  }

  /* ------------------------------------------------------------ Lenis smooth */
  function initLenis() {
    if (!hasGsap || reduce || isTouch || typeof w.Lenis !== 'function') return;
    safe(function () {
      var lenis = new w.Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 1 });
      PM.lenis = lenis;
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
      gsap.ticker.lagSmoothing(0);
    }, 'lenis');
  }

  function headerOffset() {
    /* fixed value: the pill's resting bottom (header-h) + breathing room; independent of the hidden/shown state */
    var hh = parseFloat(getComputedStyle(html).getPropertyValue('--header-h')) || 68;
    return Math.round(hh + 16);
  }
  function scrollToTarget(target, opts) {
    opts = opts || {};
    var el = typeof target === 'string' ? qs(target) : (target && typeof target === 'object' ? target : null);
    var top = typeof target === 'number' ? target : null;
    if (!el && top === null) return;
    if (PM.lenis) {
      PM.lenis.scrollTo(el || top, { offset: el ? -headerOffset() + 16 : 0, duration: opts.duration || 1.3, immediate: !!opts.immediate });
    } else if (el) {
      var y = el.getBoundingClientRect().top + w.pageYOffset - headerOffset() + 16;
      w.scrollTo({ top: y, behavior: (reduce || opts.immediate) ? 'auto' : 'smooth' });
    } else {
      w.scrollTo({ top: top, behavior: (reduce || opts.immediate) ? 'auto' : 'smooth' });
    }
  }

  /* in-page anchors (works with Lenis; native smooth otherwise) */
  function initAnchors() {
    d.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest('a[href*="#"]');
      if (!a) return;
      var url;
      try { url = new URL(a.href, location.href); } catch (err) { return; }
      if (url.origin !== location.origin || url.pathname !== location.pathname || !url.hash || url.hash === '#') return;
      var target = qs(url.hash.replace(/[^#\w\-:.%]/g, ''));
      if (!target) return;
      e.preventDefault();
      scrollToTarget(target);
      if (history.pushState) history.pushState(null, '', url.hash);
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      safe(function () { target.focus({ preventScroll: true }); });
    });
  }

  /* ---------------------------------------------------------------- header */
  var header, pill, burger, menu;

  var SCHEME_SEL = '[data-theme], .section--ink, .section--paper, .section--paper-2, .section--orange, .site-footer';
  function schemeOf(el) {
    var t = el.getAttribute('data-theme');
    if (t === 'dark' || t === 'light') return t;
    if (el.classList.contains('section--ink') || el.classList.contains('site-footer') || el.classList.contains('surface--ink')) return 'dark';
    return 'light';
  }
  var schemeEls = [];
  function collectSchemeEls() { schemeEls = qsa(SCHEME_SEL).filter(function (el) { return !header || !header.contains(el); }); }

  var lastScheme = '';
  function updateScheme() {
    if (!header) return;
    var probe = pill ? pill.getBoundingClientRect().top + pill.offsetHeight / 2 : 40;
    var scheme = 'dark', found = false;
    for (var i = 0; i < schemeEls.length; i++) {
      var r = schemeEls[i].getBoundingClientRect();
      if (r.top <= probe && r.bottom > probe) { scheme = schemeOf(schemeEls[i]); found = true; }
    }
    if (!found && schemeEls.length) scheme = schemeOf(schemeEls[0]) === 'dark' && w.pageYOffset < 10 ? 'dark' : 'light';
    if (scheme !== lastScheme) { lastScheme = scheme; header.setAttribute('data-scheme', scheme); }
  }

  function initHeader() {
    header = qs('.site-header');
    pill = qs('.site-header__pill');
    burger = qs('.burger');
    menu = qs('#mobile-menu');
    if (!header) return;

    collectSchemeEls();

    /* aria-current from body[data-page] */
    var page = d.body.getAttribute('data-page');
    qsa('[data-nav]').forEach(function (a) {
      if (a.getAttribute('data-nav') === page) a.setAttribute('aria-current', 'page');
    });

    /* scroll: scheme + hide/show */
    var lastY = w.pageYOffset, ticking = false;
    function onScroll() {
      ticking = false;
      var y = w.pageYOffset;
      var dy = y - lastY;
      header.classList.toggle('is-scrolled', y > 24);
      if (!menuOpen) {
        if (y > 240 && dy > 5) header.classList.add('is-hidden');
        else if (dy < -5 || y < 120) header.classList.remove('is-hidden');
      }
      if (Math.abs(dy) > 0) lastY = y;
      updateScheme();
    }
    function req() { if (!ticking) { ticking = true; w.requestAnimationFrame(onScroll); } }
    w.addEventListener('scroll', req, { passive: true });
    w.addEventListener('resize', function () { collectSchemeEls(); req(); }, { passive: true });
    updateScheme();
    onScroll();
    /* layout shifts (fonts/images) move sections — re-probe */
    w.addEventListener('load', function () { collectSchemeEls(); updateScheme(); });

    initMenu();
  }

  /* ------------------------------------------------------------ mobile menu */
  var menuOpen = false;
  var lockedEls = [];
  function initMenu() {
    if (!burger || !menu) return;
    var links = qsa('a', menu);
    var lastFocus = null;

    function setInert(on) {
      lockedEls.forEach(function (el) {
        if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert');
      });
    }
    lockedEls = qsa('main, .site-footer, .float-actions, .bottom-bar');

    function open() {
      if (menuOpen) return;
      menuOpen = true;
      lastFocus = d.activeElement;
      menu.removeAttribute('inert');
      menu.classList.add('is-open');
      header.classList.add('menu-open');
      header.classList.remove('is-hidden');
      burger.setAttribute('aria-expanded', 'true');
      burger.setAttribute('aria-label', 'Close menu');
      html.classList.add('no-scroll');
      if (PM.lenis) PM.lenis.stop();
      setInert(true);
      /* focus first link once the overlay is visible */
      setTimeout(function () { var f = links[0]; if (f) f.focus({ preventScroll: true }); }, 60);
    }
    function close(returnFocus) {
      if (!menuOpen) return;
      menuOpen = false;
      menu.classList.remove('is-open');
      header.classList.remove('menu-open');
      burger.setAttribute('aria-expanded', 'false');
      burger.setAttribute('aria-label', 'Open menu');
      html.classList.remove('no-scroll');
      if (PM.lenis) PM.lenis.start();
      setInert(false);
      setTimeout(function () { if (!menuOpen) menu.setAttribute('inert', ''); }, 800);
      if (returnFocus !== false) { try { burger.focus({ preventScroll: true }); } catch (e) {} }
      updateScheme();
    }
    PM.menu = { open: open, close: close, isOpen: function () { return menuOpen; } };

    menu.setAttribute('inert', '');
    burger.addEventListener('click', function () { menuOpen ? close() : open(); });
    links.forEach(function (a) { a.addEventListener('click', function () { close(false); }); });

    d.addEventListener('keydown', function (e) {
      if (!menuOpen) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      /* focus trap: logo, burger, menu links */
      var logo = qs('.brand', header);
      var set = [logo, burger].concat(links).filter(Boolean);
      var first = set[0], last = set[set.length - 1];
      var active = d.activeElement;
      if (e.shiftKey && (active === first || !set.includes(active))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (active === last || !set.includes(active))) { e.preventDefault(); first.focus(); }
    });
    w.matchMedia('(min-width: 900px)').addEventListener('change', function (e) { if (e.matches) close(false); });
  }

  /* ---------------------------------------------- back to top + year + sheet */
  function initMisc() {
    qsa('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });

    var SHEETS = {
      index: 'A-101 / Home', services: 'A-201 / Services', projects: 'A-301 / Projects',
      about: 'A-401 / About', kit: 'K-101 / Kit', insights: 'A-501 / Insights', software: 'A-601 / Software', contact: 'A-701 / Contact'
    };
    var page = d.body.getAttribute('data-page');
    qsa('[data-sheet]').forEach(function (el) { if (SHEETS[page]) el.textContent = SHEETS[page]; });

    /* phones: hide floating buttons while the footer is on screen so nothing covers footer links */
    var fa = qs('.float-actions'), ft = qs('.site-footer');
    if (fa && ft && 'IntersectionObserver' in w) {
      new IntersectionObserver(function (es) { fa.classList.toggle('is-over-footer', es[0].isIntersecting); }, { rootMargin: '0px 0px -120px 0px' }).observe(ft);
    }

    var btn = qs('.to-top');
    if (btn) {
      var ring = qs('.to-top__ring circle', btn);
      var C = 0;
      if (ring) { var r = num(ring.getAttribute('r'), 21); C = 2 * Math.PI * r; ring.style.strokeDasharray = C; ring.style.strokeDashoffset = C; }
      var ticking = false;
      var upd = function () {
        ticking = false;
        var y = w.pageYOffset, max = Math.max(1, d.documentElement.scrollHeight - w.innerHeight);
        btn.classList.toggle('is-visible', y > 700);
        if (ring) ring.style.strokeDashoffset = C * (1 - Math.min(1, y / max));
      };
      w.addEventListener('scroll', function () { if (!ticking) { ticking = true; w.requestAnimationFrame(upd); } }, { passive: true });
      upd();
      btn.addEventListener('click', function () { scrollToTarget(0); });
    }
  }

  /* ---------------------------------------------------------- custom cursor */
  function initCursor() {
    if (isTouch || reduce || !hasGsap) return;
    var dot = d.createElement('div'), ring = d.createElement('div'), label = d.createElement('div');
    dot.className = 'cursor__dot'; ring.className = 'cursor__ring'; label.className = 'cursor__label';
    [dot, ring, label].forEach(function (n) { n.setAttribute('aria-hidden', 'true'); n.appendChild(d.createElement('i')); });
    var labelText = label.firstChild;
    var host = d.createElement('div'); host.className = 'cursor'; host.setAttribute('aria-hidden', 'true');
    host.appendChild(ring); host.appendChild(dot); host.appendChild(label);
    d.body.appendChild(host);

    var dx = gsap.quickTo(dot, 'x', { duration: 0.08, ease: 'none' });
    var dy = gsap.quickTo(dot, 'y', { duration: 0.08, ease: 'none' });
    var rx = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3.out' });
    var ry = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3.out' });
    var lx = gsap.quickTo(label, 'x', { duration: 0.45, ease: 'power3.out' });
    var ly = gsap.quickTo(label, 'y', { duration: 0.45, ease: 'power3.out' });

    var shown = false;
    function show() { if (!shown) { shown = true; html.classList.add('has-cursor'); } }
    w.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (!shown) { gsap.set([dot, ring, label], { x: e.clientX, y: e.clientY }); show(); }
      dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY); lx(e.clientX); ly(e.clientY);
    }, { passive: true });
    d.addEventListener('mouseleave', function () { html.classList.remove('has-cursor'); shown = false; });
    d.addEventListener('mousedown', function () { host.classList.add('is-down'); });
    d.addEventListener('mouseup', function () { host.classList.remove('is-down'); });

    var LINKY = 'a, button, [role="button"], summary, label, [data-magnetic], .chip';
    var TEXTY = 'input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=submit]), textarea, select, [contenteditable="true"]';
    d.addEventListener('mouseover', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var cur = t.closest('[data-cursor]');
      host.classList.toggle('has-label', !!cur);
      if (cur) labelText.textContent = cur.getAttribute('data-cursor') || '';
      host.classList.toggle('is-link', !cur && !!t.closest(LINKY));
      host.classList.toggle('is-text', !!t.closest(TEXTY));
    });
  }

  /* ============================================================ MOTION API */
  var REVEAL_FROM = {
    up: { y: 44, opacity: 0 },
    fade: { opacity: 0 },
    left: { x: -56, opacity: 0 },
    right: { x: 56, opacity: 0 },
    scale: { scale: 0.94, opacity: 0 },
    mask: { clipPath: 'inset(0 0 100% 0)' },
    line: { scaleX: 0, opacity: 1 }
  };
  function revealFrom(el) {
    var v = el.getAttribute('data-reveal') || 'up';
    return Object.assign({}, REVEAL_FROM[v] || REVEAL_FROM.up);
  }
  function revealTo(el) {
    var v = el.getAttribute('data-reveal') || 'up';
    var t = { opacity: 1, y: 0, x: 0, scale: 1, duration: v === 'mask' ? 1.25 : v === 'line' ? 1.1 : 0.95, ease: v === 'mask' ? 'power4.inOut' : 'power3.out' };
    if (v === 'mask') { t.clipPath = 'inset(0 0 0% 0)'; delete t.opacity; delete t.y; delete t.x; delete t.scale; }
    if (v === 'fade') { delete t.y; delete t.x; delete t.scale; }
    if (v === 'line') { delete t.y; delete t.x; delete t.scale; }
    if (v === 'line') { t.scaleX = 1; t.transformOrigin = 'left center'; }
    return t;
  }
  function finishReveal(el) {
    el.classList.add('is-in');
    gsap.set(el, { clearProps: 'transform,opacity,clipPath,scale,translate' });
  }

  function wireReveal(root) {
    /* stagger groups first, so their children are claimed */
    qsa('[data-stagger]', root).forEach(function (parent) {
      if (parent.__pmStagger) return;
      parent.__pmStagger = true;
      var kids = qsa('[data-reveal]', parent).filter(function (k) { return k.closest('[data-stagger]') === parent && !k.__pmReveal; });
      if (!kids.length) return;
      var step = num(parent.getAttribute('data-stagger'), 0.08);
      kids.forEach(function (k) { k.__pmReveal = true; });
      var tl = gsap.timeline({ scrollTrigger: { trigger: parent, start: 'top 86%', toggleActions: 'play none none none' } });
      kids.forEach(function (k, i) {
        var to = revealTo(k);
        to.onComplete = function () { finishReveal(k); };
        tl.fromTo(k, revealFrom(k), to, i * step + num(k.getAttribute('data-delay'), 0));
      });
    });

    qsa('[data-reveal]', root).forEach(function (el) {
      if (el.__pmReveal) return;
      el.__pmReveal = true;
      safe(function () {
      var to = revealTo(el);
      to.delay = num(el.getAttribute('data-delay'), 0);
      to.scrollTrigger = { trigger: el, start: el.getAttribute('data-reveal-start') || 'top 88%', toggleActions: 'play none none none' };
      to.onComplete = function () { finishReveal(el); };
      gsap.fromTo(el, revealFrom(el), to);
      }, 'reveal item');
    });
  }

  /* ---- SplitText ------------------------------------------------------- */
  var fontsReady = (function () {
    if (!d.fonts || !d.fonts.ready) return Promise.resolve();
    return Promise.race([d.fonts.ready, new Promise(function (res) { setTimeout(res, 2500); })]);
  })();

  function wireSplit(root) {
    if (!SplitText) { qsa('[data-split]', root).forEach(function (el) { el.classList.add('is-split-ready'); }); return; }
    var els = qsa('[data-split]', root).filter(function (el) { return !el.__pmSplit; });
    if (!els.length) return;
    els.forEach(function (el) { el.__pmSplit = true; });
    fontsReady.then(function () {
      els.forEach(function (el) {
        safe(function () {
          var mode = el.getAttribute('data-split') || 'lines';
          var played = false;
          var delay = num(el.getAttribute('data-delay'), 0);
          var type = mode === 'chars' ? 'lines,words,chars' : mode === 'words' ? 'lines,words' : 'lines';
          SplitText.create(el, {
            type: type,
            mask: 'lines',
            linesClass: 'pmline', wordsClass: 'pmword', charsClass: 'pmchar',
            autoSplit: true,
            onSplit: function (self) {
              var targets = mode === 'chars' ? self.chars : mode === 'words' ? self.words : self.lines;
              el.classList.add('is-split-ready');
              if (played) return;           /* resize after the reveal: leave text in place */
              gsap.set(targets, { yPercent: 118 });
              return gsap.to(targets, {
                yPercent: 0, duration: mode === 'chars' ? 0.9 : 1.1, ease: 'power4.out', delay: delay,
                stagger: mode === 'chars' ? 0.018 : mode === 'words' ? 0.05 : 0.11,
                scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none none' },
                onStart: function () { played = true; },
                onComplete: function () { played = true; el.classList.add('is-in'); }
              });
            }
          });
        }, 'split');
        el.classList.add('is-split-ready'); /* safety: never leave a headline hidden if the split threw */
      });
      refresh();
    });
  }

  /* ---- counters --------------------------------------------------------- */
  function wireCount(root) {
    qsa('[data-count]', root).forEach(function (el) {
      if (el.__pmCount) return;
      el.__pmCount = true;
      var target = num(el.getAttribute('data-count'), 0);
      var dec = Math.max(0, parseInt(el.getAttribute('data-decimals') || '0', 10) || 0);
      var prefix = el.getAttribute('data-prefix') || '';
      var suffix = el.getAttribute('data-suffix') || '';
      var group = el.hasAttribute('data-group');
      function fmt(v) {
        var s = group
          ? v.toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec })
          : v.toFixed(dec);
        return prefix + s + suffix;
      }
      el.textContent = fmt(target);
      if (reduce || !hasGsap) return;
      var o = { v: 0 };
      el.textContent = fmt(0);
      var fired = false;
      ScrollTrigger.create({
        trigger: el, start: 'top 92%',
        onEnter: function () {
          if (fired) return; fired = true;
          gsap.to(o, {
            v: target, duration: num(el.getAttribute('data-duration'), 1.9), ease: 'power2.out',
            delay: num(el.getAttribute('data-delay'), 0),
            onUpdate: function () { el.textContent = fmt(o.v); },
            onComplete: function () { el.textContent = fmt(target); }
          });
        }
      });
    });
  }

  /* ---- DrawSVG ---------------------------------------------------------- */
  var SHAPES = 'path,line,polyline,polygon,rect,ellipse,circle';
  function wireDraw(root) {
    var all = qsa('[data-draw]', root).filter(function (el) { return !el.__pmDraw; });
    if (!all.length) return;
    if (reduce || !DrawSVGPlugin) { all.forEach(function (el) { el.__pmDraw = true; el.classList.add('is-drawn'); }); return; }
    /* group per owning <svg> so one trigger drives one drawing */
    var groups = new Map();
    all.forEach(function (el) {
      el.__pmDraw = true;
      var svg = el.ownerSVGElement || (el.tagName.toLowerCase() === 'svg' ? el : null);
      if (!svg) { el.classList.add('is-drawn'); return; }
      if (!groups.has(svg)) groups.set(svg, []);
      groups.get(svg).push(el);
    });
    groups.forEach(function (els, svg) {
      safe(function () {
        var items = [];
        els.forEach(function (el) {
          var shapes = el.matches(SHAPES) ? [el] : qsa(SHAPES, el);
          shapes.forEach(function (s) {
            items.push({
              el: s, host: el,
              dur: num(el.getAttribute('data-draw-dur'), 1.6),
              delay: num(el.getAttribute('data-draw-delay'), 0)
            });
          });
        });
        var primed = [];
        items.forEach(function (it) {
          try { gsap.set(it.el, { drawSVG: '0%' }); primed.push(it); } catch (e) { /* zero-length shape */ }
        });
        els.forEach(function (el) { el.classList.add('is-drawn'); });
        var trig = svg.getAttribute('data-draw-trigger');
        var tl = gsap.timeline({ scrollTrigger: { trigger: trig ? qs(trig) || svg : svg, start: 'top 88%', toggleActions: 'play none none none' } });
        primed.forEach(function (it) {
          tl.to(it.el, { drawSVG: '100%', duration: it.dur, ease: 'power2.inOut', onComplete: function () { gsap.set(it.el, { clearProps: 'strokeDasharray,strokeDashoffset' }); } }, it.delay);
        });
      }, 'draw');
    });
  }

  /* ---- parallax --------------------------------------------------------- */
  function wireParallax(root) {
    if (reduce) return;
    qsa('[data-parallax]', root).forEach(function (el) {
      if (el.__pmPar) return;
      el.__pmPar = true;
      var speed = num(el.getAttribute('data-parallax'), 0.15);
      var span = function () { return w.innerHeight + el.offsetHeight; };
      gsap.fromTo(el,
        { y: function () { return -speed * span() / 2; } },
        {
          y: function () { return speed * span() / 2; }, ease: 'none',
          scrollTrigger: { trigger: el.parentElement || el, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true }
        });
    });
  }

  /* ---- magnetic --------------------------------------------------------- */
  var magnets = [];
  var magnetBound = false;
  function wireMagnetic(root) {
    if (isTouch || reduce) return;
    qsa('[data-magnetic]', root).forEach(function (el) {
      if (el.__pmMag) return;
      el.__pmMag = true;
      magnets.push({
        el: el,
        s: num(el.getAttribute('data-magnetic'), 0.35),
        xTo: gsap.quickTo(el, 'x', { duration: 0.9, ease: 'elastic.out(1,0.45)' }),
        yTo: gsap.quickTo(el, 'y', { duration: 0.9, ease: 'elastic.out(1,0.45)' }),
        on: false
      });
    });
    if (magnetBound || !magnets.length) return;
    magnetBound = true;
    var ticking = false, px = 0, py = 0;
    w.addEventListener('pointermove', function (e) {
      px = e.clientX; py = e.clientY;
      if (ticking) return;
      ticking = true;
      w.requestAnimationFrame(function () {
        ticking = false;
        magnets.forEach(function (m) {
          if (!m.el.isConnected) return;
          var r = m.el.getBoundingClientRect();
          var cx = r.left + r.width / 2 - (gsap.getProperty(m.el, 'x') || 0);
          var cy = r.top + r.height / 2 - (gsap.getProperty(m.el, 'y') || 0);
          var hw = r.width / 2 + 80, hh = r.height / 2 + 80;
          var near = Math.abs(px - cx) < hw && Math.abs(py - cy) < hh;
          if (near) { m.on = true; m.xTo((px - cx) * m.s); m.yTo((py - cy) * m.s); }
          else if (m.on) { m.on = false; m.xTo(0); m.yTo(0); }
        });
      });
    }, { passive: true });
  }

  /* ---- tilt ------------------------------------------------------------- */
  function wireTilt(root) {
    if (isTouch || reduce) return;
    qsa('[data-tilt]', root).forEach(function (el) {
      /* motion only on interactive elements (links / buttons): static figures and cards stay still */
      if (el.__pmTilt || !el.matches('a,button,[role="button"]')) return;
      el.__pmTilt = true;
      var max = Math.min(4, num(el.getAttribute('data-tilt'), 4));
      gsap.set(el, { transformPerspective: 900 });
      var rx = gsap.quickTo(el, 'rotationX', { duration: 0.6, ease: 'power3.out' });
      var ry = gsap.quickTo(el, 'rotationY', { duration: 0.6, ease: 'power3.out' });
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        ry(x * 2 * max); rx(-y * 2 * max);
      });
      el.addEventListener('pointerleave', function () { rx(0); ry(0); });
    });
  }

  /* prefers-reduced-motion: no animation at all — everything simply shows */
  function wireReduced(root) {
    qsa('[data-reveal]', root).forEach(function (el) { el.classList.add('is-in'); });
    qsa('[data-split]', root).forEach(function (el) { el.classList.add('is-split-ready', 'is-in'); });
    qsa('[data-draw]', root).forEach(function (el) { el.classList.add('is-drawn'); });
    wireCount(root);
  }

  function wireMotion(root) {
    root = root || d;
    if (reduce) { wireReduced(root); return; }
    if (!hasGsap) return;
    safe(function () { wireReveal(root); }, 'reveal');
    safe(function () { wireSplit(root); }, 'split');
    safe(function () { wireCount(root); }, 'count');
    safe(function () { wireDraw(root); }, 'draw');
    safe(function () { wireParallax(root); }, 'parallax');
    safe(function () { wireMagnetic(root); }, 'magnetic');
    safe(function () { wireTilt(root); }, 'tilt');
  }

  /* ================================================================= init */
  function init() {
    safe(initLenis, 'lenis');
    safe(initHeader, 'header');
    safe(initAnchors, 'anchors');
    safe(initMisc, 'misc');
    safe(initCursor, 'cursor');
    if (hasGsap) {
      safe(function () { wireMotion(d); }, 'motion');
      safe(function () { ScrollTrigger.sort(); }, 'sort');
      /* positions are only right once fonts + images have settled */
      fontsReady.then(refresh);
      if (d.readyState === 'complete') refresh();
      else w.addEventListener('load', function () { refresh(); handleHash(); });
    }
    ready = true;
    var q = queue.slice(); queue.length = 0;
    q.forEach(function (fn) { safe(fn, 'onReady callback'); });
  }

  function handleHash() {
    if (!location.hash || location.hash === '#') return;
    var t = null;
    try { t = qs(location.hash); } catch (e) { return; }
    if (t) setTimeout(function () { scrollToTarget(t, { immediate: true }); }, 60);
  }

  /* wait for the DOM only if somehow evaluated early (defer guarantees parsed) */
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init);
  else init();
})();
