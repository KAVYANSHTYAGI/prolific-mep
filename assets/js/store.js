/* Store buttons. Any <a data-product="<id>"> becomes either a checkout link (URL set in
   window.PM_STORE.products) or a link to contact.html?product=<id> (manual order flow).
   Load after store-config.js. No dependencies. */
(function () {
  'use strict';
  var cfg = window.PM_STORE || {};
  var products = cfg.products || {};
  var nodes = document.querySelectorAll('a[data-product]');
  Array.prototype.forEach.call(nodes, function (a) {
    var id = a.getAttribute('data-product');
    var url = typeof products[id] === 'string' ? products[id].trim() : '';
    if (/^https:\/\//i.test(url)) {
      a.setAttribute('href', url);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
      a.setAttribute('data-checkout', 'live');
      if (!a.querySelector('.sr-only')) {
        var s = document.createElement('span');
        s.className = 'sr-only';
        s.textContent = ' (opens in a new tab)';
        a.appendChild(s);
      }
    } else {
      a.setAttribute('href', 'contact.html?product=' + encodeURIComponent(id));
      a.removeAttribute('target');
      a.removeAttribute('rel');
      a.setAttribute('data-checkout', 'contact');
    }
  });
})();
