// Runs in <head> before the stylesheet so the page never flashes the wrong theme (CSP allows same-origin scripts only).
(function () {
  var fallback = null;
  var stored = null;
  try { stored = localStorage.getItem('theme'); } catch (e) { /* storage blocked */ }
  var theme = stored === 'light' || stored === 'dark' ? stored : fallback || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.setAttribute('data-bs-theme', theme);
})();
// Cross-page view transitions can be skipped by the browser; swallow that rejection so it is not reported as an error.
window.addEventListener('pagereveal', function (e) { if (e.viewTransition) { e.viewTransition.ready.catch(function () {}); e.viewTransition.finished.catch(function () {}); } });
window.addEventListener('pageswap', function (e) { if (e.viewTransition) { e.viewTransition.ready.catch(function () {}); e.viewTransition.finished.catch(function () {}); } });
