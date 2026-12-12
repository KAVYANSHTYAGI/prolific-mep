/* ==========================================================================
   hero.js — building-section drawing: intro timeline · layer toggles ·
   crosshair readout · tag callouts · ambient flow · scroll polish.
   Markup: src/sections/home-hero.html  ·  Styles: assets/css/sections/hero.css
   Public hooks: PM.hero = { replay(), setLayer(name,on), showAll(), isolate(name|null), layers }
   ========================================================================== */
(function () {
  'use strict';
  if (!window.PM) return;

  PM.onReady(function () {
    var root = PM.qs('#hero');
    var svg = root && PM.qs('#hero-svg', root);
    if (!root || !svg) return;

    var gsap = PM.gsap, ST = PM.ScrollTrigger;
    var reduce = PM.reduce;
    var stage = PM.qs('.hero__stage', root);
    var figure = PM.qs('.hero__figure', root);
    var copy = PM.qs('.hero__copy', root);
    var bg = PM.qs('.hero__bg', root);
    var tip = PM.qs('.hero__tip', root);
    var callout = PM.qs('#hero-callout', root);
    var chips = PM.qsa('[data-layer-toggle]', root);
    var allBtn = PM.qs('[data-layers-all]', root);
    var ping = PM.qs('.ping', svg);
    var xh = PM.qs('.xh', svg);

    var KEYS = ['hvac', 'elec', 'plumb', 'fire'];
    var NAMES = { hvac: 'HVAC', elec: 'Electrical', plumb: 'Plumbing', fire: 'Fire' };
    var layers = {};
    KEYS.forEach(function (k) { layers[k] = PM.qs('[data-layer="' + k + '"]', svg); });
    var structEl = PM.qs('[data-layer="struct"]', svg);

    /* ---- copy for callouts (descriptions only, no claims) ------------------ */
    var LAYER_INFO = {
      hvac: 'Air-handling, ducts and diffusers that keep every floor conditioned.',
      elec: 'Power from the transformer up the busduct, then along trays to a board on every floor.',
      plumb: 'Water lifted to the roof tank, fed down the risers, and waste carried back out.',
      fire: 'Pumps, a wet riser and sprinkler mains that protect every floor.'
    };
    var INFO = {
      ahu: ['hvac', 'AHU-01', 'The air-handling unit cleans and cools fresh air, then sends it down the shaft to every floor.'],
      chiller: ['hvac', 'Chiller', 'Makes the chilled water that cools the air-handling unit’s coil.'],
      duct: ['hvac', 'Supply duct', 'Branches off the shaft on each floor and feeds the ceiling diffusers, routed clear of trays and sprinkler mains.'],
      busduct: ['elec', 'Busduct riser', 'Carries power up the shaft from the LT panel, with a tap-off and distribution board on every floor.'],
      tray: ['elec', 'Cable tray', 'Carries power and control cables across each ceiling void from the distribution board.'],
      xfmr: ['elec', 'Transformer', 'Steps the incoming supply down to the voltage the building uses.'],
      ltp: ['elec', 'LT panel', 'The main low-tension panel. Every feeder in the building starts here.'],
      oht: ['plumb', 'Overhead tank', 'Stores water on the roof so the down-take risers can feed every floor by gravity.'],
      pump: ['plumb', 'Pump set', 'Lifts water from the underground tank up the rising main to the roof.'],
      ugt: ['plumb', 'Underground tank', 'Holds the building’s water supply below ground.'],
      risers: ['plumb', 'Plumbing risers', 'Rising main, down-take and soil stack share one shaft, so branches reach every toilet block cleanly.'],
      fixtures: ['plumb', 'Toilet block', 'Supply branches feed each WC and basin; waste drains back to the soil stack through the ceiling void below.'],
      wet: ['fire', 'Wet riser Ø150', 'A permanently charged fire main in the stair core, with a landing valve on every floor for the fire brigade.'],
      sprk: ['fire', 'Sprinkler main Ø100', 'Feeds the pendant heads under every slab, kept below the ducts so each head clears the ceiling.'],
      fpump: ['fire', 'Fire pump set', 'A main pump and a jockey pump keep the fire mains pressurised at all times.'],
      ftank: ['fire', 'Fire water tank', 'A dedicated underground reserve that only the fire pumps draw from.']
    };

    /* ---- layer state: on/off + hover/focus isolate ------------------------- */
    var on = { hvac: true, elec: true, plumb: true, fire: true };
    var isolated = null;

    function paintLayers() {
      KEYS.forEach(function (k) {
        var el = layers[k];
        if (!el) return;
        var o = isolated ? (isolated === k ? 1 : (on[k] ? 0.12 : 0)) : (on[k] ? 1 : 0);
        el.classList.toggle('is-off', o === 0);
        el.style.opacity = o === 1 ? '' : String(o);
      });
      chips.forEach(function (c) {
        var k = c.getAttribute('data-layer-toggle');
        c.setAttribute('aria-pressed', on[k] ? 'true' : 'false');
      });
    }
    function setLayer(k, v) { if (k in on) { on[k] = !!v; isolated = null; paintLayers(); } }
    function showAll() { KEYS.forEach(function (k) { on[k] = true; }); isolated = null; paintLayers(); say(null); }
    function isolate(k) { isolated = k || null; paintLayers(); }

    /* ---- callout (aria-live) ---------------------------------------------- */
    var current = null;           /* last persisted message  */
    function render(msg) {
      if (!callout) return;
      callout.textContent = '';
      if (!msg) {
        callout.removeAttribute('data-disc');
        var s = document.createElement('span');
        s.textContent = 'Switch layers on and off, or select a tag on the drawing to see what that system does.';
        callout.appendChild(s);
        return;
      }
      callout.setAttribute('data-disc', msg.layer);
      var b = document.createElement('span');
      var strong = document.createElement('b');
      strong.textContent = msg.title;
      b.appendChild(strong);
      b.appendChild(document.createTextNode(' — ' + msg.text));
      callout.appendChild(b);
    }
    function say(msg, persist) {
      if (persist !== false) current = msg;
      render(msg);
    }
    function sayLayer(k) { return { layer: k, title: NAMES[k], text: LAYER_INFO[k] }; }

    /* ---- chips ------------------------------------------------------------- */
    chips.forEach(function (chip) {
      var k = chip.getAttribute('data-layer-toggle');
      chip.addEventListener('click', function () {
        on[k] = !on[k];
        isolated = null;
        paintLayers();
        say(sayLayer(k));
      });
      chip.addEventListener('pointerenter', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        isolate(k); say(sayLayer(k), false);
      });
      chip.addEventListener('pointerleave', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        isolate(null); render(current);
      });
      chip.addEventListener('focus', function () {
        if (chip.matches(':focus-visible')) { isolate(k); say(sayLayer(k), false); }
      });
      chip.addEventListener('blur', function () { if (isolated === k) { isolate(null); render(current); } });
    });
    if (allBtn) allBtn.addEventListener('click', function () { showAll(); });

    /* ---- tag / part callouts ---------------------------------------------- */
    function bboxOf(el) {
      try { return el.getBBox(); } catch (e) { return null; }
    }
    function pingAt(el, layer) {
      if (!ping || !gsap) return;
      var host = el.classList.contains('hit') ? el : (PM.qs('text', el) || el);
      var b = bboxOf(host);
      if (!b) return;
      var pad = 5;
      ping.setAttribute('x', b.x - pad); ping.setAttribute('y', b.y - pad);
      ping.setAttribute('width', b.width + pad * 2); ping.setAttribute('height', b.height + pad * 2);
      ping.setAttribute('data-for', layer);
      gsap.killTweensOf(ping);
      gsap.fromTo(ping, { opacity: 0.95, scale: reduce ? 1 : 1.0 }, { opacity: 0, scale: reduce ? 1 : 1.12, duration: reduce ? 0.5 : 1, ease: 'power2.out' });
    }
    svg.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-info]');
      if (!t || !INFO[t.getAttribute('data-info')]) return;
      var i = INFO[t.getAttribute('data-info')];
      say({ layer: i[0], title: i[1], text: i[2] });
      pingAt(t, i[0]);
    });

    /* ---- crosshair + readout (mouse / pen only) ---------------------------- */
    var LV = [['L5', 250, 18.0], ['L4', 350, 14.4], ['L3', 450, 10.8], ['L2', 550, 7.2], ['L1', 650, 3.6], ['L0', 750, 0], ['B1', 850, -3.6]];
    function fmt(v) { return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2); }
    function levelAt(y) {
      if (y < 250) return ['ROOF', 18.0];
      if (y > 864) return ['FOUNDATION', -3.6];
      for (var m = 0; m < LV.length; m++) { if (LV[m][1] >= y) return [LV[m][0], LV[m][2]]; }
      return ['B1', -3.6];
    }
    if (!reduce && !PM.isTouch && stage && xh && tip) {
      var pt = svg.createSVGPoint();
      var xhv = PM.qs('.xh-v', xh), xhh = PM.qs('.xh-h', xh), xhc = PM.qs('.xh-c', xh);
      var px = 0, py = 0, queued = false, over = false;
      var render2 = function () {
        queued = false;
        if (!over) return;
        var m = svg.getScreenCTM();
        if (!m) return;
        pt.x = px; pt.y = py;
        var p = pt.matrixTransform(m.inverse());
        var vb = svg.viewBox.baseVal;
        var x = Math.max(vb.x, Math.min(vb.x + vb.width, p.x));
        var y = Math.max(vb.y, Math.min(vb.y + vb.height, p.y));
        xhv.setAttribute('x1', x); xhv.setAttribute('x2', x);
        xhv.setAttribute('y1', vb.y); xhv.setAttribute('y2', vb.y + vb.height);
        xhh.setAttribute('y1', y); xhh.setAttribute('y2', y);
        xhh.setAttribute('x1', vb.x); xhh.setAttribute('x2', vb.x + vb.width);
        xhc.setAttribute('cx', x); xhc.setAttribute('cy', y);
        var xm = (x - 140) * (6 / 170);
        var zm = (750 - y) * (3.6 / 100);
        var lv = levelAt(y);
        tip.textContent = '';
        var parts = ['X ' + xm.toFixed(2) + ' m', 'Z ' + fmt(zm), (lv[0] === 'ROOF' || lv[0] === 'FOUNDATION') ? lv[0] : 'LEVEL ' + lv[0] + ' ' + fmt(lv[1])];
        tip.textContent = parts.join(' · ');
        var r = stage.getBoundingClientRect();
        var tx = px - r.left + 16, ty = py - r.top + 18;
        var tw = tip.offsetWidth;
        if (tx + tw > r.width - 4) tx = px - r.left - tw - 16;
        if (ty + 28 > r.height) ty = py - r.top - 34;
        tip.style.transform = 'translate3d(' + Math.round(tx) + 'px,' + Math.round(ty) + 'px,0)';
      };
      var queue = function () { if (!queued) { queued = true; requestAnimationFrame(render2); } };
      stage.addEventListener('pointermove', function (e) {
        if (e.pointerType === 'touch') return;
        px = e.clientX; py = e.clientY;
        if (!over) { over = true; xh.classList.add('is-on'); tip.classList.add('is-on'); }
        queue();
      }, { passive: true });
      stage.addEventListener('pointerleave', function () {
        over = false; xh.classList.remove('is-on'); tip.classList.remove('is-on');
      });
    }

    /* ---- mobile crop: tighter viewBox, no margin annotations --------------- */
    var FULL_VB = svg.getAttribute('viewBox');
    var mqSmall = window.matchMedia('(max-width: 699.98px)');
    function applyCrop() { svg.setAttribute('viewBox', mqSmall.matches ? '100 38 590 904' : FULL_VB); }
    applyCrop();
    if (mqSmall.addEventListener) mqSmall.addEventListener('change', applyCrop);

    /* ---- chips + figure are live; paint initial state ---------------------- */
    root.classList.add('is-live');
    paintLayers();

    /* ======================================================================
       Motion (skipped entirely for reduced motion / missing GSAP)
       ====================================================================== */
    var flowTl = null, introTl = null;

    function prime() {
      var shapes = PM.qsa('path,line,rect,circle,polygon,polyline,ellipse', svg);
      shapes.forEach(function (s) { s.setAttribute('vector-effect', 'non-scaling-stroke'); });
      var draws = PM.qsa('.dr', svg);
      gsap.set(draws, { drawSVG: '0%' });
      gsap.set(PM.qsa('.fl', svg), { fillOpacity: 0 });
      gsap.set(PM.qsa('.dt, .an, .tg', svg), { opacity: 0 });
      gsap.set(PM.qsa('.fw', svg), { opacity: 0 });
      gsap.set(chips, { opacity: 0.4 });
    }

    function phase(tl, g, at, opts) {
      var draws = PM.qsa('.dr', g), fills = PM.qsa('.fl', g), dts = PM.qsa('.dt', g), tags = PM.qsa('.tg', g);
      opts = opts || {};
      tl.to(draws, { drawSVG: '100%', duration: opts.dur || 0.85, ease: 'power2.inOut', stagger: { amount: opts.amount || 0.9 } }, at);
      tl.to(fills, { fillOpacity: 1, duration: 0.5, ease: 'power1.out', stagger: { amount: 0.5 } }, at + (opts.fillAt || 0.45));
      tl.to(dts, { opacity: 1, duration: 0.5, ease: 'power1.out', stagger: { amount: opts.dtAmount || 0.5 } }, at + (opts.dtAt || 0.7));
      if (tags.length) tl.to(tags, { opacity: 1, duration: 0.5, ease: 'power1.out', stagger: 0.07 }, at + 1.0);
    }

    function buildIntro() {
      var tl = gsap.timeline({ paused: true, defaults: { overwrite: false } });
      /* 1 · structure draws, bottom-up */
      phase(tl, structEl, 0.1, { amount: 0.85, dur: 0.75, dtAt: 0.5, dtAmount: 0.7 });
      tl.to(PM.qsa('.an', svg), { opacity: 1, duration: 0.8, ease: 'power1.out' }, 1.1);
      /* 2 · layers, one by one: HVAC → Electrical → Plumbing → Fire */
      var t0 = 1.55, step = 0.85;
      ['hvac', 'elec', 'plumb', 'fire'].forEach(function (k, i) {
        var at = t0 + i * step;
        var chip = PM.qs('[data-layer-toggle="' + k + '"]', root);
        phase(tl, layers[k], at, { amount: 0.7, dur: 0.8 });
        tl.to(chip, { opacity: 1, duration: 0.4, ease: 'power1.out' }, at);
        var pulse = PM.qs('.pulse[data-for="' + k + '"]', svg);
        if (pulse) tl.fromTo(pulse, { scale: 0.15, opacity: 0.9 }, { scale: 1, opacity: 0, duration: 1.1, ease: 'power2.out' }, at + 0.55);
      });
      var end = t0 + 3 * step + 1.8;
      tl.call(function () {
        /* leave the DOM clean: the dash arrays must go or a later resize would clip the lines */
        gsap.set(PM.qsa('.dr', svg), { clearProps: 'strokeDasharray,strokeDashoffset' });
        gsap.set(chips, { clearProps: 'opacity' });
        startFlow();
      }, null, end);
      return tl;
    }

    function startFlow() {
      var fw = PM.qsa('.fw', svg);
      if (!fw.length) return;
      if (flowTl) { gsap.to(fw, { opacity: 0.5, duration: 1.4, ease: 'power1.out' }); return; }
      flowTl = gsap.timeline({ paused: true });
      flowTl.fromTo(fw, { strokeDashoffset: 0 }, { strokeDashoffset: -151, duration: 8, ease: 'none', repeat: -1 }, 0);
      var fan = PM.qs('.fan', svg);
      if (fan) flowTl.fromTo(fan, { rotation: 0, svgOrigin: '447 214' }, { rotation: 360, svgOrigin: '447 214', duration: 7, ease: 'none', repeat: -1 }, 0);
      gsap.to(fw, { opacity: 0.5, duration: 1.4, ease: 'power1.out' });
      ST.create({
        trigger: stage, start: 'top bottom', end: 'bottom top',
        onToggle: function (self) { if (self.isActive) flowTl.play(); else flowTl.pause(); }
      });
    }

    function scrollPolish() {
      var mm = gsap.matchMedia();
      mm.add('(min-width: 700px) and (prefers-reduced-motion: no-preference)', function () {
        var trig = { trigger: root, start: 'top top', end: 'bottom 25%', scrub: 0.6 };
        if (copy) gsap.to(copy, { opacity: 0.18, scale: 0.965, y: -36, transformOrigin: '0% 40%', ease: 'none', scrollTrigger: trig });
        if (figure) gsap.to(figure, { y: -28, ease: 'none', scrollTrigger: { trigger: root, start: 'top top', end: 'bottom top', scrub: 0.6 } });
        if (bg) gsap.to(bg, { y: 90, ease: 'none', scrollTrigger: { trigger: root, start: 'top top', end: 'bottom top', scrub: true } });
      });
    }

    var animated = false;
    if (gsap && ST && !reduce) {
      try { prime(); introTl = buildIntro(); animated = true; }
      catch (err) { if (window.console) console.warn('[hero] intro disabled:', err); }
    }
    if (!animated) {
      root.classList.add('is-ready');          /* static, everything on */
    } else {
      root.classList.add('is-ready');
      /* start when the drawing is actually in view (immediately on desktop; on scroll when stacked) */
      ST.create({
        trigger: stage, start: 'top 88%', once: true,
        onEnter: function () { gsap.delayedCall(0.2, function () { introTl.play(0); }); }
      });
      scrollPolish();
    }

    /* ---- public hooks ------------------------------------------------------ */
    PM.hero = {
      layers: KEYS.slice(),
      setLayer: setLayer,
      showAll: showAll,
      isolate: isolate,
      replay: function () {
        if (!introTl || !gsap) return;
        if (flowTl) { flowTl.pause(0); }
        prime();
        introTl.restart();
      }
    };
  });
})();
