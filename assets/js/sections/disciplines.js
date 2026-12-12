/* ==========================================================================
   disciplines.js — discipline links: live state + flow particles
   - .is-seen   : link has entered the viewport (tints + labels fade in after the draw-on)
   - .is-live   : the link is hovered or keyboard-focused -> micro-animations run (never on touch/scroll)
   - flow engine: particles (dashes / dots / pulses) travel along hidden <path class="fx-path">
                  with SVG transform attributes only; one rAF loop, runs only while a tile is live
   The line draw-on itself is core.js (data-draw). Nothing runs under prefers-reduced-motion
   except the static drawing. Never throws when the markup is absent.
   ========================================================================== */
PM.onReady(function () {
  var root = PM.qs('#disciplines');
  if (!root) return;
  var tiles = PM.qsa('.disc', root);
  if (!tiles.length) return;

  var NS = 'http://www.w3.org/2000/svg';
  var fine = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* arm the "fade in after draw" states (CSS only hides when this class is present) */
  tiles.forEach(function (t) { t.classList.add('is-armed'); });

  if ('IntersectionObserver' in window) {
    var seenIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-seen'); seenIO.unobserve(e.target); }
      });
    }, { threshold: 0.18 });
    tiles.forEach(function (t) { seenIO.observe(t); });
  } else {
    tiles.forEach(function (t) { t.classList.add('is-seen'); });
  }

  if (PM.reduce) return; /* static drawings, no hover animation */

  /* ------------------------------------------------------------ flow engine */
  var STEP = 1.5; /* sample spacing (user units) of the precomputed path tables */
  var active = [];  /* tiles currently animating (live or easing out) */

  function mk(tag, attrs) {
    var el = document.createElementNS(NS, tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }

  function buildParticle(kind) {
    if (kind === 'dot') return mk('circle', { r: 2.2 });
    if (kind === 'pulse') {
      var g = mk('g', {});
      [[0, 3.2, 1], [-5.5, 2.7, 0.6], [-10.5, 2.2, 0.38], [-15, 1.7, 0.22], [-19, 1.2, 0.12]].forEach(function (c) {
        g.appendChild(mk('circle', { cx: c[0], cy: 0, r: c[1], opacity: c[2] }));
      });
      return g;
    }
    return mk('rect', { x: -5.5, y: -0.8, width: 11, height: 1.6, rx: 0.8 }); /* dash */
  }

  function buildFlows(tile) {
    var flows = [];
    PM.qsa('.fx-path', tile).forEach(function (path) {
      var len = 0;
      try { len = path.getTotalLength(); } catch (e) { return; }
      if (!len) return;
      var kind = path.getAttribute('data-kind') || 'dash';
      var n = parseInt(path.getAttribute('data-n'), 10) || 4;
      var speed = parseFloat(path.getAttribute('data-speed')) || 40;
      var count = Math.ceil(len / STEP) + 2;
      var tbl = new Float32Array(count * 3);
      for (var i = 0; i < count; i++) {
        var l = Math.min(len, i * STEP);
        var p = path.getPointAtLength(l);
        var q = path.getPointAtLength(Math.min(len, l + 1));
        var p0 = path.getPointAtLength(Math.max(0, l - 1));
        tbl[i * 3] = p.x; tbl[i * 3 + 1] = p.y;
        tbl[i * 3 + 2] = Math.atan2(q.y - p0.y, q.x - p0.x) * 180 / Math.PI;
      }
      var host = path.parentNode;
      var layer = mk('g', { 'class': 'fx-flow' });
      host.insertBefore(layer, path.nextSibling);
      var els = [];
      for (var j = 0; j < n; j++) { var el = buildParticle(kind); el.setAttribute('opacity', 0); layer.appendChild(el); els.push(el); }
      var period = kind === 'pulse' ? len * 1.8 : len; /* a pulse rests between runs */
      flows.push({ len: len, period: period, tbl: tbl, count: count, speed: speed, els: els, n: n, off: 0, kind: kind });
      if (path.hasAttribute('data-sync')) tile.style.setProperty('--fx-dur', (period / speed).toFixed(2) + 's');
    });
    return flows;
  }

  function place(f) {
    for (var i = 0; i < f.n; i++) {
      var d = (f.off + i * f.period / f.n) % f.period;
      var el = f.els[i];
      if (d > f.len) { el.setAttribute('opacity', 0); continue; }
      var k = Math.min(f.count - 1, Math.round(d / STEP)) * 3;
      var t = d / f.len;
      var edge = f.kind === 'pulse' ? 0.04 : 0.09;
      var a = Math.min(1, t / edge, (1 - t) / edge);
      el.setAttribute('transform', 'translate(' + f.tbl[k].toFixed(2) + ' ' + f.tbl[k + 1].toFixed(2) + ') rotate(' + f.tbl[k + 2].toFixed(1) + ')');
      el.setAttribute('opacity', a < 0 ? 0 : a.toFixed(2));
    }
  }

  var raf = 0, last = 0;
  function frame(now) {
    raf = 0;
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    for (var i = active.length - 1; i >= 0; i--) {
      var t = active[i];
      var target = t.__live ? 1 : 0;
      t.__k += (target - t.__k) * Math.min(1, dt * (target ? 6 : 4));
      if (!t.__live && t.__k < 0.02) { t.__k = 0; active.splice(i, 1); continue; }
      t.__flows.forEach(function (f) {
        f.off = (f.off + f.speed * t.__k * dt) % f.period;
        place(f);
      });
    }
    if (active.length) raf = requestAnimationFrame(frame);
  }
  function kick() {
    if (!raf && active.length) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  function setLive(tile, on) {
    on = !!on;
    if (tile.__live === on) return;
    tile.__live = on;
    tile.classList.toggle('is-live', on);
    if (on) {
      if (!tile.__flows) tile.__flows = buildFlows(tile);
      if (tile.__flows.length) {
        if (tile.__k < 0.05) tile.__flows.forEach(function (f) { f.off = 0; place(f); });
        if (active.indexOf(tile) < 0) active.push(tile);
        kick();
      }
    } else if (tile.__flows && tile.__flows.length && active.indexOf(tile) < 0 && tile.__k > 0) {
      active.push(tile); kick();
    }
  }

  tiles.forEach(function (tile) {
    tile.__live = false; tile.__k = 0; tile.__flows = null;
    var hover = false, focus = false;
    function upd() { setLive(tile, hover || focus); }

    if (fine) {
      tile.addEventListener('pointerenter', function (e) { if (e.pointerType === 'touch') return; hover = true; upd(); });
      tile.addEventListener('pointerleave', function () { hover = false; upd(); });
    }
    tile.addEventListener('focusin', function (e) {
      var ok = true;
      try { ok = e.target.matches(':focus-visible'); } catch (err) { /* old browsers: treat as keyboard */ }
      if (ok) { focus = true; upd(); }
    });
    tile.addEventListener('focusout', function () { focus = false; upd(); });
  });
});
