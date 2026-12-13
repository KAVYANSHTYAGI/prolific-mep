/* services.js — A-2xx · Services page
   Sticky category nav: shows over the five category sections, scroll-spy highlights the active
   category, docks under the header pill (and slides to the top when the pill hides).
   Everything else (reveals, split, draw-on-scroll, magnetic) is core.js + data- attributes. */
PM.onReady(function () {
  var first = PM.qs('#design');
  var discs = PM.qs('#disciplines');
  var last = PM.qs('#handover');
  var dnav = PM.qs('#dnav');
  if (!first || !last || !dnav) return;

  var chips = PM.qsa('.dnav__chip', dnav);
  var list = PM.qs('.dnav__list', dnav);
  var sheets = ['design', 'chains', 'review', 'existing', 'handover'].map(function (id) { return document.getElementById(id); }).filter(Boolean);
  if (!chips.length || !sheets.length) return;

  var header = PM.qs('.site-header');
  var current = '';
  var lockUntil = 0;
  var ticking = false;

  function centerChip(chip) {
    if (!list || list.scrollWidth <= list.clientWidth + 2) return;
    var left = chip.offsetLeft - (list.clientWidth - chip.offsetWidth) / 2;
    list.scrollTo({ left: Math.max(0, left), behavior: PM.reduce ? 'auto' : 'smooth' });
  }

  function setActive(id) {
    if (id === current) return;
    current = id;
    chips.forEach(function (chip) {
      var on = chip.getAttribute('href') === '#' + id;
      if (on) { chip.setAttribute('aria-current', 'location'); centerChip(chip); }
      else chip.removeAttribute('aria-current');
    });
  }

  function clearActive() {
    if (!current) return;
    current = '';
    chips.forEach(function (chip) { chip.removeAttribute('aria-current'); });
  }

  /* header pill hides on scroll-down: slide the bar up to the viewport top meanwhile */
  function syncHeader() {
    if (!header) return;
    var hidden = header.classList.contains('is-hidden') && !header.matches(':focus-within');
    dnav.classList.toggle('is-hd-hidden', hidden);
  }
  if (header && window.MutationObserver) {
    new MutationObserver(syncHeader).observe(header, { attributes: true, attributeFilter: ['class'] });
  }
  header && header.addEventListener('focusin', syncHeader);
  header && header.addEventListener('focusout', syncHeader);
  syncHeader();

  function update() {
    ticking = false;
    var vh = window.innerHeight;
    var r = { top: first.getBoundingClientRect().top, bottom: last.getBoundingClientRect().bottom };
    /* bar is shown once the sections start under the header and until the last one has gone */
    var show = r.top < 140 && r.bottom > 220;
    dnav.classList.toggle('is-on', show);
    if (!show) { if (performance.now() > lockUntil) clearActive(); return; }
    if (lockUntil && performance.now() < lockUntil) return;
    var probe = vh * 0.42, found = '';
    for (var i = 0; i < sheets.length; i++) {
      var s = sheets[i].getBoundingClientRect();
      var bottom = (sheets[i] === first && discs) ? discs.getBoundingClientRect().bottom : s.bottom; /* design spans its six discipline sheets */
      if (s.top <= probe && bottom > probe) { found = sheets[i].id; break; }
    }
    if (found) setActive(found);
  }
  function req() { if (!ticking) { ticking = true; window.requestAnimationFrame(update); } }
  window.addEventListener('scroll', req, { passive: true });
  window.addEventListener('resize', req, { passive: true });
  window.addEventListener('load', req);

  /* absolute-pixel scroll (PM.scrollTo only handles elements correctly; see docs/NOTES-pages-a.md) */
  function scrollToY(y) {
    if (PM.lenis) PM.lenis.scrollTo(y, { duration: 1.3 });
    else window.scrollTo({ top: y, behavior: PM.reduce ? 'auto' : 'smooth' });
  }

  /* clicking a chip: land so the sheet label sits just below the pill + bar whatever state the
     header is in (the header returns on any upward scroll), and hold the highlight on the way */
  function goTo(id, e) {
    var el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    var pad = parseFloat(window.getComputedStyle(el).paddingTop) || 0;
    var y = el.getBoundingClientRect().top + window.pageYOffset + pad - 136;
    lockUntil = performance.now() + 1700;
    setActive(id);
    scrollToY(Math.max(0, Math.round(y)));
    if (window.history && history.pushState) { try { history.pushState(null, '', '#' + id); } catch (err) { /* file:// */ } }
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    try { el.focus({ preventScroll: true }); } catch (err2) { /* old browsers */ }
    window.setTimeout(req, 1800);
  }
  chips.forEach(function (chip) {
    chip.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      goTo((chip.getAttribute('href') || '').slice(1), e);
    });
  });
  PM.qsa('.svc-index__row').forEach(function (a) {
    a.addEventListener('click', function () { lockUntil = performance.now() + 1700; window.setTimeout(req, 1800); });
  });

  update();
});
