/* MyHometown123 — shared UI: theme, sharing, reveal, header state */
(function () {
  'use strict';
  var root = document.documentElement;
  var THEME_KEY = 'hm123-theme';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- theme ---------------- */
  function meta(sel, attr, v) {
    var m = document.querySelector('meta[' + attr + '="' + sel + '"]');
    if (!m) { m = document.createElement('meta'); m.setAttribute(attr, sel); document.head.appendChild(m); }
    m.setAttribute('content', v);
  }
  function applyTheme(t) {
    root.setAttribute('data-theme', t);
    var icons = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < icons.length; i++) icons[i].textContent = t === 'dark' ? '☀️' : '🌙';
    try {
      meta('theme-color', 'name', getComputedStyle(root).getPropertyValue('--bg').trim() || '#f4f7f5');
    } catch (e) { /* noop */ }
  }
  var stored = null;
  try { stored = localStorage.getItem(THEME_KEY); } catch (e) { /* private mode */ }
  applyTheme(stored === 'dark' || stored === 'light'
    ? stored
    : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

  /* ---------------- toast (shared with page scripts) ---------------- */
  var toastEl = document.getElementById('toast');
  function toast(t) {
    if (!toastEl) { window.alert(t); return; }
    toastEl.textContent = t;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('show'); }, 2800);
  }

  /* ---------------- share engine ---------------- */
  var shareHandler = null;
  function share(title, text, url) {
    var data = { title: title, text: text, url: url };
    if (navigator.share) {
      var can = true;
      try { if (navigator.canShare) can = navigator.canShare(data); } catch (e) { /* assume yes */ }
      if (can) {
        navigator.share(data).then(function () {
          if (toastEl) toast('Shared — thanks!');
        }, function (err) {
          if (err && err.name === 'AbortError') return; // user dismissed; no fallback
        });
        return;
      }
    }
    copyLink(url);
  }
  function copyLink(url) {
    function legacy() {
      var ta = document.createElement('textarea');
      ta.value = url; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { /* noop */ }
      ta.remove();
      return ok;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        function () { toast('Link copied — paste it anywhere 📋'); },
        function () { if (legacy()) toast('Link copied — paste it anywhere 📋'); else toast('Copy failed — long-press the URL bar to copy'); }
      );
    } else {
      if (legacy()) toast('Link copied — paste it anywhere 📋');
      else toast('Copy failed — long-press the URL bar to copy');
    }
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-share]');
    if (!b) return;
    e.preventDefault();
    var d = null;
    if (typeof shareHandler === 'function') {
      try { d = shareHandler(b.getAttribute('data-share')); } catch (err) { d = null; }
    }
    if (d && d.url) share(d.title || 'MyHometown123', d.text || '', d.url);
  });

  /* ---------------- header scroll state ---------------- */
  var head = document.querySelector('.site-head');
  if (head) {
    var onScroll = function () { head.classList.toggle('scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------------- scroll reveal ---------------- */
  var io = null;
  if (!reduce && 'IntersectionObserver' in window) {
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
  }
  function watchReveal(el) {
    if (!el || el.classList.contains('in')) return;
    if (io) io.observe(el);
    else el.classList.add('in');
  }
  document.querySelectorAll('.reveal').forEach(watchReveal);
  if ('MutationObserver' in window) {
    new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        m.addedNodes.forEach(function (n) {
          if (n.nodeType !== 1) return;
          if (n.matches && n.matches('.reveal')) watchReveal(n);
          if (n.querySelectorAll) n.querySelectorAll('.reveal').forEach(watchReveal);
        });
      });
    }).observe(document.body, { childList: true, subtree: true });
  }

  /* ---------------- wire controls ---------------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-theme-toggle]');
    if (!t) return;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, next); } catch (err) { /* private mode */ }
    applyTheme(next);
  });

  /* ---------------- expose for page scripts ---------------- */
  window.HMUI = {
    toast: toast,
    share: share,
    copyLink: copyLink,
    /* Pages register one handler: (scope) => {title, text, url} or null */
    setShareHandler: function (fn) { shareHandler = fn; },
    watchReveal: watchReveal,
    applyTheme: applyTheme,
  };
})();
