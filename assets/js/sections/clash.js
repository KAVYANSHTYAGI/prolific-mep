/* ==========================================================================
   clash.js — A-103 · before/after "clash coordination" slider
   - Real drag (pointer events, touch-friendly), role="slider" keyboard support
   - Live counter + clash register follow the reveal edge
   - One auto-demo sweep when first scrolled into view (cancelled by any user input)
   - Only clip-path / transform are written per frame; all listeners are removed on pagehide
   Static comparison (no JS / reduced motion) is pure CSS — this script then does nothing.
   ========================================================================== */
(function () {
  'use strict';
  if (!window.PM) return;

  PM.onReady(function () {
    var root = PM.qs('#clash');
    if (!root) return;
    var stage = PM.qs('#clash-stage', root);
    var before = stage && PM.qs('.clash__pane--before', stage);
    var handle = stage && PM.qs('#clash-handle', stage);
    var grip = stage && PM.qs('#clash-grip', stage);
    var out = PM.qs('#clash-n', root);
    if (!stage || !before || !handle || !grip) return;

    var html = document.documentElement;
    var live = html.classList.contains('js') && !PM.reduce;
    if (!live) return;                                   /* static side-by-side, handled by CSS */

    var gsap = PM.gsap, ScrollTrigger = PM.ScrollTrigger;
    var ac = new AbortController();
    var sig = { signal: ac.signal };

    /* ---- data: clash marks (x in % of the drawing) + register rows ------------------ */
    var marks = PM.qsa('.clash__mark', stage).map(function (el) {
      return { n: parseInt(el.getAttribute('data-clash'), 10), pct: parseFloat(el.getAttribute('data-x')) || 0, vis: null };
    });
    var rows = {};
    PM.qsa('.clash__reg li', root).forEach(function (li) {
      rows[li.getAttribute('data-clash')] = { li: li, st: PM.qs('.clash__st', li) };
      li.setAttribute('data-live', '');
    });
    var total = marks.length;

    /* ---- state ------------------------------------------------------------------- */
    var W = 0, M = 28;                  /* stage width, margin so the knob never leaves the stage */
    var v = 50;                         /* 0..100  (0 = all "after", 100 = all "before") */
    var count = -1, lastNow = -1;
    var interacted = false, demoDone = false, dragging = false;
    var tween = null, demo = null, trig = null;
    var anim = { v: v };

    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function xOf(val) { return M + (W - 2 * M) * val / 100; }
    function vOf(clientX) {
      var r = stage.getBoundingClientRect();
      return (clientX - r.left - M) / Math.max(1, (W - 2 * M)) * 100;
    }
    function clamp(n) { return n < 0 ? 0 : n > 100 ? 100 : n; }

    function render() {
      var x = xOf(v);
      before.style.clipPath = 'inset(0 ' + (W - x).toFixed(1) + 'px 0 0)';
      handle.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';

      var c = 0;
      for (var i = 0; i < marks.length; i++) {
        var mk = marks[i];
        var vis = (mk.pct * W / 100) < x;
        if (vis) c++;
        if (vis !== mk.vis) {
          mk.vis = vis;
          var row = rows[mk.n];
          if (row) {
            row.li.classList.toggle('is-resolved', !vis);
            if (row.st) row.st.textContent = vis ? row.st.getAttribute('data-open') : row.st.getAttribute('data-done');
          }
        }
      }
      var now = Math.round(v);
      if (c !== count) {
        count = c;
        if (out) {
          out.textContent = pad(c);
          out.setAttribute('data-state', c ? 'open' : 'clear');
          if (out.animate && !PM.reduce) out.animate([{ transform: 'translateY(.12em)', opacity: .35 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.16,1,.3,1)' });
        }
        grip.setAttribute('aria-valuetext', c + ' of ' + total + ' clashes visible');
      }
      if (now !== lastNow) { lastNow = now; grip.setAttribute('aria-valuenow', String(now)); }
    }

    function setV(next) { v = anim.v = clamp(next); render(); }

    function killTween() { if (tween) { tween.kill(); tween = null; } }
    function tweenTo(target, dur) {
      killTween();
      target = clamp(target);
      if (!gsap || PM.reduce) { setV(target); return; }
      anim.v = v;
      tween = gsap.to(anim, { v: target, duration: dur || 0.45, ease: 'power3.out', onUpdate: function () { v = anim.v; render(); } });
    }

    function measure() {
      W = stage.clientWidth || window.innerWidth;
      M = Math.min(28, Math.max(20, Math.round(W * 0.08)));
    }

    /* ---- first user input stops the demo ------------------------------------------- */
    function touched() {
      if (interacted) return;
      interacted = true;
      root.classList.add('is-touched');
      if (demo) { demo.kill(); demo = null; }
    }

    /* ---- pointer drag ----------------------------------------------------------------- */
    var pid = null, pending = false, sx = 0, sy = 0, grab = 0;

    function begin(e, fromGrip) {
      dragging = true;
      pending = false;
      killTween();
      stage.classList.add('is-dragging');
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ }
      if (fromGrip) { grab = xOf(v) - e.clientX + stage.getBoundingClientRect().left; setV(vOf(e.clientX + grab)); }
      else { grab = 0; tweenTo(vOf(e.clientX), 0.35); }
    }
    function end() {
      if (pid === null) return;
      var id = pid; pid = null; pending = false;
      if (dragging) { dragging = false; stage.classList.remove('is-dragging'); }
      try { if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id); } catch (err) { /* ignore */ }
    }

    stage.addEventListener('pointerdown', function (e) {
      if (e.button > 0 || pid !== null) return;
      touched();
      pid = e.pointerId;
      var fromGrip = !!(e.target.closest && e.target.closest('#clash-grip'));
      if (e.pointerType === 'mouse' || fromGrip) {
        begin(e, fromGrip);
        if (fromGrip) { try { grip.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
      } else {                                           /* touch / pen on the drawing: wait for intent so vertical scroll still works */
        pending = true; sx = e.clientX; sy = e.clientY;
      }
    }, sig);

    stage.addEventListener('pointermove', function (e) {
      if (e.pointerId !== pid) return;
      if (pending) {
        var dx = Math.abs(e.clientX - sx), dy = Math.abs(e.clientY - sy);
        if (dx > 6 && dx > dy) begin(e, false);
        else if (dy > 10) { pending = false; pid = null; }
        return;
      }
      if (dragging) { killTween(); setV(vOf(e.clientX + grab)); }
    }, sig);

    stage.addEventListener('pointerup', function (e) {
      if (e.pointerId !== pid) return;
      if (pending) tweenTo(vOf(e.clientX), 0.5);       /* tap = jump */
      end();
    }, sig);
    stage.addEventListener('pointercancel', function (e) { if (e.pointerId === pid) end(); }, sig);
    stage.addEventListener('lostpointercapture', function (e) { if (e.pointerId === pid) end(); }, sig);

    /* ---- keyboard (role="slider") ------------------------------------------------------ */
    grip.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 12 : 4, t;
      switch (e.key) {
        case 'ArrowLeft': case 'ArrowDown': t = v - step; break;
        case 'ArrowRight': case 'ArrowUp': t = v + step; break;
        case 'PageDown': t = v - 12; break;
        case 'PageUp': t = v + 12; break;
        case 'Home': t = 0; break;
        case 'End': t = 100; break;
        default: return;
      }
      e.preventDefault();
      touched();
      tweenTo(t, 0.22);
    }, sig);
    grip.addEventListener('focus', touched, sig);

    /* ---- measure + keep sized ---------------------------------------------------------- */
    measure();
    render();
    var ro = null;
    if ('ResizeObserver' in window) {
      ro = new ResizeObserver(function () { measure(); render(); });
      ro.observe(stage);
    } else {
      window.addEventListener('resize', function () { measure(); render(); }, sig);
    }

    /* pause the pulsing marks while the section is off-screen */
    var io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (es) {
        root.classList.toggle('is-idle', !es[es.length - 1].isIntersecting);
      }, { rootMargin: '80px 0px' });
      io.observe(stage);
    }

    /* ---- auto-demo: one sweep right -> left, then rest mid-way ----------------------------- */
    function runDemo() {
      if (interacted || demoDone || !gsap) return;
      demoDone = true;
      killTween();
      anim.v = v;
      var tick = function () { v = anim.v; render(); };
      demo = gsap.timeline({ delay: 0.35, onComplete: function () { demo = null; } })
        .to(anim, { v: 96, duration: 1.7, ease: 'power2.inOut', onUpdate: tick })
        .to(anim, { v: 4, duration: 2.7, ease: 'power2.inOut', onUpdate: tick }, '+=0.3')
        .to(anim, { v: 56, duration: 1.3, ease: 'power3.out', onUpdate: tick }, '+=0.25');
    }
    if (gsap && ScrollTrigger) {
      trig = ScrollTrigger.create({ trigger: stage, start: 'top 68%', onEnter: runDemo });
    }

    /* ---- teardown (not on bfcache restore) ----------------------------------------------- */
    function destroy() {
      ac.abort();
      if (ro) ro.disconnect();
      if (io) io.disconnect();
      killTween();
      if (demo) demo.kill();
      if (trig) trig.kill();
    }
    window.addEventListener('pagehide', function (e) { if (!e.persisted) destroy(); }, sig);
  });
})();
