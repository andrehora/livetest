// The theme chosen with the app bar menu's Dark theme switch (theme.js), on <html> before the
// stylesheet paints anything, so a reload never flashes the other theme. A
// classic script in <head>, the one thing that runs before main.js boots: a
// module would only run after the first paint.
try {
  const t = localStorage.getItem('live-test-runner:theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch {}
