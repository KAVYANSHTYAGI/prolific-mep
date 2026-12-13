/* =====================================================================
   PROLIFIC MEP CONSULTANT — article & docs pages
   Header, mobile menu, reveal, calculators, image-compare slider.
   Vanilla JS · prefers-reduced-motion aware
   ===================================================================== */
(function () {
  'use strict';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));

  /* ---------- year ---------- */
  $$('[data-year]').forEach(el => (el.textContent = new Date().getFullYear()));

  /* ---------- header: hide on scroll down, show on scroll up ---------- */
  const header = $('.site-header');
  if (header) {
    let lastY = window.scrollY, ticking = false;
    const onScroll = () => {
      const y = window.scrollY;
      if (!document.body.classList.contains('menu-open')) {
        if (y > 320 && y > lastY + 6) header.classList.add('hide');
        else if (y < lastY - 6 || y < 320) header.classList.remove('hide');
      }
      lastY = y;
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) { window.requestAnimationFrame(onScroll); ticking = true; }
    }, { passive: true });
    onScroll();
  }

  /* ---------- mobile menu ---------- */
  const burger = $('.burger');
  const menu = $('#mobile-menu');
  const setMenu = (open) => {
    document.body.classList.toggle('menu-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
    if (burger) {
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    }
    if (menu) { if (open) menu.removeAttribute('inert'); else menu.setAttribute('inert', ''); }
  };
  if (menu) menu.setAttribute('inert', '');
  if (burger) {
    burger.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
    $$('.mobile-menu a').forEach(a => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
    window.matchMedia('(min-width:900px)').addEventListener('change', e => { if (e.matches) setMenu(false); });
  }

  /* ---------- reveal on scroll ---------- */
  const revealEls = $$('[data-reveal]');
  if (reduce || !('IntersectionObserver' in window)) {
    revealEls.forEach(el => el.classList.add('in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    revealEls.forEach(el => io.observe(el));
  }

  /* ---------- interactive engineering calculators ---------- */
  const round = (v, s) => Math.round(v / s) * s;
  function velStatus(v) {
    if (v < 3) return ['Oversized', 'warn'];
    if (v <= 7) return ['Optimal', 'ok'];
    if (v <= 9) return ['High', 'warn'];
    return ['Too high', 'bad'];
  }
  const COOL = { // typical peak cooling W/m² (rule of thumb)
    'Office': 110, 'IT office / BPO': 150, 'Retail / showroom': 160, 'Shopping mall': 175,
    'Restaurant': 230, 'Hospital': 150, 'Hotel guest room': 120, 'Auditorium / cinema': 260,
    'Classroom / school': 130, 'Server / IT room': 600 };
  /* Darcy-Weisbach + Altshul-Tsal friction (ASHRAE Fundamentals); same as assets/js/calculators.js */
  const fricPa = (Qs, D) => {
    const V = Qs / (Math.PI * D * D / 4), Re = 1.2 * V * D / 1.81e-5;
    let f = 0.11 * Math.pow(0.00009 / D + 68 / Re, 0.25);
    if (f < 0.018) f = 0.85 * f + 0.0028;
    return f / D * 0.6 * V * V;
  };
  const diaFor = (Qs, fr) => { let lo = 0.01, hi = 6; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (fricPa(Qs, m) > fr) lo = m; else hi = m; } return (lo + hi) / 2; };
  function compute(el) {
    const f = k => parseFloat((el.querySelector(`[data-field="${k}"]`) || {}).value);
    const sel = k => (el.querySelector(`[data-field="${k}"]`) || {}).value;
    const out = (k, v) => { const o = el.querySelector(`[data-out="${k}"]`); if (o) o.innerHTML = v; };
    const type = el.dataset.calc, PI = Math.PI;
    if (type === 'duct') {
      const q = f('q'), fr = f('f'), ar = Math.max(1, f('ar'));
      if (!(q > 0) || !(fr > 0)) { return; }
      const Qs = q / 3600;
      const D = diaFor(Qs, fr); // m
      const Dr = round(D * 1000, 25);
      const Vr = Qs / (PI * Math.pow(Dr / 1000, 2) / 4);
      const De = D * 1000;
      let H = De / (1.30 * Math.pow(ar, 0.625) * Math.pow(ar + 1, -0.25));
      H = round(H, 50); let W = round(ar * H, 50);
      H = Math.max(H, 100); W = Math.max(W, 100);
      const [s, c] = velStatus(Vr);
      out('round', `&Oslash;${Dr} <small>mm</small>`);
      out('rect', `${W} &times; ${H} <small>mm</small>`);
      out('vel', `${Vr.toFixed(1)} <small>m/s</small>`);
      const o = el.querySelector('[data-out="status"]'); if (o) { o.textContent = s; o.className = 'pill ' + c; }
    }
    if (type === 'pdrop') {
      const q = f('q'), dia = f('dia'), L = f('len'), n = f('fit') || 0;
      if (!(q > 0) || !(dia > 0)) { return; }
      const Qs = q / 3600, Dm = dia / 1000;
      const fr = fricPa(Qs, Dm);
      const V = Qs / (PI * Math.pow(Dm, 2) / 4);
      const Pv = 0.6 * V * V;
      const straight = fr * L, fitloss = n * 0.25 * Pv, total = straight + fitloss;
      out('fr', `${fr.toFixed(2)} <small>Pa/m</small>`);
      out('vel', `${V.toFixed(1)} <small>m/s</small>`);
      out('straight', `${straight.toFixed(0)} <small>Pa</small>`);
      out('total', `${total.toFixed(0)} <small>Pa</small>`);
    }
    if (type === 'cool') {
      const a = f('area'), wm2 = COOL[sel('type')] || 110;
      if (!(a > 0)) { return; }
      const kW = a * wm2 / 1000, TR = kW / 3.517, m2TR = a / TR;
      out('kw', `${kW.toFixed(1)} <small>kW</small>`);
      out('tr', `${TR.toFixed(1)} <small>TR</small>`);
      out('density', `${wm2} <small>W/m&sup2;</small>`);
      out('m2tr', `${m2TR.toFixed(1)} <small>m&sup2;/TR</small>`);
    }
    if (type === 'pue') {
      const it = f('it'); const PUEMAP = { 'Legacy air cooling': 1.6, 'Hot-aisle containment': 1.4, 'Rear-door heat exchanger': 1.25, 'Direct-to-chip liquid': 1.1, 'Immersion cooling': 1.05 };
      const pue = PUEMAP[sel('type')] || 1.4;
      if (!(it > 0)) { return; }
      const total = it * pue, overhead = total - it, baseTotal = it * 1.6;
      const saveP = (baseTotal - total) / baseTotal * 100;
      out('pue', `${pue.toFixed(2)}`);
      out('total', `${total.toFixed(0)} <small>kW</small>`);
      out('overhead', `${overhead.toFixed(0)} <small>kW</small>`);
      const o = el.querySelector('[data-out="save"]');
      if (o) {
        if (saveP > 0.5) { o.textContent = '−' + saveP.toFixed(0) + '% vs air'; o.className = 'pill ok'; }
        else if (saveP < -0.5) { o.textContent = '+' + (-saveP).toFixed(0) + '% vs air'; o.className = 'pill bad'; }
        else { o.textContent = 'baseline'; o.className = 'pill warn'; }
      }
    }
    if (type === 'cctv') {
      const n = f('cams'), br = f('br'), days = f('days'), hrs = f('hrs') || 24;
      if (!(n > 0) || !(br > 0)) { return; }
      const mbPerHrCam = br * 3600 / 8;        // MB per hour per camera
      const totalMB = mbPerHrCam * hrs * days * n;
      const tb = totalMB / 1e6, perDayTB = mbPerHrCam * hrs * n / 1e6;
      const bw = n * br;
      out('storage', `${tb.toFixed(1)} <small>TB</small>`);
      out('perday', `${perDayTB.toFixed(2)} <small>TB/day</small>`);
      out('bw', `${bw.toFixed(0)} <small>Mbps</small>`);
      out('raid', `${(tb * 1.25).toFixed(0)} <small>TB &middot; RAID</small>`);
    }
  }
  $$('.calc[data-calc]').forEach(el => {
    el.addEventListener('input', () => compute(el));
    el.addEventListener('change', () => compute(el));
    compute(el);
  });

  /* ---------- image-compare slider ---------- */
  $$('.compare').forEach(c => {
    const r = c.querySelector('input[type="range"]');
    const set = v => c.style.setProperty('--pos', v + '%');
    if (r) { r.addEventListener('input', () => set(r.value)); set(r.value); }
  });

  /* ---------- back to top ---------- */
  const toTop = $('.to-top');
  if (toTop) {
    let tt = false;
    window.addEventListener('scroll', () => {
      const show = window.scrollY > 700;
      if (show !== tt) { toTop.classList.toggle('show', show); tt = show; }
    }, { passive: true });
    toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }));
  }
})();
