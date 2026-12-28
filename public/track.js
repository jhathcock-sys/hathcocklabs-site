(function () {
  document.addEventListener(
    'click',
    function (e) {
      var t = e.target;
      var el = t && t.closest ? t.closest('[data-track-event]') : null;
      if (!el) return;
      var q = new URLSearchParams(location.search);
      var body = JSON.stringify({
        event: el.getAttribute('data-track-event') || '',
        path: location.pathname,
        target: el.getAttribute('href') || '',
        utm_source: q.get('utm_source') || '',
        utm_medium: q.get('utm_medium') || '',
        utm_campaign: q.get('utm_campaign') || '',
      });
      try {
        fetch('/api/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: body,
          keepalive: true,
          credentials: 'omit',
        }).catch(function () {});
      } catch (err) {}
    },
    true
  );
})();
