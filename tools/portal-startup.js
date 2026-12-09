// Embedded in the Portal shell so it can run before the app starts.
(() => {
  const retryKey = 'buildplay.portal-startup-retried';
  const entryPath = /^\/static\/app\/_expo\/static\/js\/web\/[a-zA-Z0-9._-]+\.js$/;
  let entryFailed = false;
  let checking = false;

  window.addEventListener('error', async event => {
    if (!event.target?.matches?.('script[data-portal-entry]')) return;
    entryFailed = true;
    if (checking || navigator.onLine === false) return;
    checking = true;
    try {
      if (sessionStorage.getItem(retryKey)) return;
      const failed = new URL(event.target.src);
      if (failed.origin !== location.origin || !entryPath.test(failed.pathname)) return;
      const response = await fetch('/portal-entry.json', {cache: 'no-store'});
      if (!response.ok) return;
      const {scripts} = await response.json();
      if (!Array.isArray(scripts) || !scripts.some(path => typeof path === 'string' && entryPath.test(path)) ||
          scripts.includes(failed.pathname)) return;
      sessionStorage.setItem(retryKey, '1');
      location.reload();
    } catch {
      // Network, manifest, or storage failure leaves normal error reporting active.
    } finally {
      checking = false;
    }
  }, true);

  window.addEventListener('load', () => {
    if (!entryFailed) {
      try { sessionStorage.removeItem(retryKey); } catch { /* Storage may be blocked. */ }
    }
  }, {once: true});
})();
