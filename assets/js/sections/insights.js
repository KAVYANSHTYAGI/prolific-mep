/* ==========================================================================
   insights.js — insights.html
   1. live search + topic/calculator filter over the 18 cards (GSAP Flip reflow, aria-live count)
   2. roadmap table: collapsible rows
   ========================================================================== */
(function () {
  'use strict';
  if (!window.PM) return;
  var gsap = PM.gsap, Flip = PM.Flip, ST = PM.ScrollTrigger;
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  PM.onReady(function () { initFeed(); initRoadmap(); });

  /* ------------------------------------------------------------ 1. feed */
  function initFeed() {
    var form = $('#ins-filter'), grid = $('#ins-grid');
    if (!form || !grid) return;
    var input = $('#ins-q'), countEl = $('#ins-count'), empty = $('#ins-empty'), emptyMsg = $('#ins-empty-msg');
    var chips = $$('.chip[data-topic]', form), calcBtn = $('[data-calc-toggle]', form);
    var cards = $$('.ins-card', grid);
    var total = cards.length;
    var state = { topic: 'all', calc: false, q: '' };
    var LABEL = {};
    chips.forEach(function (c) { LABEL[c.getAttribute('data-topic')] = c.firstChild.textContent.trim(); });
    var forced = false;

    form.addEventListener('submit', function (e) { e.preventDefault(); });

    /* entrance: cards fade/rise as they scroll in; first filter forces everything visible */
    function showAll() { if (forced) return; forced = true; cards.forEach(function (c) { c.classList.add('is-in'); }); }
    if (PM.reduce || !ST || !gsap) { showAll(); }
    else {
      ST.batch(cards, {
        start: 'top 92%',
        onEnter: function (batch) {
          gsap.fromTo(batch, { opacity: 0, y: 34 }, {
            opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08, overwrite: true,
            onComplete: function () { batch.forEach(function (c) { c.classList.add('is-in'); }); gsap.set(batch, { clearProps: 'transform,opacity' }); }
          });
        }
      });
      setTimeout(function () { if (!forced) cards.forEach(function (c) { if (c.getBoundingClientRect().top < innerHeight && !c.classList.contains('is-in')) { c.classList.add('is-in'); } }); }, 2500);
    }

    function matches(c) {
      if (state.topic !== 'all' && c.getAttribute('data-domains').split(' ').indexOf(state.topic) < 0) return false;
      if (state.calc && c.getAttribute('data-calc') !== '1') return false;
      if (state.q) {
        var hay = c.getAttribute('data-q');
        return state.q.split(/\s+/).every(function (w) { return hay.indexOf(w) > -1; });
      }
      return true;
    }

    function report(n) {
      var bits = [];
      if (state.topic !== 'all') bits.push(LABEL[state.topic]);
      if (state.calc) bits.push('with calculators');
      if (state.q) bits.push('“' + state.q + '”');
      var filtered = bits.length > 0;
      countEl.textContent = !filtered ? 'Showing all ' + total + ' notes'
        : n === 0 ? 'No notes match · ' + bits.join(' · ')
        : 'Showing ' + n + ' of ' + total + ' note' + (total === 1 ? '' : 's') + ' · ' + bits.join(' · ');
      empty.hidden = n !== 0;
      if (n === 0) {
        emptyMsg.textContent = (state.topic === 'ind' && !state.q && !state.calc)
          ? 'Industrial, cleanroom and cold-storage notes are on the roadmap: six topics planned, none published yet.'
          : 'No published note fits this search. Try fewer words, or clear the filters.';
      }
    }

    function apply(userInitiated) {
      var anyFilter = state.topic !== 'all' || state.calc || !!state.q;
      var animate = !PM.reduce && gsap && Flip && userInitiated;
      showAll();
      var fs = animate ? Flip.getState(cards, { props: 'opacity' }) : null;
      var n = 0;
      cards.forEach(function (c) { var m = matches(c); c.classList.toggle('is-gone', !m); if (m) n++; });
      grid.classList.toggle('is-filtered', anyFilter);
      report(n);
      if (animate) {
        Flip.from(fs, {
          duration: 0.7, ease: 'power3.inOut', absolute: true, scale: false, nested: false,
          onEnter: function (els) { return gsap.fromTo(els, { opacity: 0 }, { opacity: 1, duration: 0.45, delay: 0.25 }); },
          onLeave: function (els) { return gsap.to(els, { opacity: 0, duration: 0.25 }); },
          onComplete: function () { gsap.set(cards, { clearProps: 'transform,opacity,width,height,position,top,left' }); PM.refresh(); }
        });
      } else PM.refresh();
      var u = new URL(location.href);
      state.q ? u.searchParams.set('q', state.q) : u.searchParams.delete('q');
      state.topic !== 'all' ? u.searchParams.set('topic', state.topic) : u.searchParams.delete('topic');
      state.calc ? u.searchParams.set('calc', '1') : u.searchParams.delete('calc');
      try { history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { /* file:// */ }
    }

    function syncChips() {
      chips.forEach(function (c) {
        var on = c.getAttribute('data-topic') === state.topic;
        c.setAttribute('aria-pressed', on ? 'true' : 'false'); c.classList.toggle('is-active', on);
      });
      if (calcBtn) { calcBtn.setAttribute('aria-pressed', state.calc ? 'true' : 'false'); calcBtn.classList.toggle('is-active', state.calc); }
    }
    chips.forEach(function (c) {
      c.addEventListener('click', function () {
        var t = c.getAttribute('data-topic');
        state.topic = (state.topic === t && t !== 'all') ? 'all' : t;
        syncChips(); apply(true);
      });
    });
    if (calcBtn) calcBtn.addEventListener('click', function () { state.calc = !state.calc; syncChips(); apply(true); });

    var timer;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = input.value.trim().toLowerCase().replace(/\s+/g, ' '); apply(true); }, 140);
    });
    input.addEventListener('keydown', function (e) { if (e.key === 'Escape' && input.value) { input.value = ''; state.q = ''; apply(true); } });
    $('#ins-clear').addEventListener('click', function () {
      state = { topic: 'all', calc: false, q: '' }; input.value = ''; syncChips(); apply(true); input.focus();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      var t = e.target; if (t && (t.matches('input,textarea,select') || t.isContentEditable)) return;
      e.preventDefault(); input.focus();
    });

    /* initial state from the URL: ?q=duct&topic=hvac&calc=1 */
    var p = new URLSearchParams(location.search);
    if (p.get('q')) { input.value = p.get('q'); state.q = input.value.trim().toLowerCase(); }
    if (p.get('topic') && LABEL[p.get('topic')]) state.topic = p.get('topic');
    if (p.get('calc') === '1') state.calc = true;
    if (state.q || state.topic !== 'all' || state.calc) { syncChips(); apply(false); }
  }

  /* ------------------------------------------------------- 2. roadmap */
  function initRoadmap() {
    var table = $('#ins-reg');
    if (!table) return;
    var togs = $$('.ins-reg__tog', table), all = $('#ins-reg-all');
    function detailOf(b) { return document.getElementById(b.getAttribute('aria-controls')); }
    function set(b, open) { b.setAttribute('aria-expanded', open ? 'true' : 'false'); detailOf(b).hidden = !open; }
    togs.forEach(function (b) {
      b.hidden = false; set(b, false);
      b.addEventListener('click', function () { set(b, b.getAttribute('aria-expanded') !== 'true'); PM.refresh(); syncAll(); });
    });
    function syncAll() {
      if (!all) return;
      var open = togs.every(function (b) { return b.getAttribute('aria-expanded') === 'true'; });
      all.textContent = open ? 'Collapse all rows' : 'Expand all rows';
    }
    if (all) {
      all.hidden = false; syncAll();
      all.addEventListener('click', function () {
        var open = togs.every(function (b) { return b.getAttribute('aria-expanded') === 'true'; });
        togs.forEach(function (b) { set(b, !open); }); syncAll(); PM.refresh();
      });
    }
  }

})();
