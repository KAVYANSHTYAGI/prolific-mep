/* ==========================================================================
   calculators.js — five free MEP calculators, pure functions, no dependencies.
   Exposes window.PMCalc (browser) and module.exports (node tests).

   Every tool: PMCalc.run(id, values, units) -> { ok, errors, results, status, inputs }
     values : { fieldKey: number|string } in the unit system given by `units`
     units  : 'metric' (default) | 'imperial'
   Formulas are the same as the legacy article calculators (assets/legacy/main.js).
   See docs/NOTES-tools.md for the checks against the legacy results.
   ========================================================================== */
(function (root) {
  'use strict';
  var PI = Math.PI;

  /* ---- unit factors: imperial value = metric value x K ---- */
  var K = {
    cfm: 0.5885780,          // m3/h -> CFM
    inwg100: 30.48 / 249.089, // Pa/m -> in.wg per 100 ft
    inwg: 1 / 249.089,       // Pa -> in.wg
    inch: 1 / 25.4,          // mm -> in
    ft: 3.280840,            // m -> ft
    fpm: 196.8504,           // m/s -> ft/min
    ft2: 10.76391,           // m2 -> ft2
    btuh: 3412.142,          // kW -> BTU/h
    wft2: 1 / 10.76391       // W/m2 -> W/ft2
  };

  var COOL = {                // typical peak cooling W/m2 (rule of thumb, same table as legacy)
    'Office': 110, 'IT office / BPO': 150, 'Retail / showroom': 160, 'Shopping mall': 175,
    'Restaurant': 230, 'Hospital': 150, 'Hotel guest room': 120, 'Auditorium / cinema': 260,
    'Classroom / school': 130, 'Server / IT room': 600
  };
  var PUEMAP = {
    'Legacy air cooling': 1.6, 'Hot-aisle containment': 1.4, 'Rear-door heat exchanger': 1.25,
    'Direct-to-chip liquid': 1.1, 'Immersion cooling': 1.05
  };

  function roundTo(v, s) { return Math.round(v / s) * s; }
  function num(v) { return typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); }
  function fmt(v, d) { return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }

  /* Friction rate of a round duct, Pa/m, for Q in m3/s and D in m.
     Darcy-Weisbach with the Altshul-Tsal friction factor, as given in ASHRAE
     Fundamentals (duct design chapter): f' = 0.11 (e/D + 68/Re)^0.25, and
     f = 0.85 f' + 0.0028 when f' < 0.018.  Galvanised steel e = 0.09 mm, air 1.2 kg/m3,
     mu = 1.81e-5 Pa.s.  (The legacy articles used a power-law fit that runs ~30% high
     against this; see docs/NOTES-tools.md.) */
  var EPS = 0.00009, RHO = 1.2, MU = 1.81e-5;
  function friction(Qs, D) {
    var V = Qs / (PI * D * D / 4), Re = RHO * V * D / MU;
    var f = 0.11 * Math.pow(EPS / D + 68 / Re, 0.25);
    if (f < 0.018) f = 0.85 * f + 0.0028;
    return f / D * 0.5 * RHO * V * V;
  }
  function diameterFor(Qs, fr) {            // friction falls monotonically with D: bisect
    var lo = 0.01, hi = 6;
    for (var i = 0; i < 80; i++) {
      var mid = (lo + hi) / 2;
      if (friction(Qs, mid) > fr) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  function velStatus(v) {
    if (v < 3) return { label: 'Oversized', level: 'warn' };
    if (v <= 7) return { label: 'Optimal', level: 'ok' };
    if (v <= 9) return { label: 'High', level: 'warn' };
    return { label: 'Too high', level: 'bad' };
  }

  /* ---- field limits are in METRIC; validate() converts for imperial ---- */
  var DEFS = {
    duct: {
      name: 'Duct size calculator',
      fields: {
        q:  { label: 'Airflow', min: 10, max: 500000, k: K.cfm, u: ['m³/h', 'CFM'] },
        f:  { label: 'Friction rate', min: 0.05, max: 5, k: K.inwg100, u: ['Pa/m', 'in.wg/100 ft'] },
        ar: { label: 'Aspect ratio (W:H)', min: 1, max: 6, k: 1, u: ['W:H', 'W:H'] }
      }
    },
    pdrop: {
      name: 'Duct pressure drop calculator',
      fields: {
        q:   { label: 'Airflow', min: 10, max: 500000, k: K.cfm, u: ['m³/h', 'CFM'] },
        dia: { label: 'Round duct diameter', min: 50, max: 3000, k: K.inch, u: ['mm', 'in'] },
        len: { label: 'Run length', min: 0.5, max: 2000, k: K.ft, u: ['m', 'ft'] },
        fit: { label: 'Bends and fittings', min: 0, max: 200, k: 1, int: true, u: ['no.', 'no.'] }
      }
    },
    cool: {
      name: 'Cooling load calculator',
      fields: {
        area: { label: 'Floor area', min: 1, max: 1000000, k: K.ft2, u: ['m²', 'ft²'] },
        type: { label: 'Building type', select: COOL }
      }
    },
    pue: {
      name: 'PUE calculator',
      fields: {
        it:   { label: 'IT load', min: 1, max: 1000000, k: 1, u: ['kW', 'kW'] },
        type: { label: 'Cooling approach', select: PUEMAP }
      }
    },
    cctv: {
      name: 'CCTV storage calculator',
      fields: {
        cams: { label: 'Cameras', min: 1, max: 10000, k: 1, int: true, u: ['no.', 'no.'] },
        br:   { label: 'Bitrate per camera', min: 0.1, max: 100, k: 1, u: ['Mbps', 'Mbps'] },
        days: { label: 'Retention', min: 1, max: 3650, k: 1, int: true, u: ['days', 'days'] },
        hrs:  { label: 'Recording hours per day', min: 1, max: 24, k: 1, u: ['h/day', 'h/day'] }
      }
    }
  };

  /* ---- validation: returns { errors:{key:msg}, metric:{key:value} } ---- */
  function validate(id, values, units) {
    var imp = units === 'imperial', d = DEFS[id], errors = {}, m = {};
    Object.keys(d.fields).forEach(function (k) {
      var f = d.fields[k], raw = values[k];
      if (f.select) {
        if (!Object.prototype.hasOwnProperty.call(f.select, raw)) errors[k] = 'Choose an option.';
        else m[k] = raw;
        return;
      }
      if (raw === '' || raw === null || raw === undefined) { errors[k] = 'Enter a number.'; return; }
      var v = num(raw);
      if (!isFinite(v)) { errors[k] = 'Enter a number.'; return; }
      var factor = imp ? f.k : 1, unit = f.u[imp ? 1 : 0];
      var mv = v / factor;
      if (f.int && Math.abs(v - Math.round(v)) > 1e-9) { errors[k] = 'Enter a whole number.'; return; }
      var tol = 1e-9 * Math.max(1, Math.abs(f.max));
      if (mv < f.min - tol || mv > f.max + tol) {
        var lo = f.min * factor, hi = f.max * factor;
        var dp = function (x) { return x >= 100 ? fmt(Math.round(x), 0) : fmt(+x.toPrecision(3), x < 1 ? 2 : (x < 10 ? 1 : 0)); };
        errors[k] = 'Enter a value from ' + dp(lo) + ' to ' + dp(hi) + ' ' + unit + '.';
        return;
      }
      m[k] = mv;
    });
    return { errors: errors, metric: m };
  }

  /* ---- the five calculators (metric in, result rows out) ---- */
  function runDuct(m, imp) {
    var Qs = m.q / 3600, ar = Math.max(1, m.ar);
    var D = diameterFor(Qs, m.f);
    var rnd = imp ? 25.4 : 25, rstep = imp ? 25.4 : 50;
    var Dr = roundTo(D * 1000, rnd);
    var Vr = Qs / (PI * Math.pow(Dr / 1000, 2) / 4);
    var De = D * 1000;
    var H = De / (1.30 * Math.pow(ar, 0.625) * Math.pow(ar + 1, -0.25));
    H = roundTo(H, rstep); var W = roundTo(ar * H, rstep);
    var min = imp ? 101.6 : 100; H = Math.max(H, min); W = Math.max(W, min);
    var st = velStatus(Vr);
    if (imp) {
      return { results: [
        { key: 'round', label: 'Round duct', value: 'Ø' + fmt(Dr * K.inch, 0), unit: 'in' },
        { key: 'rect', label: 'Rectangular duct', value: fmt(W * K.inch, 0) + ' × ' + fmt(H * K.inch, 0), unit: 'in' },
        { key: 'vel', label: 'Velocity', value: fmt(Vr * K.fpm, 0), unit: 'ft/min' },
        { key: 'status', label: 'Velocity check', value: st.label, status: st.level }
      ], raw: { D: D * 1000, Dr: Dr, W: W, H: H, V: Vr } };
    }
    return { results: [
      { key: 'round', label: 'Round duct', value: 'Ø' + Dr, unit: 'mm' },
      { key: 'rect', label: 'Rectangular duct', value: W + ' × ' + H, unit: 'mm' },
      { key: 'vel', label: 'Velocity', value: Vr.toFixed(1), unit: 'm/s' },
      { key: 'status', label: 'Velocity check', value: st.label, status: st.level }
    ], raw: { D: D * 1000, Dr: Dr, W: W, H: H, V: Vr } };
  }

  function runPdrop(m, imp) {
    var Qs = m.q / 3600, Dm = m.dia / 1000;
    var fr = friction(Qs, Dm);
    var V = Qs / (PI * Dm * Dm / 4);
    var Pv = 0.5 * RHO * V * V;          // dynamic pressure
    var straight = fr * m.len, fitloss = m.fit * 0.25 * Pv, total = straight + fitloss;
    var raw = { fr: fr, V: V, straight: straight, total: total };
    if (imp) return { results: [
      { key: 'fr', label: 'Friction rate', value: fmt(fr * K.inwg100, 3), unit: 'in.wg/100 ft' },
      { key: 'vel', label: 'Velocity', value: fmt(V * K.fpm, 0), unit: 'ft/min' },
      { key: 'straight', label: 'Straight-duct loss', value: fmt(straight * K.inwg, 3), unit: 'in.wg' },
      { key: 'total', label: 'Total pressure drop', value: fmt(total * K.inwg, 3), unit: 'in.wg' }
    ], raw: raw };
    return { results: [
      { key: 'fr', label: 'Friction rate', value: fr.toFixed(2), unit: 'Pa/m' },
      { key: 'vel', label: 'Velocity', value: V.toFixed(1), unit: 'm/s' },
      { key: 'straight', label: 'Straight-duct loss', value: straight.toFixed(0), unit: 'Pa' },
      { key: 'total', label: 'Total pressure drop', value: total.toFixed(0), unit: 'Pa' }
    ], raw: raw };
  }

  function runCool(m, imp) {
    var wm2 = COOL[m.type], a = m.area;
    var kW = a * wm2 / 1000, TR = kW / 3.517, m2TR = a / TR;
    var raw = { kW: kW, TR: TR, wm2: wm2, m2TR: m2TR };
    if (imp) return { results: [
      { key: 'kw', label: 'Cooling load', value: fmt(kW * K.btuh, 0), unit: 'BTU/h' },
      { key: 'tr', label: 'In tons of refrigeration', value: fmt(TR, 1), unit: 'TR' },
      { key: 'density', label: 'Load density', value: fmt(wm2 * K.wft2, 1), unit: 'W/ft²' },
      { key: 'm2tr', label: 'Area per ton', value: fmt(m2TR * K.ft2, 0), unit: 'ft²/TR' }
    ], raw: raw };
    return { results: [
      { key: 'kw', label: 'Cooling load', value: fmt(kW, 1), unit: 'kW' },
      { key: 'tr', label: 'In tons of refrigeration', value: fmt(TR, 1), unit: 'TR' },
      { key: 'density', label: 'Load density', value: String(wm2), unit: 'W/m²' },
      { key: 'm2tr', label: 'Area per ton', value: fmt(m2TR, 1), unit: 'm²/TR' }
    ], raw: raw };
  }

  function runPue(m) {
    var pue = PUEMAP[m.type], it = m.it;
    var total = it * pue, overhead = total - it, baseTotal = it * 1.6;
    var saveP = (baseTotal - total) / baseTotal * 100;
    var cmp, lvl;
    if (saveP > 0.5) { cmp = '−' + saveP.toFixed(0) + '% vs air-cooled'; lvl = 'ok'; }
    else if (saveP < -0.5) { cmp = '+' + (-saveP).toFixed(0) + '% vs air-cooled'; lvl = 'bad'; }
    else { cmp = 'Same as air-cooled baseline'; lvl = 'warn'; }
    return { results: [
      { key: 'pue', label: 'Assumed PUE', value: pue.toFixed(2), unit: '' },
      { key: 'total', label: 'Total facility power', value: total.toFixed(0), unit: 'kW' },
      { key: 'overhead', label: 'Cooling and other overhead', value: overhead.toFixed(0), unit: 'kW' },
      { key: 'save', label: 'Compared with legacy air cooling', value: cmp, status: lvl }
    ], raw: { pue: pue, total: total, overhead: overhead, saveP: saveP } };
  }

  function runCctv(m) {
    var n = m.cams, br = m.br, days = m.days, hrs = m.hrs;
    var mbPerHrCam = br * 3600 / 8;                 // MB per hour per camera
    var totalMB = mbPerHrCam * hrs * days * n;
    var tb = totalMB / 1e6, perDayTB = mbPerHrCam * hrs * n / 1e6, bw = n * br;
    return { results: [
      { key: 'storage', label: 'Total storage', value: tb.toFixed(1), unit: 'TB' },
      { key: 'perday', label: 'Storage per day', value: perDayTB.toFixed(2), unit: 'TB/day' },
      { key: 'bw', label: 'Total recording bandwidth', value: bw.toFixed(0), unit: 'Mbps' },
      { key: 'raid', label: 'With 25% RAID / overhead', value: (tb * 1.25).toFixed(0), unit: 'TB' }
    ], raw: { tb: tb, perDayTB: perDayTB, bw: bw } };
  }

  var RUN = { duct: runDuct, pdrop: runPdrop, cool: runCool, pue: runPue, cctv: runCctv };

  function run(id, values, units) {
    if (!DEFS[id]) throw new Error('Unknown tool: ' + id);
    units = units === 'imperial' ? 'imperial' : 'metric';
    var v = validate(id, values || {}, units);
    if (Object.keys(v.errors).length) return { ok: false, errors: v.errors, results: [] };
    var r = RUN[id](v.metric, units === 'imperial');
    return { ok: true, errors: {}, results: r.results, raw: r.raw, metric: v.metric };
  }

  var api = { run: run, validate: validate, defs: DEFS, factors: K, COOL: COOL, PUEMAP: PUEMAP,
    _friction: friction, _diameterFor: diameterFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PMCalc = api;
})(typeof window !== 'undefined' ? window : globalThis);
