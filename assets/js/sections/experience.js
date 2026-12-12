/* experience.js — sector index accordion (click / Enter / Space; one open at a time). */
PM.onReady(function () {
  var list = PM.qs('.xp-secs');
  if (!list) return;
  var secs = PM.qsa('.xp-sec', list);
  var set = function (sec, open) {
    sec.classList.toggle('is-open', open);
    PM.qs('.xp-sec__btn', sec).setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  secs.forEach(function (sec) {
    PM.qs('.xp-sec__btn', sec).addEventListener('click', function () {
      var wasOpen = sec.classList.contains('is-open');
      secs.forEach(function (s) { set(s, false); });
      set(sec, !wasOpen);
      if (PM.refresh) setTimeout(PM.refresh, 460);
    });
  });
});
