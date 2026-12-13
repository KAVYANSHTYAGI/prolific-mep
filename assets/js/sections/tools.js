/* tools.js — wires every .tool[data-tool] to PMCalc (assets/js/calculators.js):
   live results, inline validation, metric/imperial toggle, copy, print report. */
(function () {
  'use strict';
  var C = window.PMCalc;
  if (!C) return;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function init(root) {
    var id = root.getAttribute('data-tool'), def = C.defs[id];
    var units = 'metric';
    var fields = {};
    var fieldEls = root.querySelectorAll('[data-field]');
    Array.prototype.forEach.call(fieldEls, function (wrap) {
      var key = wrap.getAttribute('data-field');
      fields[key] = { wrap: wrap, input: wrap.querySelector('input,select'), unit: wrap.querySelector('.tf__u'), err: wrap.querySelector('.tf__err') };
    });
    var out = root.querySelector('.tool__results');
    var status = root.querySelector('.tool__status');
    var segBtns = root.querySelectorAll('[data-units]');
    var report = document.getElementById('tool-report');
    var last = null;

    function values() {
      var v = {};
      Object.keys(fields).forEach(function (k) { v[k] = fields[k].input.value.trim(); });
      return v;
    }

    function paintUnits() {
      var i = units === 'imperial' ? 1 : 0;
      Object.keys(fields).forEach(function (k) {
        var f = def.fields[k];
        if (fields[k].unit && f.u) fields[k].unit.textContent = f.u[i];
      });
    }

    function render() {
      var r = C.run(id, values(), units);
      Object.keys(fields).forEach(function (k) {
        var f = fields[k], msg = r.errors[k];
        if (f.err) f.err.textContent = msg || '';
        if (msg) f.input.setAttribute('aria-invalid', 'true'); else f.input.removeAttribute('aria-invalid');
      });
      out.textContent = '';
      if (!r.ok) {
        last = null;
        out.appendChild(el('p', 'tool__empty', 'Fix the highlighted input to see results.'));
        root.classList.add('is-invalid');
        setActions(false);
        return;
      }
      root.classList.remove('is-invalid');
      last = r;
      r.results.forEach(function (row) {
        var card = el('div', 'rc' + (row.status ? ' rc--' + row.status : ''));
        card.appendChild(el('span', 'rc__l', row.label));
        var b = el('b', 'rc__v', row.value);
        if (row.unit) { b.appendChild(document.createTextNode(' ')); b.appendChild(el('small', null, row.unit)); }
        card.appendChild(b);
        out.appendChild(card);
      });
      setActions(true);
    }

    function setActions(on) {
      Array.prototype.forEach.call(root.querySelectorAll('[data-act]'), function (b) { b.disabled = !on; });
    }

    function plain() {
      var lines = [def.name + ' (' + units + ')', ''];
      Object.keys(fields).forEach(function (k) {
        var f = def.fields[k], inp = fields[k].input;
        var val = inp.tagName === 'SELECT' ? inp.value : inp.value + ' ' + f.u[units === 'imperial' ? 1 : 0];
        lines.push(f.label + ': ' + val);
      });
      lines.push('');
      last.results.forEach(function (r) { lines.push(r.label + ': ' + r.value + (r.unit ? ' ' + r.unit : '')); });
      lines.push('', 'Indicative result for early design. Verify with a full design calculation by a qualified engineer.', 'Prolific MEP Consultant - ' + location.href.split('#')[0]);
      return lines.join('\n');
    }

    function say(msg) {
      if (!status) return;
      status.textContent = msg;
      clearTimeout(say.t);
      say.t = setTimeout(function () { status.textContent = ''; }, 3500);
    }

    function copy() {
      if (!last) return;
      var text = plain();
      function fallback() {
        var ta = el('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0';
        document.body.appendChild(ta); ta.select();
        var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        say(ok ? 'Result copied.' : 'Copy failed. Select the results and copy manually.');
      }
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { say('Result copied.'); }, fallback);
      else fallback();
    }

    function buildReport() {
      if (!report || !last) return;
      report.textContent = '';
      report.appendChild(el('p', 'rep__co', 'Prolific MEP Consultant'));
      report.appendChild(el('h1', 'rep__t', def.name));
      var d = new Date();
      report.appendChild(el('p', 'rep__d', 'Date: ' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + ' - Units: ' + units));
      function table(title, rows) {
        report.appendChild(el('h2', 'rep__h', title));
        var t = el('table', 'rep__table'), tb = el('tbody');
        rows.forEach(function (r) { var tr = el('tr'); tr.appendChild(el('th', null, r[0])); tr.appendChild(el('td', null, r[1])); tb.appendChild(tr); });
        t.appendChild(tb); report.appendChild(t);
      }
      table('Inputs', Object.keys(fields).map(function (k) {
        var f = def.fields[k], inp = fields[k].input;
        return [f.label, inp.tagName === 'SELECT' ? inp.value : inp.value + ' ' + f.u[units === 'imperial' ? 1 : 0]];
      }));
      table('Results', last.results.map(function (r) { return [r.label, r.value + (r.unit ? ' ' + r.unit : '')]; }));
      report.appendChild(el('p', 'rep__disc', 'Indicative results for early design. Verify with a full design calculation by a qualified engineer. Prolific MEP Consultant accepts no liability for use of these figures without that check.'));
      report.appendChild(el('p', 'rep__url', location.href.split('#')[0]));
    }

    function toggle(next) {
      if (next === units) return;
      var toImp = next === 'imperial';
      Object.keys(fields).forEach(function (k) {
        var f = def.fields[k], inp = fields[k].input;
        if (f.select || !f.u || f.u[0] === f.u[1] && f.k === 1) return;
        var v = parseFloat(String(inp.value).replace(',', '.'));
        if (!isFinite(v)) return;
        var nv = toImp ? v * f.k : v / f.k;
        inp.value = String(+nv.toPrecision(4));
        var st = toImp ? inp.getAttribute('data-step-i') : inp.getAttribute('data-step-m');
        if (st) inp.step = st;
      });
      units = next;
      Array.prototype.forEach.call(segBtns, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-units') === units)); });
      paintUnits(); render();
    }

    root.addEventListener('input', function (e) { if (e.target.closest('[data-field]')) render(); });
    root.addEventListener('change', function (e) { if (e.target.closest('[data-field]')) render(); });
    root.addEventListener('submit', function (e) { e.preventDefault(); });
    Array.prototype.forEach.call(segBtns, function (b) { b.addEventListener('click', function () { toggle(b.getAttribute('data-units')); }); });
    var cb = root.querySelector('[data-act="copy"]'), pb = root.querySelector('[data-act="print"]');
    if (cb) cb.addEventListener('click', copy);
    if (pb) pb.addEventListener('click', function () { if (!last) return; buildReport(); window.print(); });
    window.addEventListener('beforeprint', function () { if (last) buildReport(); });

    paintUnits(); render();
  }

  Array.prototype.forEach.call(document.querySelectorAll('.tool[data-tool]'), init);
})();
