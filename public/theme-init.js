(function () {
  var root = document.documentElement;
  var stored = null;
  try {
    stored = localStorage.getItem('hl-theme');
  } catch (e) {
    stored = null;
  }

  var theme = 'dark';
  if (stored === 'light' || stored === 'dark') {
    theme = stored;
  } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
    theme = 'light';
  }

  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
})();
