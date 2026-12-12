/* ==========================================================================
   process.js — A-106 · pinned "drawing sheet builds as you scroll"
   Markup: src/sections/home-process.html · Styles: assets/css/sections/process.css

   Desktop (>=1000px wide, >=640px tall, motion allowed)
     .process__stage is pinned (ScrollTrigger pin + scrub). One master timeline builds the SVG sheet;
     the step list highlights the active step and an orange rail fills as you go.
   Everything else (mobile, tablet, short windows, prefers-reduced-motion)
     No pin. Each step gets a static snapshot of the sheet at that stage (the master SVG cloned and pruned
     with data-from / data-to), so the whole story is readable without any scrolling magic.
   Contract: never throws if markup is absent; ScrollTriggers live inside gsap.matchMedia() so they
   are reverted automatically when the viewport crosses a breakpoint; no `once:true`.
   ========================================================================== */
(function () {
  'use strict';
  if (!window.PM) return;

  PM.onReady(function () {
    var root = PM.qs('#process');
    if (!root) return;
    var stage = PM.qs('.process__stage', root);
    var steps = PM.qsa('.process__step', root);
    var master = PM.qs('#process-sheet', root);
    var svg = master && PM.qs('svg.psheet__svg', master);
    if (!stage || !steps.length || !svg) return;

    var gsap = PM.gsap, ST = PM.ScrollTrigger;
    var SHAPES = 'path,line,polyline,polygon,rect,ellipse,circle';
    var N = steps.length;

    /* ------------------------------------------------------------------ stacked snapshots */
    function prune(node, s) {
      PM.qsa('[data-from],[data-to]', node).forEach(function (el) {
        if (!el.isConnected && !node.contains(el)) return;
        var from = parseInt(el.getAttribute('data-from') || '1', 10);
        var to = el.hasAttribute('data-to') ? parseInt(el.getAttribute('data-to'), 10) : 99;
        if (from > s || to < s) { el.remove(); return; }
        if (el.hasAttribute('data-to')) el.style.opacity = 1;
      });
      PM.qsa('[data-tl]', node).forEach(function (el) { el.remove(); });
    }

    function buildStacked() {
      var figs = [];
      steps.forEach(function (li, i) {
        var fig = document.createElement('figure');
        fig.className = 'process__fig';
        fig.setAttribute('aria-hidden', 'true');
        var frame = document.createElement('div');
        frame.className = 'psheet__frame';
        var clone = svg.cloneNode(true);
        prune(clone, i + 1);
        frame.appendChild(clone);
        fig.appendChild(frame);
        li.appendChild(fig);
        figs.push(fig);
      });
      root.classList.add('is-stacked');

      /* a light draw-on as each snapshot scrolls in (skipped for reduced motion / no GSAP) */
      if (gsap && ST && !PM.reduce) {
        figs.forEach(function (fig) {
          var drawables = PM.qsa('.ln, .duct-o, .duct-i, .cloud', fig).filter(function (el) {
            return el.matches(SHAPES) && (el.getAttribute('d') || 'M').match(/M/gi).length === 1;
          });
          drawables = drawables.filter(function (el) {
            try { gsap.set(el, { drawSVG: '0%' }); return true; } catch (e) { return false; }
          });
          try {
            gsap.set(fig, { opacity: 0, y: 22 });
            var played = false;
            ST.create({
              trigger: fig, start: 'top 90%',
              onEnter: function () {
                if (played) return; played = true;
                gsap.to(fig, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', clearProps: 'transform,opacity' });
                gsap.to(drawables, { drawSVG: '100%', duration: 1.1, ease: 'power2.inOut', stagger: 0.006,
                  onComplete: function () { gsap.set(drawables, { clearProps: 'strokeDasharray,strokeDashoffset' }); } });
              }
            });
          } catch (e) { gsap.set(fig, { clearProps: 'opacity,transform' }); }
        });
      }
      return function () {
        figs.forEach(function (f) { f.remove(); });
        root.classList.remove('is-stacked');
      };
    }

    /* ------------------------------------------------------------------ pinned build */
    function buildPinned() {
      root.classList.add('is-pin');

      var fill = PM.qs('.process__fill', root);
      var dots = PM.qsa('.process__dot', root);
      var swaps = PM.qsa('[data-swap]', svg);

      function one(name) { return PM.qs('[data-b="' + name + '"]', svg); }
      function shapesOf(list) {
        var out = [];
        [].concat(list || []).forEach(function (el) {
          if (!el) return;
          if (el.matches(SHAPES)) out.push(el);
          else PM.qsa(SHAPES, el).forEach(function (s) { out.push(s); });
        });
        return out;
      }
      function kids(el, sel) { return el ? PM.qsa(sel, el) : []; }

      var E = {};
      ['frame', 'fticks', 'tblock', 'notes', 'boundary', 'corners', 'blabel', 'axes', 'bubbles', 'north', 'scale',
       'zones', 'footprint', 'coredet', 'zlabels', 'duct', 'ahu', 'diff', 'tray', 'rungs', 'db', 'pipe', 'riser',
       'firemain', 'fireriser', 'stubs', 'heads', 'lg-title', 'lg-hvac', 'lg-elec', 'lg-plumb', 'lg-fire',
       'clash', 'clashlab', 'ok', 'dims', 'dimtext', 'tags', 'sched', 'cloud', 'revtag', 'stamp-ifc',
       'lg-comm', 'ticks', 'stamp-ab'
      ].forEach(function (n) { E[n] = one(n); });

      var TOTAL = 5.5;
      var B = [0, 1, 2.5, 3.5, 4.5, 5.5];          /* step boundaries on the master timeline */
      var VH_PER_UNIT = 0.95;                        /* viewports of scroll per timeline unit */

      /* ---- prime every build element into its "not drawn yet" state ---- */
      function drawn(list) { var s = shapesOf(list); s.forEach(function (el) { try { gsap.set(el, { drawSVG: '0%' }); } catch (e) {} }); return s; }
      function hide(list) { var l = [].concat(list || []).filter(Boolean); gsap.set(l, { opacity: 0 }); return l; }
      function pop(list, sc) { var l = [].concat(list || []).filter(Boolean); gsap.set(l, { opacity: 0, scale: sc || 0.3, transformOrigin: '50% 50%' }); return l; }

      /* frame is drawn once (time based) when the stage nears the viewport */
      var frameShapes = drawn(E.frame);
      hide([E.fticks, E.tblock, E.notes]);

      var boundary = drawn(E.boundary);
      var corners = pop(shapesOf(E.corners), 0.2);
      hide(E.blabel);
      var axes = kids(E.axes, '.axis').map(function (ln) {
        var v = ln.getAttribute('data-ax') === 'v';
        var to = parseFloat(ln.getAttribute(v ? 'y2' : 'x2'));
        var from = parseFloat(ln.getAttribute(v ? 'y1' : 'x1'));
        gsap.set(ln, { attr: v ? { y2: from } : { x2: from } });
        return { el: ln, v: v, to: to };
      });
      var bubbles = pop(kids(E.bubbles, '[data-bub]'), 0.3);
      hide([E.north, E.scale]);
      var footprint = drawn(E.footprint);
      var zones = kids(E.zones, '.zone');
      gsap.set(zones, { opacity: 0, scaleY: 0, transformOrigin: '50% 100%' });
      hide([E.coredet, E.zlabels]);

      var duct = shapesOf(E.duct);               /* [o1 o2 o3 i1 i2 i3] */
      drawn(duct);
      pop(E.ahu, 0.6);
      var diff = pop(kids(E.diff, 'path'), 0.4);
      var tray = drawn(E.tray);
      var rungs = hide(kids(E.rungs, 'path'));
      pop(E.db, 0.6);
      var pipe = drawn(E.pipe);
      pop(E.riser, 0.4);
      pop(E.fireriser, 0.4);
      var fmain = drawn(E.firemain);
      hide(E.stubs);
      var heads = pop(kids(E.heads, 'circle'), 0.2);
      hide([E['lg-title'], E['lg-hvac'], E['lg-elec'], E['lg-plumb'], E['lg-fire']]);
      var rings = pop(kids(E.clash, 'g[data-clash]'), 0.2);
      gsap.set(E.clash, { opacity: 1 });          /* the group itself is just a holder; its rings animate */
      hide(E.clashlab);
      hide(E.ok);
      var okTicks = drawn(kids(E.ok, '.ok-tick'));

      var dimLines = drawn(kids(E.dims, '[data-d="line"]'));
      var dimTicks = hide(kids(E.dims, '[data-d="tick"]'));
      hide(E.dimtext);
      var tags = kids(E.tags, '[data-tag]');
      var tagLeads = tags.map(function (g) { return drawn(PM.qs('path', g))[0]; });
      var tagBoxes = hide(tags.map(function (g) { return PM.qs('[data-tagbox]', g); }));
      var schHead = PM.qs('[data-sch="head"]', E.sched);
      var schHeadLines = drawn(kids(schHead, 'path'));
      var schHeadTexts = hide(kids(schHead, 'text'));
      var schRows = kids(E.sched, '[data-sch="row"]');
      var schRowLines = schRows.map(function (g) { return drawn(PM.qs('path', g))[0]; });
      var schRowTexts = schRows.map(function (g) { return hide(kids(g, 'text')); });

      var cloud = drawn(E.cloud);
      pop(E.revtag, 0.3);
      gsap.set(E['stamp-ifc'], { opacity: 0, scale: 1.7, rotation: -12, transformOrigin: '50% 50%' });
      hide(E['lg-comm']);
      var ticks = drawn(E.ticks);
      gsap.set(E['stamp-ab'], { opacity: 0, scale: 1.7, rotation: 10, transformOrigin: '50% 50%' });
      gsap.set(swaps, { opacity: 0 });

      /* ---- the master timeline ---- */
      var tl = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: stage, start: 'top top',
          end: function () { return '+=' + Math.round(window.innerHeight * VH_PER_UNIT * TOTAL); },
          pin: true, pinSpacing: true, anticipatePin: 1, scrub: 0.5, invalidateOnRefresh: true
        }
      });
      function T(targets, vars, at) { if (targets && (targets.length === undefined || targets.length > 0)) tl.to(targets, vars, at); }
      function fade(t, at, dur, extra) { T(t, Object.assign({ opacity: 1, duration: dur }, extra || {}), at); }
      function grow(t, at, dur, ease) { T(t, { drawSVG: '100%', duration: dur, ease: ease || 'power1.inOut' }, at); }
      function pops(t, at, dur, stagger, ease) { T(t, { opacity: 1, scale: 1, duration: dur, stagger: stagger || 0, ease: ease || 'back.out(2)' }, at); }

      /* STEP 1 · feasibility & concept: boundary, grid, then zoning */
      grow(boundary, 0.0, 0.55);
      pops(corners, 0.3, 0.18, 0.04);
      fade(E.blabel, 0.55, 0.16);
      axes.forEach(function (a, i) {
        tl.to(a.el, { attr: a.v ? { y2: a.to } : { x2: a.to }, duration: 0.5, ease: 'power2.out' }, 0.12 + i * 0.03);
      });
      pops(bubbles, 0.3, 0.2, 0.04);
      fade(E.north, 0.55, 0.2);
      fade(E.scale, 0.62, 0.2);
      grow(footprint, 0.64, 0.2);
      T(zones, { opacity: 1, scaleY: 1, duration: 0.18, stagger: 0.04, ease: 'power3.out' }, 0.7);
      fade(E.coredet, 0.84, 0.12);
      fade(E.zlabels, 0.86, 0.12);

      /* STEP 2 · schematic & detailed design: services layers, then clash-checking */
      fade(E['lg-title'], 1.06, 0.1);
      pops(E.ahu, 1.06, 0.14, 0, 'back.out(1.6)');
      fade(E['lg-hvac'], 1.08, 0.12);
      grow([duct[0], duct[3]], 1.1, 0.26);
      grow([duct[1], duct[4]], 1.3, 0.12);
      grow([duct[2], duct[5]], 1.32, 0.24);
      pops(diff, 1.46, 0.12, 0.05);
      fade(E['lg-elec'], 1.4, 0.12);
      pops(E.db, 1.4, 0.12, 0, 'back.out(1.6)');
      grow(tray[0], 1.42, 0.26); grow(tray[1], 1.44, 0.26);
      T(rungs, { opacity: 1, duration: 0.05, stagger: 0.006 }, 1.5);
      fade(E['lg-plumb'], 1.62, 0.12);
      pops(E.riser, 1.62, 0.12, 0.04, 'back.out(1.8)');
      grow(pipe, 1.66, 0.18);
      fade(E['lg-fire'], 1.78, 0.12);
      pops(E.fireriser, 1.78, 0.12, 0, 'back.out(1.8)');
      grow(fmain, 1.8, 0.22);
      fade(E.stubs, 1.98, 0.1);
      pops(heads, 2.0, 0.1, 0.02);
      pops(rings, 2.14, 0.14, 0.05, 'back.out(2.4)');
      fade(E.clashlab, 2.28, 0.1);
      T(rings, { opacity: 0, scale: 1.25, duration: 0.1, stagger: 0.02 }, 2.34);
      fade(E.clashlab, 2.34, 0.08, { opacity: 0 });
      fade(E.ok, 2.36, 0.1);
      grow(okTicks, 2.38, 0.1);

      /* STEP 3 · tendering & procurement: dimensions, tags, drawing schedule */
      fade(E.ok, 2.56, 0.12, { opacity: 0 });
      grow(dimLines, 2.62, 0.28);
      fade(dimTicks, 2.84, 0.1);
      fade(E.dimtext, 2.86, 0.1);
      tagLeads.forEach(function (l, i) { grow(l, 2.9 + i * 0.05, 0.14); });
      T(tagBoxes, { opacity: 1, duration: 0.08, stagger: 0.04 }, 3.04);
      grow(schHeadLines, 3.06, 0.2);
      fade(schHeadTexts, 3.1, 0.1);
      schRows.forEach(function (g, i) {
        var at = 3.16 + i * 0.045;
        grow(schRowLines[i], at, 0.12);
        T(schRowTexts[i], { opacity: 1, duration: 0.1 }, at + 0.02);
      });

      /* STEP 4 · construction & site supervision: revision cloud, issued-for-construction stamp */
      grow(cloud, 3.58, 0.42);
      pops(E.revtag, 3.98, 0.12, 0, 'back.out(2)');
      T(E['stamp-ifc'], { opacity: 1, scale: 1, rotation: 0, duration: 0.22, ease: 'back.out(1.7)' }, 4.08);

      /* STEP 5 · testing, commissioning & handover: ticks, as-built stamp */
      T(E['stamp-ifc'], { opacity: 0, scale: 0.92, duration: 0.14 }, 4.58);
      T(E['stamp-ab'], { opacity: 1, scale: 1, rotation: 0, duration: 0.24, ease: 'back.out(1.7)' }, 4.74);
      fade(E['lg-comm'], 5.0, 0.12);
      T(ticks, { drawSVG: '100%', duration: 0.12, stagger: 0.08, ease: 'power1.out' }, 5.0);
      tl.set({}, {}, TOTAL);      /* pad the timeline to its full length */

      /* ---- step state (list highlight, rail, status block) ---- */
      var active = -1;
      function setActive(i) {
        if (i === active) return;
        active = i;
        steps.forEach(function (li, j) {
          li.classList.toggle('is-active', j === i);
          li.classList.toggle('is-done', j < i);
          if (j === i) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
        });
        dots.forEach(function (d, j) { d.classList.toggle('is-on', j <= i); d.classList.toggle('is-now', j === i); });
        swaps.forEach(function (el) {
          var from = parseInt(el.getAttribute('data-from') || '1', 10);
          var to = el.hasAttribute('data-to') ? parseInt(el.getAttribute('data-to'), 10) : 99;
          var show = i + 1 >= from && i + 1 <= to;
          gsap.to(el, { opacity: show ? 1 : 0, duration: 0.35, ease: 'power2.out', overwrite: 'auto' });
        });
      }
      function sync(t) {
        var i = 0;
        for (var k = 1; k < N; k++) if (t >= B[k] - 1e-4) i = k;
        var frac = Math.min(1, Math.max(0, (t - B[i]) / (B[i + 1] - B[i])));
        setActive(i);
        if (fill) fill.style.transform = 'scaleY(' + Math.min(1, (i + frac) / (N - 1)).toFixed(4) + ')';
      }
      tl.eventCallback('onUpdate', function () { sync(tl.time()); });
      sync(0);
      /* initial status text (step 1) shows immediately, without waiting for a scroll */
      swaps.forEach(function (el) {
        var from = parseInt(el.getAttribute('data-from') || '1', 10);
        gsap.set(el, { opacity: from === 1 ? 1 : 0 });
      });

      /* ---- time-based intro: the empty sheet draws itself as it nears the viewport ---- */
      var introPlayed = false;
      ST.create({
        trigger: stage, start: 'top 82%',
        onEnter: function () {
          if (introPlayed) return; introPlayed = true;
          gsap.to(frameShapes, { drawSVG: '100%', duration: 1.2, stagger: 0.05, ease: 'power2.inOut' });
          gsap.to([E.fticks, E.tblock, E.notes], { opacity: 1, duration: 0.8, delay: 0.5, stagger: 0.1, ease: 'power1.out' });
        }
      });

      root.classList.add('is-armed');
      PM.refresh();

      return function () {
        gsap.killTweensOf(swaps);
        swaps.forEach(function (el) { el.style.opacity = ''; });
        if (fill) fill.style.transform = '';
        steps.forEach(function (li) { li.classList.remove('is-active', 'is-done'); li.removeAttribute('aria-current'); });
        dots.forEach(function (d) { d.classList.remove('is-on', 'is-now'); });
        root.classList.remove('is-pin', 'is-armed');
        PM.refresh();
      };
    }

    /* ------------------------------------------------------------------ wire it up */
    if (!gsap || !ST) { buildStacked(); return; }

    var mm = gsap.matchMedia();
    mm.add({
      pin: '(min-width: 1000px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)',
      flat: '(max-width: 999.98px), (max-height: 639.98px), (prefers-reduced-motion: reduce)'
    }, function (ctx) {
      var c = ctx.conditions || {};
      var undo = c.pin ? buildPinned() : buildStacked();
      PM.refresh();
      return undo;
    });
  });
})();
