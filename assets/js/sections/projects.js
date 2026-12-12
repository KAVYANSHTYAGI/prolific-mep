/* projects.js — Projects page
   Filterable archive table: sector filters (aria-pressed, native buttons so Enter/Space work) + search,
   URL hash preselects a sector, empty state. Reveals/split are core.js. */
PM.onReady(function () {
  var root = PM.qs('#portfolio');
  if (!root) return;
  var grid = PM.qs('[data-pgrid]', root);
  var bar = PM.qs('[data-pf]', root);
  if (!grid || !bar) return;

  var cards = PM.qsa('.prow', grid);
  var chips = PM.qsa('[data-filter]', bar);
  var input = PM.qs('input[type="search"]', bar);
  var status = PM.qs('[data-status]', bar);
  var empty = PM.qs('[data-empty]', root);
  var emptyQ = empty && PM.qs('[data-empty-q]', empty);
  var resetBtn = empty && PM.qs('[data-reset]', empty);

  var ALIAS = {
    hospitals: 'healthcare', hospital: 'healthcare', health: 'healthcare',
    hotels: 'hospitality', hotel: 'hospitality',
    housing: 'residential', homes: 'residential',
    offices: 'commercial', office: 'commercial', 'commercial-office': 'commercial',
    'it-parks': 'itpark', 'it-park': 'itpark', itparks: 'itpark',
    factories: 'industrial', factory: 'industrial', plants: 'industrial',
    cinemas: 'cinema', auditoria: 'cinema',
    heritage: 'public', institutional: 'public', 'public-heritage': 'public'
  };

  /* ---------- sector labels and counts from the real rows ---------- */
  var labels = {};
  var counts = { all: cards.length };
  chips.forEach(function (c) { labels[c.getAttribute('data-filter')] = c.textContent.trim(); });
  cards.forEach(function (card) {
    (card.getAttribute('data-sectors') || '').split(/\s+/).forEach(function (s) { if (s) counts[s] = (counts[s] || 0) + 1; });
  });

  /* ---------- state ---------- */
  var sector = 'all';
  var query = '';

  function matches(card) {
    var okSector = sector === 'all' || (' ' + card.getAttribute('data-sectors') + ' ').indexOf(' ' + sector + ' ') > -1;
    if (!okSector) return false;
    if (!query) return true;
    var hay = card.getAttribute('data-q') || '';
    return query.split(/\s+/).every(function (t) { return hay.indexOf(t) > -1; });
  }

  function setPressed() {
    chips.forEach(function (c) { c.setAttribute('aria-pressed', c.getAttribute('data-filter') === sector ? 'true' : 'false'); });
  }

  function describe(shown) {
    var bits = ['Showing ' + shown + ' of ' + cards.length + ' projects'];
    if (sector !== 'all') bits.push(labels[sector] || sector);
    if (query) bits.push('\u201c' + query + '\u201d');
    return bits.join(' · ');
  }

  function apply() {
    var shown = 0;
    cards.forEach(function (card) {
      var ok = matches(card);
      card.hidden = !ok;
      if (ok) shown++;
    });
    setPressed();
    if (status) status.textContent = describe(shown);
    if (empty) {
      empty.hidden = shown > 0;
      if (emptyQ) emptyQ.textContent = [sector !== 'all' ? (labels[sector] || sector) : '', query ? '\u201c' + query + '\u201d' : ''].filter(Boolean).join(' + ') || 'these filters';
    }
    grid.hidden = shown === 0;
    PM.refresh();
  }

  function setSector(next) {
    if (!next || (next !== 'all' && !counts[next])) next = 'all';
    sector = next;
    apply();
  }

  function writeHash() {
    if (!window.history || !history.replaceState) return;
    var h = sector === 'all' ? location.pathname + location.search : '#' + sector;
    try { history.replaceState(null, '', h); } catch (e) { /* file:// */ }
  }

  function fromHash() {
    var h = '';
    try { h = decodeURIComponent((location.hash || '').replace(/^#/, '')).toLowerCase(); } catch (e) { return null; }
    if (!h) return null;
    if (ALIAS[h]) h = ALIAS[h];
    return counts[h] ? h : null;
  }

  /* ---------- events ---------- */
  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      var next = chip.getAttribute('data-filter');
      if (next === sector) return;
      setSector(next);
      writeHash();
    });
  });

  var timer = 0;
  if (input) {
    input.addEventListener('input', function () {
      window.clearTimeout(timer);
      timer = window.setTimeout(function () {
        var q = input.value.trim().toLowerCase().replace(/\s+/g, ' ');
        if (q === query) return;
        query = q;
        apply();
      }, 160);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && input.value) { input.value = ''; query = ''; apply(); }
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      sector = 'all'; query = ''; if (input) input.value = '';
      apply(); writeHash();
      var all = chips[0]; if (all) all.focus();
    });
  }

  window.addEventListener('hashchange', function () {
    var h = fromHash();
    if (h && h !== sector) setSector(h);
    else if (!location.hash && sector !== 'all') setSector('all');
  });

  /* ---------- go ---------- */
  bar.hidden = false;
  var initial = fromHash();
  if (initial) {
    setSector(initial);
    /* land on the filtered grid once layout has settled */
    var land = function () { window.setTimeout(function () { PM.scrollTo(root, { immediate: true }); }, 120); };
    if (document.readyState === 'complete') land(); else window.addEventListener('load', land);
  } else {
    apply();
  }
});
