/* ==========================================================================
   proof.js — client names behaviour (the stats count up through core.js data-count)
   - keeps the two ticker lists wide enough for a seamless -50% loop on any screen
   - sets a constant, slow speed (px/s) regardless of list width
   - Pause / Play button (also pauses on hover via CSS)
   - nothing here throws when the markup is absent; reduced motion = static list
   ========================================================================== */
PM.onReady(function () {
  var root = PM.qs('#proof');
  if (!root) return;

  var ticker = PM.qs('.proof__ticker', root);
  var track = PM.qs('.proof__track', root);
  var lists = PM.qsa('.proof__list', root);
  var btn = PM.qs('.proof__pause', root);
  if (!ticker || !track || lists.length < 2) return;

  var SPEED = 38; /* px per second: slow enough to read, quick enough to feel alive */

  if (PM.reduce) { if (btn) btn.hidden = true; return; } /* static wrapped list, see CSS */

  var baseItems = PM.qsa('li', lists[0]).map(function (li) { return li.cloneNode(true); });

  function fill() {
    /* every list must be at least as wide as the viewport (x1.15), else a gap shows at the right */
    var need = Math.max(window.innerWidth, ticker.clientWidth) * 1.15;
    var guard = 0;
    while (lists[0].scrollWidth < need && guard++ < 8) {
      lists.forEach(function (list) {
        baseItems.forEach(function (li) { list.appendChild(li.cloneNode(true)); });
      });
    }
    var w = lists[0].getBoundingClientRect().width;
    if (w > 0) root.style.setProperty('--proof-dur', (w / SPEED).toFixed(1) + 's');
  }

  function measure() {
    /* drop clones from a previous pass, then rebuild (keeps the width honest after a resize) */
    lists.forEach(function (list) {
      PM.qsa('li', list).forEach(function (li, i) { if (i >= baseItems.length) list.removeChild(li); });
    });
    fill();
  }

  /* pause the marquee while it is off-screen (battery / main-thread on phones) */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { root.classList.toggle('is-offscreen', !es[0].isIntersecting); }).observe(root);
  }

  var ready = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
  ready.then(measure);

  var lastW = window.innerWidth, t;
  window.addEventListener('resize', function () {
    clearTimeout(t);
    t = setTimeout(function () { if (window.innerWidth !== lastW) { lastW = window.innerWidth; measure(); } }, 200);
  }, { passive: true });

  /* pause / play */
  if (btn) {
    btn.hidden = false;
    var txt = PM.qs('.proof__pause-txt', btn);
    btn.addEventListener('click', function () {
      var paused = root.classList.toggle('is-paused');
      btn.setAttribute('aria-label', paused ? 'Play client names' : 'Pause client names');
      if (txt) txt.textContent = paused ? 'Play' : 'Pause';
    });
  }
});
