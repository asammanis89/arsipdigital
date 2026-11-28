// Runs in <head> before the stylesheet so the page never flashes the wrong theme (CSP allows same-origin scripts only).
(function () {
  var fallback = null;
  var stored = null;
  try { stored = localStorage.getItem('theme'); } catch (e) { /* storage blocked */ }
  var theme = stored === 'light' || stored === 'dark' ? stored : fallback || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.setAttribute('data-bs-theme', theme);
})();
