// A classic script in <head>, the one thing that runs before main.js boots: a
// module would only run after the first paint. It does two things.
//
// LiveTest testing itself (the LiveTest category's sites) loads this page inside
// its own #app frame. The two copies share an origin, so the inner one would
// write over the outer one's saved tests and progress. Framed that way, the
// inner copy gets storage of its own, kept in memory: every test reloads the
// frame, so every test starts clean. It also collects page errors the way
// examples/html/hooks.js does for a site, and marks <html> as embedded, which
// hides the menu's Test LiveTest in the copy.
//
// Then the theme chosen with the app bar menu's Dark theme switch (theme.js),
// on <html> before the stylesheet paints anything, so a reload never flashes
// the other theme.
try {
  if (window.frameElement && window.frameElement.id === 'app'){
    const memory = () => {
      const data = new Map();
      return {
        get length(){ return data.size; },
        key: i => [...data.keys()][i] ?? null,
        getItem: k => (data.has(String(k)) ? data.get(String(k)) : null),
        setItem: (k, v) => { data.set(String(k), String(v)); },
        removeItem: k => { data.delete(String(k)); },
        clear: () => data.clear(),
      };
    };
    const local = memory(), session = memory();
    // The inner copy wears the outer one's theme
    const outer = window.parent.localStorage.getItem('live-test-runner:theme');
    if (outer) local.setItem('live-test-runner:theme', outer);
    Object.defineProperty(window, 'localStorage', { value: local, configurable: true });
    Object.defineProperty(window, 'sessionStorage', { value: session, configurable: true });
    window.__trErrors = [];
    addEventListener('error', e => window.__trErrors.push(e.message || 'Script error'));
    addEventListener('unhandledrejection', e =>
      window.__trErrors.push('Unhandled promise rejection: ' + ((e.reason && e.reason.message) || e.reason)));
    document.documentElement.dataset.embedded = '';
  }
} catch {}
try {
  const t = localStorage.getItem('live-test-runner:theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch {}
