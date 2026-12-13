/* ==========================================================================
   contact.js — Contact page: enquiry form (validation, uploads, pluggable submit) + FAQ accordion.
   Self-sufficient: works even if core.js / GSAP never loaded (PM is only used for smooth scrolling).

   SUBMIT HANDLER (no backend yet)
     <form data-endpoint="">  -> empty: opens the visitor's email app (mailto:) with the enquiry filled in.
     <form data-endpoint="https://formspree.io/f/XXXX"> (Formspree / Web3Forms / any POST endpoint)
        data-format="formdata" (default)  multipart POST, attachments sent as files
        data-format="json"                JSON POST, attachments listed by name/size only
   Honeypot "_gotcha": if filled, success is faked and nothing is sent.
   ========================================================================== */
(function () {
  'use strict';

  var d = document;
  function $(sel, root) { return (root || d).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || d).querySelectorAll(sel)); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function reduced() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  /* scroll an element ~100px below the top edge. Uses an absolute target so it is immune to the
     (stale) header-offset maths in PM.scrollTo, and respects reduced motion. */
  function bringIntoView(el) {
    var top = Math.max(0, el.getBoundingClientRect().top + window.pageYOffset - 100);
    if (window.PM && PM.lenis && !reduced()) PM.lenis.scrollTo(top, { duration: 0.9 });
    else window.scrollTo({ top: top, behavior: reduced() ? 'auto' : 'smooth' });
  }

  /* ======================================================================
     ENQUIRY FORM
     ====================================================================== */
  function initForm() {
    var form = $('#enquiry-form');
    if (!form) return;

    var MAX_BYTES = 25 * 1024 * 1024;
    var MAX_FILES = 10;
    var OK_EXT = ['pdf', 'dwg', 'jpg', 'jpeg', 'png', 'zip'];
    var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    var summary = $('#ct-summary');
    var summaryH = $('#ct-summary-h');
    var summaryList = $('.ct-summary__list', summary);
    var alertBox = $('#ct-alert');
    var statusLive = $('#ct-status');
    var submitBtn = $('.ct-submit', form);
    var submitLabel = $('.ct-submit__label', form);
    var success = $('#ct-success');
    var sending = false;

    /* ---------- validation rules (keyed by input id) ---------- */
    var rules = [
      { id: 'f-name', label: 'Full name', check: function (v) {
        v = v.trim();
        if (!v) return 'Enter your full name.';
        if (v.length < 2) return 'Enter your full name (at least two characters).';
        return '';
      } },
      { id: 'f-email', label: 'Email', check: function (v) {
        v = v.trim();
        if (!v) return 'Enter your email address.';
        if (!EMAIL_RE.test(v)) return 'That email address doesn’t look right. Check it has an @ and a domain, like name@company.com.';
        return '';
      } },
      { id: 'f-phone', label: 'Phone', check: function (v) {
        v = v.trim();
        if (!v) return '';
        var digits = v.replace(/\D/g, '');
        if (!/^[+()\d][\d\s().\-]*$/.test(v) || digits.length < 7 || digits.length > 15)
          return 'Enter a valid phone number (7 to 15 digits). Add the country code if the number is outside India.';
        return '';
      } },
      { id: 'f-type', label: 'Project type', check: function (v) {
        return v ? '' : 'Choose the type of project.';
      } },
      { id: 'f-message', label: 'Message', check: function (v) {
        v = v.trim();
        if (!v) return 'Tell us about the project.';
        if (v.length < 10) return 'Add a little more detail (at least 10 characters).';
        return '';
      } },
      { id: 'f-consent', label: 'Consent', check: function (v, el) {
        return el.checked ? '' : 'Tick the box so we can use your details to reply.';
      } }
    ];
    var ruleById = {};
    rules.forEach(function (r) { r.el = $('#' + r.id); r.err = $('#' + r.id + '-err'); ruleById[r.id] = r; });

    function setError(rule, msg) {
      if (!rule.el || !rule.err) return;
      if (msg) {
        rule.el.setAttribute('aria-invalid', 'true');
        rule.err.textContent = msg;
      } else {
        rule.el.removeAttribute('aria-invalid');
        rule.err.textContent = '';
      }
    }
    function validateRule(rule) {
      if (!rule.el) return '';
      var msg = rule.check(rule.el.value, rule.el);
      setError(rule, msg);
      return msg;
    }
    function validateAll() {
      var bad = [];
      rules.forEach(function (r) {
        var m = validateRule(r);
        if (m) bad.push({ rule: r, msg: m });
      });
      return bad;
    }

    /* validate on blur (once the user has been in the field), re-check live while it is invalid */
    rules.forEach(function (r) {
      if (!r.el) return;
      var evt = r.el.type === 'checkbox' || r.el.tagName === 'SELECT' ? 'change' : 'input';
      r.el.addEventListener('blur', function () { r.touched = true; validateRule(r); refreshSummary(); });
      r.el.addEventListener(evt, function () {
        if (r.el.getAttribute('aria-invalid') === 'true' || evt === 'change') { validateRule(r); refreshSummary(); }
      });
    });

    /* ---------- error summary (takes focus on a failed submit) ---------- */
    function renderSummary(bad) {
      summaryList.innerHTML = '';
      bad.forEach(function (b) {
        var li = d.createElement('li');
        var a = d.createElement('a');
        a.href = '#' + b.rule.id;
        a.textContent = b.rule.label + ': ' + b.msg;
        a.addEventListener('click', function (e) {
          e.preventDefault();
          b.rule.el.focus();
        });
        li.appendChild(a);
        summaryList.appendChild(li);
      });
      summaryH.textContent = bad.length === 1 ? 'There is 1 problem with your enquiry' : 'There are ' + bad.length + ' problems with your enquiry';
    }
    function currentBad() {
      return rules.filter(function (r) { return r.el && r.el.getAttribute('aria-invalid') === 'true'; })
        .map(function (r) { return { rule: r, msg: r.err.textContent }; });
    }
    function refreshSummary() {
      if (summary.hidden) return;
      var bad = currentBad();
      if (!bad.length) { summary.hidden = true; return; }
      renderSummary(bad);
    }
    function showSummary(bad) {
      renderSummary(bad);
      summary.hidden = false;
      summary.focus({ preventScroll: true });
      bringIntoView(summary);
    }

    /* ======================================================================
       FILE UPLOAD
       ====================================================================== */
    var drop = $('[data-drop]', form);
    var pick = $('[data-pick]', form);
    var fileInput = $('#f-files');
    var fileList = $('#f-files-list');
    var fileErr = $('#f-files-err');
    var fileStatus = $('#f-files-status');
    var files = [];

    function fmtSize(n) {
      if (n < 1024) return n + ' B';
      if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB';
      return (n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0) + ' MB';
    }
    function extOf(name) {
      var i = name.lastIndexOf('.');
      return i > 0 ? name.slice(i + 1).toLowerCase() : '';
    }
    function showFileErrors(list) {
      fileErr.innerHTML = '';
      if (!list.length) return;
      list.forEach(function (msg) {
        var s = d.createElement('span');
        s.className = 'ct-err__line';
        s.textContent = msg;
        fileErr.appendChild(s);
      });
    }
    function announce(msg) { if (fileStatus) { fileStatus.textContent = ''; setTimeout(function () { fileStatus.textContent = msg; }, 30); } }

    function renderFiles() {
      fileList.innerHTML = '';
      files.forEach(function (f, i) {
        var li = d.createElement('li'); li.className = 'ct-file';
        var ext = d.createElement('span'); ext.className = 'ct-file__ext'; ext.setAttribute('aria-hidden', 'true'); ext.textContent = extOf(f.name) || 'file';
        var nm = d.createElement('span'); nm.className = 'ct-file__name'; nm.textContent = f.name; nm.title = f.name;
        var sz = d.createElement('span'); sz.className = 'ct-file__size'; sz.textContent = fmtSize(f.size);
        var rm = d.createElement('button'); rm.type = 'button'; rm.className = 'ct-file__rm';
        rm.setAttribute('aria-label', 'Remove ' + f.name + ' (' + fmtSize(f.size) + ')');
        rm.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
        rm.addEventListener('click', function () { removeFile(i); });
        li.appendChild(ext); li.appendChild(nm); li.appendChild(sz); li.appendChild(rm);
        fileList.appendChild(li);
      });
      fileList.hidden = !files.length;
    }
    function addFiles(list) {
      var rejects = [], added = 0;
      Array.prototype.slice.call(list).forEach(function (f) {
        var ext = extOf(f.name);
        if (OK_EXT.indexOf(ext) === -1) { rejects.push(f.name + ': file type not supported. Use PDF, DWG, JPG, PNG or ZIP.'); return; }
        if (f.size === 0) { rejects.push(f.name + ': the file is empty.'); return; }
        if (f.size > MAX_BYTES) { rejects.push(f.name + ': ' + fmtSize(f.size) + ' is over the 25 MB limit.'); return; }
        if (files.some(function (x) { return x.name === f.name && x.size === f.size && x.lastModified === f.lastModified; })) {
          rejects.push(f.name + ': already added.'); return;
        }
        if (files.length >= MAX_FILES) { rejects.push(f.name + ': limit of ' + MAX_FILES + ' files reached.'); return; }
        files.push(f); added++;
      });
      renderFiles();
      showFileErrors(rejects);
      var msg = added ? added + (added === 1 ? ' file' : ' files') + ' added. ' + files.length + ' attached in total.' : '';
      if (rejects.length) msg += (msg ? ' ' : '') + rejects.length + (rejects.length === 1 ? ' file was' : ' files were') + ' not added. ' + rejects.join(' ');
      if (msg) announce(msg);
    }
    function removeFile(i) {
      var gone = files.splice(i, 1)[0];
      renderFiles();
      showFileErrors([]);
      announce((gone ? gone.name : 'File') + ' removed. ' + files.length + (files.length === 1 ? ' file' : ' files') + ' attached.');
      var btns = $$('.ct-file__rm', fileList);
      var next = btns[Math.min(i, btns.length - 1)];
      (next || pick).focus();
    }

    if (pick && fileInput) {
      pick.addEventListener('click', function () { fileInput.click(); });
      fileInput.addEventListener('change', function () {
        addFiles(fileInput.files);
        fileInput.value = ''; /* so choosing the same file again still fires change */
      });
    }
    if (drop) {
      var depth = 0;
      var hasFiles = function (e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') !== -1; };
      drop.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; e.preventDefault(); depth++; drop.classList.add('is-dragover'); });
      drop.addEventListener('dragover', function (e) { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
      drop.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) drop.classList.remove('is-dragover'); });
      drop.addEventListener('drop', function (e) {
        if (!hasFiles(e)) return;
        e.preventDefault(); depth = 0; drop.classList.remove('is-dragover');
        addFiles(e.dataTransfer.files);
      });
      /* a drop that misses the zone must not navigate the tab away to the dropped file */
      ['dragover', 'drop'].forEach(function (t) {
        window.addEventListener(t, function (e) { if (hasFiles(e) && !drop.contains(e.target)) e.preventDefault(); });
      });
    }

    /* ======================================================================
       SUBMIT
       ====================================================================== */
    function setSending(on) {
      sending = on;
      form.setAttribute('aria-busy', on ? 'true' : 'false');
      submitBtn.classList.toggle('is-loading', on);
      if (on) submitBtn.setAttribute('aria-disabled', 'true'); else submitBtn.removeAttribute('aria-disabled');
      submitLabel.textContent = on ? 'Sending…' : 'Send enquiry';
      statusLive.textContent = on ? 'Sending your enquiry.' : '';
    }
    function showAlert(msg) {
      alertBox.innerHTML = '';
      var s = d.createElement('strong'); s.textContent = 'We couldn’t send your enquiry. ';
      alertBox.appendChild(s);
      msg = String(msg || '').replace(/\s*$/, '');
      if (!/[.!?]$/.test(msg)) msg += '.';
      alertBox.appendChild(d.createTextNode(msg + ' Your details are still here, so you can try again, or reach us by phone, email or WhatsApp.'));
      alertBox.hidden = false;
    }

    function payload() {
      var fd = new FormData();
      $$('input, select, textarea', form).forEach(function (el) {
        if (!el.name || el.type === 'file') return;
        if (el.type === 'checkbox') { if (el.checked) fd.append(el.name, el.value || 'yes'); return; }
        fd.append(el.name, el.value);
      });
      fd.append('page', location.pathname.split('/').pop() || 'contact.html');
      return fd;
    }

    async function send() {
      var endpoint = (form.getAttribute('data-endpoint') || '').trim();
      var format = (form.getAttribute('data-format') || 'formdata').toLowerCase();
      form.setAttribute('data-mode', endpoint ? 'live' : 'mailto');

      if (!endpoint) {
        /* No backend yet: be honest. Hand the enquiry to the visitor's own email app, addressed to the studio. */
        var lines = [];
        [['Name', '#f-name'], ['Company', '#f-company'], ['Email', '#f-email'], ['Phone', '#f-phone'], ['Project type', '#f-type'],
         ['Building type', '#f-building'], ['Approximate area', '#f-area'], ['Location', '#f-location']].forEach(function (p) {
          var v = ($(p[1]).value || '').trim();
          if (v) lines.push(p[0] + ': ' + v);
        });
        lines.push('', ($('#f-message').value || '').trim());
        if (files.length) lines.push('', 'Files to attach: ' + files.map(function (f) { return f.name; }).join(', '));
        var href = 'mailto:Prolificconsulting1@gmail.com?subject=' + encodeURIComponent('Enquiry from the Prolific MEP website') +
          '&body=' + encodeURIComponent(lines.join('\n'));
        await sleep(reduced() ? 100 : 400);
        window.location.href = href;
        return { simulated: true };
      }

      var fd = payload();
      var init = { method: 'POST', headers: { Accept: 'application/json' } };
      if (format === 'json') {
        var obj = {};
        fd.forEach(function (v, k) { obj[k] = v; });
        obj.attachments = files.map(function (f) { return { name: f.name, size: f.size, type: f.type }; });
        init.headers['Content-Type'] = 'application/json';
        init.body = JSON.stringify(obj);
      } else {
        files.forEach(function (f) { fd.append('attachments', f, f.name); });
        init.body = fd; /* browser sets the multipart boundary */
      }

      var ctl = ('AbortController' in window) ? new AbortController() : null;
      var timer = ctl ? setTimeout(function () { ctl.abort(); }, 120000) : null;
      if (ctl) init.signal = ctl.signal;
      var res;
      try { res = await fetch(endpoint, init); }
      catch (e) {
        throw new Error(e && e.name === 'AbortError' ? 'The request timed out.' : 'The network connection failed.');
      } finally { if (timer) clearTimeout(timer); }

      var data = null;
      try { data = await res.json(); } catch (e) { /* non-JSON body is fine */ }
      var failed = !res.ok || (data && (data.success === false || data.ok === false));
      if (failed) {
        var m = data && (data.message || (data.errors && data.errors[0] && (data.errors[0].message || data.errors[0])) || data.error);
        throw new Error(typeof m === 'string' && m ? m : 'The server returned an error (' + res.status + ').');
      }
      return { simulated: false };
    }

    function showSuccess(res) {
      var viaMail = !!(res && res.simulated);
      $$('[data-when]', success).forEach(function (n) { n.hidden = n.getAttribute('data-when') !== (viaMail ? 'mailto' : 'live'); });
      var name = ($('#f-name').value || '').trim().split(/\s+/)[0];
      var nm = $('[data-success-name]', success); if (nm) nm.textContent = name ? ', ' + name : '';
      var fl = $('[data-success-files]', success);
      if (fl) fl.textContent = files.length ? ', with ' + files.length + (files.length === 1 ? ' attachment' : ' attachments') : '';
      var sum = $('[data-success-sum]', success);
      if (sum) {
        sum.innerHTML = '';
        [['Email', $('#f-email').value.trim()], ['Project', $('#f-type').value], ['Files', files.length ? files.length + ' attached' : 'None']].forEach(function (p) {
          if (!p[1]) return;
          var dt = d.createElement('dt'); dt.textContent = p[0];
          var dd = d.createElement('dd'); dd.textContent = p[1];
          sum.appendChild(dt); sum.appendChild(dd);
        });
      }
      form.hidden = true;
      success.hidden = false;
      success.focus({ preventScroll: true });
      bringIntoView(success);
    }

    function resetForm() {
      form.reset();
      files = []; renderFiles(); showFileErrors([]);
      rules.forEach(function (r) { setError(r, ''); r.touched = false; });
      summary.hidden = true; alertBox.hidden = true;
      success.hidden = true; form.hidden = false;
      var first = $('#f-name'); if (first) first.focus();
    }
    var again = $('[data-again]', success);
    if (again) again.addEventListener('click', resetForm);

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (sending) return;
      alertBox.hidden = true;

      var bad = validateAll();
      if (bad.length) { showSummary(bad); return; }
      summary.hidden = true;

      setSending(true);
      try {
        var sent = { simulated: false };
        var honey = form.elements['_gotcha'];
        if (honey && honey.value) { await sleep(700); }   /* bot: look successful, send nothing */
        else { sent = await send(); }
        showSuccess(sent);
      } catch (err) {
        showAlert((err && err.message) ? err.message : 'Something went wrong.');
        alertBox.hidden = false;
      } finally {
        setSending(false);
      }
    });
  }

  /* ======================================================================
     FAQ ACCORDION (WAI-ARIA accordion pattern; arrow/Home/End move between headers)
     ====================================================================== */
  function initAccordion() {
    var root = $('[data-acc]');
    if (!root) return;
    var items = $$('.ct-acc__item', root);
    var btns = items.map(function (it) { return $('.ct-acc__btn', it); });

    function set(i, open) {
      var btn = btns[i];
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      items[i].classList.toggle('is-open', open);
    }
    btns.forEach(function (btn, i) {
      btn.addEventListener('click', function () { set(i, btn.getAttribute('aria-expanded') !== 'true'); });
      btn.addEventListener('keydown', function (e) {
        var n = btns.length, to = -1;
        if (e.key === 'ArrowDown') to = (i + 1) % n;
        else if (e.key === 'ArrowUp') to = (i - 1 + n) % n;
        else if (e.key === 'Home') to = 0;
        else if (e.key === 'End') to = n - 1;
        if (to > -1) { e.preventDefault(); btns[to].focus(); }
      });
    });
    root.classList.add('is-ready');

    /* deep link: contact.html#faq-a3 opens that answer */
    if (location.hash && /^#faq-a\d+$/.test(location.hash)) {
      var panel = $(location.hash);
      var idx = panel ? items.indexOf(panel.closest('.ct-acc__item')) : -1;
      if (idx > -1) set(idx, true);
    }
  }

  /* ======================================================================
     MAP: iframes swallow wheel/touch, so it only takes the pointer after a click
     ====================================================================== */
  function initMap() {
    var frame = $('[data-map]');
    if (!frame) return;
    function on() { frame.classList.add('is-active'); }
    function off() { frame.classList.remove('is-active'); }
    frame.addEventListener('click', on);
    frame.addEventListener('mouseleave', off);
    d.addEventListener('pointerdown', function (e) { if (!frame.contains(e.target)) off(); });
    d.addEventListener('keydown', function (e) { if (e.key === 'Escape') off(); });
  }

  function prefill() {
    var sel = $('#f-type'), msg = $('#f-message'), note = $('#ct-prodnote');
    if (!sel) return;
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    function pick(id) {
      var opts = $$('option[data-id]', sel), i;
      for (i = 0; i < opts.length; i++) {
        if (opts[i].getAttribute('data-id') === id) { sel.value = opts[i].value || opts[i].textContent; return opts[i]; }
      }
      return null;
    }
    var product = (q.get('product') || '').toLowerCase();
    var service = (q.get('service') || '').toLowerCase();
    var opt = null;
    if (product) {
      opt = pick(product);
      if (opt && note && product !== 'toolkit-interest' && product !== 'software-order') note.hidden = false;
    } else if (service) {
      opt = pick(service);
    }
    if (opt && msg && !msg.value) {
      if (product === 'toolkit-interest') msg.value = 'I would like to ask about the Prolific AutoCAD toolkit.\n';
      else if (product === 'software-order') msg.value = '';
      else if (product) msg.value = 'I would like to order: ' + opt.textContent.replace(/^Software: /, '') + '.\nNumber of users: ';
    }
  }

  function boot() { prefill(); initForm(); initAccordion(); initMap(); }
  if (window.PM && window.PM.onReady) window.PM.onReady(boot);
  else if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
